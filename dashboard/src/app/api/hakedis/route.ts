// ============================================================================
// RAUMOPS ERP — ADIM 11B: HAKEDİŞ HESABI API (/api/hakedis)
// Miktar yalnızca kapalı Yeşil Defter'den, fiyat yalnızca sözleşmeden gelir.
// Elle tutar kabul edilmez; onayda locked_snapshot_json kilitlenir.
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  getClosedGreenBookSnapshot,
  type GreenBookContractPositionRef,
  type GreenBookMovement,
  type GreenBookMovementKind,
  type GreenBookPeriod,
} from '@/lib/greenBookEngine';
import {
  canRoleAccessHakedis,
  computeHakedis,
  validateHakedisTransition,
  type HakedisContractPositionPrice,
  type HakedisContractType,
  type HakedisDeductionParam,
  type HakedisStatus,
} from '@/lib/hakedisEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const contractId = url.searchParams.get('contractId');
  const hakedisId = url.searchParams.get('hakedisId');

  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: 'view',
    entityType: 'hakedis_reports',
    entityId: hakedisId || contractId || 'list',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  let q = auth.adminClient
    .from('hakedis_reports')
    .select('*')
    .order('period_no', { ascending: true });
  if (companyId) q = q.eq('company_id', companyId);
  if (contractId) q = q.eq('contract_id', contractId);
  if (auth.role === 'taseron') q = q.eq('ledger_direction', 'taseron');

  const [repRes, closedPeriodsRes] = await Promise.all([
    q,
    contractId
      ? auth.adminClient
          .from('green_book_periods')
          .select('id, period_no, period_label, ledger_direction, status, hakedis_report_id')
          .eq('contract_id', contractId)
          .in('status', ['onayli', 'hakediste', 'kilitli'])
          .order('period_no', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (repRes.error) return NextResponse.json({ ok: false, error: repRes.error.message }, { status: 400 });

  const list = (repRes.data ?? []) as Record<string, unknown>[];
  const activePeriodIds = new Set(
    list.filter((r) => String(r.status) !== 'iptal').map((r) => String(r.green_book_period_id))
  );
  const availableClosedPeriods = ((closedPeriodsRes.data ?? []) as Record<string, unknown>[]).filter(
    (p) =>
      String(p.status) === 'onayli' &&
      !p.hakedis_report_id &&
      !activePeriodIds.has(String(p.id)) &&
      (auth.role !== 'taseron' || String(p.ledger_direction) === 'taseron')
  );

  const active = hakedisId
    ? list.find((r) => String(r.id) === hakedisId) || null
    : list[list.length - 1] || null;

  if (!active) {
    return NextResponse.json({
      ok: true,
      reports: list,
      availableClosedPeriods,
      activeReport: null,
      lines: [],
      deductions: [],
      history: [],
      traceabilityByPosId: {},
      pendingApprovedMetrajCount: 0,
    });
  }

  const dir = String(active.ledger_direction || 'isveren') as 'isveren' | 'taseron';
  if (!canRoleAccessHakedis(auth.role, dir)) {
    return NextResponse.json(
      { ok: false, error: 'Taşeron rolü işveren hakedişlerini ve fiyatlarını görüntüleyemez.' },
      { status: 403 }
    );
  }

  const [linesRes, dedRes, auditRes, movRes, metrajRes, atasmanRes, filesRes] = await Promise.all([
    auth.adminClient
      .from('hakedis_lines')
      .select('*')
      .eq('hakedis_id', String(active.id))
      .order('poz_code', { ascending: true }),
    auth.adminClient
      .from('hakedis_deduction_lines')
      .select('*')
      .eq('hakedis_id', String(active.id))
      .order('sort_order', { ascending: true }),
    auth.adminClient
      .from('audit_logs')
      .select('id, actor_email, actor_role, action, reason, created_at')
      .eq('entity_type', 'hakedis_reports')
      .eq('entity_id', String(active.id))
      .order('created_at', { ascending: false })
      .limit(50),
    auth.adminClient
      .from('green_book_movements')
      .select('id, period_id, contract_position_id, space_id, metraj_row_id, atasman_id, movement_kind, quantity, unit, effective_date, approved_by, reason')
      .eq('contract_id', String(active.contract_id))
      .eq('is_reversed', false)
      .order('created_at', { ascending: false })
      .limit(1000),
    auth.adminClient
      .from('hakedis_metraj_rows')
      .select('id, contract_position_id, measurement_line_key, description, adet, benzer, width, length, height, computed_qty, unit, approval_status, approved_by')
      .eq('contract_id', String(active.contract_id))
      .eq('is_cancelled', false)
      .limit(1000),
    auth.adminClient
      .from('metraj_atasman')
      .select('id, atasman_no, title, record_date, status')
      .eq('contract_id', String(active.contract_id))
      .eq('is_cancelled', false),
    auth.adminClient
      .from('metraj_atasman_files')
      .select('id, atasman_id, metraj_row_id, file_url, file_type, caption, gps_lat, gps_lng, sha256_hash')
      .eq('project_id', String(active.project_id)),
  ]);

  const metrajById = new Map<string, Record<string, unknown>>();
  for (const r of (metrajRes.data ?? []) as Record<string, unknown>[]) metrajById.set(String(r.id), r);
  const atasmanById = new Map<string, Record<string, unknown>>();
  for (const a of (atasmanRes.data ?? []) as Record<string, unknown>[]) atasmanById.set(String(a.id), a);
  const evidenceFiles = (!filesRes.error ? (filesRes.data ?? []) : []) as Record<string, unknown>[];

  const movements = (movRes.data ?? []) as Record<string, unknown>[];
  const transferredIds = new Set(movements.filter((m) => m.metraj_row_id).map((m) => String(m.metraj_row_id)));
  const pendingApprovedMetrajCount = ((metrajRes.data ?? []) as Record<string, unknown>[]).filter(
    (r) => String(r.approval_status) === 'onaylandi' && !transferredIds.has(String(r.id))
  ).length;

  const traceabilityByPosId: Record<string, Array<Record<string, unknown>>> = {};
  for (const m of movements) {
    const posId = String(m.contract_position_id);
    if (!traceabilityByPosId[posId]) traceabilityByPosId[posId] = [];
    const mRow = m.metraj_row_id ? metrajById.get(String(m.metraj_row_id)) || null : null;
    const att = m.atasman_id ? atasmanById.get(String(m.atasman_id)) || null : null;
    const files = evidenceFiles.filter(
      (f) =>
        (m.metraj_row_id && String(f.metraj_row_id ?? '') === String(m.metraj_row_id)) ||
        (m.atasman_id && String(f.atasman_id ?? '') === String(m.atasman_id))
    );
    traceabilityByPosId[posId].push({
      ...m,
      metraj_detail: mRow,
      atasman_detail: att,
      files,
    });
  }

  return NextResponse.json({
    ok: true,
    reports: list,
    availableClosedPeriods,
    activeReport: active,
    lines: linesRes.data ?? [],
    deductions: dedRes.data ?? [],
    history: auditRes.data ?? [],
    traceabilityByPosId,
    pendingApprovedMetrajCount,
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    green_book_period_id?: string;
    price_diff_cumulative?: number;
    reservation_note?: string;
    deduction_params?: HakedisDeductionParam[];
  };

  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: 'create',
    entityType: 'hakedis_reports',
    entityId: body.green_book_period_id || 'new',
  });
  if (!auth.ok) return auth.response;

  if (!body.green_book_period_id) {
    return NextResponse.json({ ok: false, error: 'green_book_period_id zorunludur.' }, { status: 400 });
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  const { data: periodRow, error: pErr } = await auth.adminClient
    .from('green_book_periods')
    .select('*')
    .eq('id', body.green_book_period_id)
    .single();
  if (pErr || !periodRow) {
    return NextResponse.json({ ok: false, error: 'Yeşil defter dönemi bulunamadı.' }, { status: 404 });
  }
  const period = periodRow as GreenBookPeriod;

  if (!canRoleAccessHakedis(auth.role, period.ledger_direction)) {
    return NextResponse.json({ ok: false, error: 'Bu hakedişi oluşturma yetkiniz yok.' }, { status: 403 });
  }

  const [allPeriodsRes, posRes, movRes, contractRes, prevHakRes, kdvParamRes, pendingMetrajRes] = await Promise.all([
    auth.adminClient
      .from('green_book_periods')
      .select('id, period_no')
      .eq('contract_id', period.contract_id)
      .eq('ledger_direction', period.ledger_direction),
    auth.adminClient
      .from('contract_positions')
      .select('id, poz_no, name, unit, contract_qty, unit_price, total_amount, new_unit_price_id')
      .eq('contract_id', period.contract_id)
      .eq('is_cancelled', false),
    auth.adminClient
      .from('green_book_movements')
      .select('*')
      .eq('contract_id', period.contract_id)
      .eq('is_reversed', false),
    auth.adminClient
      .from('erp_contracts')
      .select('id, contract_type, currency, initial_amount, cost_plus_fee_rate')
      .eq('id', period.contract_id)
      .single(),
    auth.adminClient
      .from('hakedis_reports')
      .select('id, period_no, amount_c')
      .eq('contract_id', period.contract_id)
      .eq('ledger_direction', period.ledger_direction)
      .in('status', ['onayli', 'faturalandi', 'odendi'])
      .lt('period_no', period.period_no)
      .order('period_no', { ascending: false })
      .limit(1)
      .maybeSingle(),
    companyId
      ? auth.adminClient
          .from('tax_deduction_parameters')
          .select('param_code, value, valid_from, approval_status')
          .eq('company_id', companyId)
          .eq('param_code', 'kdv')
          .order('valid_from', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    auth.adminClient
      .from('hakedis_metraj_rows')
      .select('id')
      .eq('contract_id', period.contract_id)
      .eq('approval_status', 'onaylandi')
      .eq('is_cancelled', false),
  ]);

  const contractType = (String(contractRes.data?.contract_type || 'birim_fiyat') as HakedisContractType);
  const isLumpSum = contractType === 'goturu';

  const gbPositions: GreenBookContractPositionRef[] = (posRes.data ?? []).map((p: Record<string, unknown>) => ({
    id: String(p.id),
    poz_code: String(p.poz_no ?? ''),
    description: String(p.name ?? ''),
    unit: String(p.unit ?? 'm²'),
    contract_qty: Number(p.contract_qty ?? 0),
    work_group: 'Genel',
    is_lump_sum: isLumpSum,
  }));

  const movements: GreenBookMovement[] = (movRes.data ?? []).map((m: Record<string, unknown>) => ({
    id: String(m.id),
    company_id: String(m.company_id),
    project_id: String(m.project_id),
    contract_id: String(m.contract_id),
    period_id: String(m.period_id),
    contract_position_id: String(m.contract_position_id),
    space_id: m.space_id ? String(m.space_id) : null,
    metraj_row_id: m.metraj_row_id ? String(m.metraj_row_id) : null,
    atasman_id: m.atasman_id ? String(m.atasman_id) : null,
    movement_kind: m.movement_kind as GreenBookMovementKind,
    quantity: Number(m.quantity ?? 0),
    pursantaj_pct: m.pursantaj_pct != null ? Number(m.pursantaj_pct) : null,
    unit: String(m.unit ?? 'm²'),
    effective_date: String(m.effective_date ?? ''),
    approved_by: String(m.approved_by ?? ''),
    is_reversed: Boolean(m.is_reversed),
  }));

  const periodNoById = new Map<string, number>();
  for (const p of (allPeriodsRes.data ?? []) as Record<string, unknown>[]) {
    periodNoById.set(String(p.id), Number(p.period_no));
  }

  const snapRes = getClosedGreenBookSnapshot({
    period,
    positions: gbPositions,
    movements,
    periodNoById,
  });
  if (!snapRes.ok) {
    return NextResponse.json({ ok: false, code: snapRes.code, error: snapRes.error }, { status: 409 });
  }

  const contractPrices: HakedisContractPositionPrice[] = (posRes.data ?? []).map((p: Record<string, unknown>) => ({
    contract_position_id: String(p.id),
    poz_code: String(p.poz_no ?? ''),
    description: String(p.name ?? ''),
    work_group: 'Genel',
    unit: String(p.unit ?? 'm²'),
    contract_qty: Number(p.contract_qty ?? 0),
    unit_price: Number(p.unit_price ?? 0),
    contract_line_amount: Number(p.total_amount ?? 0),
    is_new_unit_price: Boolean(p.new_unit_price_id),
  }));

  let prevLineAmounts: Record<string, number> | undefined;
  if (prevHakRes.data?.id) {
    const { data: prevLines } = await auth.adminClient
      .from('hakedis_lines')
      .select('contract_position_id, cumulative_amount')
      .eq('hakedis_id', String(prevHakRes.data.id));
    prevLineAmounts = {};
    for (const pl of (prevLines ?? []) as Record<string, unknown>[]) {
      prevLineAmounts[String(pl.contract_position_id)] = Number(pl.cumulative_amount ?? 0);
    }
  }

  const transferredMetrajIds = new Set(movements.filter((m) => m.metraj_row_id).map((m) => m.metraj_row_id as string));
  const pendingCount = ((pendingMetrajRes.data ?? []) as Record<string, unknown>[]).filter(
    (r) => !transferredMetrajIds.has(String(r.id))
  ).length;

  const kdvRow = kdvParamRes.data as Record<string, unknown> | null;
  const kdvRate = kdvRow && kdvRow.value != null ? Number(kdvRow.value) : null;
  const kdvVersion = kdvRow ? `kdv_${String(kdvRow.valid_from)}_${String(kdvRow.approval_status)}` : 'PARAMETRE_BEKLENIYOR';

  const computed = computeHakedis({
    snapshot: snapRes.snapshot,
    contractType,
    contractTotalAmount: Number(contractRes.data?.initial_amount ?? 0),
    costPlusFeeRate: Number(contractRes.data?.cost_plus_fee_rate ?? 0),
    positions: contractPrices,
    previousApproved: prevHakRes.data
      ? {
          hakedis_id: String(prevHakRes.data.id),
          amount_c: Number(prevHakRes.data.amount_c ?? 0),
          line_prev_amounts: prevLineAmounts,
        }
      : null,
    priceDiffCumulative: Number(body.price_diff_cumulative ?? 0),
    kdvRate,
    kdvParamVersion: kdvVersion,
    deductionParams: Array.isArray(body.deduction_params) ? body.deduction_params : [],
    pendingApprovedMetrajCount: pendingCount,
    isDeductionsFinalized: false,
  });

  const bc = computed.back_cover;
  const { data: report, error: repErr } = await auth.adminClient
    .from('hakedis_reports')
    .insert({
      company_id: companyId,
      project_id: period.project_id,
      contract_id: period.contract_id,
      green_book_period_id: period.id,
      prev_hakedis_id: prevHakRes.data?.id ?? null,
      period_no: period.period_no,
      ledger_direction: period.ledger_direction,
      contract_type: contractType,
      currency: String(contractRes.data?.currency || 'TRY'),
      status: 'taslak',
      amount_a1_imalat: bc.amount_a1_imalat,
      amount_a2_ihzarat: bc.amount_a2_ihzarat,
      amount_a: bc.amount_a,
      amount_b: bc.amount_b,
      amount_c: bc.amount_c,
      amount_d: bc.amount_d,
      amount_e: bc.amount_e,
      amount_f: bc.amount_f,
      amount_g: bc.amount_g,
      total_deductions: bc.total_deductions,
      net_payable: bc.net_payable,
      is_deductions_draft: bc.is_deductions_draft,
      is_negative_payment: bc.is_negative_payment,
      reconciliation_ok: computed.reconciliation.ok,
      reservation_note: (body.reservation_note || '').trim(),
      created_by: auth.userId,
    })
    .select()
    .single();

  if (repErr || !report) {
    const status = repErr?.code === '23505' ? 409 : 400;
    return NextResponse.json(
      { ok: false, error: repErr?.code === '23505' ? 'Bu kapalı Yeşil Defter dönemi için zaten aktif hakediş mevcut.' : repErr?.message },
      { status }
    );
  }

  if (computed.lines.length > 0) {
    await auth.adminClient.from('hakedis_lines').insert(
      computed.lines.map((l) => ({
        company_id: companyId,
        hakedis_id: report.id,
        contract_position_id: l.contract_position_id,
        work_group: l.work_group,
        poz_code: l.poz_code,
        description: l.description,
        unit: l.unit,
        line_calc_type: l.line_calc_type,
        is_new_unit_price: l.is_new_unit_price,
        is_free_item: l.is_free_item,
        contract_qty: l.contract_qty,
        prev_qty: l.prev_qty,
        current_qty: l.current_qty,
        unit_price: l.unit_price,
        pursantaj_prev_pct: l.pursantaj_prev_pct,
        pursantaj_cum_pct: l.pursantaj_cum_pct,
        prev_amount: l.prev_amount,
        cumulative_amount: l.cumulative_amount,
        current_amount: l.current_amount,
        ihzarat_gelen: l.ihzarat.gelen,
        ihzarat_odenen: l.ihzarat.odenen,
        ihzarat_ise_giren: l.ihzarat.ise_giren,
        ihzarat_kalan: l.ihzarat.kalan,
      }))
    );
  }

  if (computed.deductions.length > 0) {
    await auth.adminClient.from('hakedis_deduction_lines').insert(
      computed.deductions.map((d) => ({
        company_id: companyId,
        hakedis_id: report.id,
        sort_order: d.sort_order,
        deduction_code: d.deduction_code,
        label: d.label,
        base_amount: d.base_amount,
        rate: d.rate,
        amount: d.amount,
        legal_basis: d.legal_basis,
        param_version: d.param_version,
        is_draft: d.is_draft,
        note: d.note,
      }))
    );
  }

  // Yeşil defter dönemini hakediste durumuna bağla
  await auth.adminClient
    .from('green_book_periods')
    .update({ status: 'hakediste', hakedis_report_id: report.id })
    .eq('id', period.id);

  await recordAuditLog(auth.adminClient, {
    company_id: companyId,
    project_id: period.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'hakedis_reports',
    entity_id: String(report.id),
    action: 'create_hakedis',
    outcome: 'allowed',
    after_data: { period_no: period.period_no, back_cover: bc, reconciliation_ok: computed.reconciliation.ok },
  });

  return NextResponse.json({ ok: true, report, computed }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    hakedis_id?: string;
    target_status?: HakedisStatus;
    reason?: string;
    reservation_note?: string;
  };

  const target = body.target_status;
  const requiredAction = target === 'onayli' ? 'approve' : target === 'iptal' ? 'cancel' : 'update';

  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: requiredAction,
    entityType: 'hakedis_reports',
    entityId: body.hakedis_id || 'unknown',
  });
  if (!auth.ok) return auth.response;

  if (!body.hakedis_id) {
    return NextResponse.json({ ok: false, error: 'hakedis_id zorunludur.' }, { status: 400 });
  }

  const { data: current, error: curErr } = await auth.adminClient
    .from('hakedis_reports')
    .select('*')
    .eq('id', body.hakedis_id)
    .single();
  if (curErr || !current) {
    return NextResponse.json({ ok: false, error: 'Hakediş bulunamadı.' }, { status: 404 });
  }

  if (!canRoleAccessHakedis(auth.role, current.ledger_direction as 'isveren' | 'taseron')) {
    return NextResponse.json({ ok: false, error: 'Bu hakedişe erişim yetkiniz yok.' }, { status: 403 });
  }

  const patch: Record<string, unknown> = {};
  if (body.reservation_note !== undefined && current.status === 'taslak') {
    patch.reservation_note = body.reservation_note.trim();
  }

  if (target) {
    const check = validateHakedisTransition({
      currentStatus: current.status as HakedisStatus,
      targetStatus: target,
      role: auth.role,
      reconciliationOk: Boolean(current.reconciliation_ok),
      blockingReasonsCount: current.reconciliation_ok ? 0 : 1,
      isNegativePayment: Boolean(current.is_negative_payment),
      reason: body.reason,
      actorUserId: auth.userId,
      createdByUserId: current.created_by ? String(current.created_by) : null,
      allowSelfApproval: auth.role === 'sistem_yoneticisi',
    });
    if (!check.ok) {
      return NextResponse.json({ ok: false, code: check.code, error: check.error }, { status: 403 });
    }

    patch.status = target;
    if (target === 'iade') patch.return_reason = (body.reason || '').trim();
    if (target === 'iptal') patch.cancel_reason = (body.reason || '').trim();

    if (target === 'onayli') {
      const [linesRes, dedRes] = await Promise.all([
        auth.adminClient.from('hakedis_lines').select('*').eq('hakedis_id', current.id),
        auth.adminClient.from('hakedis_deduction_lines').select('*').eq('hakedis_id', current.id),
      ]);
      const nowIso = new Date().toISOString();
      patch.approved_by = auth.userId;
      patch.approved_at = nowIso;
      patch.locked_at = nowIso;
      patch.locked_snapshot_json = {
        snapshot_version: '11B-v1',
        locked_at: nowIso,
        approved_by: auth.email,
        back_cover: {
          amount_a1_imalat: current.amount_a1_imalat,
          amount_a2_ihzarat: current.amount_a2_ihzarat,
          amount_a: current.amount_a,
          amount_b: current.amount_b,
          amount_c: current.amount_c,
          amount_d: current.amount_d,
          amount_e: current.amount_e,
          amount_f: current.amount_f,
          amount_g: current.amount_g,
          total_deductions: current.total_deductions,
          net_payable: current.net_payable,
          is_deductions_draft: current.is_deductions_draft,
        },
        reservation_note: body.reservation_note ?? current.reservation_note ?? '',
        lines: linesRes.data ?? [],
        deductions: dedRes.data ?? [],
      };
    }
  }

  const { data: updated, error: updErr } = await auth.adminClient
    .from('hakedis_reports')
    .update(patch)
    .eq('id', current.id)
    .select()
    .single();
  if (updErr) {
    return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
  }

  if (target === 'onayli') {
    await auth.adminClient
      .from('green_book_periods')
      .update({ status: 'kilitli', locked_by: auth.userId, locked_at: new Date().toISOString() })
      .eq('id', current.green_book_period_id);
  }

  await recordAuditLog(auth.adminClient, {
    company_id: current.company_id,
    project_id: current.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'hakedis_reports',
    entity_id: String(current.id),
    action: target ? `status_${current.status}_to_${target}` : 'update_hakedis',
    outcome: 'allowed',
    before_data: current,
    after_data: updated,
    reason: body.reason || undefined,
  });

  return NextResponse.json({ ok: true, report: updated });
}
