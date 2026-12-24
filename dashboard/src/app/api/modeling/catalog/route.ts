import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  DEFAULT_WORK_CATALOG_ITEMS,
  DEFAULT_WORK_CATEGORIES,
  DEFAULT_WORK_UNITS,
  type TrackingMethod,
  type WeightMethod,
} from '@/lib/workBreakdownEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'view',
    targetProjectId: projectId,
    entityType: 'work_packages',
  });
  if (!auth.ok) return auth.response;

  const [{ data: customCats }, { data: customItems }, pkgRes] = await Promise.all([
    auth.companyId
      ? auth.adminClient.from('work_categories').select('*').eq('company_id', auth.companyId)
      : Promise.resolve({ data: [] }),
    auth.companyId
      ? auth.adminClient.from('work_catalog_items').select('*').eq('company_id', auth.companyId)
      : Promise.resolve({ data: [] }),
    projectId
      ? auth.adminClient
          .from('work_packages')
          .select('*')
          .eq('project_id', projectId)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  return NextResponse.json({
    ok: true,
    categories: [...DEFAULT_WORK_CATEGORIES, ...(customCats ?? [])],
    units: DEFAULT_WORK_UNITS,
    catalogItems: [...DEFAULT_WORK_CATALOG_ITEMS, ...(customItems ?? [])],
    workPackages: pkgRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    kind?: 'category' | 'catalog_item' | 'work_package';
    project_id?: string;
    work_item_id?: string | null;
    category_code?: string;
    code?: string;
    name?: string;
    unit?: string;
    tracking_method?: TrackingMethod;
    weight_method?: WeightMethod;
    manual_weight?: number;
    budget_amount?: number;
    approval_required?: boolean;
    photo_required?: boolean;
    planned_start?: string | null;
    planned_end?: string | null;
  };

  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: body.kind || 'work_packages',
  });
  if (!auth.ok) return auth.response;

  if (!body.code?.trim() || !body.name?.trim()) {
    return NextResponse.json({ ok: false, error: 'Kod ve ad zorunludur.' }, { status: 400 });
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  if (!companyId) {
    return NextResponse.json({ ok: false, error: 'Aktif firma kaydı bulunamadı.' }, { status: 400 });
  }

  if (body.kind === 'category') {
    const { data, error } = await auth.adminClient
      .from('work_categories')
      .insert({
        company_id: companyId,
        code: body.code.trim().toLowerCase(),
        name: body.name.trim(),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, item: data }, { status: 201 });
  }

  if (body.kind === 'catalog_item') {
    const { data, error } = await auth.adminClient
      .from('work_catalog_items')
      .insert({
        company_id: companyId,
        category_code: body.category_code || 'betonarme',
        code: body.code.trim().toUpperCase(),
        name: body.name.trim(),
        unit: body.unit || 'm²',
        default_tracking_method: body.tracking_method || 'quantity',
        photo_required: Boolean(body.photo_required),
        inspection_required: body.approval_required ?? true,
        default_weight: Number(body.manual_weight ?? 1),
      })
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, item: data }, { status: 201 });
  }

  if (!body.project_id) {
    return NextResponse.json({ ok: false, error: 'İş paketi için project_id zorunludur.' }, { status: 400 });
  }

  const { data, error } = await auth.adminClient
    .from('work_packages')
    .insert({
      company_id: companyId,
      project_id: body.project_id,
      work_item_id: body.work_item_id || null,
      category_code: body.category_code || 'betonarme',
      code: body.code.trim().toUpperCase(),
      name: body.name.trim(),
      unit: body.unit || 'm²',
      tracking_method: body.tracking_method || 'quantity',
      approval_required: body.approval_required ?? true,
      photo_required: Boolean(body.photo_required),
      weight_method: body.weight_method || 'quantity',
      manual_weight: Number(body.manual_weight ?? 1),
      budget_amount: Number(body.budget_amount ?? 0),
      planned_start: body.planned_start || null,
      planned_end: body.planned_end || null,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: body.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'work_packages',
    entity_id: data.id,
    action: 'modeling:create_work_package',
    outcome: 'allowed',
    after_data: { code: data.code, name: data.name, tracking_method: data.tracking_method },
  });

  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}
