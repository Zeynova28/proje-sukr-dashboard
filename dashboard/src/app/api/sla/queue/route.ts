// ============================================================================
// RAUMOPS ERP — SLA & KONTROL KULESİ KUYRUK API (/api/sla/queue)
// Beklenen Onaylar & SLA kuyruğu (ZAMANINDA | RISKTE | SLA_ASILDI) + eskalasyon.
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import { evaluateSlaStatus, type SlaRuleConfig } from '@/lib/slaControlEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');

  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: 'view',
    targetProjectId: projectId || null,
    entityType: 'sla_queue',
    entityId: projectId || 'all',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  if (!companyId) {
    return NextResponse.json({ ok: true, items: [], counts: { total: 0, on_time: 0, at_risk: 0, breached: 0 } });
  }

  let repQ = auth.adminClient
    .from('hakedis_reports')
    .select('id, project_id, contract_id, period_no, ledger_direction, status, net_payable, updated_at, created_at')
    .eq('company_id', companyId)
    .in('status', ['kontrolde', 'iade'])
    .order('updated_at', { ascending: true });
  if (projectId) repQ = repQ.eq('project_id', projectId);
  if (auth.role === 'taseron') repQ = repQ.eq('ledger_direction', 'taseron');

  const [repsRes, rulesRes, holidaysRes, logsRes] = await Promise.all([
    repQ,
    auth.adminClient
      .from('sla_rules')
      .select('*')
      .eq('company_id', companyId)
      .eq('entity_type', 'hakedis_reports')
      .eq('is_active', true),
    auth.adminClient.from('sla_holidays').select('holiday_date').eq('company_id', companyId),
    auth.adminClient
      .from('approval_logs')
      .select('entity_id, entered_at')
      .eq('company_id', companyId)
      .eq('entity_type', 'hakedis_reports')
      .order('entered_at', { ascending: false })
      .limit(500),
  ]);

  const ruleByStage = new Map<string, SlaRuleConfig>();
  for (const r of (rulesRes.data ?? []) as Record<string, unknown>[]) {
    ruleByStage.set(String(r.stage_status), {
      id: String(r.id),
      entity_type: 'hakedis_reports',
      stage_status: String(r.stage_status),
      warning_hours: Number(r.warning_hours),
      breach_hours: Number(r.breach_hours),
      business_days_only: Boolean(r.business_days_only),
      escalation_role: String(r.escalation_role || 'patron'),
    });
  }

  const holidaySet = new Set<string>(
    ((holidaysRes.data ?? []) as Record<string, unknown>[]).map((h) => String(h.holiday_date))
  );

  const latestEnterByEntity = new Map<string, string>();
  for (const l of (logsRes.data ?? []) as Record<string, unknown>[]) {
    const eid = String(l.entity_id);
    if (!latestEnterByEntity.has(eid)) latestEnterByEntity.set(eid, String(l.entered_at));
  }

  const now = new Date();
  const items = ((repsRes.data ?? []) as Record<string, unknown>[]).map((rep) => {
    const id = String(rep.id);
    const status = String(rep.status);
    const enteredIso = latestEnterByEntity.get(id) || String(rep.updated_at || rep.created_at);
    const rule = ruleByStage.get(status) ?? null;
    const evalRes = evaluateSlaStatus({
      rule,
      enteredAt: new Date(enteredIso),
      now,
      holidays: holidaySet,
    });
    return {
      hakedis_id: id,
      project_id: String(rep.project_id),
      contract_id: String(rep.contract_id),
      period_no: Number(rep.period_no),
      ledger_direction: String(rep.ledger_direction),
      status,
      net_payable: Number(rep.net_payable ?? 0),
      entered_at: enteredIso,
      ...evalRes,
    };
  });

  const counts = {
    total: items.length,
    on_time: items.filter((i) => i.sla_state === 'ZAMANINDA').length,
    at_risk: items.filter((i) => i.sla_state === 'RISKTE').length,
    breached: items.filter((i) => i.sla_state === 'SLA_ASILDI').length,
  };

  return NextResponse.json({ ok: true, items, counts });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    hakedis_id?: string;
    escalate_to_role?: string;
    reason?: string;
  };

  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: 'approve',
    entityType: 'approval_logs',
    entityId: body.hakedis_id || 'escalate',
  });
  if (!auth.ok) return auth.response;

  if (!body.hakedis_id || !body.reason || body.reason.trim().length < 5) {
    return NextResponse.json(
      { ok: false, error: 'hakedis_id ve en az 5 karakter eskalasyon gerekçesi zorunludur.' },
      { status: 400 }
    );
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  const { data: rep, error: rErr } = await auth.adminClient
    .from('hakedis_reports')
    .select('id, project_id, status')
    .eq('id', body.hakedis_id)
    .single();
  if (rErr || !rep) {
    return NextResponse.json({ ok: false, error: 'Hakediş bulunamadı.' }, { status: 404 });
  }

  const targetRole = body.escalate_to_role || 'patron';
  const { data: logRow, error: lErr } = await auth.adminClient
    .from('approval_logs')
    .insert({
      company_id: companyId,
      project_id: rep.project_id,
      entity_type: 'hakedis_reports',
      entity_id: rep.id,
      from_status: rep.status,
      to_status: rep.status,
      action_type: 'ESCALATE',
      actor_id: auth.userId,
      actor_role: auth.role,
      entered_at: new Date().toISOString(),
      decided_at: new Date().toISOString(),
      sla_state_at_decision: 'SLA_ASILDI',
      escalated_to_role: targetRole,
      reason: body.reason.trim(),
    })
    .select()
    .single();

  if (lErr) return NextResponse.json({ ok: false, error: lErr.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: companyId,
    project_id: String(rep.project_id),
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'hakedis_reports',
    entity_id: String(rep.id),
    action: 'sla_escalate',
    outcome: 'allowed',
    after_data: { escalated_to_role: targetRole },
    reason: body.reason.trim(),
  });

  return NextResponse.json({ ok: true, approval_log: logRow }, { status: 201 });
}
