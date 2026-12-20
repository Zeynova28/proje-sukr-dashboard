import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requirePozPermission } from '@/lib/pozPermissions';

function createAuthedClient(authHeader: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error('Supabase ortam değişkenleri eksik.');
  return createClient(url, anonKey, {
    global: authHeader ? { headers: { Authorization: authHeader } } : undefined,
  });
}

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('authorization');
    const supabase = createAuthedClient(authHeader);

    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      return NextResponse.json({ ok: false, error: 'Oturum gerekli.' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, customer_role, plan, plan_status, email')
      .eq('id', userRes.user.id)
      .single();

    const perm = requirePozPermission(profile, 'poz:approve_import');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: perm.status });
    }

    const body = await req.json();
    const jobId = String(body?.jobId ?? '').trim();
    const stagingIds = Array.isArray(body?.stagingIds) ? body.stagingIds : null;

    if (!jobId) {
      return NextResponse.json({ ok: false, error: 'jobId zorunludur.' }, { status: 400 });
    }

    const { data, error } = await supabase.rpc('publish_staging_updates', {
      p_job_id: jobId,
      p_staging_ids: stagingIds,
      p_publisher: userRes.user.email || 'system',
    });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 409 });
    }

    return NextResponse.json({ ok: true, state: 'yayimlandi', result: data });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
