// ============================================================================
// RAUMOPS ERP — ADIM 10B: YEŞİL DEFTER API (/api/green-book)
// Merkezi RBAC koruması, işveren/taşeron ayrımı, çift aktarım engeli,
// kapalı dönem kilidi ve Adım 11 kapalı dönem snapshot ucu.
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  buildGreenBookSummary,
  canRoleAccessLedger,
  getClosedGreenBookSnapshot,
  validateNewMovement,
  validatePeriodTransition,
  type GreenBookContractPositionRef,
  type GreenBookMovement,
  type GreenBookMovementKind,
  type GreenBookPeriod,
  type GreenBookPeriodStatus,
  type LedgerDirection,
} from '@/lib/greenBookEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const contractId = url.searchParams.get('contractId');
  const periodId = url.searchParams.get('periodId');
  const snapshotMode = url.searchParams.get('snapshot') === '1';

  const auth = await requireServerAuth(req, {
    resource: 'green_book',
    action: 'view',
    entityType: 'green_book_periods',
    entityId: periodId || contractId || 'list',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  let pQuery = auth.adminClient
    .from('green_book_periods')
    .select('*')
    .order('period_no', { ascending: true });
  if (companyId) pQuery = pQuery.eq('company_id', companyId);
  if (contractId) pQuery = pQuery.eq('contract_id', contractId);
  if (auth.role === 'taseron') pQuery = pQuery.eq('ledger_direction', 'taseron');

  const { data: periodsRaw, error: pErr } = await pQuery;
  if (pErr) return NextResponse.json({ ok: false, error: pErr.message }, { status: 400 });

  const periods = (periodsRaw ?? []) as GreenBookPeriod[];
  const activePeriod = periodId
    ? periods.find((p) => p.id === periodId)
    : periods[periods.length - 1];

  if (!activePeriod) {
    return NextResponse.json({
      ok: true,
      periods,
      activePeriod: null,
      summary: null,
      movements: [],
      pendingMetraj: [],
    });
  }

  if (!canRoleAccessLedger(auth.role, activePeriod.ledger_direction)) {
    return NextResponse.json(
      { ok: false, error: 'Taşeron rolü işveren yeşil defterini görüntüleyemez.' },
      { status: 403 }
    );
  }

  const [posRes, movRes, metrajRes, spaceRes, atasmanRes, contractRes, filesRes] = await Promise.all([
    auth.adminClient
      .from('contract_positions')
      .select('id, poz_no, name, unit, contract_qty')
      .eq('contract_id', activePeriod.contract_id)
      .eq('is_cancelled', false),
    auth.adminClient
      .from('green_book_movements')
      .select('*')
      .eq('contract_id', activePeriod.contract_id)
      .eq('is_reversed', false)
      .order('created_at', { ascending: true }),
    auth.adminClient
      .from('hakedis_metraj_rows')
      .select('*')
      .eq('contract_id', activePeriod.contract_id)
      .eq('is_cancelled', false)
      .order('created_at', { ascending: false })
      .limit(1000),
    auth.adminClient
      .from('spaces')
      .select('id, code, name')
      .eq('project_id', activePeriod.project_id)
      .eq('is_cancelled', false),
    auth.adminClient
      .from('metraj_atasman')
      .select('id, atasman_no, title, record_date, status')
      .eq('contract_id', activePeriod.contract_id)
      .eq('is_cancelled', false),
    auth.adminClient
      .from('erp_contracts')
      .select('id, contract_no, name, contract_type, contract_direction')
      .eq('id', activePeriod.contract_id)
      .maybeSingle(),
    auth.adminClient
      .from('metraj_atasman_files')
      .select('id, atasman_id, metraj_row_id, file_url, file_type, caption, gps_lat, gps_lng, captured_at, sha256_hash')
      .eq('project_id', activePeriod.project_id),
  ]);

  if (posRes.error) return NextResponse.json({ ok: false, error: posRes.error.message }, { status: 400 });
  if (movRes.error) return NextResponse.json({ ok: false, error: movRes.error.message }, { status: 400 });

  const isLumpSum = String(contractRes.data?.contract_type ?? '') === 'goturu';
  const spaceNameById = new Map<string, string>();
  for (const s of (spaceRes.data ?? []) as Record<string, unknown>[]) {
    spaceNameById.set(String(s.id), `${String(s.code ?? '')} — ${String(s.name ?? '')}`.trim());
  }

  const metrajById = new Map<string, Record<string, unknown>>();
  for (const r of (metrajRes.data ?? []) as Record<string, unknown>[]) {
    metrajById.set(String(r.id), r);
  }

  const atasmanById = new Map<string, Record<string, unknown>>();
  for (const a of (atasmanRes.data ?? []) as Record<string, unknown>[]) {
    atasmanById.set(String(a.id), a);
  }

  const evidenceFiles = (!filesRes.error ? (filesRes.data ?? []) : []) as Record<string, unknown>[];

  const positions: GreenBookContractPositionRef[] = (posRes.data ?? []).map((p: Record<string, unknown>) => ({
    id: String(p.id),
    poz_code: String(p.poz_no ?? ''),
    description: String(p.name ?? ''),
    unit: String(p.unit ?? 'm²'),
    contract_qty: Number(p.contract_qty ?? 0),
    work_group: 'Genel',
    is_lump_sum: isLumpSum,
  }));

  const movements: GreenBookMovement[] = (movRes.data ?? []).map((m: Record<string, unknown>) => {
    const sId = m.space_id ? String(m.space_id) : null;
    return {
      id: String(m.id),
      company_id: String(m.company_id),
      project_id: String(m.project_id),
      contract_id: String(m.contract_id),
      period_id: String(m.period_id),
      contract_position_id: String(m.contract_position_id),
      space_id: sId,
      space_name: sId ? spaceNameById.get(sId) || sId : undefined,
      metraj_row_id: m.metraj_row_id ? String(m.metraj_row_id) : null,
      atasman_id: m.atasman_id ? String(m.atasman_id) : null,
      movement_kind: m.movement_kind as GreenBookMovementKind,
      quantity: Number(m.quantity ?? 0),
      pursantaj_pct: m.pursantaj_pct != null ? Number(m.pursantaj_pct) : null,
      unit: String(m.unit ?? 'm²'),
      effective_date: String(m.effective_date ?? ''),
      approved_by: String(m.approved_by ?? ''),
      reason: String(m.reason ?? ''),
      is_reversed: Boolean(m.is_reversed),
    };
  });

  const periodNoById = new Map<string, number>();
  for (const p of periods) periodNoById.set(p.id, p.period_no);

  if (snapshotMode) {
    const snap = getClosedGreenBookSnapshot({
      period: activePeriod,
      positions,
      movements,
      periodNoById,
      requestingHakedisId: url.searchParams.get('hakedisId'),
    });
    if (!snap.ok) {
      return NextResponse.json({ ok: false, code: snap.code, error: snap.error }, { status: 409 });
    }
    return NextResponse.json({ ok: true, snapshot: snap.snapshot });
  }

  const summary = buildGreenBookSummary({
    period: activePeriod,
    positions,
    movements,
    periodNoById,
  });

  const transferredMetrajIds = new Set(
    movements.filter((m) => m.metraj_row_id).map((m) => m.metraj_row_id as string)
  );
  const pendingMetraj = ((metrajRes.data ?? []) as Record<string, unknown>[])
    .filter((r) => String(r.approval_status) === 'onaylandi' && !transferredMetrajIds.has(String(r.id)))
    .map((r) => ({
      ...r,
      space_name: r.space_id ? spaceNameById.get(String(r.space_id)) || '' : '',
    }));

  const movementDetails = movements.map((m) => {
    const srcMetraj = m.metraj_row_id ? metrajById.get(m.metraj_row_id) || null : null;
    const srcAtasman = m.atasman_id ? atasmanById.get(m.atasman_id) || null : null;
    return {
      ...m,
      metraj_detail: srcMetraj
        ? {
            id: String(srcMetraj.id),
            measurement_line_key: String(srcMetraj.measurement_line_key ?? ''),
            description: String(srcMetraj.description ?? ''),
            adet: Number(srcMetraj.adet ?? 1),
            benzer: Number(srcMetraj.benzer ?? 1),
            width: Number(srcMetraj.width ?? 1),
            length: Number(srcMetraj.length ?? 1),
            height: Number(srcMetraj.height ?? 1),
            computed_qty: Number(srcMetraj.computed_qty ?? 0),
            approval_status: String(srcMetraj.approval_status ?? ''),
            approved_by: String(srcMetraj.approved_by ?? ''),
            photos: evidenceFiles
              .filter(
                (f) =>
                  (m.metraj_row_id && String(f.metraj_row_id ?? '') === m.metraj_row_id) ||
                  (m.atasman_id && String(f.atasman_id ?? '') === m.atasman_id)
              )
              .map((f) => ({
                url: String(f.file_url ?? ''),
                caption: String(f.caption || f.file_type || 'Kanıt Dosyası'),
                file_type: String(f.file_type ?? 'PHOTO'),
                sha256_hash: String(f.sha256_hash ?? ''),
                gps_lat: f.gps_lat != null ? Number(f.gps_lat) : null,
                gps_lng: f.gps_lng != null ? Number(f.gps_lng) : null,
              })),
          }
        : null,
      atasman_detail: srcAtasman
        ? {
            id: String(srcAtasman.id),
            atasman_no: String(srcAtasman.atasman_no ?? ''),
            title: String(srcAtasman.title ?? ''),
            record_date: String(srcAtasman.record_date ?? ''),
            status: String(srcAtasman.status ?? ''),
          }
        : null,
    };
  });

  return NextResponse.json({
    ok: true,
    periods,
    activePeriod,
    contractMeta: contractRes.data ?? null,
    summary,
    movements: movementDetails,
    pendingMetraj,
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    action?: 'create_period' | 'transfer_metraj' | 'add_correction' | 'add_ihzarat';
    project_id?: string;
    contract_id?: string;
    period_id?: string;
    period_no?: number;
    period_label?: string;
    ledger_direction?: LedgerDirection;
    metraj_row_ids?: string[];
    contract_position_id?: string;
    space_id?: string | null;
    movement_kind?: GreenBookMovementKind;
    quantity?: number;
    pursantaj_pct?: number | null;
    unit?: string;
    reason?: string;
  };

  const auth = await requireServerAuth(req, {
    resource: 'green_book',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'green_book_movements',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  if (body.action === 'create_period') {
    const dir: LedgerDirection = body.ledger_direction || 'isveren';
    if (!canRoleAccessLedger(auth.role, dir)) {
      return NextResponse.json({ ok: false, error: 'Taşeron işveren defteri dönemini açamaz.' }, { status: 403 });
    }
    if (!body.project_id || !body.contract_id || !body.period_no || body.period_no < 1) {
      return NextResponse.json({ ok: false, error: 'Proje, sözleşme ve geçerli dönem no zorunludur.' }, { status: 400 });
    }
    const { data, error } = await auth.adminClient
      .from('green_book_periods')
      .insert({
        company_id: companyId,
        project_id: body.project_id,
        contract_id: body.contract_id,
        period_no: body.period_no,
        period_label: body.period_label?.trim() || `Dönem ${body.period_no}`,
        ledger_direction: dir,
        status: 'acik',
        created_by: auth.userId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { ok: false, error: error.code === '23505' ? 'Bu sözleşme ve dönem numarası zaten mevcut.' : error.message },
        { status: error.code === '23505' ? 409 : 400 }
      );
    }

    await recordAuditLog(auth.adminClient, {
      company_id: companyId,
      project_id: body.project_id,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'green_book_periods',
      entity_id: String(data.id),
      action: 'create_period',
      outcome: 'allowed',
      after_data: data,
    });
    return NextResponse.json({ ok: true, period: data }, { status: 201 });
  }

  if (!body.period_id) {
    return NextResponse.json({ ok: false, error: 'period_id zorunludur.' }, { status: 400 });
  }

  const { data: periodRow, error: pErr } = await auth.adminClient
    .from('green_book_periods')
    .select('*')
    .eq('id', body.period_id)
    .single();
  if (pErr || !periodRow) {
    return NextResponse.json({ ok: false, error: 'Yeşil defter dönemi bulunamadı.' }, { status: 404 });
  }
  const period = periodRow as GreenBookPeriod;
  if (!canRoleAccessLedger(auth.role, period.ledger_direction)) {
    return NextResponse.json({ ok: false, error: 'Bu yeşil deftere erişim yetkiniz yok.' }, { status: 403 });
  }

  if (body.action === 'transfer_metraj') {
    const ids = Array.isArray(body.metraj_row_ids) ? body.metraj_row_ids.filter(Boolean) : [];
    if (ids.length === 0) {
      return NextResponse.json({ ok: false, error: 'Aktarılacak onaylı metraj satırı seçilmelidir.' }, { status: 400 });
    }

    const [metrajRes, existingMovRes] = await Promise.all([
      auth.adminClient.from('hakedis_metraj_rows').select('*').in('id', ids),
      auth.adminClient
        .from('green_book_movements')
        .select('metraj_row_id')
        .in('metraj_row_id', ids)
        .eq('is_reversed', false),
    ]);

    const existingSet = new Set<string>(
      (existingMovRes.data ?? []).map((r: Record<string, unknown>) => String(r.metraj_row_id))
    );

    const toInsert: Record<string, unknown>[] = [];
    for (const row of (metrajRes.data ?? []) as Record<string, unknown>[]) {
      const check = validateNewMovement({
        period,
        movementKind: 'imalat',
        quantity: Number(row.computed_qty ?? 0),
        metrajRow: {
          id: String(row.id),
          approval_status: String(row.approval_status ?? ''),
          is_cancelled: Boolean(row.is_cancelled),
        },
        existingMetrajRowIds: existingSet,
      });
      if (!check.ok) {
        return NextResponse.json({ ok: false, code: check.code, error: check.error }, { status: 409 });
      }
      toInsert.push({
        company_id: companyId,
        project_id: period.project_id,
        contract_id: period.contract_id,
        period_id: period.id,
        contract_position_id: row.contract_position_id,
        space_id: row.space_id ?? null,
        metraj_row_id: row.id,
        atasman_id: row.atasman_id ?? null,
        movement_kind: 'imalat',
        quantity: Number(row.computed_qty ?? 0),
        unit: String(row.unit ?? 'm²'),
        approved_by: String(row.approved_by || auth.email),
        created_by: auth.userId,
      });
      existingSet.add(String(row.id));
    }

    const { data: inserted, error: insErr } = await auth.adminClient
      .from('green_book_movements')
      .insert(toInsert)
      .select();

    if (insErr) {
      const status = insErr.code === '23505' ? 409 : 400;
      return NextResponse.json(
        { ok: false, error: insErr.code === '23505' ? 'Çift aktarım engellendi: metraj satırı zaten aktarılmış.' : insErr.message },
        { status }
      );
    }

    await recordAuditLog(auth.adminClient, {
      company_id: companyId,
      project_id: period.project_id,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'green_book_movements',
      entity_id: period.id,
      action: 'transfer_metraj',
      outcome: 'allowed',
      after_data: { count: inserted?.length ?? 0, metraj_row_ids: ids },
    });
    return NextResponse.json({ ok: true, movements: inserted ?? [] }, { status: 201 });
  }

  if (body.action === 'add_correction' || body.action === 'add_ihzarat') {
    const kind: GreenBookMovementKind =
      body.action === 'add_correction'
        ? 'duzeltme'
        : (body.movement_kind || 'ihzarat_gelen');

    if (!body.contract_position_id) {
      return NextResponse.json({ ok: false, error: 'contract_position_id zorunludur.' }, { status: 400 });
    }

    const check = validateNewMovement({
      period,
      movementKind: kind,
      quantity: Number(body.quantity ?? 0),
      existingMetrajRowIds: new Set<string>(),
      reason: body.reason,
    });
    if (!check.ok) {
      return NextResponse.json({ ok: false, code: check.code, error: check.error }, { status: 400 });
    }

    const { data: created, error: cErr } = await auth.adminClient
      .from('green_book_movements')
      .insert({
        company_id: companyId,
        project_id: period.project_id,
        contract_id: period.contract_id,
        period_id: period.id,
        contract_position_id: body.contract_position_id,
        space_id: body.space_id ?? null,
        movement_kind: kind,
        quantity: Number(body.quantity ?? 0),
        pursantaj_pct: body.pursantaj_pct ?? null,
        unit: body.unit || 'm²',
        approved_by: auth.email,
        reason: (body.reason || '').trim(),
        created_by: auth.userId,
      })
      .select()
      .single();

    if (cErr) return NextResponse.json({ ok: false, error: cErr.message }, { status: 400 });

    await recordAuditLog(auth.adminClient, {
      company_id: companyId,
      project_id: period.project_id,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'green_book_movements',
      entity_id: String(created.id),
      action: body.action,
      outcome: 'allowed',
      after_data: created,
      reason: body.reason || undefined,
    });
    return NextResponse.json({ ok: true, movement: created }, { status: 201 });
  }

  return NextResponse.json({ ok: false, error: 'Desteklenmeyen işlem.' }, { status: 400 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    period_id?: string;
    target_status?: GreenBookPeriodStatus;
    reason?: string;
    hakedis_report_id?: string | null;
  };

  const target = body.target_status;
  const requiredAction = target === 'onayli' || target === 'kilitli' ? 'approve' : 'update';

  const auth = await requireServerAuth(req, {
    resource: 'green_book',
    action: requiredAction,
    entityType: 'green_book_periods',
    entityId: body.period_id || 'unknown',
  });
  if (!auth.ok) return auth.response;

  if (!body.period_id || !target) {
    return NextResponse.json({ ok: false, error: 'period_id ve target_status zorunludur.' }, { status: 400 });
  }

  const { data: currentRow, error: curErr } = await auth.adminClient
    .from('green_book_periods')
    .select('*')
    .eq('id', body.period_id)
    .single();
  if (curErr || !currentRow) {
    return NextResponse.json({ ok: false, error: 'Dönem bulunamadı.' }, { status: 404 });
  }

  const period = currentRow as GreenBookPeriod;
  const check = validatePeriodTransition({
    currentStatus: period.status,
    targetStatus: target,
    role: auth.role,
    reason: body.reason,
  });
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: 403 });
  }

  const patch: Record<string, unknown> = { status: target };
  if (target === 'kontrolde') {
    patch.submitted_by = auth.userId;
    patch.submitted_at = new Date().toISOString();
  } else if (target === 'onayli' && period.status === 'kontrolde') {
    patch.approved_by = auth.userId;
    patch.approved_at = new Date().toISOString();
  } else if (target === 'hakediste') {
    patch.hakedis_report_id = body.hakedis_report_id ?? period.hakedis_report_id;
  } else if (target === 'kilitli') {
    patch.locked_by = auth.userId;
    patch.locked_at = new Date().toISOString();
  } else if (period.status === 'hakediste' && target === 'onayli') {
    patch.hakedis_report_id = null;
    patch.reopen_reason = (body.reason || '').trim();
    patch.reopened_by = auth.userId;
    patch.reopened_at = new Date().toISOString();
  }

  const { data: updated, error: updErr } = await auth.adminClient
    .from('green_book_periods')
    .update(patch)
    .eq('id', body.period_id)
    .select()
    .single();

  if (updErr) {
    const status = updErr.code === '23505' ? 409 : 400;
    return NextResponse.json({ ok: false, error: updErr.message }, { status });
  }

  await recordAuditLog(auth.adminClient, {
    company_id: period.company_id,
    project_id: period.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'green_book_periods',
    entity_id: period.id,
    action: `status_${period.status}_to_${target}`,
    outcome: 'allowed',
    before_data: period,
    after_data: updated,
    reason: body.reason || undefined,
  });

  return NextResponse.json({ ok: true, period: updated });
}
