import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import {
  filterAndSortTemplates,
  SYSTEM_PROJECT_TEMPLATES,
  type RichProjectTemplate,
} from '@/lib/projectTemplatesEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const search = url.searchParams.get('search') || '';
  const category = url.searchParams.get('category') || 'all';
  const scope = (url.searchParams.get('scope') || 'all') as 'all' | 'featured' | 'system' | 'company' | 'favorites';
  const sortBy = (url.searchParams.get('sortBy') || 'featured') as 'featured' | 'popular' | 'recent';

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'project_templates',
  });
  if (!auth.ok) return auth.response;

  const [{ data: dbTemplates }, { data: favs }] = await Promise.all([
    auth.adminClient
      .from('project_templates')
      .select('*')
      .or(`company_id.is.null,company_id.eq.${auth.companyId || '00000000-0000-0000-0000-000000000000'}`)
      .neq('status', 'archived')
      .order('sort_order', { ascending: true }),
    auth.adminClient.from('template_favorites').select('template_id').eq('user_id', auth.userId),
  ]);

  const favIds = new Set((favs ?? []).map((f: { template_id: string }) => f.template_id));
  const dbBySlug = new Map<string, Record<string, unknown>>();
  for (const row of dbTemplates ?? []) {
    if (row.slug) dbBySlug.set(String(row.slug), row as Record<string, unknown>);
  }

  // Sistem şablonlarını gerçek DB kayıtlarıyla (id, usage_count, cover_image, favorite) birleştir
  const mergedSystem: RichProjectTemplate[] = SYSTEM_PROJECT_TEMPLATES.map((sys) => {
    const dbRow = dbBySlug.get(sys.slug);
    const id = dbRow ? String(dbRow.id) : sys.id;
    return {
      ...sys,
      id,
      coverImage: (dbRow?.cover_image as string) || sys.coverImage,
      usageCount: typeof dbRow?.usage_count === 'number' ? dbRow.usage_count : sys.usageCount,
      templateVersion: typeof dbRow?.template_version === 'number' ? dbRow.template_version : sys.templateVersion,
      isFeatured: typeof dbRow?.is_featured === 'boolean' ? dbRow.is_featured : sys.isFeatured,
      isFavorite: favIds.has(id),
    };
  });

  // Şirketin kendi özel şablonları
  const customCompany: RichProjectTemplate[] = (dbTemplates ?? [])
    .filter((r: Record<string, unknown>) => !r.is_system && r.company_id === auth.companyId)
    .map((r: Record<string, unknown>) => ({
      id: String(r.id),
      slug: String(r.slug || r.code),
      code: String(r.code),
      name: String(r.name),
      categorySlug: String(r.sector || 'ozel-proje'),
      categoryName: 'Şirket Özel Şablonu',
      description: String(r.description || ''),
      coverImage: String(r.cover_image || '/images/templates/ozel-proje.png'),
      coverAlt: String(r.name),
      galleryImages: Array.isArray(r.gallery_images) ? (r.gallery_images as string[]) : [],
      subTemplates: Array.isArray(r.sub_templates) ? (r.sub_templates as string[]) : [],
      hierarchyLevels: ['Özel Yapı'],
      structureSummary: 'Şirket Özel Yapı Şablonu',
      structureTree: Array.isArray(r.default_tree_json) ? (r.default_tree_json as RichProjectTemplate['structureTree']) : [],
      roomTypes: [],
      workCategories: [],
      workItems: [],
      defaultBlocks: [],
      templateVersion: Number(r.template_version || 1),
      isSystem: false,
      isFeatured: Boolean(r.is_featured),
      status: (r.status as 'draft' | 'published' | 'archived') || 'published',
      usageCount: Number(r.usage_count || 0),
      companyId: String(r.company_id),
      isFavorite: favIds.has(String(r.id)),
    }));

  const filtered = filterAndSortTemplates([...mergedSystem, ...customCompany], {
    search,
    categorySlug: category,
    scope,
    sortBy,
  });

  return NextResponse.json({ ok: true, templates: filtered, total: filtered.length });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    name?: string;
    slug?: string;
    description?: string;
    category_slug?: string;
    cover_image?: string;
    gallery_images?: string[];
    is_system?: boolean;
    status?: 'draft' | 'published';
    default_tree_json?: unknown[];
    room_types?: Array<{ code: string; name: string; area_m2?: number }>;
    work_categories?: Array<{ code: string; name: string }>;
    work_items?: Array<{ code: string; name: string; categoryCode: string; unit: string; trackingMethod: string }>;
  };

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: 'project_templates',
  });
  if (!auth.ok) return auth.response;

  // Sistem şablonu yalnızca sistem_yoneticisi tarafından oluşturulabilir
  if (body.is_system && auth.role !== 'sistem_yoneticisi') {
    return NextResponse.json(
      { ok: false, error: 'Sistem şablonu yalnızca Sistem Yöneticisi tarafından oluşturulabilir.' },
      { status: 403 }
    );
  }

  if (!body.name?.trim()) {
    return NextResponse.json({ ok: false, error: 'Şablon adı zorunludur.' }, { status: 400 });
  }

  const slug = (body.slug || body.name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') + '-' + Date.now().toString(36).slice(-4);
  const code = slug.toUpperCase().replace(/-/g, '_');

  const { data, error } = await auth.adminClient
    .from('project_templates')
    .insert({
      company_id: body.is_system ? null : auth.companyId,
      code,
      slug,
      name: body.name.trim(),
      sector: body.category_slug || 'ozel-proje',
      description: (body.description || '').trim(),
      cover_image: body.cover_image || '/images/templates/ozel-proje.png',
      gallery_images: body.gallery_images ?? [],
      default_tree_json: body.default_tree_json ?? [],
      is_system: Boolean(body.is_system),
      status: body.status || 'published',
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  if (body.room_types?.length) {
    await auth.adminClient.from('template_room_types').insert(
      body.room_types.map((r) => ({ template_id: data.id, code: r.code.toUpperCase(), name: r.name, metadata: { area_m2: r.area_m2 ?? 0 } }))
    );
  }
  if (body.work_categories?.length) {
    await auth.adminClient.from('template_work_categories').insert(
      body.work_categories.map((c, idx) => ({ template_id: data.id, code: c.code, name: c.name, sort_order: idx + 1 }))
    );
  }
  if (body.work_items?.length) {
    await auth.adminClient.from('template_work_items').insert(
      body.work_items.map((w) => ({
        template_id: data.id,
        code: w.code.toUpperCase(),
        name: w.name,
        category_code: w.categoryCode || 'betonarme',
        unit: w.unit || 'm²',
        tracking_method: w.trackingMethod || 'quantity',
      }))
    );
  }

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'project_templates',
    entity_id: data.id,
    action: 'template:create',
    outcome: 'allowed',
    after_data: { slug, name: data.name, is_system: data.is_system },
  });

  return NextResponse.json({ ok: true, template: data }, { status: 201 });
}
