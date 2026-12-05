import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

    const profileRow: Record<string, unknown> = {
      id: created.user.id,
      email,
      full_name: combinedName || null,
      role: body.role || 'isci',
      plan: body.plan || 'free',
      plan_status: body.plan_status || (body.plan === 'free' ? 'inactive' : 'active'),
    };

    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .upsert(profileRow)
      .select()
      .single();

    if (profErr) {
      return NextResponse.json({ ok: false, error: profErr.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, profile });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Şifre güncelleme sunucu yetkisi gerektirir.',
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      id?: string;
      password?: string;
    };

    if (!body.id || !body.password || body.password.trim().length < 6) {
      return NextResponse.json(
        { ok: false, error: 'Kullanıcı ID ve en az 6 karakterli yeni şifre zorunludur.' },
        { status: 400 }
      );
    }

    const { error } = await admin.auth.admin.updateUserById(body.id, {
      password: body.password.trim(),
    });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
