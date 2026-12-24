import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  buildProjectFromTemplateWizard,
  SYSTEM_PROJECT_TEMPLATES,
  type UseTemplateWizardInput,
} from '@/lib/projectTemplatesEngine';

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const body = (await req.json()) as UseTemplateWizardInput;

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: 'projects',
    entityId: slug,
  });
  if (!auth.ok) return auth.response;

  if (!body.projectName?.trim() || !body.projectCode?.trim()) {
    return NextResponse.json({ ok: false, error: 'Proje adı ve proje kodu zorunludur.' }, { status: 400 });
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  if (!companyId) {
    return NextResponse.json({ ok: false, error: 'Aktif firma kaydı bulunamadı.' }, { status: 400 });
  }

  // Idempotency kontrolü (tekrarlı isteklerde aynı projeyi döndür)
  if (body.idempotencyKey?.trim()) {
    const { data: existingProj } = await auth.adminClient
      .from('projects')
      .select('*')
      .eq('company_id', companyId)
      .eq('creation_idempotency_key', body.idempotencyKey.trim())
      .maybeSingle();
    if (existingProj) {
      return NextResponse.json({
        ok: true,
        idempotentReplay: true,
        project: existingProj,
      });
    }
  }

  const { data: dbTpl } = await auth.adminClient
    .from('project_templates')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  const sysTpl = SYSTEM_PROJECT_TEMPLATES.find((t) => t.slug === slug);
  if (!dbTpl && !sysTpl) {
    return NextResponse.json({ ok: false, error: 'Şablon bulunamadı.' }, { status: 404 });
  }

  // 1) Yeni projeyi oluştur (şablon bağımsız kopya, orijinal şablon değişmez)
  const { data: project, error: projErr } = await auth.adminClient
    .from('projects')
    .insert({
      company_id: companyId,
      code: body.projectCode.trim().toUpperCase(),
      name: body.projectName.trim(),
      location: body.location || '',
      start_date: body.startDate || null,
      end_date: body.endDate || null,
      status: 'active',
      source_template_id: dbTpl?.id ?? null,
      source_template_version: dbTpl?.template_version ?? 1,
      creation_idempotency_key: body.idempotencyKey?.trim() || null,
    })
    .select()
    .single();
  if (projErr) return NextResponse.json({ ok: false, error: projErr.message }, { status: 400 });

  // 2) Bağımsız yapı ağacı + iş paketleri + eşleştirmeleri üret
  const built = buildProjectFromTemplateWizard({
    companyId,
    projectId: project.id,
    template: sysTpl || SYSTEM_PROJECT_TEMPLATES[SYSTEM_PROJECT_TEMPLATES.length - 1],
    wizard: body,
  });

  // 3) structure_nodes ekle (parent sırasıyla)
  const localToDbNodeId = new Map<string, string>();
  for (const n of built.nodes) {
    const dbParent = n.parent_id ? localToDbNodeId.get(n.parent_id) ?? null : null;
    const { data: insNode, error: nErr } = await auth.adminClient
      .from('structure_nodes')
      .insert({
        company_id: companyId,
        project_id: project.id,
        parent_id: dbParent,
        node_type_code: n.node_type_code,
        name: n.name,
        code: n.code,
        sort_order: n.sort_order,
        metadata: n.metadata,
        status: 'active',
      })
      .select('id')
      .single();
    if (nErr) return NextResponse.json({ ok: false, error: nErr.message }, { status: 400 });
    localToDbNodeId.set(n.id, insNode.id);
  }

  // 4) work_packages ekle
  const localToDbPkgId = new Map<string, string>();
  for (const p of built.packages) {
    const { data: insPkg, error: pErr } = await auth.adminClient
      .from('work_packages')
      .insert({
        company_id: companyId,
        project_id: project.id,
        category_code: p.category_code,
        code: p.code,
        name: p.name,
        unit: p.unit,
        tracking_method: p.tracking_method,
        approval_required: p.approval_required,
        weight_method: p.weight_method,
        manual_weight: p.manual_weight,
        planned_start: p.planned_start,
        planned_end: p.planned_end,
      })
      .select('id')
      .single();
    if (pErr) return NextResponse.json({ ok: false, error: pErr.message }, { status: 400 });
    localToDbPkgId.set(p.id, insPkg.id);
  }

  // 5) work_package_locations toplu ekle
  const locRows = built.locations
    .map((l) => ({
      company_id: companyId,
      project_id: project.id,
      work_package_id: localToDbPkgId.get(l.work_package_id),
      structure_node_id: localToDbNodeId.get(l.structure_node_id),
      planned_quantity: l.planned_quantity,
      unit: l.unit,
      scope_status: l.scope_status,
    }))
    .filter((r) => r.work_package_id && r.structure_node_id);

  if (locRows.length > 0) {
    await auth.adminClient.from('work_package_locations').insert(locRows);
  }

  // 6) Kullanım sayacını artır + audit log
  if (dbTpl) {
    await auth.adminClient
      .from('project_templates')
      .update({ usage_count: Number(dbTpl.usage_count || 0) + 1 })
      .eq('id', dbTpl.id);
  }

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: project.id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'projects',
    entity_id: project.id,
    action: 'template:use_create_project',
    outcome: 'allowed',
    after_data: { templateSlug: slug, summary: built.summary },
  });

  return NextResponse.json({
    ok: true,
    project,
    summary: built.summary,
  }, { status: 201 });
}
