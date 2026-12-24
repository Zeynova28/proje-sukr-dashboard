import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { transitionApproval, type ApprovalRecord, type ApprovalStatus } from '@/lib/approvalEngine';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: 'view',
    entityType: 'approval_requests',
  });
  if (!auth.ok) return auth.response;

  let query = auth.adminClient
    .from('approval_requests')
    .select('*, approval_events(*)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (auth.companyId) query = query.eq('company_id', auth.companyId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    request_id?: string;
    to_status?: ApprovalStatus;
    reason?: string;
  };
  const targetAction =
    body.to_status === 'onayli' ||
    body.to_status === 'teknik_onayli' ||
    body.to_status === 'tahakkuk_edildi'
      ? 'approve'
      : body.to_status === 'iptal'
      ? 'cancel'
      : 'update';

  const auth = await requireServerAuth(req, {
    resource: 'hakedis',
    action: targetAction,
    entityType: 'approval_requests',
    entityId: body.request_id || 'unknown',
  });
  if (!auth.ok) return auth.response;

  if (!body.request_id || !body.to_status) {
    return NextResponse.json({ ok: false, error: 'request_id ve to_status zorunludur.' }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await auth.adminClient
    .from('approval_requests')
    .select('*')
    .eq('id', body.request_id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ ok: false, error: 'Onay kaydı bulunamadı.' }, { status: 404 });
  }

  const { data: comp } = await auth.adminClient
    .from('companies')
    .select('allow_self_approval')
    .eq('id', existing.company_id)
    .maybeSingle();

  const record: ApprovalRecord = {
    id: existing.id,
    companyId: existing.company_id,
    projectId: existing.project_id,
    workflowType: (existing.workflow_type || 'standard') as ApprovalRecord['workflowType'],
    entityType: existing.entity_type,
    entityId: existing.entity_id,
    title: existing.title,
    status: existing.status as ApprovalStatus,
    createdBy: existing.created_by,
    assignedTo: existing.assigned_to,
    assignedRole: existing.assigned_role,
    nextAction: existing.next_action || '',
    decisionReason: existing.decision_reason || '',
    technicalApprovedBy: existing.technical_approved_by,
    technicalApprovedAt: existing.technical_approved_at,
    accruedBy: existing.accrued_by,
    accruedAt: existing.accrued_at,
    events: [],
  };

  const result = transitionApproval({
    record,
    toStatus: body.to_status,
    actorId: auth.userId,
    actorName: auth.email,
    actorRole: auth.role,
    reason: body.reason,
    allowSelfApproval: Boolean(comp?.allow_self_approval),
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  await auth.adminClient
    .from('approval_requests')
    .update({
      status: result.updated.status,
      assigned_role: result.updated.assignedRole || existing.assigned_role,
      next_action: result.updated.nextAction,
      decision_reason: result.updated.decisionReason || '',
      technical_approved_by: result.updated.technicalApprovedBy ?? existing.technical_approved_by,
      technical_approved_at: result.updated.technicalApprovedAt ?? existing.technical_approved_at,
      accrued_by: result.updated.accruedBy ?? existing.accrued_by,
      accrued_at: result.updated.accruedAt ?? existing.accrued_at,
      decided_by: auth.userId,
      decided_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id);

  await auth.adminClient.from('approval_events').insert({
    request_id: existing.id,
    company_id: existing.company_id,
    from_status: existing.status,
    to_status: result.updated.status,
    actor_id: auth.userId,
    actor_name: auth.email,
    reason: body.reason || '',
  });

  await auth.adminClient.from('notifications').insert({
    company_id: existing.company_id,
    project_id: existing.project_id,
    user_id: result.notification.targetUserId,
    title: result.notification.title,
    body: result.notification.body,
    entity_type: existing.entity_type,
    entity_id: existing.entity_id,
    severity: result.notification.severity,
  });

  await recordAuditLog(auth.adminClient, {
    company_id: existing.company_id,
    project_id: existing.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: existing.entity_type,
    entity_id: existing.entity_id,
    action: `approval:${result.updated.status}`,
    outcome: 'allowed',
    before_data: { status: existing.status },
    after_data: { status: result.updated.status },
    reason: body.reason || '',
  });

  return NextResponse.json({ ok: true, item: result.updated });
}
