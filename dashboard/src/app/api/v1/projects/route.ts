// ============================================================================
// RAUMOPS ERP — PROJE AÇILIŞ & 3 ADIMLI MODELLEME API (/api/v1/projects)
// GET:  Mevcut projeleri (1. Proje, 2. Proje...) blok/kat/mahal özetleriyle döner.
// POST: 3 adımlı modal verisini doğrular; DRAFT veya ACTIVE olarak
//       projects + project_blocks + floors + spaces + Rev. 0 + audit_logs yazar.
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  buildProjectAuditRecord,
  buildProjectContextSyncPayload,
  validateProjectV1Onboarding,
  type ProjectV1OnboardingInput,
} from '@/lib/projectModelingWizard';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'projects',
    entityId: 'v1_list',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  const [projRes, blocksRes, floorsRes, spacesRes] = await Promise.all([
    auth.adminClient.from('projects').select('*').order('created_at', { ascending: false }),
    auth.adminClient.from('project_blocks').select('id, project_id').eq('is_cancelled', false),
    auth.adminClient.from('floors').select('id, project_id').eq('is_cancelled', false),
    auth.adminClient.from('spaces').select('id, project_id').eq('is_cancelled', false),
  ]);

  if (projRes.error) {
    return NextResponse.json({ ok: false, error: projRes.error.message }, { status: 400 });
  }

  const blocks = (!blocksRes.error ? (blocksRes.data ?? []) : []) as Array<{ id: string; project_id: string }>;
  const floors = (!floorsRes.error ? (floorsRes.data ?? []) : []) as Array<{ id: string; project_id: string }>;
  const spaces = (!spacesRes.error ? (spacesRes.data ?? []) : []) as Array<{ id: string; project_id: string }>;

  const projects = ((projRes.data ?? []) as Record<string, unknown>[])
    .filter((p) => !companyId || !p.company_id || String(p.company_id) === companyId)
    .map((p) => {
      const pid = String(p.id);
      return {
        project_id: pid,
        project_code: String(p.code ?? ''),
        name: String(p.name ?? ''),
        location_text: String(p.location_text ?? p.location ?? ''),
        period_type: String(p.period_type ?? 'MONTHLY'),
        default_sla_hours: Number(p.default_sla_hours ?? 48),
        status: String(p.status ?? 'ACTIVE'),
        block_count: blocks.filter((b) => b.project_id === pid).length,
        floor_count: floors.filter((f) => f.project_id === pid).length,
        unit_count: spaces.filter((s) => s.project_id === pid).length,
        entry_url: `/panel?project_id=${encodeURIComponent(pid)}`,
      };
    });

  return NextResponse.json({ ok: true, projects });
}

