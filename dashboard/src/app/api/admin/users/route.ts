import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { assertNotLastAdmin, resolveUnifiedRole, type UnifiedRole } from '@/lib/rbac';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(req: Request) {
  try {
    const auth = await requireServerAuth(req, {
      resource: 'user_role_param',
      action: 'create',
      entityType: 'user',
    });
    if (!auth.ok) return auth.response;

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Yeni kullanıcı oluşturma ve şifre değiştirme için .env.local veya Vercel Environment Variables içine ekleyin.',
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      email?: string;
      password?: string;
      first_name?: string;
      last_name?: string;
      full_name?: string;
      company?: string;
      position?: string;
      role?: string;
      plan?: string;
      plan_status?: string;
      team_leader_id?: string | null;
      assigned_project_ids?: string[];
    };

    const email = body.email?.trim();
    const password = body.password?.trim();
    if (!email || !password || password.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'Geçerli e-posta ve en az 6 karakterli şifre zorunludur.' },
        { status: 400 }
      );
    }

    const firstName = body.first_name?.trim() || '';
    const lastName = body.last_name?.trim() || '';
    const combinedName = `${firstName} ${lastName}`.trim() || body.full_name?.trim() || '';

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        first_name: firstName,
        last_name: lastName,
        full_name: combinedName,
        company: body.company?.trim() || '',
        position: body.position?.trim() || '',
      },
    });
    if (createErr || !created.user) {
      return NextResponse.json(
        { ok: false, error: createErr?.message || 'Kullanıcı oluşturulamadı.' },
        { status: 400 }
      );
    }

    const rawRole = body.role;
    const isAdmin = rawRole === 'admin';
    const customerRole =
      !isAdmin && (rawRole === 'muteahhit' || rawRole === 'sef' || rawRole === 'isci')
        ? rawRole
        : isAdmin
        ? null
        : 'isci';

    const profileRow: Record<string, unknown> = {
      id: created.user.id,
      email,
      first_name: firstName || null,
      last_name: lastName || null,
      full_name: combinedName || null,
      company: body.company?.trim() || null,
      position: body.position?.trim() || null,
      role: isAdmin ? 'admin' : 'user',
      customer_role: customerRole,
      plan: body.plan || 'free',
      plan_status: body.plan_status || (body.plan === 'free' ? 'inactive' : 'active'),
      team_leader_id: isAdmin ? null : body.team_leader_id || null,
      assigned_project_ids: Array.isArray(body.assigned_project_ids) ? body.assigned_project_ids : [],
    };

    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .upsert(profileRow)
      .select()
      .single();

    if (profErr) {
      return NextResponse.json({ ok: false, error: profErr.message }, { status: 400 });
    }

    await recordAuditLog(admin, {
      company_id: auth.companyId,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'user',
      entity_id: created.user.id,
      action: 'user_role_param:create',
      outcome: 'allowed',
      after_data: { email, role: profileRow.role, customer_role: profileRow.customer_role },
    });

    return NextResponse.json({ ok: true, profile });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireServerAuth(req, {
      resource: 'user_role_param',
      action: 'update',
      entityType: 'user',
    });
    if (!auth.ok) return auth.response;

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Kullanıcı güncelleme sunucu yetkisi gerektirir.',
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      id?: string;
      password?: string;
      unified_role?: UnifiedRole;
      is_active?: boolean;
      assigned_project_ids?: string[];
      reason?: string;
    };

    if (!body.id) {
      return NextResponse.json({ ok: false, error: 'Kullanıcı ID zorunludur.' }, { status: 400 });
    }

    if (body.password !== undefined) {
      if (body.password.trim().length < 6) {
        return NextResponse.json(
          { ok: false, error: 'Yeni şifre en az 6 karakter olmalıdır.' },
          { status: 400 }
        );
      }
      const { error } = await admin.auth.admin.updateUserById(body.id, {
        password: body.password.trim(),
      });
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      }
    }

    // Rol veya pasifleştirme değişikliğinde son yönetici koruması + oturum sonlandırma
    if (body.unified_role !== undefined || body.is_active !== undefined || body.assigned_project_ids !== undefined) {
      const { data: allProfiles } = await admin
        .from('profiles')
        .select('id, role, customer_role, unified_role, is_active, session_version');

      const members = (allProfiles ?? []).map((p) => ({
        userId: String(p.id),
        role: resolveUnifiedRole(p),
        isActive: p.is_active !== false,
      }));

      const current = (allProfiles ?? []).find((p) => String(p.id) === body.id);
      const nextRole = body.unified_role ?? resolveUnifiedRole(current);
      const nextActive = body.is_active ?? (current?.is_active !== false);

      const guardCheck = assertNotLastAdmin(members, body.id, nextRole, nextActive);
      if (!guardCheck.ok) {
        return NextResponse.json({ ok: false, error: guardCheck.error }, { status: 400 });
      }

      const nextSessionVer = Number(current?.session_version || 1) + 1;
      const updatePayload: Record<string, unknown> = {
        unified_role: nextRole,
        is_active: nextActive,
        session_version: nextSessionVer,
      };
      if (body.assigned_project_ids !== undefined) {
        updatePayload.assigned_project_ids = body.assigned_project_ids;
      }

      const { error: updErr } = await admin.from('profiles').update(updatePayload).eq('id', body.id);
      if (updErr) {
        return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
      }

      // Yetki değişikliğinde/pasifleştirmede oturumu anında sonlandır
      if (!nextActive || body.unified_role !== undefined) {
        await admin.auth.admin.signOut(body.id).catch(() => {});
      }

      await recordAuditLog(admin, {
        company_id: auth.companyId,
        actor_id: auth.userId,
        actor_email: auth.email,
        actor_role: auth.role,
        entity_type: 'user',
        entity_id: body.id,
        action: 'user_role_param:update',
        outcome: 'allowed',
        before_data: { role: resolveUnifiedRole(current), is_active: current?.is_active !== false },
        after_data: { role: nextRole, is_active: nextActive },
        reason: body.reason || '',
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
