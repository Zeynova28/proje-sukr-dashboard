// ============================================================================
// RAUMOPS ERP — PROJE MODELLEME KART SAĞLIĞI & 3 ADIMLI SİHİRBAZ API
// GET: Projeleri blok/kat sayısı, eksik tanım, son revizyon ve kilit rozetiyle döner.
// POST: 3 adımlı sihirbazı sunucuda doğrular, proje + iskelet + Rev. 0 + PROJECT_CREATED yazar.
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  buildSkeletonPreview,
  computeProjectCardHealth,
  validateProjectWizard,
  type ProjectWizardInput,
} from '@/lib/projectModelingWizard';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'projects',
    entityId: 'modeling_cards',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  const [projRes, floorsRes, spacesRes, contractsRes, hakRes] = await Promise.all([
    auth.adminClient.from('projects').select('*').order('created_at', { ascending: false }),
    auth.adminClient.from('floors').select('id, project_id, block_id').eq('is_cancelled', false),
    auth.adminClient.from('spaces').select('id, project_id, area_m2').eq('is_cancelled', false),
    auth.adminClient.from('erp_contracts').select('id, project_id'),
    auth.adminClient.from('hakedis_reports').select('id, project_id, status').in('status', ['onayli', 'faturalandi', 'odendi']),
  ]);

  if (projRes.error) {
    return NextResponse.json({ ok: false, error: projRes.error.message }, { status: 400 });
  }

  const floors = (floorsRes.data ?? []) as Array<{ id: string; project_id: string; block_id: string }>;
  const spaces = (spacesRes.data ?? []) as Array<{ id: string; project_id: string; area_m2: number | null }>;
  const contracts = (contractsRes.data ?? []) as Array<{ id: string; project_id: string }>;
  const lockedHaks = (!hakRes.error ? (hakRes.data ?? []) : []) as Array<{ id: string; project_id: string; status: string }>;

  const cards = ((projRes.data ?? []) as Record<string, unknown>[])
    .filter((p) => !companyId || !p.company_id || String(p.company_id) === companyId)
    .map((p) => {
      const pid = String(p.id);
      const pFloors = floors.filter((f) => f.project_id === pid);
      const blockIds = new Set(pFloors.map((f) => f.block_id));
      const pSpaces = spaces.filter((s) => s.project_id === pid);
      const missingSpaces = pSpaces.filter((s) => !s.area_m2 || Number(s.area_m2) <= 0).length;
      const pContracts = contracts.filter((c) => c.project_id === pid);
      const pLocked = lockedHaks.filter((h) => h.project_id === pid).length;

      const health = computeProjectCardHealth({
        hasContract: pContracts.length > 0,
        missingUnitSpacesCount: missingSpaces,
        floorCount: pFloors.length,
        currentRevisionNo: Number(p.current_revision_no ?? 0),
        lockedHakedisCount: pLocked,
      });

      return {
        id: pid,
        code: String(p.code ?? ''),
        name: String(p.name ?? ''),
        location: String(p.location ?? ''),
        project_type: String(p.project_type ?? 'konut'),
        default_unit_system: String(p.default_unit_system ?? 'm²'),
        updated_at: String(p.updated_at || p.created_at || ''),
        block_count: blockIds.size,
        floor_count: pFloors.length,
        space_count: pSpaces.length,
        contract_count: pContracts.length,
        locked_hakedis_count: pLocked,
        health,
      };
    });

  return NextResponse.json({ ok: true, cards });
}

export async function POST(req: Request) {
  const body = (await req.json()) as ProjectWizardInput;

  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: 'projects',
    entityId: body.project_code || 'new',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  const { data: existingProjects } = await auth.adminClient.from('projects').select('code');
  const existingCodes = new Set(
    ((existingProjects ?? []) as Array<{ code: string }>).map((p) => String(p.code || '').toUpperCase())
  );

  const check = validateProjectWizard(body, existingCodes);
  if (!check.ok) {
    return NextResponse.json(
      { ok: false, error: 'Doğrulama hatası', stepErrors: check.stepErrors },
      { status: 400 }
    );
  }

  const code = body.project_code.trim().toUpperCase();
  const location = `${body.city.trim()} / ${body.district.trim()}`;

  const { data: createdProject, error: pErr } = await auth.adminClient
    .from('projects')
    .insert({
      company_id: companyId,
      code,
      name: body.project_name.trim(),
      location,
      start_date: body.start_date,
      end_date: body.end_date,
    })
    .select()
    .single();

  if (pErr || !createdProject) {
    return NextResponse.json(
      { ok: false, error: pErr?.code === '23505' ? 'Proje kodu zaten mevcut.' : pErr?.message || 'Proje oluşturulamadı.' },
      { status: pErr?.code === '23505' ? 409 : 400 }
    );
  }

  // İskelet kat/mahal üretimi (yalnızca yapı iskeleti; metraj/hakediş geçmişi ASLA kopyalanmaz)
  const skeleton = buildSkeletonPreview(body.blocks);
  let createdFloorsCount = 0;
  let createdSpacesCount = 0;

  for (const blk of skeleton) {
    const blockId = crypto.randomUUID();
    for (const fl of blk.floors) {
      const { data: floorRow } = await auth.adminClient
        .from('floors')
        .insert({
          company_id: companyId,
          project_id: createdProject.id,
          block_id: blockId,
          code: `${blk.blockName.slice(0, 4).toUpperCase()}-${fl.code}`,
          name: fl.name,
          sort_order: fl.sort_order,
        })
        .select('id')
        .single();

      if (floorRow?.id) {
        createdFloorsCount++;
        const spaceBatch = Array.from({ length: Math.min(fl.unitCount, 50) }, (_, idx) => ({
          company_id: companyId,
          project_id: createdProject.id,
          block_id: blockId,
          floor_id: floorRow.id,
          code: `${blk.blockName.slice(0, 3).toUpperCase()}-${fl.code}-B${idx + 1}`,
          name: `${fl.name} — Bölüm ${idx + 1}`,
          space_type: 'mahal',
          area_m2: 0,
        }));
        const { data: spRows } = await auth.adminClient.from('spaces').insert(spaceBatch).select('id');
        createdSpacesCount += spRows?.length ?? 0;
      }
    }
  }

  await recordAuditLog(auth.adminClient, {
    company_id: companyId,
    project_id: String(createdProject.id),
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'projects',
    entity_id: String(createdProject.id),
    action: 'PROJECT_CREATED',
    outcome: 'allowed',
    after_data: {
      code,
      name: body.project_name.trim(),
      revision: 'Rev. 0',
      blocks: check.summary.total_blocks,
      floors: createdFloorsCount,
      units: createdSpacesCount,
      source_project_id: body.source_project_id || null,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      project: createdProject,
      skeleton: { blocks: check.summary.total_blocks, floors: createdFloorsCount, units: createdSpacesCount },
      warnings: check.warnings,
    },
    { status: 201 }
  );
}
