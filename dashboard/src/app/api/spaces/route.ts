import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import { sumSpaceAreas, type SpaceRowInput } from '@/lib/masterCards';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    targetProjectId: projectId,
    entityType: 'spaces',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient
    .from('spaces')
    .select('*, floors(id, code, name, block_id)')
    .eq('is_cancelled', false)
    .order('code', { ascending: true });

  if (auth.companyId) q = q.eq('company_id', auth.companyId);
  if (projectId) q = q.eq('project_id', projectId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  const items = data ?? [];
  return NextResponse.json({
    ok: true,
    items,
    total_area_m2: sumSpaceAreas(items as Array<{ area_m2: number }>),
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    project_id?: string;
    block_id?: string;
    floor_id?: string;
    rows?: SpaceRowInput[];
  };
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'spaces',
  });
  if (!auth.ok) return auth.response;

  if (!body.project_id || !Array.isArray(body.rows) || body.rows.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Proje ve en az bir mahal satırı zorunludur.' },
      { status: 400 }
    );
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  if (!companyId) {
    return NextResponse.json({ ok: false, error: 'Aktif firma kaydı bulunamadı.' }, { status: 400 });
  }

  // Kat veya blok seçilmediyse proje için varsayılan katı bul/oluştur
  let floorId = body.floor_id;
  let blockId = body.block_id;
  if (!floorId) {
    const { data: existingFloor } = await auth.adminClient
      .from('floors')
      .select('id, block_id')
      .eq('project_id', body.project_id)
      .eq('is_cancelled', false)
      .order('sort_order', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (existingFloor) {
      floorId = existingFloor.id;
      blockId = blockId || existingFloor.block_id;
    } else {
      const { data: existingBlock } = await auth.adminClient
        .from('blocks')
        .select('id')
        .eq('project_id', body.project_id)
        .limit(1)
        .maybeSingle();
      blockId = blockId || existingBlock?.id || crypto.randomUUID();

      const { data: newFloor, error: flErr } = await auth.adminClient
        .from('floors')
        .insert({
          company_id: companyId,
          project_id: body.project_id,
          block_id: blockId,
          code: 'GENEL',
          name: 'Genel Kat',
          sort_order: 1,
        })
        .select('id, block_id')
        .single();
      if (flErr) return NextResponse.json({ ok: false, error: flErr.message }, { status: 400 });
      floorId = newFloor.id;
      blockId = newFloor.block_id;
    }
  }

  const insertRows = body.rows.map((r) => ({
    company_id: companyId,
    project_id: body.project_id,
    block_id: blockId || crypto.randomUUID(),
    floor_id: floorId,
    code: r.code.trim().toUpperCase(),
    name: r.name.trim(),
    space_type: r.space_type?.trim() || 'mahal',
    area_m2: Math.max(0, Math.round(Number(r.area_m2 || 0) * 100) / 100),
  }));

  const { data, error } = await auth.adminClient.from('spaces').insert(insertRows).select();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  const serverTotalArea = sumSpaceAreas(insertRows);
  await recordAuditLog(auth.adminClient, {
    company_id: companyId,
    project_id: body.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'spaces',
    entity_id: floorId || 'batch',
    action: 'project_party:create',
    outcome: 'allowed',
    after_data: { count: insertRows.length, total_area_m2: serverTotalArea },
  });

  return NextResponse.json(
    { ok: true, items: data ?? [], total_area_m2: serverTotalArea },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    id?: string;
    name?: string;
    code?: string;
    space_type?: string;
    area_m2?: number;
    is_cancelled?: boolean;
  };
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: body.is_cancelled ? 'cancel' : 'update',
    entityType: 'spaces',
    entityId: body.id || 'unknown',
  });
  if (!auth.ok) return auth.response;
  if (!body.id) return NextResponse.json({ ok: false, error: 'Mahal ID zorunludur.' }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = body.name.trim();
  if (body.code !== undefined) patch.code = body.code.trim().toUpperCase();
  if (body.space_type !== undefined) patch.space_type = body.space_type.trim();
  if (body.area_m2 !== undefined) patch.area_m2 = Math.max(0, Number(body.area_m2));
  if (body.is_cancelled !== undefined) patch.is_cancelled = Boolean(body.is_cancelled);

  const { data, error } = await auth.adminClient.from('spaces').update(patch).eq('id', body.id).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, item: data });
}
