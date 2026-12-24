// ============================================================================
// RAUMOPS ERP — MOTOR 4: PROGRESS & CONTROL ENGINE
// - 4 takip yöntemi: quantity, percentage, checklist, milestone
// - Bekleyen gerçekleşmeler onaylı ilerlemeye DAHİL EDİLMEZ
// - Sıfıra bölme koruması + planlanan miktar aşım uyarısı (yetkili onayla kayıt)
// - Geçmiş silinmez/ezilmez; revizyon yeni satırla (append-only)
// - Taşeron bildirimi ≠ Şantiye şefi kabulü
// - 5 görünüm (Matris, Hiyerarşi, Mahal, Metraj Tablosu, Takvim) TEK VERİ KAYNAĞINDAN
// - 12 Rapor + CSV/Excel dışa aktarma
// ============================================================================

import { roundMoney, roundQty } from './sozlesmePozCalc';
import type { StructureNode } from './projectModelingEngine';
import type { WorkPackage } from './workBreakdownEngine';
import type { WorkPackageLocation } from './mappingEngine';

export type WorkProgressStatus =
  | 'baslamadi'
  | 'hazir'
  | 'devam_ediyor'
  | 'kontrol_bekliyor'
  | 'revizyon_gerekli'
  | 'onaylandi'
  | 'tamamlandi'
  | 'iptal_edildi';

export interface WorkProgressEntry {
  id: string;
  company_id: string;
  project_id: string;
  work_package_id: string;
  structure_node_id: string;
  quantity: number;
  percentage: number;
  checklist_json?: Array<{ label: string; checked: boolean }>;
  milestone_reached?: boolean;
  entry_date: string;
  submitted_by: string;
  submitted_role: string;
  description: string;
  photo_urls?: string[];
  status: WorkProgressStatus;
  is_overrun_authorized?: boolean;
  supersedes_entry_id?: string | null;
  structure_version?: number;
}

export interface LocationProgressSummary {
  locationId: string;
  workPackageId: string;
  structureNodeId: string;
  plannedQty: number;
  approvedQty: number;
  pendingQty: number;
  remainingQty: number;
  approvedProgressPct: number;
  pendingProgressPct: number;
  isAccepted: boolean;
  isFullyRealized: boolean;
  overrunWarning: boolean;
  latestStatus: WorkProgressStatus;
}

const APPROVED_STATUSES = new Set<WorkProgressStatus>(['onaylandi', 'tamamlandi']);
const PENDING_STATUSES = new Set<WorkProgressStatus>(['kontrol_bekliyor', 'devam_ediyor', 'revizyon_gerekli']);

/** Tek bir konum × iş paketi için onaylı & bekleyen ilerlemeyi hesaplar */
export function computeLocationProgress(
  location: WorkPackageLocation,
  pkg: WorkPackage,
  entries: WorkProgressEntry[]
): LocationProgressSummary {
  const activeEntries = entries.filter(
    (e) =>
      e.work_package_id === location.work_package_id &&
      e.structure_node_id === location.structure_node_id &&
      e.status !== 'iptal_edildi'
  );

  // Revize edilmiş (superseded) eski satırlar çift sayılmaz
  const supersededIds = new Set(
    activeEntries.map((e) => e.supersedes_entry_id).filter((id): id is string => Boolean(id))
  );
  const effectiveEntries = activeEntries.filter((e) => !supersededIds.has(e.id));

  const approvedEntries = effectiveEntries.filter((e) => APPROVED_STATUSES.has(e.status));
  const pendingEntries = effectiveEntries.filter((e) => PENDING_STATUSES.has(e.status));

  let approvedQty = 0;
  let pendingQty = 0;
  let approvedPct = 0;
  let pendingPct = 0;

  if (pkg.tracking_method === 'quantity') {
    approvedQty = roundQty(approvedEntries.reduce((s, e) => s + Number(e.quantity || 0), 0));
    pendingQty = roundQty(pendingEntries.reduce((s, e) => s + Number(e.quantity || 0), 0));
    // Sıfıra bölme koruması
    approvedPct = location.planned_quantity > 0 ? roundMoney((approvedQty / location.planned_quantity) * 100) : 0;
    pendingPct = location.planned_quantity > 0 ? roundMoney((pendingQty / location.planned_quantity) * 100) : 0;
  } else if (pkg.tracking_method === 'percentage') {
    approvedPct = roundMoney(
      Math.min(100, approvedEntries.reduce((s, e) => s + Number(e.percentage || 0), 0))
    );
    pendingPct = roundMoney(
      Math.min(100, pendingEntries.reduce((s, e) => s + Number(e.percentage || 0), 0))
    );
    approvedQty = roundQty((location.planned_quantity * approvedPct) / 100);
    pendingQty = roundQty((location.planned_quantity * pendingPct) / 100);
  } else if (pkg.tracking_method === 'checklist') {
    const latestApproved = approvedEntries[approvedEntries.length - 1];
    const items = latestApproved?.checklist_json ?? [];
    approvedPct =
      items.length > 0 ? roundMoney((items.filter((i) => i.checked).length / items.length) * 100) : 0;
    approvedQty = roundQty((location.planned_quantity * approvedPct) / 100);
  } else {
    // milestone
    const reached = approvedEntries.some((e) => e.milestone_reached);
    approvedPct = reached ? 100 : 0;
    approvedQty = reached ? location.planned_quantity : 0;
  }

  const remainingQty = roundQty(Math.max(0, location.planned_quantity - approvedQty));
  const overrunWarning = location.planned_quantity > 0 && approvedQty + pendingQty > location.planned_quantity;
  const isAccepted = effectiveEntries.some((e) => e.status === 'onaylandi' || e.status === 'tamamlandi');
  const isFullyRealized = approvedPct >= 100;
  const latestStatus: WorkProgressStatus =
    effectiveEntries.length > 0
      ? effectiveEntries[effectiveEntries.length - 1].status
      : 'baslamadi';

  return {
    locationId: location.id,
    workPackageId: location.work_package_id,
    structureNodeId: location.structure_node_id,
    plannedQty: location.planned_quantity,
    approvedQty,
    pendingQty,
    remainingQty,
    approvedProgressPct: Math.min(100, Math.max(0, approvedPct)),
    pendingProgressPct: Math.min(100, Math.max(0, pendingPct)),
    isAccepted,
    isFullyRealized,
    overrunWarning,
    latestStatus,
  };
}

