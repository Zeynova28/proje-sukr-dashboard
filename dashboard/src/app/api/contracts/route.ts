import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  DEFAULT_KAMU_PROFILE_V1_DRAFT,
  DEFAULT_OZEL_PROFILE_V1,
  runRuleShield,
} from '@/lib/ruleProfileEngine';
import {
  checkOptimisticVersion,
  isContractDirectlyEditable,
  resolveYigsRuleVersion,
  transitionContractStatus,
  validateContractCore,
  type ContractCore,
  type ContractStatus,
} from '@/lib/contractsEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const auth = await requireServerAuth(req, {
    resource: 'contract',
    action: 'view',
    targetProjectId: projectId,
    entityType: 'erp_contracts',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient
    .from('erp_contracts')
    .select('*')
    .eq('is_cancelled', false)
    .order('created_at', { ascending: false });

  if (auth.companyId) q = q.eq('company_id', auth.companyId);
  if (projectId) q = q.eq('project_id', projectId);
  if (auth.ownOnly && auth.partyId) q = q.eq('party_id', auth.partyId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<ContractCore>;
  const auth = await requireServerAuth(req, {
    resource: 'contract',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'erp_contracts',
  });
  if (!auth.ok) return auth.response;

  const fieldErrors = validateContractCore(body);
  if (Object.keys(fieldErrors).length > 0) {
    const first = Object.values(fieldErrors)[0];
    return NextResponse.json({ ok: false, error: first.error, fieldErrors }, { status: 400 });
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  const profile = body.sector_type === 'kamu' ? DEFAULT_KAMU_PROFILE_V1_DRAFT : DEFAULT_OZEL_PROFILE_V1;
  const shield = runRuleShield({
    profile,
    contractStatus: 'taslak',
    contractType: (body.contract_type || 'birim_fiyat') as 'birim_fiyat' | 'goturu_bedel' | 'maliyet_arti_kar' | 'karma',
    currency: (body.currency || 'TRY') as 'TRY' | 'USD' | 'EUR',
    fxExemptionReason: body.fx_exemption_reason,
    initialAmount: Number(body.initial_amount || 0),
    proposedCurrentAmount: Number(body.initial_amount || 0),
    costPlusFeeRate: body.cost_plus_fee_rate ?? null,
    delayPenaltyDailyRate: body.delay_penalty_daily_rate ?? null,
    workIncreaseLimitPct: body.work_increase_limit ?? null,
  });
  if (!shield.canApprove) {
    return NextResponse.json(
      { ok: false, error: shield.blockers[0]?.message || 'Kural Kalkanı engeli.', blockers: shield.blockers, warnings: shield.warnings },
      { status: 400 }
    );
  }

  const yigs = resolveYigsRuleVersion(body.sector_type || 'ozel', body.tender_announcement_date);
  const row = {
    company_id: companyId,
    project_id: body.project_id,
    party_id: body.party_id,
    contract_no: body.contract_no!.trim(),
    name: body.name!.trim(),
    contract_direction: body.contract_direction || 'gider',
    sector_type: body.sector_type || 'ozel',
    contract_type: body.contract_type || 'birim_fiyat',
    cost_plus_fee_rate: body.cost_plus_fee_rate ?? null,
    rule_profile_snapshot: profile,
    subcontracted_from_contract_id: body.subcontracted_from_contract_id || null,
    tender_announcement_date: body.tender_announcement_date || null,
    yigs_rule_version: yigs || 'rg_32971_2025_09',
    currency: body.currency || 'TRY',
    fx_exemption_reason: body.fx_exemption_reason || '',
    fx_rate_source: body.fx_rate_source || 'TCMB',
    fx_rate_type: body.fx_rate_type || 'forex_buying',
    fx_rate_date_rule: body.fx_rate_date_rule || 'hakedis_tarihi',
    initial_amount: Number(body.initial_amount),
    current_amount: Number(body.initial_amount),
    contract_date: body.contract_date || null,
    site_delivery_date: body.site_delivery_date || null,
    duration_days: Number(body.duration_days || 0),
    planned_end_date: body.planned_end_date || null,
    delay_penalty_daily_rate: Number(body.delay_penalty_daily_rate || 0),
    delay_penalty_cap_rate: Number(body.delay_penalty_cap_rate || 0),
    status: 'taslak',
    row_version: 1,
    created_by: auth.email,
  };

  const { data, error } = await auth.adminClient.from('erp_contracts').insert(row).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: body.project_id ?? null,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'erp_contracts',
    entity_id: data.id,
    action: 'contract:create',
    outcome: 'allowed',
    after_data: row,
  });

  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as Partial<ContractCore> & {
    id?: string;
    expected_row_version?: number;
    to_status?: ContractStatus;
    reason?: string;
  };

  const action =
    body.to_status === 'yururlukte'
      ? 'approve'
      : body.to_status === 'feshedildi' || body.to_status === 'iptal'
      ? 'cancel'
      : 'update';

  const auth = await requireServerAuth(req, {
    resource: 'contract',
    action,
    entityType: 'erp_contracts',
    entityId: body.id || 'unknown',
  });
  if (!auth.ok) return auth.response;

  if (!body.id) return NextResponse.json({ ok: false, error: 'Sözleşme ID zorunludur.' }, { status: 400 });

  const { data: existing, error: fetchErr } = await auth.adminClient
    .from('erp_contracts')
    .select('*')
    .eq('id', body.id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ ok: false, error: 'Sözleşme bulunamadı.' }, { status: 404 });
  }

  // Eşzamanlı düzenleme kontrolü (409 Conflict)
  if (body.expected_row_version !== undefined) {
    const verCheck = checkOptimisticVersion(body.expected_row_version, Number(existing.row_version || 1));
    if (!verCheck.ok) {
      return NextResponse.json({ ok: false, error: verCheck.error }, { status: 409 });
    }
  }

  // Durum geçişi isteği
  if (body.to_status) {
    const tr = transitionContractStatus({
      currentStatus: existing.status as ContractStatus,
      toStatus: body.to_status,
      actorRole: auth.role,
      reason: body.reason,
    });
    if (!tr.ok) return NextResponse.json({ ok: false, error: tr.error }, { status: 400 });

    const nextVer = Number(existing.row_version || 1) + 1;
    const { data, error } = await auth.adminClient
      .from('erp_contracts')
      .update({ status: tr.nextStatus, row_version: nextVer, updated_at: new Date().toISOString() })
      .eq('id', body.id)
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

    await recordAuditLog(auth.adminClient, {
      company_id: auth.companyId,
      project_id: existing.project_id,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'erp_contracts',
      entity_id: body.id,
      action: `contract:status:${tr.nextStatus}`,
      outcome: 'allowed',
      before_data: { status: existing.status },
      after_data: { status: tr.nextStatus },
      reason: body.reason || '',
    });
    return NextResponse.json({ ok: true, item: data });
  }

  // Yürürlükteki sözleşme doğrudan düzenlenemez
  if (!isContractDirectlyEditable(existing.status as ContractStatus)) {
    return NextResponse.json(
      {
        ok: false,
        error: `Sözleşme "${existing.status}" durumunda olduğu için doğrudan düzenlenemez. Değişiklik için Ek Protokol oluşturun.`,
      },
      { status: 400 }
    );
  }

  const nextVer = Number(existing.row_version || 1) + 1;
  const { data, error } = await auth.adminClient
    .from('erp_contracts')
    .update({
      name: body.name?.trim() ?? existing.name,
      initial_amount: body.initial_amount ?? existing.initial_amount,
      current_amount: body.initial_amount ?? existing.current_amount,
      duration_days: body.duration_days ?? existing.duration_days,
      row_version: nextVer,
      updated_at: new Date().toISOString(),
    })
    .eq('id', body.id)
    .select()
    .single();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, item: data });
}