export async function POST(req: Request) {
  const body = (await req.json()) as ProjectV1OnboardingInput;

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: 'projects',
    entityId: body.project_code || 'new',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  const { data: existingRows } = await auth.adminClient.from('projects').select('code');
  const existingCodes = new Set(
    ((existingRows ?? []) as Array<{ code: string }>).map((r) => String(r.code || '').toUpperCase())
  );

  const validation = validateProjectV1Onboarding(body, existingCodes);
  if (!validation.ok) {
    return NextResponse.json(
      { ok: false, error: 'Doğrulama hatası', stepErrors: validation.stepErrors },
      { status: 400 }
    );
  }

  const normalizedCode = body.project_code.trim().toUpperCase();
  const status = body.status === 'DRAFT' ? 'DRAFT' : 'ACTIVE';

  const { data: createdProject, error: projectErr } = await auth.adminClient
    .from('projects')
    .insert({
      company_id: companyId,
      code: normalizedCode,
      name: body.name.trim(),
      location_text: (body.location_text ?? '').trim(),
      period_type: body.period_type,
      default_sla_hours: body.default_sla_hours,
      status,
      created_by: auth.userId,
    })
    .select('id, code, name, period_type, default_sla_hours, status')
    .single();

  if (projectErr || !createdProject) {
    return NextResponse.json(
      { ok: false, error: projectErr?.message || 'Proje oluşturulamadı.' },
      { status: 400 }
    );
  }

  const projectId = String(createdProject.id);
  const createdBlocks: Array<{ block_id: string; block_code: string; name: string }> = [];
  const createdFloors: Array<{ floor_id: string; block_id: string; floor_code: string }> = [];
  const createdUnits: Array<{ unit_id: string; floor_id: string; unit_code: string }> = [];

  for (const blk of validation.normalizedBlocks) {
    const { data: bRow } = await auth.adminClient
      .from('project_blocks')
      .insert({
        company_id: companyId,
        project_id: projectId,
        code: blk.block_code,
        name: blk.name,
        sort_order: blk.sort_order,
      })
      .select('id, code, name')
      .single();

    if (!bRow) continue;
    const blockId = String(bRow.id);
    createdBlocks.push({ block_id: blockId, block_code: blk.block_code, name: blk.name });

    for (const flr of blk.floors) {
      const { data: fRow } = await auth.adminClient
        .from('floors')
        .insert({
          company_id: companyId,
          project_id: projectId,
          block_id: blockId,
          code: flr.floor_code,
          name: flr.name,
          sort_order: flr.sort_order,
        })
        .select('id, code')
        .single();

      if (!fRow) continue;
      const floorId = String(fRow.id);
      createdFloors.push({ floor_id: floorId, block_id: blockId, floor_code: flr.floor_code });

      if (flr.units.length > 0) {
        const unitPayload = flr.units.map((u) => ({
          company_id: companyId,
          project_id: projectId,
          block_id: blockId,
          floor_id: floorId,
          code: u.unit_code,
          name: u.name,
          unit_type: u.unit_type,
        }));
        const { data: uRows } = await auth.adminClient
          .from('spaces')
          .insert(unitPayload)
          .select('id, code');

        for (const u of (uRows ?? []) as Array<{ id: string; code: string }>) {
          createdUnits.push({ unit_id: String(u.id), floor_id: floorId, unit_code: String(u.code) });
        }
      }
    }
  }

  // Rev. 0 kaydı
  await auth.adminClient.from('project_revisions').insert({
    company_id: companyId,
    project_id: projectId,
    revision_no: 0,
    revision_label: 'Rev. 0',
    summary: `İlk proje kurulumu (${status}): ${createdBlocks.length} blok, ${createdFloors.length} kat, ${createdUnits.length} mahal`,
    diff_json: {
      period_type: body.period_type,
      default_sla_hours: body.default_sla_hours,
      import_mode: body.import_step?.mode ?? 'NONE',
    },
    created_by: auth.userId,
  });

  const auditRecord = buildProjectAuditRecord({
    action: 'CREATE_PROJECT',
    companyId: companyId ?? '',
    projectId,
    actorId: auth.userId,
    afterData: {
      project_code: normalizedCode,
      name: body.name.trim(),
      period_type: body.period_type,
      default_sla_hours: body.default_sla_hours,
      status,
      blocks_count: createdBlocks.length,
      floors_count: createdFloors.length,
      units_count: createdUnits.length,
    },
  });

  await recordAuditLog(auth.adminClient, {
    company_id: companyId,
    actor_id: auth.userId,
    entity_type: auditRecord.entity_type,
    entity_id: auditRecord.entity_id,
    action: auditRecord.action,
    outcome: auditRecord.outcome,
    after_data: auditRecord.after_data,
  });

  const contextSync = buildProjectContextSyncPayload({
    projectId,
    projectCode: normalizedCode,
    projectName: body.name.trim(),
    periodNo: 1,
    periodType: body.period_type,
    defaultSlaHours: body.default_sla_hours,
    role: auth.role,
  });

  return NextResponse.json(
    {
      ok: true,
      project: createdProject,
      hierarchy: {
        blocks: createdBlocks,
        floors: createdFloors,
        units: createdUnits,
      },
      contextSync,
      auditRecord,
    },
    { status: 201 }
  );
}
