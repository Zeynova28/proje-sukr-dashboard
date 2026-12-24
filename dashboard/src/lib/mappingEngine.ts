// ============================================================================
// RAUMOPS ERP — MOTOR 3: MAPPING ENGINE (İMALAT-KONUM EŞLEŞTİRME MOTORU)
// - Tüm proje, etap, blok, kat, bağımsız bölüm, mahal, özel alan veya alt ağaç hedefleme
// - Belirli öğeleri hariç tutma (excludeNodeIds) ve mahal tipi filtreleme (örn. sadece banyo+mutfak)
// - Önizleme: etkilenecek konum sayısı + mükerrer engeli + atomik toplu üretim
// ============================================================================

import type { StructureNode } from './projectModelingEngine';
import type { WorkPackage } from './workBreakdownEngine';

export type MappingScopeMode =
  | 'all_project'
  | 'subtree'
  | 'selected_nodes';

export interface WorkPackageLocation {
  id: string;
  company_id: string;
  project_id: string;
  work_package_id: string;
  structure_node_id: string;
  planned_quantity: number;
  unit: string;
  scope_status: 'included' | 'excluded' | 'override';
  override_settings?: Record<string, unknown>;
}

export interface MappingRuleRequest {
  companyId: string;
  projectId: string;
  workPackage: WorkPackage;
  scopeMode: MappingScopeMode;
  rootNodeId?: string | null;
  selectedNodeIds?: string[];
  /** Yalnızca belirli yapı türlerine uygula (örn. ['mahal'] veya ['kat']) */
  targetNodeTypeCodes?: string[];
  /** Yalnızca belirli mahal türlerine uygula (örn. ['islak_hacim'] -> Banyo & Mutfak) */
  targetMahalTypes?: string[];
  /** Hariç tutulacak yapı öğeleri (alt ağaçlarıyla birlikte hariç tutulur) */
  excludeNodeIds?: string[];
  /** Varsayılan planlanan miktar (veya metadata.area_m2 kullan) */
  defaultPlannedQty?: number;
  useNodeAreaAsPlannedQty?: boolean;
}

export interface MappingPreviewResult {
  targetNodes: StructureNode[];
  excludedCount: number;
  alreadyMappedCount: number;
  newMappingCount: number;
  newLocations: WorkPackageLocation[];
}

function collectSubtreeIds(nodes: StructureNode[], rootIds: string[]): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.status !== 'active' || !n.parent_id) continue;
    const arr = childrenMap.get(n.parent_id) ?? [];
    arr.push(n.id);
    childrenMap.set(n.parent_id, arr);
  }
  const visited = new Set<string>();
  const stack = [...rootIds];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const ch of childrenMap.get(id) ?? []) stack.push(ch);
  }
  return visited;
}

/**
 * Eşleştirme öncesinde etkilenecek konumları, hariç tutulanları ve mükerrerleri hesaplar.
 * Aynı imalatın aynı konumda mükerrer oluşturulmasını kesin olarak engeller.
 */
export function previewWorkMapping(
  req: MappingRuleRequest,
  allNodes: StructureNode[],
  existingLocations: WorkPackageLocation[]
): MappingPreviewResult {
  const activeNodes = allNodes.filter((n) => n.status === 'active' && n.project_id === req.projectId);
  const excludedSet = req.excludeNodeIds?.length
    ? collectSubtreeIds(activeNodes, req.excludeNodeIds)
    : new Set<string>();

  let candidates: StructureNode[] = [];
  if (req.scopeMode === 'all_project') {
    candidates = activeNodes;
  } else if (req.scopeMode === 'subtree' && req.rootNodeId) {
    const subIds = collectSubtreeIds(activeNodes, [req.rootNodeId]);
    candidates = activeNodes.filter((n) => subIds.has(n.id));
  } else if (req.scopeMode === 'selected_nodes') {
    const sel = new Set(req.selectedNodeIds ?? []);
    candidates = activeNodes.filter((n) => sel.has(n.id));
  }

  let excludedCount = 0;
  const filtered: StructureNode[] = [];
  for (const node of candidates) {
    if (excludedSet.has(node.id)) {
      excludedCount++;
      continue;
    }
    if (req.targetNodeTypeCodes?.length && !req.targetNodeTypeCodes.includes(node.node_type_code)) {
      continue;
    }
    if (req.targetMahalTypes?.length) {
      const mt = String(node.metadata?.mahal_type ?? '').toLowerCase();
      if (!req.targetMahalTypes.map((x) => x.toLowerCase()).includes(mt)) continue;
    }
    filtered.push(node);
  }

  const existingSet = new Set(
    existingLocations
      .filter((l) => l.work_package_id === req.workPackage.id)
      .map((l) => l.structure_node_id)
  );

  let alreadyMappedCount = 0;
  const newLocations: WorkPackageLocation[] = [];

  for (const node of filtered) {
    if (existingSet.has(node.id)) {
      alreadyMappedCount++;
      continue;
    }
    const plannedQty =
      req.useNodeAreaAsPlannedQty && Number(node.metadata?.area_m2 ?? 0) > 0
        ? Number(node.metadata.area_m2)
        : Number(req.defaultPlannedQty ?? 1);

    newLocations.push({
      id: `wpl-${req.workPackage.id.slice(0, 6)}-${node.id.slice(0, 8)}`,
      company_id: req.companyId,
      project_id: req.projectId,
      work_package_id: req.workPackage.id,
      structure_node_id: node.id,
      planned_quantity: plannedQty,
      unit: req.workPackage.unit,
      scope_status: 'included',
    });
  }

  return {
    targetNodes: filtered,
    excludedCount,
    alreadyMappedCount,
    newMappingCount: newLocations.length,
    newLocations,
  };
}
