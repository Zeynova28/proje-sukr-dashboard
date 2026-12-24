import { NextResponse } from 'next/server';
import { requireServerAuth } from '@/lib/serverGuard';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'notifications',
  });
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.adminClient
    .from('notifications')
    .select('*')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function PATCH(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'notifications',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as { id?: string; markAll?: boolean };
  if (body.markAll) {
    await auth.adminClient
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', auth.userId)
      .eq('is_read', false);
    return NextResponse.json({ ok: true });
  }
  if (!body.id) {
    return NextResponse.json({ ok: false, error: 'Bildirim ID zorunludur.' }, { status: 400 });
  }
  await auth.adminClient
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', body.id)
    .eq('user_id', auth.userId);
  return NextResponse.json({ ok: true });
}
