import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import {
  buildBlockFloorMatrixView,
  computeProjectWeightedProgress,
  validateProgressTransition,
  type WorkProgressEntry,
  type WorkProgressStatus,
} from '@/lib/progressControlEngine';
import type { StructureNode } from '@/lib/projectModelingEngine';
import type { WorkPackage } from '@/lib/workBreakdownEngine';
import type { WorkPackageLocation } from '@/lib/mappingEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get('projectId');
  const weightMode = url.searchParams.get('weightMode') as 'quantity' | 'budget' | 'manual' | null;

  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'view',
    targetProjectId: projectId,
    entityType: 'work_progress_entries',
  });
  if (!auth.ok) return auth.response;
  if (!projectId) return NextResponse.json({ ok: false, error: 'projectId zorunludur.' }, { status: 400 });

  const [{ data: nodes }, { data: packages }, { data: locations }, { data: entries }] = await Promise.all([
    auth.adminClient.from('structure_nodes').select('*').eq('project_id', projectId).eq('status', 'active'),
    auth.adminClient.from('work_packages').select('*').eq('project_id', projectId),
    auth.adminClient.from('work_package_locations').select('*').eq('project_id', projectId),
    auth.adminClient.from('work_progress_entries').select('*').eq('project_id', projectId).order('created_at', { ascending: true }),
  ]);

  const weighted = computeProjectWeightedProgress({
    packages: (packages ?? []) as WorkPackage[],
    locations: (locations ?? []) as WorkPackageLocation[],
    entries: (entries ?? []) as WorkProgressEntry[],
    weightMode: weightMode || undefined,
  });

  const matrix = buildBlockFloorMatrixView({
    nodes: (nodes ?? []) as StructureNode[],
    packages: (packages ?? []) as WorkPackage[],
    locationSummaries: weighted.locationSummaries,
  });

  return NextResponse.json({
    ok: true,
    overallApprovedPct: weighted.overallApprovedPct,
    byPackage: weighted.byPackage,
    locationSummaries: weighted.locationSummaries,
    matrix,
    entries: entries ?? [],
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    project_id?: string;
    work_package_id?: string;
    structure_node_id?: string;
    quantity?: number;
    percentage?: number;
    checklist_json?: Array<{ label: string; checked: boolean }>;
    milestone_reached?: boolean;
    entry_date?: string;
    description?: string;
    photo_urls?: string[];
    status?: WorkProgressStatus;
    is_overrun_authorized?: boolean;
    supersedes_entry_id?: string | null;
  };

  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'work_progress_entries',
  });
  if (!auth.ok) return auth.response;
  if (!body.project_id || !body.work_package_id || !body.structure_node_id) {
    return NextResponse.json({ ok: false, error: 'project_id, work_package_id ve structure_node_id zorunludur.' }, { status: 400 });
  }

  const [{ data: pkg }, { data: loc }] = await Promise.all([
    auth.adminClient.from('work_packages').select('*').eq('id', body.work_package_id).maybeSingle(),
    auth.adminClient
      .from('work_package_locations')
      .select('*')
      .eq('work_package_id', body.work_package_id)
      .eq('structure_node_id', body.structure_node_id)
      .maybeSingle(),
  ]);
  if (!pkg) return NextResponse.json({ ok: false, error: 'İş paketi bulunamadı.' }, { status: 404 });

  const targetStatus: WorkProgressStatus = body.status || 'kontrol_bekliyor';
  const check = validateProgressTransition({
    actorRole: auth.role,
    targetStatus,
    photoRequired: Boolean(pkg.photo_required),
    photoCount: body.photo_urls?.length ?? 0,
    exceedsPlanned: Boolean(loc && Number(body.quantity ?? 0) > Number(loc.planned_quantity ?? 0)),
    isOverrunAuthorized: Boolean(body.is_overrun_authorized),
  });
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: 403 });
  }

  const { data, error } = await auth.adminClient
    .from('work_progress_entries')
    .insert({
      company_id: auth.companyId || pkg.company_id,
      project_id: body.project_id,
      work_package_id: body.work_package_id,
      structure_node_id: body.structure_node_id,
      quantity: Number(body.quantity ?? 0),
      percentage: Number(body.percentage ?? 0),
      checklist_json: body.checklist_json ?? [],
      milestone_reached: Boolean(body.milestone_reached),
      entry_date: body.entry_date || new Date().toISOString().slice(0, 10),
      submitted_by: auth.userId,
      submitted_role: auth.role,
      description: (body.description || '').trim(),
      photo_urls: body.photo_urls ?? [],
      status: targetStatus,
      is_overrun_authorized: Boolean(body.is_overrun_authorized),
      supersedes_entry_id: body.supersedes_entry_id || null,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    progress_entry_id?: string;
    decision?: 'onaylandi' | 'revizyon_gerekli' | 'reddedildi';
    notes?: string;
  };
  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'approve',
    entityType: 'work_progress_entries',
    entityId: body.progress_entry_id || 'unknown',
  });
  if (!auth.ok) return auth.response;
  if (!body.progress_entry_id || !body.decision) {
    return NextResponse.json({ ok: false, error: 'progress_entry_id ve decision zorunludur.' }, { status: 400 });
  }

  const { data: entry } = await auth.adminClient
    .from('work_progress_entries')
    .select('*')
    .eq('id', body.progress_entry_id)
    .maybeSingle();
  if (!entry) return NextResponse.json({ ok: false, error: 'Gerçekleşme kaydı bulunamadı.' }, { status: 404 });
  if (auth.companyId && entry.company_id !== auth.companyId) {
    return NextResponse.json({ ok: false, error: 'Farklı şirket kaydına erişim engellendi.' }, { status: 403 });
  }

  const newStatus: WorkProgressStatus =
    body.decision === 'onaylandi' ? 'onaylandi' : body.decision === 'revizyon_gerekli' ? 'revizyon_gerekli' : 'iptal_edildi';

  const [{ error: apErr }, { data: updated, error: upErr }] = await Promise.all([
    auth.adminClient.from('work_progress_approvals').insert({
      company_id: entry.company_id,
      progress_entry_id: entry.id,
      decision: body.decision,
      approver_id: auth.userId,
      approver_role: auth.role,
      notes: (body.notes || '').trim(),
    }),
    auth.adminClient.from('work_progress_entries').update({ status: newStatus }).eq('id', entry.id).select().single(),
  ]);

  if (apErr || upErr) {
    return NextResponse.json({ ok: false, error: apErr?.message || upErr?.message }, { status: 400 });
  }

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: entry.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'work_progress_entries',
    entity_id: entry.id,
    action: `modeling:progress_${body.decision}`,
    outcome: 'allowed',
    after_data: { status: newStatus, notes: body.notes || '' },
  });

  return NextResponse.json({ ok: true, item: updated });
}
