import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import {
  previewWorkMapping,
  type MappingScopeMode,
  type WorkPackageLocation,
} from '@/lib/mappingEngine';
import type { StructureNode } from '@/lib/projectModelingEngine';
import type { WorkPackage } from '@/lib/workBreakdownEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'view',
    targetProjectId: projectId,
    entityType: 'work_package_locations',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient.from('work_package_locations').select('*');
  if (auth.companyId) q = q.eq('company_id', auth.companyId);
  if (projectId) q = q.eq('project_id', projectId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, locations: data ?? [] });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    mode?: 'preview' | 'apply';
    project_id?: string;
    work_package_id?: string;
    scope_mode?: MappingScopeMode;
    root_node_id?: string | null;
    selected_node_ids?: string[];
    target_node_type_codes?: string[];
    target_mahal_types?: string[];
    exclude_node_ids?: string[];
    default_planned_qty?: number;
    use_node_area?: boolean;
  };

  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: body.mode === 'preview' ? 'view' : 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'work_package_locations',
  });
  if (!auth.ok) return auth.response;
  if (!body.project_id || !body.work_package_id) {
    return NextResponse.json({ ok: false, error: 'project_id ve work_package_id zorunludur.' }, { status: 400 });
  }

  const [{ data: pkg }, { data: nodes }, { data: existing }] = await Promise.all([
    auth.adminClient.from('work_packages').select('*').eq('id', body.work_package_id).maybeSingle(),
    auth.adminClient.from('structure_nodes').select('*').eq('project_id', body.project_id).eq('status', 'active'),
    auth.adminClient.from('work_package_locations').select('*').eq('work_package_id', body.work_package_id),
  ]);

  if (!pkg) return NextResponse.json({ ok: false, error: 'İş paketi bulunamadı.' }, { status: 404 });

  const preview = previewWorkMapping(
    {
      companyId: auth.companyId || pkg.company_id,
      projectId: body.project_id,
      workPackage: pkg as WorkPackage,
      scopeMode: body.scope_mode || 'all_project',
      rootNodeId: body.root_node_id ?? null,
      selectedNodeIds: body.selected_node_ids ?? [],
      targetNodeTypeCodes: body.target_node_type_codes,
      targetMahalTypes: body.target_mahal_types,
      excludeNodeIds: body.exclude_node_ids,
      defaultPlannedQty: body.default_planned_qty ?? 1,
      useNodeAreaAsPlannedQty: Boolean(body.use_node_area),
    },
    (nodes ?? []) as StructureNode[],
    (existing ?? []) as WorkPackageLocation[]
  );

  if (body.mode === 'preview' || preview.newLocations.length === 0) {
    return NextResponse.json({
      ok: true,
      mode: 'preview',
      affectedCount: preview.targetNodes.length,
      excludedCount: preview.excludedCount,
      alreadyMappedCount: preview.alreadyMappedCount,
      newMappingCount: preview.newMappingCount,
    });
  }

  const rows = preview.newLocations.map((l) => ({
    company_id: l.company_id,
    project_id: l.project_id,
    work_package_id: l.work_package_id,
    structure_node_id: l.structure_node_id,
    planned_quantity: l.planned_quantity,
    unit: l.unit,
    scope_status: l.scope_status,
  }));

  const { data, error } = await auth.adminClient.from('work_package_locations').insert(rows).select();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: body.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'work_package_locations',
    entity_id: body.work_package_id,
    action: 'modeling:apply_mapping',
    outcome: 'allowed',
    after_data: { createdCount: data?.length ?? 0, excludedCount: preview.excludedCount },
  });

  return NextResponse.json({
    ok: true,
    mode: 'apply',
    createdCount: data?.length ?? 0,
    excludedCount: preview.excludedCount,
    alreadyMappedCount: preview.alreadyMappedCount,
    locations: data ?? [],
  }, { status: 201 });
}
