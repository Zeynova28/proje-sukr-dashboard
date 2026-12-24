// ============================================================================
// RAUMOPS ERP — MERKEZİ SUNUCU YETKİ & DENETİM KORUMASI (ADIM 4)
// Her API isteğinde JWT doğrular, oturum sürümü + aktiflik + RBAC matrisini
// denetler ve reddedilen erişimleri de audit_logs'a yazar.
// ============================================================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  checkAccess,
  redactSensitiveFields,
  resolveUnifiedRole,
  type RbacAction,
  type RbacResource,
  type UnifiedRole,
} from './rbac';

export interface GuardOptions {
  resource: RbacResource;
  action: RbacAction;
  targetCompanyId?: string | null;
  targetProjectId?: string | null;
  targetPartyId?: string | null;
  entityType?: string;
  entityId?: string;
}

export interface GuardSuccess {
  ok: true;
  userId: string;
  email: string;
  role: UnifiedRole;
  companyId: string | null;
  partyId: string | null;
  ownOnly: boolean;
  adminClient: SupabaseClient;
}

export interface GuardFailure {
  ok: false;
  response: Response;
}

export function getServiceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveSafeCompanyId(
  admin: SupabaseClient,
  companyId: string | null | undefined
): Promise<string | null> {
  if (companyId && UUID_RE.test(companyId)) return companyId;
  const { data: first } = await admin.from('companies').select('id').order('created_at', { ascending: true }).limit(1).maybeSingle();
  if (first?.id) return String(first.id);
  const { data: created } = await admin
    .from('companies')
    .insert({ code: 'RAUMOPS', name: 'RaumOps Ana Firma' })
    .select('id')
    .maybeSingle();
  return created?.id ? String(created.id) : null;
}

export async function recordAuditLog(
  client: SupabaseClient,
  entry: {
    company_id?: string | null;
    project_id?: string | null;
    actor_id?: string | null;
    actor_email?: string;
    actor_role?: string;
    entity_type: string;
    entity_id: string;
    action: string;
    outcome: 'allowed' | 'denied';
    before_data?: unknown;
    after_data?: unknown;
    reason?: string;
  }
): Promise<void> {
  try {
    await client.from('audit_logs').insert({
      company_id: entry.company_id ?? null,
      project_id: entry.project_id ?? null,
      actor_id: entry.actor_id ?? null,
      actor_email: entry.actor_email ?? '',
      actor_role: entry.actor_role ?? '',
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      action: entry.action,
      outcome: entry.outcome,
      before_data: entry.before_data ? redactSensitiveFields(entry.before_data) : null,
      after_data: entry.after_data ? redactSensitiveFields(entry.after_data) : null,
      reason: entry.reason ?? '',
    });
  } catch {
    // 024 henüz canlıya uygulanmadıysa isteği kırmadan sessiz düş
  }
}

export async function requireServerAuth(
  req: Request,
  opts: GuardOptions
): Promise<GuardSuccess | GuardFailure> {
  const admin = getServiceSupabase();
  if (!admin) {
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: 'Sunucu yapılandırması eksik (SUPABASE_SERVICE_ROLE_KEY).' },
        { status: 500 }
      ),
    };
  }

  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    await recordAuditLog(admin, {
      entity_type: opts.entityType || opts.resource,
      entity_id: opts.entityId || 'anonymous',
      action: `${opts.resource}:${opts.action}`,
      outcome: 'denied',
      reason: 'Oturum jetonu (Bearer token) eksik.',
    });
    return {
      ok: false,
      response: Response.json({ ok: false, error: 'Oturum doğrulaması gerekli.' }, { status: 401 }),
    };
  }

  const { data: userData, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !userData?.user) {
    await recordAuditLog(admin, {
      entity_type: opts.entityType || opts.resource,
      entity_id: opts.entityId || 'invalid-token',
      action: `${opts.resource}:${opts.action}`,
      outcome: 'denied',
      reason: 'Geçersiz veya süresi dolmuş oturum.',
    });
    return {
      ok: false,
      response: Response.json({ ok: false, error: 'Geçersiz oturum.' }, { status: 401 }),
    };
  }

  const user = userData.user;
  const { data: profile } = await admin
    .from('profiles')
    .select('id, email, role, customer_role, unified_role, is_active, session_version, default_company_id, party_id, assigned_project_ids')
    .eq('id', user.id)
    .maybeSingle();

  const isActive = profile?.is_active !== false;
  const role = resolveUnifiedRole(profile);
  const companyId = (profile?.default_company_id as string | null) ?? null;
  const partyId = (profile?.party_id as string | null) ?? null;

  // Yetki kaldırılmış / oturum sürümü uyuşmazlığı kontrolü
  const tokenSessionVer = req.headers.get('x-session-version');
  if (tokenSessionVer && profile?.session_version && Number(tokenSessionVer) !== Number(profile.session_version)) {
    await recordAuditLog(admin, {
      company_id: companyId,
      actor_id: user.id,
      actor_email: user.email || '',
      actor_role: role,
      entity_type: opts.entityType || opts.resource,
      entity_id: opts.entityId || user.id,
      action: `${opts.resource}:${opts.action}`,
      outcome: 'denied',
      reason: 'Yetki değişikliği nedeniyle oturum sonlandırıldı.',
    });
    return {
      ok: false,
      response: Response.json(
        { ok: false, error: 'Yetkileriniz güncellendi. Lütfen tekrar giriş yapın.' },
        { status: 401 }
      ),
    };
  }

  const decision = checkAccess(
    {
      userId: user.id,
      role,
      isActive,
      companyId,
      partyId,
      assignedProjectIds: Array.isArray(profile?.assigned_project_ids)
        ? (profile.assigned_project_ids as string[])
        : [],
      targetCompanyId: opts.targetCompanyId,
      targetProjectId: opts.targetProjectId,
      targetPartyId: opts.targetPartyId,
    },
    opts.resource,
    opts.action
  );

  if (!decision.allowed) {
    await recordAuditLog(admin, {
      company_id: companyId,
      project_id: opts.targetProjectId ?? null,
      actor_id: user.id,
      actor_email: user.email || '',
      actor_role: role,
      entity_type: opts.entityType || opts.resource,
      entity_id: opts.entityId || 'restricted',
      action: `${opts.resource}:${opts.action}`,
      outcome: 'denied',
      reason: decision.reason || 'Yetkisiz erişim',
    });
    return {
      ok: false,
      response: Response.json({ ok: false, error: decision.reason || 'Yetkisiz erişim.' }, { status: 403 }),
    };
  }

  return {
    ok: true,
    userId: user.id,
    email: user.email || '',
    role,
    companyId,
    partyId,
    ownOnly: Boolean(decision.ownOnly),
    adminClient: admin,
  };
}