/** Toplam proje ağırlıklı ilerlemesi (quantity | budget | manual; çift sayım YOK, bekleyenler DAHİL DEĞİL) */
export function computeProjectWeightedProgress(input: {
  packages: WorkPackage[];
  locations: WorkPackageLocation[];
  entries: WorkProgressEntry[];
  weightMode?: 'quantity' | 'budget' | 'manual';
}): {
  overallApprovedPct: number;
  byPackage: Record<string, { approvedPct: number; plannedQty: number; approvedQty: number; pendingQty: number }>;
  locationSummaries: LocationProgressSummary[];
} {
  const pkgMap = new Map<string, WorkPackage>();
  for (const p of input.packages) pkgMap.set(p.id, p);

  const includedLocs = input.locations.filter((l) => l.scope_status !== 'excluded');
  const locationSummaries: LocationProgressSummary[] = [];

  for (const loc of includedLocs) {
    const pkg = pkgMap.get(loc.work_package_id);
    if (!pkg) continue;
    locationSummaries.push(computeLocationProgress(loc, pkg, input.entries));
  }

  const byPackage: Record<string, { approvedPct: number; plannedQty: number; approvedQty: number; pendingQty: number }> = {};
  let totalWeight = 0;
  let weightedSum = 0;

  for (const pkg of input.packages) {
    const sums = locationSummaries.filter((s) => s.workPackageId === pkg.id);
    const plannedQty = roundQty(sums.reduce((a, s) => a + s.plannedQty, 0));
    const approvedQty = roundQty(sums.reduce((a, s) => a + s.approvedQty, 0));
    const pendingQty = roundQty(sums.reduce((a, s) => a + s.pendingQty, 0));

    let pkgPct = 0;
    if (sums.length > 0) {
      if (plannedQty > 0) {
        pkgPct = roundMoney(Math.min(100, (approvedQty / plannedQty) * 100));
      } else {
        pkgPct = roundMoney(sums.reduce((a, s) => a + s.approvedProgressPct, 0) / sums.length);
      }
    }

    byPackage[pkg.id] = { approvedPct: pkgPct, plannedQty, approvedQty, pendingQty };

    const mode = input.weightMode ?? pkg.weight_method;
    const w =
      mode === 'budget'
        ? Math.max(0, pkg.budget_amount)
        : mode === 'manual'
        ? Math.max(0, pkg.manual_weight)
        : Math.max(0, plannedQty);

    if (w > 0) {
      totalWeight += w;
      weightedSum += pkgPct * w;
    }
  }

  const overallApprovedPct = totalWeight > 0 ? roundMoney(weightedSum / totalWeight) : 0;
  return { overallApprovedPct, byPackage, locationSummaries };
}

