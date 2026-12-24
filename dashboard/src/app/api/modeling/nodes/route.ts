import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  cloneStructureSubtree,
  detectStructureCycle,
  evaluateNodeDeleteSafety,
  generateBlockStructure,
  parseStructureTsv,
  type BlockGeneratorInput,
  type StructureNode,
} from '@/lib/projectModelingEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    targetProjectId: projectId,
    entityType: 'structure_nodes',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient
    .from('structure_nodes')
    .select('*')
    .eq('status', 'active')
    .order('sort_order', { ascending: true });
  if (auth.companyId) q = q.eq('company_id', auth.companyId);
  if (projectId) q = q.eq('project_id', projectId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, nodes: data ?? [] });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    mode?: 'single' | 'generate_block' | 'clone_subtree' | 'import_tsv';
    project_id?: string;
    parent_id?: string | null;
    node_type_code?: string;
    name?: string;
    code?: string;
    sort_order?: number;
    metadata?: Record<string, unknown>;
    block?: BlockGeneratorInput;
    source_node_id?: string;
    target_parent_id?: string | null;
    copy_work_mappings?: boolean;
    copy_progress_history?: boolean;
    tsv_text?: string;
  };

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'structure_nodes',
  });
  if (!auth.ok) return auth.response;
  if (!body.project_id) {
    return NextResponse.json({ ok: false, error: 'project_id zorunludur.' }, { status: 400 });
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  if (!companyId) {
    return NextResponse.json({ ok: false, error: 'Aktif firma kaydı bulunamadı.' }, { status: 400 });
  }

  if (body.mode === 'generate_block' && body.block) {
    const generated = generateBlockStructure({
      companyId,
      projectId: body.project_id,
      parentId: body.parent_id ?? null,
      block: body.block,
      sortOrder: body.sort_order ?? 1,
    });

    // Gerçek UUID eşlemesiyle üstten alta ekle
    const localToDbId = new Map<string, string>();
    const inserted: StructureNode[] = [];
    for (const n of generated) {
      const dbParentId = n.parent_id ? localToDbId.get(n.parent_id) ?? n.parent_id : null;
      const { data, error } = await auth.adminClient
        .from('structure_nodes')
        .insert({
          company_id: companyId,
          project_id: body.project_id,
          parent_id: dbParentId,
          node_type_code: n.node_type_code,
          name: n.name,
          code: n.code,
          sort_order: n.sort_order,
          metadata: n.metadata,
          status: 'active',
        })
        .select()
        .single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      localToDbId.set(n.id, data.id);
      inserted.push(data as StructureNode);
    }

    await recordAuditLog(auth.adminClient, {
      company_id: auth.companyId,
      project_id: body.project_id,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'structure_nodes',
      entity_id: inserted[0]?.id ?? 'batch',
      action: 'modeling:generate_block',
      outcome: 'allowed',
      after_data: { blockCode: body.block.blockCode, createdCount: inserted.length },
    });

    return NextResponse.json({ ok: true, createdCount: inserted.length, nodes: inserted }, { status: 201 });
  }

  if (body.mode === 'clone_subtree' && body.source_node_id) {
    const { data: all } = await auth.adminClient
      .from('structure_nodes')
      .select('*')
      .eq('project_id', body.project_id)
      .eq('status', 'active');

    const res = cloneStructureSubtree({
      allNodes: (all ?? []) as StructureNode[],
      sourceNodeId: body.source_node_id,
      targetParentId: body.target_parent_id ?? null,
      newRootName: body.name || 'Kopya',
      newRootCode: body.code || 'KPY',
      copyWorkMappings: body.copy_work_mappings,
      copyProgressHistory: body.copy_progress_history,
    });

    const localToDbId = new Map<string, string>();
    const inserted: StructureNode[] = [];
    for (const n of res.clonedNodes) {
      const dbParentId = n.parent_id ? localToDbId.get(n.parent_id) ?? n.parent_id : null;
      const { data, error } = await auth.adminClient
        .from('structure_nodes')
        .insert({
          company_id: companyId,
          project_id: body.project_id,
          parent_id: dbParentId,
          node_type_code: n.node_type_code,
          name: n.name,
          code: n.code,
          sort_order: n.sort_order,
          metadata: n.metadata,
          status: 'active',
        })
        .select()
        .single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      localToDbId.set(n.id, data.id);
      inserted.push(data as StructureNode);
    }

    return NextResponse.json({
      ok: true,
      createdCount: inserted.length,
      nodes: inserted,
      copyOptionsApplied: res.copyOptionsApplied,
    }, { status: 201 });
  }

  if (body.mode === 'import_tsv' && body.tsv_text) {
    const parsed = parseStructureTsv(body.tsv_text, companyId, body.project_id);
    if (parsed.errors.length > 0 && parsed.nodes.length === 0) {
      return NextResponse.json({ ok: false, errors: parsed.errors }, { status: 400 });
    }
    const localToDbId = new Map<string, string>();
    const inserted: StructureNode[] = [];
    for (const n of parsed.nodes) {
      const dbParentId = n.parent_id ? localToDbId.get(n.parent_id) ?? null : null;
      const { data, error } = await auth.adminClient
        .from('structure_nodes')
        .insert({
          company_id: companyId,
          project_id: body.project_id,
          parent_id: dbParentId,
          node_type_code: n.node_type_code,
          name: n.name,
          code: n.code,
          sort_order: n.sort_order,
          metadata: n.metadata,
          status: 'active',
        })
        .select()
        .single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      localToDbId.set(n.id, data.id);
      inserted.push(data as StructureNode);
    }
    return NextResponse.json({ ok: true, createdCount: inserted.length, warnings: parsed.errors, nodes: inserted }, { status: 201 });
  }

  // Tekil düğüm ekleme
  if (!body.name?.trim() || !body.code?.trim()) {
    return NextResponse.json({ ok: false, error: 'Yapı adı ve kodu zorunludur.' }, { status: 400 });
  }
  const { data, error } = await auth.adminClient
    .from('structure_nodes')
    .insert({
      company_id: companyId,
      project_id: body.project_id,
      parent_id: body.parent_id ?? null,
      node_type_code: body.node_type_code || 'ozel_alan',
      name: body.name.trim(),
      code: body.code.trim().toUpperCase(),
      sort_order: body.sort_order ?? 1,
      metadata: body.metadata ?? {},
      status: 'active',
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    id?: string;
    name?: string;
    code?: string;
    parent_id?: string | null;
    sort_order?: number;
    metadata?: Record<string, unknown>;
    status?: 'active' | 'archived' | 'cancelled';
  };
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'update',
    entityType: 'structure_nodes',
    entityId: body.id || 'unknown',
  });
  if (!auth.ok) return auth.response;
  if (!body.id) return NextResponse.json({ ok: false, error: 'id zorunludur.' }, { status: 400 });

  const { data: existing } = await auth.adminClient.from('structure_nodes').select('*').eq('id', body.id).maybeSingle();
  if (!existing) return NextResponse.json({ ok: false, error: 'Yapı öğesi bulunamadı.' }, { status: 404 });
  if (auth.companyId && existing.company_id !== auth.companyId) {
    return NextResponse.json({ ok: false, error: 'Farklı şirket kaydına erişim engellendi.' }, { status: 403 });
  }

  if (body.parent_id !== undefined) {
    const { data: siblings } = await auth.adminClient
      .from('structure_nodes')
      .select('id, parent_id')
      .eq('project_id', existing.project_id);
    if (detectStructureCycle((siblings ?? []) as StructureNode[], body.id, body.parent_id)) {
      return NextResponse.json({ ok: false, error: 'Döngüsel üst-alt yapı ilişkisi engellendi.' }, { status: 400 });
    }
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString(), version: (existing.version || 1) + 1 };
  if (body.name !== undefined) patch.name = body.name.trim();
  if (body.code !== undefined) patch.code = body.code.trim().toUpperCase();
  if (body.parent_id !== undefined) patch.parent_id = body.parent_id;
  if (body.sort_order !== undefined) patch.sort_order = body.sort_order;
  if (body.metadata !== undefined) patch.metadata = body.metadata;
  if (body.status !== undefined) patch.status = body.status;

  const { data, error } = await auth.adminClient.from('structure_nodes').update(patch).eq('id', body.id).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, item: data });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  const actionMode = url.searchParams.get('mode') || 'check'; // check | archive
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'cancel',
    entityType: 'structure_nodes',
    entityId: id || 'unknown',
  });
  if (!auth.ok) return auth.response;
  if (!id) return NextResponse.json({ ok: false, error: 'id zorunludur.' }, { status: 400 });

  const { data: existing } = await auth.adminClient.from('structure_nodes').select('*').eq('id', id).maybeSingle();
  if (!existing) return NextResponse.json({ ok: false, error: 'Yapı öğesi bulunamadı.' }, { status: 404 });
  if (auth.companyId && existing.company_id !== auth.companyId) {
    return NextResponse.json({ ok: false, error: 'Farklı şirket kaydına erişim engellendi.' }, { status: 403 });
  }

  const [{ data: allNodes }, { count: locCount }, { count: progCount }] = await Promise.all([
    auth.adminClient.from('structure_nodes').select('*').eq('project_id', existing.project_id),
    auth.adminClient.from('work_package_locations').select('*', { count: 'exact', head: true }).eq('structure_node_id', id),
    auth.adminClient.from('work_progress_entries').select('*', { count: 'exact', head: true }).eq('structure_node_id', id),
  ]);

  const safety = evaluateNodeDeleteSafety({
    nodeId: id,
    allNodes: (allNodes ?? []) as StructureNode[],
    linkedLocationCount: locCount ?? 0,
    linkedProgressCount: progCount ?? 0,
    linkedPhotoCount: 0,
    linkedSubcontractorCount: 0,
  });

  if (actionMode === 'archive') {
    const { data, error } = await auth.adminClient
      .from('structure_nodes')
      .update({ status: 'archived', updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, archived: true, item: data, safety });
  }

  if (!safety.canHardDelete) {
    return NextResponse.json(
      { ok: false, error: 'Bağlı kayıtlar nedeniyle doğrudan silinemez; arşivleme veya taşıma seçin.', safety },
      { status: 409 }
    );
  }

  const { error } = await auth.adminClient.from('structure_nodes').update({ status: 'cancelled' }).eq('id', id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, cancelled: true });
}
