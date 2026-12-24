import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { ALL_ACTIONS, ALL_RESOURCES, ALL_ROLES, DEFAULT_RBAC_MATRIX, type RoleOverride } from '@/lib/rbac';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'user_role_param',
    action: 'view',
    entityType: 'role_permissions',
  });
  if (!auth.ok) return auth.response;

  const { data: overrides } = auth.companyId
    ? await auth.adminClient
        .from('role_permission_overrides')
        .select('*')
        .eq('company_id', auth.companyId)
    : { data: [] };

  return NextResponse.json({
    ok: true,
    roles: ALL_ROLES,
    resources: ALL_RESOURCES,
    actions: ALL_ACTIONS,
    defaults: DEFAULT_RBAC_MATRIX,
    overrides: overrides ?? [],
  });
}

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'user_role_param',
    action: 'update',
    entityType: 'role_permissions',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as { overrides?: RoleOverride[]; reason?: string };
  if (!Array.isArray(body.overrides) || body.overrides.length === 0) {
    return NextResponse.json({ ok: false, error: 'En az bir yetki değişikliği gönderilmelidir.' }, { status: 400 });
  }

  if (auth.companyId) {
    const rows = body.overrides.map((o) => ({
      company_id: auth.companyId,
      role_key: o.role_key,
      resource_key: o.resource_key,
      action_key: o.action_key,
      allowed: Boolean(o.allowed),
      own_only: Boolean(o.own_only),
      updated_by: auth.userId,
    }));
    const { error } = await auth.adminClient
      .from('role_permission_overrides')
      .upsert(rows, { onConflict: 'company_id,role_key,resource_key,action_key' });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
  }

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'role_permission_overrides',
    entity_id: auth.companyId || 'global',
    action: 'user_role_param:update',
    outcome: 'allowed',
    after_data: { count: body.overrides.length, overrides: body.overrides },
    reason: body.reason || 'Yetki matrisi güncellemesi',
  });

  return NextResponse.json({ ok: true, updated: body.overrides.length });
}
