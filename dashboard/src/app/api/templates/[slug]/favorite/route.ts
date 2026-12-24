import { NextResponse } from 'next/server';
import { requireServerAuth } from '@/lib/serverGuard';

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'template_favorites',
    entityId: slug,
  });
  if (!auth.ok) return auth.response;

  const { data: tpl } = await auth.adminClient
    .from('project_templates')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (!tpl) return NextResponse.json({ ok: false, error: 'Şablon bulunamadı.' }, { status: 404 });

  const { data: existing } = await auth.adminClient
    .from('template_favorites')
    .select('id')
    .eq('user_id', auth.userId)
    .eq('template_id', tpl.id)
    .maybeSingle();

  if (existing) {
    await auth.adminClient.from('template_favorites').delete().eq('id', existing.id);
    return NextResponse.json({ ok: true, isFavorite: false });
  }

  await auth.adminClient.from('template_favorites').insert({
    company_id: auth.companyId,
    user_id: auth.userId,
    template_id: tpl.id,
  });
  return NextResponse.json({ ok: true, isFavorite: true });
}
