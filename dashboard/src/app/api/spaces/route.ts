import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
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

  if (!body.project_id || !body.block_id || !body.floor_id || !Array.isArray(body.rows) || body.rows.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Proje, blok, kat ve en az bir mahal satırı zorunludur.' },
      { status: 400 }
    );
  }

  const insertRows = body.rows.map((r) => ({
    company_id: auth.companyId,
    project_id: body.project_id,
    block_id: body.block_id,
    floor_id: body.floor_id,
    code: r.code.trim().toUpperCase(),
    name: r.name.trim(),
    space_type: r.space_type?.trim() || 'mahal',
    area_m2: Math.max(0, Math.round(Number(r.area_m2 || 0) * 100) / 100),
  }));

  const { data, error } = await auth.adminClient.from('spaces').insert(insertRows).select();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  const serverTotalArea = sumSpaceAreas(insertRows);
  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: body.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'spaces',
    entity_id: body.floor_id,
    action: 'project_party:create',
    outcome: 'allowed',
    after_data: { count: insertRows.length, total_area_m2: serverTotalArea },
  });

  return NextResponse.json(
    { ok: true, items: data ?? [], total_area_m2: serverTotalArea },
    { status: 201 }
  );
}