/**
 * Taşeron bildirimi ≠ Şantiye şefi kabulü:
 * Taşeron yalnızca 'kontrol_bekliyor' / 'devam_ediyor' bildirebilir; kabul ('onaylandi') yalnızca yetkili rollerce yapılır.
 */
export function validateProgressTransition(input: {
  actorRole: string;
  targetStatus: WorkProgressStatus;
  photoRequired: boolean;
  photoCount: number;
  exceedsPlanned: boolean;
  isOverrunAuthorized: boolean;
}): { ok: true } | { ok: false; error: string } {
  const approverRoles = new Set(['proje_muduru', 'patron', 'sistem_yoneticisi', 'santiye_sefi']);

  if (input.targetStatus === 'onaylandi' || input.targetStatus === 'tamamlandi') {
    if (!approverRoles.has(input.actorRole)) {
      return { ok: false, error: 'Kabul ve onay işlemi yalnızca şantiye şefi / proje müdürü yetkisiyle yapılabilir.' };
    }
  }
  if (input.photoRequired && input.photoCount === 0 && input.targetStatus !== 'baslamadi') {
    return { ok: false, error: 'Bu imalat için saha fotoğrafı yüklemek zorunludur.' };
  }
  if (input.exceedsPlanned && !input.isOverrunAuthorized && !approverRoles.has(input.actorRole)) {
    return { ok: false, error: 'Planlanan miktar aşımı için yetkili onayı gereklidir.' };
  }
  return { ok: true };
}

/** Görünüm A: Blok × Kat × İmalat Matrisi (Tek veri kaynağından) */
export function buildBlockFloorMatrixView(input: {
  nodes: StructureNode[];
  packages: WorkPackage[];
  locationSummaries: LocationProgressSummary[];
}): Array<{
  floorId: string;
  blockName: string;
  floorName: string;
  cells: Record<string, { approvedPct: number; pendingPct: number; status: WorkProgressStatus }>;
}> {
  const nodeMap = new Map<string, StructureNode>();
  for (const n of input.nodes) nodeMap.set(n.id, n);

  const floorTypes = new Set(['bodrum', 'zemin', 'asma_kat', 'kat', 'teknik_kat', 'cati']);
  const floors = input.nodes.filter((n) => n.status === 'active' && floorTypes.has(n.node_type_code));

  // Her düğümün üst katını bul
  const findAncestorFloor = (nodeId: string): string | null => {
    let curr: StructureNode | undefined = nodeMap.get(nodeId);
    let guard = 0;
    while (curr && guard++ < 32) {
      if (floorTypes.has(curr.node_type_code)) return curr.id;
      curr = curr.parent_id ? nodeMap.get(curr.parent_id) : undefined;
    }
    return null;
  };

  return floors.map((fl) => {
    const parentBlock = fl.parent_id ? nodeMap.get(fl.parent_id) : undefined;
    const cells: Record<string, { approvedPct: number; pendingPct: number; status: WorkProgressStatus }> = {};
    for (const pkg of input.packages) {
      const matched = input.locationSummaries.filter(
        (s) => s.workPackageId === pkg.id && (s.structureNodeId === fl.id || findAncestorFloor(s.structureNodeId) === fl.id)
      );
      if (matched.length === 0) continue;
      const avgApp = roundMoney(matched.reduce((a, s) => a + s.approvedProgressPct, 0) / matched.length);
      const avgPen = roundMoney(matched.reduce((a, s) => a + s.pendingProgressPct, 0) / matched.length);
      cells[pkg.id] = {
        approvedPct: avgApp,
        pendingPct: avgPen,
        status: avgApp >= 100 ? 'onaylandi' : avgApp > 0 ? 'devam_ediyor' : avgPen > 0 ? 'kontrol_bekliyor' : 'baslamadi',
      };
    }
    return {
      floorId: fl.id,
      blockName: parentBlock?.name ?? 'Genel',
      floorName: fl.name,
      cells,
    };
  });
}

/** Raporlar için CSV dışa aktarma */
export function exportProgressMatrixCsv(
  matrixRows: ReturnType<typeof buildBlockFloorMatrixView>,
  packages: WorkPackage[]
): string {
  const header = ['Blok', 'Kat', ...packages.map((p) => `${p.code} ${p.name} (%)`)].join(';');
  const lines = matrixRows.map((r) =>
    [r.blockName, r.floorName, ...packages.map((p) => r.cells[p.id]?.approvedPct ?? 0)].join(';')
  );
  return [header, ...lines].join('\n');
}
