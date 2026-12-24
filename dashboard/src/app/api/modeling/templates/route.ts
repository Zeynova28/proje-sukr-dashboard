import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  createCustomNodeType,
  DEFAULT_PROJECT_TEMPLATES,
  DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE,
  DEFAULT_STRUCTURE_NODE_TYPES,
} from '@/lib/projectModelingEngine';
import {
  DEFAULT_WORK_CATALOG_ITEMS,
  DEFAULT_WORK_CATEGORIES,
  DEFAULT_WORK_UNITS,
} from '@/lib/workBreakdownEngine';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'project_templates',
  });
  if (!auth.ok) return auth.response;

  const { data: customTypes } = auth.companyId
    ? await auth.adminClient
        .from('structure_node_types')
        .select('*')
        .eq('company_id', auth.companyId)
        .order('sort_order', { ascending: true })
    : { data: [] };

  const { data: customTemplates } = auth.companyId
    ? await auth.adminClient
        .from('structure_templates')
        .select('*')
        .eq('company_id', auth.companyId)
        .order('created_at', { ascending: false })
    : { data: [] };

  return NextResponse.json({
    ok: true,
    projectTemplates: DEFAULT_PROJECT_TEMPLATES,
    nodeTypes: [...DEFAULT_STRUCTURE_NODE_TYPES, ...(customTypes ?? [])],
    defaultMahalTemplate: DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE,
    customStructureTemplates: customTemplates ?? [],
    workCategories: DEFAULT_WORK_CATEGORIES,
    workUnits: DEFAULT_WORK_UNITS,
    defaultCatalogItems: DEFAULT_WORK_CATALOG_ITEMS,
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    kind?: 'custom_node_type' | 'structure_template';
    code?: string;
    name?: string;
    icon?: string;
    description?: string;
    template_kind?: 'blok' | 'kat' | 'bagimsiz_bolum' | 'mahal' | 'proje';
    tree_json?: unknown[];
  };

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: body.kind || 'structure_node_types',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  if (!companyId) {
    return NextResponse.json({ ok: false, error: 'Aktif firma kaydı bulunamadı.' }, { status: 400 });
  }

  if (body.kind === 'structure_template') {
    if (!body.code?.trim() || !body.name?.trim()) {
      return NextResponse.json({ ok: false, error: 'Şablon kodu ve adı zorunludur.' }, { status: 400 });
    }
    const { data, error } = await auth.adminClient
      .from('structure_templates')
      .insert({
        company_id: companyId,
        template_kind: body.template_kind || 'mahal',
        code: body.code.trim().toUpperCase(),
        name: body.name.trim(),
        tree_json: body.tree_json ?? [],
      })
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, item: data }, { status: 201 });
  }

  try {
    const custom = createCustomNodeType({
      code: body.code || '',
      name: body.name || '',
      icon: body.icon,
      description: body.description,
    });
    const { data, error } = await auth.adminClient
      .from('structure_node_types')
      .insert({
        company_id: auth.companyId,
        code: custom.code,
        name: custom.name,
        icon: custom.icon,
        description: custom.description,
        allowed_parent_codes: custom.allowedParentCodes,
        allowed_child_codes: custom.allowedChildCodes,
        is_system: false,
        sort_order: 99,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

    await recordAuditLog(auth.adminClient, {
      company_id: auth.companyId,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'structure_node_types',
      entity_id: data.id,
      action: 'modeling:create_node_type',
      outcome: 'allowed',
      after_data: { code: custom.code, name: custom.name },
    });

    return NextResponse.json({ ok: true, item: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Geçersiz yapı türü.' },
      { status: 400 }
    );
  }
}
