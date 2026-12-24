import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { SYSTEM_PROJECT_TEMPLATES } from '@/lib/projectTemplatesEngine';

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'project_templates',
    entityId: slug,
  });
  if (!auth.ok) return auth.response;

  const { data: dbRow } = await auth.adminClient
    .from('project_templates')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  const sys = SYSTEM_PROJECT_TEMPLATES.find((t) => t.slug === slug);
  if (!dbRow && !sys) {
    return NextResponse.json({ ok: false, error: 'Şablon bulunamadı.' }, { status: 404 });
  }
  if (dbRow && !dbRow.is_system && auth.companyId && dbRow.company_id !== auth.companyId) {
    return NextResponse.json({ ok: false, error: 'Bu şirket şablonuna erişim yetkiniz yok.' }, { status: 403 });
  }

  const templateId = dbRow?.id ?? sys?.id;
  const [{ data: dbRooms }, { data: dbCats }, { data: dbItems }, { data: dbMedia }] = dbRow
    ? await Promise.all([
        auth.adminClient.from('template_room_types').select('*').eq('template_id', dbRow.id),
        auth.adminClient.from('template_work_categories').select('*').eq('template_id', dbRow.id).order('sort_order'),
        auth.adminClient.from('template_work_items').select('*').eq('template_id', dbRow.id),
        auth.adminClient.from('template_media').select('*').eq('template_id', dbRow.id).order('sort_order'),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const merged = sys
    ? {
        ...sys,
        id: templateId,
        coverImage: (dbRow?.cover_image as string) || sys.coverImage,
        usageCount: typeof dbRow?.usage_count === 'number' ? dbRow.usage_count : sys.usageCount,
        templateVersion: typeof dbRow?.template_version === 'number' ? dbRow.template_version : sys.templateVersion,
        roomTypes: dbRooms?.length ? dbRooms : sys.roomTypes,
        workCategories: dbCats?.length ? dbCats : sys.workCategories,
        workItems: dbItems?.length ? dbItems : sys.workItems,
        media: dbMedia ?? [],
      }
    : {
        id: dbRow.id,
        slug: dbRow.slug,
        code: dbRow.code,
        name: dbRow.name,
        categorySlug: dbRow.sector,
        categoryName: 'Şirket Özel Şablonu',
        description: dbRow.description,
        coverImage: dbRow.cover_image || '/images/templates/ozel-proje.png',
        coverAlt: dbRow.name,
        galleryImages: dbRow.gallery_images ?? [],
        subTemplates: dbRow.sub_templates ?? [],
        hierarchyLevels: ['Özel Yapı'],
        structureSummary: 'Şirket Özel Yapı Şablonu',
        structureTree: dbRow.default_tree_json ?? [],
        roomTypes: dbRooms ?? [],
        workCategories: dbCats ?? [],
        workItems: dbItems ?? [],
        defaultBlocks: [],
        templateVersion: dbRow.template_version ?? 1,
        isSystem: false,
        isFeatured: Boolean(dbRow.is_featured),
        status: dbRow.status,
        usageCount: dbRow.usage_count ?? 0,
        media: dbMedia ?? [],
      };

  return NextResponse.json({ ok: true, template: merged });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    description?: string;
    cover_image?: string;
    status?: 'draft' | 'published' | 'archived';
  };
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'update',
    entityType: 'project_templates',
    entityId: slug,
  });
  if (!auth.ok) return auth.response;

  const { data: existing } = await auth.adminClient
    .from('project_templates')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (!existing) return NextResponse.json({ ok: false, error: 'Şablon bulunamadı.' }, { status: 404 });
  if (existing.is_system && auth.role !== 'sistem_yoneticisi') {
    return NextResponse.json({ ok: false, error: 'Sistem şablonları yalnızca Sistem Yöneticisi tarafından düzenlenebilir.' }, { status: 403 });
  }
  if (!existing.is_system && auth.companyId && existing.company_id !== auth.companyId) {
    return NextResponse.json({ ok: false, error: 'Farklı şirket şablonuna erişim engellendi.' }, { status: 403 });
  }

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    template_version: Number(existing.template_version || 1) + 1,
  };
  if (body.name !== undefined) patch.name = body.name.trim();
  if (body.description !== undefined) patch.description = body.description.trim();
  if (body.cover_image !== undefined) patch.cover_image = body.cover_image;
  if (body.status !== undefined) patch.status = body.status;

  const { data, error } = await auth.adminClient
    .from('project_templates')
    .update(patch)
    .eq('id', existing.id)
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'project_templates',
    entity_id: data.id,
    action: 'template:update',
    outcome: 'allowed',
    after_data: patch,
  });

  return NextResponse.json({ ok: true, template: data });
}
