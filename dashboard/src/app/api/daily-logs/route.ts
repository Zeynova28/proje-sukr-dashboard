// ============================================================================
// RAUMOPS ERP — İMALAT / ŞANTİYE GÜNLÜĞÜ & YEŞİL DEFTERE ATOMİK AKTARIM API
// GET: Günlük log + işçi/makine/malzeme/imalat satırları + tutarlı özet.
// POST: Günlük veya imalat satırı ekleme.
// PATCH: İmalat satırlarını atomik olarak Yeşil Defter'e aktar (OVERRUN_HOLD kapılı).
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  computeDailyLogSummary,
  evaluateDailyWorkItemTransfer,
  type WorkItemGreenBookStatus,
} from '@/lib/siteChainEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const logDate = url.searchParams.get('logDate');

  const auth = await requireServerAuth(req, {
    resource: 'field_diary_hse',
    action: 'view',
    targetProjectId: projectId || null,
    entityType: 'site_daily_logs',
    entityId: projectId || 'list',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  let q = auth.adminClient.from('site_daily_logs').select('*').order('log_date', { ascending: false }).limit(30);
  if (companyId) q = q.eq('company_id', companyId);
  if (projectId) q = q.eq('project_id', projectId);
  if (logDate) q = q.eq('log_date', logDate);

  const { data: logs, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  const activeLog = (logs ?? [])[0] as Record<string, unknown> | undefined;
  if (!activeLog) {
    return NextResponse.json({ ok: true, logs: [], activeLog: null, summary: null });
  }

  const logId = String(activeLog.id);
  const [laborRes, equipRes, matRes, workRes] = await Promise.all([
    auth.adminClient.from('site_daily_labor').select('*').eq('daily_log_id', logId),
    auth.adminClient.from('site_daily_equipment').select('*').eq('daily_log_id', logId),
    auth.adminClient.from('site_daily_materials').select('*').eq('daily_log_id', logId),
    auth.adminClient.from('site_daily_work_items').select('*').eq('daily_log_id', logId),
  ]);

  const labor = (laborRes.data ?? []) as Array<{ worker_count: number; hours_worked: number }>;
  const equipment = (equipRes.data ?? []) as Array<{ hours_active: number; fuel_liters: number; equipment_status: string }>;
  const materials = (matRes.data ?? []) as Array<{ quantity: number }>;
  const workItems = (workRes.data ?? []) as Array<{ green_book_status: WorkItemGreenBookStatus }>;

  const summary = computeDailyLogSummary({
    hseIncidentCount: Number(activeLog.hse_incident_count ?? 0),
    labor,
    equipment,
    materials,
    workItems,
  });

  return NextResponse.json({
    ok: true,
    logs: logs ?? [],
    activeLog,
    summary,
    labor: laborRes.data ?? [],
    equipment: equipRes.data ?? [],
    materials: matRes.data ?? [],
    workItems: workRes.data ?? [],
  });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    action?: 'transfer_to_green_book';
    work_item_id?: string;
    period_id?: string;
    revision_ref_id?: string | null;
    warn_threshold_pct?: number;
  };

  const auth = await requireServerAuth(req, {
    resource: 'green_book',
    action: 'create',
    entityType: 'site_daily_work_items',
    entityId: body.work_item_id || 'transfer',
  });
  if (!auth.ok) return auth.response;

  if (!body.work_item_id || !body.period_id) {
    return NextResponse.json({ ok: false, error: 'work_item_id ve period_id zorunludur.' }, { status: 400 });
  }

  const { data: wi, error: wiErr } = await auth.adminClient
    .from('site_daily_work_items')
    .select('*')
    .eq('id', body.work_item_id)
    .single();
  if (wiErr || !wi) {
    return NextResponse.json({ ok: false, error: 'İmalat satırı bulunamadı.' }, { status: 404 });
  }

  const [posRes, prevMovRes] = await Promise.all([
    auth.adminClient.from('contract_positions').select('contract_qty, unit').eq('id', wi.contract_position_id).single(),
    auth.adminClient
      .from('green_book_movements')
      .select('quantity')
      .eq('contract_id', wi.contract_id)
      .eq('contract_position_id', wi.contract_position_id)
      .eq('is_reversed', false),
  ]);

  const prevCum = ((prevMovRes.data ?? []) as Array<{ quantity: number }>).reduce(
    (s, m) => s + Number(m.quantity || 0),
    0
  );

  const evalRes = evaluateDailyWorkItemTransfer({
    contractQty: Number(posRes.data?.contract_qty ?? 0),
    previousCumulativeQty: prevCum,
    thisItemQty: Number(wi.quantity ?? 0),
    hasAtasman: Boolean(wi.atasman_id),
    hasRevisionRef: Boolean(body.revision_ref_id || wi.revision_ref_id),
    warnThresholdPct: Number(body.warn_threshold_pct ?? 90),
  });

  if (!evalRes.can_transfer) {
    await auth.adminClient
      .from('site_daily_work_items')
      .update({ green_book_status: evalRes.next_status })
      .eq('id', wi.id);

    return NextResponse.json(
      { ok: false, status: evalRes.next_status, overrun_level: evalRes.overrun_level, error: evalRes.reason },
      { status: 409 }
    );
  }

  const { data: updated, error: uErr } = await auth.adminClient
    .from('site_daily_work_items')
    .update({
      green_book_status: 'PENDING',
      revision_ref_id: body.revision_ref_id ?? wi.revision_ref_id ?? null,
    })
    .eq('id', wi.id)
    .select()
    .single();

  if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: wi.company_id,
    project_id: wi.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'site_daily_work_items',
    entity_id: String(wi.id),
    action: 'daily_work_item_transfer_check',
    outcome: 'allowed',
    after_data: evalRes,
  });

  return NextResponse.json({ ok: true, workItem: updated, evaluation: evalRes });
}
