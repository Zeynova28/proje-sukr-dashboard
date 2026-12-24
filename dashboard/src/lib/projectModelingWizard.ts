// ============================================================================
// RAUMOPS ERP — PROJE MODELLEME 3 ADIMLI SİHİRBAZ DOĞRULAMA & KART SAĞLIĞI MOTORU
// Sabit varlık kimlikleri, revizyon ağacı (Rev. 0 -> Rev. 1), kilit koruması ve
// yalnızca iskelet kopyalama (metraj/hakediş geçmişi ASLA taşınmaz).
// ============================================================================

import { getVisibleNavTreeForRole, type NavGroupId } from './navTreeV2';

export type DefaultUnitSystem = 'm²' | 'm³' | 'mtül' | 'adet';

export type ProjectTypeOption =
  | 'konut'
  | 'ticari'
  | 'karma'
  | 'endustriyel'
  | 'altyapi'
  | 'otel'
  | 'hastane'
  | 'villa';

export interface ProjectWizardBlockSpec {
  name: string;
  basement_floors: number;
  normal_floors: number;
  has_roof_floor: boolean;
  units_per_floor: number;
}

export interface ProjectWizardInput {
  // Adım 1 — Temel Bilgiler
  project_code: string;
  project_name: string;
  project_type: ProjectTypeOption | '';
  city: string;
  district: string;
  start_date: string;
  end_date: string;
  source_project_id?: string | null;

  // Adım 2 — Blok, Kat ve Mahal İskeleti
  blocks: ProjectWizardBlockSpec[];
  default_unit_system: DefaultUnitSystem | '';
  import_file?: {
    name: string;
    size_bytes: number;
  } | null;

  // Adım 3 — Sözleşme & Çalışma Takvimi
  linked_contract_id?: string | null;
  work_days: number[]; // 1=Pzt .. 7=Paz
  shift_hours: number;
}

export interface WizardValidationResult {
  ok: boolean;
  stepErrors: {
    step1: Record<string, string>;
    step2: Record<string, string>;
    step3: Record<string, string>;
  };
  warnings: string[];
  summary: {
    total_blocks: number;
    total_floors: number;
    total_units: number;
  };
}

const PROJECT_CODE_RE = /^[A-Z0-9-]{3,15}$/;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_UNIT_SYSTEMS = new Set<string>(['m²', 'm³', 'mtül', 'adet']);
const ALLOWED_IMPORT_EXT = /\.(csv|xlsx)$/i;

export function validateProjectWizard(
  input: ProjectWizardInput,
  existingCodes: Set<string> = new Set()
): WizardValidationResult {
  const step1: Record<string, string> = {};
  const step2: Record<string, string> = {};
  const step3: Record<string, string> = {};
  const warnings: string[] = [];

  // ADIM 1
  const code = (input.project_code || '').trim().toUpperCase();
  if (!PROJECT_CODE_RE.test(code)) {
    step1.project_code = 'Proje kodu 3-15 karakter, yalnızca büyük harf, rakam ve tire (-) olmalıdır (örn: PRJ-01).';
  } else if (existingCodes.has(code)) {
    step1.project_code = `"${code}" proje kodu zaten kullanılıyor; benzersiz bir kod girin.`;
  }

  const name = (input.project_name || '').trim();
  if (name.length < 3 || name.length > 100) {
    step1.project_name = 'Proje adı 3 ile 100 karakter arasında olmalıdır.';
  }

  if (!input.project_type) {
    step1.project_type = 'Proje türü seçimi zorunludur.';
  }

  if (!input.city?.trim() || !input.district?.trim()) {
    step1.location = 'İl ve ilçe bilgisi zorunludur.';
  }

  if (!input.start_date || !input.end_date) {
    step1.dates = 'Başlangıç ve bitiş tarihleri zorunludur.';
  } else if (new Date(input.end_date).getTime() <= new Date(input.start_date).getTime()) {
    step1.dates = 'Bitiş tarihi başlangıç tarihinden sonra olmalıdır.';
  }

  if (input.source_project_id) {
    warnings.push('Kaynak projeden yalnızca yapı iskeleti kopyalanır; metraj ve hakediş geçmişi taşınmaz.');
  }

  // ADIM 2
  let totalFloors = 0;
  let totalUnits = 0;
  if (!Array.isArray(input.blocks) || input.blocks.length === 0) {
    step2.blocks = 'En az 1 blok tanımlanmalıdır.';
  } else {
    const blockNames = new Set<string>();
    for (let i = 0; i < input.blocks.length; i++) {
      const b = input.blocks[i];
      const bn = (b.name || '').trim().toUpperCase();
      if (!bn) {
        step2.blocks = `Blok #${i + 1} adı boş bırakılamaz.`;
        break;
      }
      if (blockNames.has(bn)) {
        step2.blocks = `"${b.name}" blok adı mükerrer; her blok benzersiz olmalıdır.`;
        break;
      }
      blockNames.add(bn);

      if (!Number.isInteger(b.basement_floors) || b.basement_floors < 0 || b.basement_floors > 10) {
        step2.blocks = `${b.name}: Bodrum kat sayısı 0–10 arasında tam sayı olmalıdır.`;
        break;
      }
      if (!Number.isInteger(b.normal_floors) || b.normal_floors < 1 || b.normal_floors > 100) {
        step2.blocks = `${b.name}: Normal kat sayısı 1–100 arasında tam sayı olmalıdır.`;
        break;
      }
      if (!Number.isInteger(b.units_per_floor) || b.units_per_floor < 1 || b.units_per_floor > 50) {
        step2.blocks = `${b.name}: Kat başına bağımsız bölüm sayısı 1–50 arasında olmalıdır.`;
        break;
      }
      const floorsForBlock = b.basement_floors + 1 + b.normal_floors + (b.has_roof_floor ? 1 : 0);
      totalFloors += floorsForBlock;
      totalUnits += floorsForBlock * b.units_per_floor;
    }
  }

  if (!ALLOWED_UNIT_SYSTEMS.has(input.default_unit_system)) {
    step2.default_unit_system = 'Varsayılan birim sistemi (m², m³, mtül, adet) seçimi zorunludur.';
  }

  if (input.import_file) {
    if (!ALLOWED_IMPORT_EXT.test(input.import_file.name)) {
      step2.import_file = 'Yalnızca .csv veya .xlsx dosyaları desteklenir.';
    } else if (input.import_file.size_bytes > MAX_IMPORT_BYTES) {
      step2.import_file = 'İçe aktarım dosyası en fazla 5 MB olabilir.';
    }
  }

  // ADIM 3
  if (!Array.isArray(input.work_days) || input.work_days.length === 0) {
    step3.work_days = 'SLA takvimi için en az 1 çalışma günü seçilmelidir.';
  }
  if (!Number.isFinite(input.shift_hours) || input.shift_hours <= 0 || input.shift_hours > 24) {
    step3.shift_hours = 'Günlük vardiya süresi 1–24 saat arasında olmalıdır.';
  }
  if (!input.linked_contract_id) {
    warnings.push('Sözleşme eşleşmedi: Proje oluşturulabilir ancak hakediş öncesi sözleşme bağlanmalıdır.');
  }

  const ok =
    Object.keys(step1).length === 0 &&
    Object.keys(step2).length === 0 &&
    Object.keys(step3).length === 0;

  return {
    ok,
    stepErrors: { step1, step2, step3 },
    warnings,
    summary: {
      total_blocks: input.blocks.length,
      total_floors: totalFloors,
      total_units: totalUnits,
    },
  };
}

export interface ProjectCardHealthInput {
  hasContract: boolean;
  missingUnitSpacesCount: number;
  floorCount: number;
  currentRevisionNo: number;
  lockedHakedisCount: number;
}

export interface ProjectCardHealth {
  missing_definition_count: number;
  missing_reasons: string[];
  revision_label: string;
  is_structure_locked: boolean;
  can_delete_or_split: boolean;
}

export function computeProjectCardHealth(input: ProjectCardHealthInput): ProjectCardHealth {
  const missing_reasons: string[] = [];
  if (!input.hasContract) missing_reasons.push('Sözleşme eşleşmemiş');
  if (input.floorCount === 0) missing_reasons.push('Kat/Blok kırılımı tanımlanmamış');
  if (input.missingUnitSpacesCount > 0) {
    missing_reasons.push(`${input.missingUnitSpacesCount} mahalde birim/alan eksik`);
  }

  const isLocked = input.lockedHakedisCount > 0;
  return {
    missing_definition_count: missing_reasons.length,
    missing_reasons,
    revision_label: `Rev. ${Math.max(0, input.currentRevisionNo)}`,
    is_structure_locked: isLocked,
    can_delete_or_split: !isLocked,
  };
}

export function buildSkeletonPreview(blocks: ProjectWizardBlockSpec[]): Array<{
  blockName: string;
  floors: Array<{ code: string; name: string; sort_order: number; unitCount: number }>;
}> {
  return blocks.map((b) => {
    const floors: Array<{ code: string; name: string; sort_order: number; unitCount: number }> = [];
    let order = 0;
    for (let k = b.basement_floors; k >= 1; k--) {
      floors.push({ code: `B${k}`, name: `${b.name} — Bodrum ${k}`, sort_order: order++, unitCount: b.units_per_floor });
    }
    floors.push({ code: 'Z', name: `${b.name} — Zemin Kat`, sort_order: order++, unitCount: b.units_per_floor });
    for (let n = 1; n <= b.normal_floors; n++) {
      floors.push({ code: `K${n}`, name: `${b.name} — ${n}. Kat`, sort_order: order++, unitCount: b.units_per_floor });
    }
    if (b.has_roof_floor) {
      floors.push({ code: 'C', name: `${b.name} — Çatı Katı`, sort_order: order++, unitCount: b.units_per_floor });
    }
    return { blockName: b.name, floors };
  });
}

// ============================================================================
// V1 3 ADIMLI PROJE AÇILIŞI (/api/v1/projects), TOPLU CSV YAPIŞTIRMA,
// PASİFLEŞTİRME, BAĞLAM SENKRONİZASYONU VE AUDIT_LOGS ŞABLONU
// ============================================================================

export const PROJECT_CONTEXT_CHANGED_EVENT = 'raumops:project-context-changed';
export const ACTIVE_PROJECT_STORAGE_KEY = 'raumops_active_project_id';

export type ProjectPeriodType = 'MONTHLY' | 'BIWEEKLY';
export type ProjectLifecycleStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type HierarchyUnitType = 'APARTMENT' | 'COMMERCIAL' | 'COMMON' | 'AREA';

export interface HierarchyUnitSpec {
  unit_code: string;
  unit_type: HierarchyUnitType;
  name: string;
}

export interface HierarchyFloorSpec {
  floor_code: string;
  name: string;
  sort_order: number;
  units: HierarchyUnitSpec[];
}

export interface HierarchyBlockSpec {
  block_code: string;
  name: string;
  sort_order: number;
  floors: HierarchyFloorSpec[];
}

export interface ProjectV1ImportStep {
  mode: 'NONE' | 'BOQ_IMPORT' | 'OPENING_IMPORT';
  contract_no?: string;
  opening_cumulative_amount?: number;
  opening_advance_balance?: number;
  opening_retention_balance?: number;
}

export interface ProjectV1OnboardingInput {
  project_code: string;
  name: string;
  location_text?: string;
  period_type: ProjectPeriodType;
  default_sla_hours: number;
  status: 'DRAFT' | 'ACTIVE';
  blocks: HierarchyBlockSpec[];
  bulk_csv?: string;
  import_step?: ProjectV1ImportStep;
}

export interface ProjectV1ValidationResult {
  ok: boolean;
  stepErrors: {
    step1: Record<string, string>;
    step2: Record<string, string>;
    step3: Record<string, string>;
  };
  normalizedBlocks: HierarchyBlockSpec[];
  summary: {
    total_blocks: number;
    total_floors: number;
    total_units: number;
  };
}

const ALLOWED_UNIT_TYPES = new Set<string>(['APARTMENT', 'COMMERCIAL', 'COMMON', 'AREA']);

export function parseBulkHierarchyCsv(rawText: string): {
  blocks: HierarchyBlockSpec[];
  errors: string[];
} {
  const errors: string[] = [];
  const blockMap = new Map<string, HierarchyBlockSpec>();
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    const delim = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cols = line.split(delim).map((c) => c.trim());

    // Başlık satırını atla
    if (idx === 0 && cols[0].toLowerCase().includes('block')) continue;

    if (cols.length < 7) {
      errors.push(`Satır ${idx + 1}: En az 7 sütun gerekli (block_code, block_name, floor_code, floor_name, unit_code, unit_type, unit_name).`);
      continue;
    }

    const [rawBlockCode, blockName, rawFloorCode, floorName, rawUnitCode, rawUnitType, unitName] = cols;
    const blockCode = rawBlockCode.toUpperCase();
    const floorCode = rawFloorCode.toUpperCase();
    const unitCode = rawUnitCode.toUpperCase();
    const unitType = (rawUnitType || 'AREA').toUpperCase();

    if (!blockCode || !floorCode || !unitCode) {
      errors.push(`Satır ${idx + 1}: Blok, kat ve mahal kodları zorunludur.`);
      continue;
    }

    if (!ALLOWED_UNIT_TYPES.has(unitType)) {
      errors.push(`Satır ${idx + 1}: Geçersiz mahal türü "${unitType}" (APARTMENT|COMMERCIAL|COMMON|AREA).`);
      continue;
    }

    let blk = blockMap.get(blockCode);
    if (!blk) {
      blk = {
        block_code: blockCode,
        name: blockName || blockCode,
        sort_order: blockMap.size + 1,
        floors: [],
      };
      blockMap.set(blockCode, blk);
    }

    let flr = blk.floors.find((f) => f.floor_code === floorCode);
    if (!flr) {
      flr = {
        floor_code: floorCode,
        name: floorName || floorCode,
        sort_order: blk.floors.length,
        units: [],
      };
      blk.floors.push(flr);
    }

    if (flr.units.some((u) => u.unit_code === unitCode)) {
      errors.push(`Satır ${idx + 1}: Mükerrer mahal kodu "${blockCode}/${floorCode}/${unitCode}".`);
      continue;
    }

    flr.units.push({
      unit_code: unitCode,
      unit_type: unitType as HierarchyUnitType,
      name: unitName || unitCode,
    });
  }

  return { blocks: Array.from(blockMap.values()), errors };
}

export function validateProjectV1Onboarding(
  input: ProjectV1OnboardingInput,
  existingCodes: Set<string> = new Set()
): ProjectV1ValidationResult {
  const step1: Record<string, string> = {};
  const step2: Record<string, string> = {};
  const step3: Record<string, string> = {};

  const code = (input.project_code || '').trim().toUpperCase();
  if (!PROJECT_CODE_RE.test(code)) {
    step1.project_code = 'Proje kodu 3-15 karakter, büyük harf/rakam/tire olmalıdır (örn: PRJ-01).';
  } else if (existingCodes.has(code)) {
    step1.project_code = `"${code}" proje kodu zaten kayıtlı; benzersiz olmalıdır.`;
  }

  const name = (input.name || '').trim();
  if (name.length < 3 || name.length > 160) {
    step1.name = 'Proje adı 3 ile 160 karakter arasında olmalıdır.';
  }

  if (input.period_type !== 'MONTHLY' && input.period_type !== 'BIWEEKLY') {
    step1.period_type = 'Dönem tipi MONTHLY veya BIWEEKLY olmalıdır.';
  }

  if (!Number.isFinite(input.default_sla_hours) || input.default_sla_hours <= 0) {
    step1.default_sla_hours = 'Varsayılan SLA süresi 0’dan büyük pozitif saat olmalıdır.';
  }

  let normalizedBlocks: HierarchyBlockSpec[] = Array.isArray(input.blocks) ? input.blocks : [];
  if (input.bulk_csv && input.bulk_csv.trim().length > 0) {
    const csvRes = parseBulkHierarchyCsv(input.bulk_csv);
    if (csvRes.errors.length > 0) {
      step2.bulk_csv = csvRes.errors.join(' ');
    }
    normalizedBlocks = csvRes.blocks;
  }

  let totalFloors = 0;
  let totalUnits = 0;
  if (normalizedBlocks.length === 0) {
    step2.blocks = 'En az 1 blok ve kat kırılımı tanımlanmalıdır.';
  } else {
    const seenBlockCodes = new Set<string>();
    for (const blk of normalizedBlocks) {
      const bc = (blk.block_code || '').trim().toUpperCase();
      if (!bc || seenBlockCodes.has(bc)) {
        step2.blocks = `Geçersiz veya mükerrer blok kodu: "${bc}".`;
        break;
      }
      seenBlockCodes.add(bc);
      const seenFloorCodes = new Set<string>();
      for (const flr of blk.floors ?? []) {
        const fc = (flr.floor_code || '').trim().toUpperCase();
        if (!fc || seenFloorCodes.has(fc)) {
          step2.floors = `Blok "${bc}" içinde geçersiz veya mükerrer kat kodu: "${fc}".`;
          break;
        }
        seenFloorCodes.add(fc);
        totalFloors += 1;
        const seenUnitCodes = new Set<string>();
        for (const u of flr.units ?? []) {
          const uc = (u.unit_code || '').trim().toUpperCase();
          if (!uc || seenUnitCodes.has(uc)) {
            step2.units = `Kat "${bc}/${fc}" içinde geçersiz veya mükerrer mahal kodu: "${uc}".`;
            break;
          }
          seenUnitCodes.add(uc);
          totalUnits += 1;
        }
      }
    }
  }

  // Adım 3 — Sözleşme/Keşif import veya Devir fişi negatif tutar kontrolü
  if (input.import_step) {
    const imp = input.import_step;
    if (imp.opening_cumulative_amount !== undefined && imp.opening_cumulative_amount < 0) {
      step3.opening_cumulative_amount = 'Açılış kümülatif tutarı negatif olamaz.';
    }
    if (imp.opening_advance_balance !== undefined && imp.opening_advance_balance < 0) {
      step3.opening_advance_balance = 'Devir avans bakiyesi negatif olamaz.';
    }
    if (imp.opening_retention_balance !== undefined && imp.opening_retention_balance < 0) {
      step3.opening_retention_balance = 'Devir teminat bakiyesi negatif olamaz.';
    }
  }

  const ok =
    Object.keys(step1).length === 0 &&
    Object.keys(step2).length === 0 &&
    Object.keys(step3).length === 0;

  return {
    ok,
    stepErrors: { step1, step2, step3 },
    normalizedBlocks,
    summary: {
      total_blocks: normalizedBlocks.length,
      total_floors: totalFloors,
      total_units: totalUnits,
    },
  };
}

export function softDeactivateHierarchyNode(params: {
  nodeType: 'block' | 'floor' | 'unit';
  nodeId: string;
  lockedHakedisCount: number;
  reason: string;
}):
  | { ok: true; nodeType: 'block' | 'floor' | 'unit'; preservedId: string; is_cancelled: true; reason: string }
  | { ok: false; code: 'LOCKED_STRUCTURE_CANNOT_DEACTIVATE' | 'REASON_REQUIRED'; error: string } {
  if (params.lockedHakedisCount > 0) {
    return {
      ok: false,
      code: 'LOCKED_STRUCTURE_CANNOT_DEACTIVATE',
      error: `Onaylı/kilitli hakedişe bağlı ${params.nodeType} (${params.nodeId}) silinemez veya pasifleştirilemez.`,
    };
  }
  if (!params.reason || params.reason.trim().length < 3) {
    return {
      ok: false,
      code: 'REASON_REQUIRED',
      error: 'Pasifleştirme gerekçesi en az 3 karakter olmalıdır.',
    };
  }
  return {
    ok: true,
    nodeType: params.nodeType,
    preservedId: params.nodeId,
    is_cancelled: true,
    reason: params.reason.trim(),
  };
}

export interface ProjectContextSyncPayload {
  project_id: string;
  project_code: string;
  project_name: string;
  period_no: number;
  period_type: ProjectPeriodType;
  default_sla_hours: number;
  role: string;
  visible_nav_group_ids: NavGroupId[];
  entry_url: string;
}

export function buildProjectContextSyncPayload(params: {
  projectId: string;
  projectCode: string;
  projectName: string;
  periodNo: number;
  periodType: ProjectPeriodType;
  defaultSlaHours: number;
  role: string;
}): ProjectContextSyncPayload {
  const visibleGroups = getVisibleNavTreeForRole(params.role);
  return {
    project_id: params.projectId,
    project_code: params.projectCode,
    project_name: params.projectName,
    period_no: Math.max(1, params.periodNo),
    period_type: params.periodType,
    default_sla_hours: params.defaultSlaHours,
    role: params.role,
    visible_nav_group_ids: visibleGroups.map((g) => g.id),
    entry_url: `/panel?project_id=${encodeURIComponent(params.projectId)}&period_no=${Math.max(1, params.periodNo)}`,
  };
}

export function dispatchProjectContextSync(payload: ProjectContextSyncPayload): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, payload.project_id);
  window.dispatchEvent(new CustomEvent(PROJECT_CONTEXT_CHANGED_EVENT, { detail: payload }));
}

export interface ProjectAuditRecordTemplate {
  company_id: string;
  project_id: string;
  actor_id: string;
  entity_type: 'projects';
  entity_id: string;
  action: 'CREATE_PROJECT' | 'REVISION_PROJECT' | 'DEACTIVATE_HIERARCHY';
  outcome: 'allowed';
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown>;
  changed_fields: string[] | null;
}

export function buildProjectAuditRecord(params: {
  action: 'CREATE_PROJECT' | 'REVISION_PROJECT' | 'DEACTIVATE_HIERARCHY';
  companyId: string;
  projectId: string;
  actorId: string;
  beforeData?: Record<string, unknown> | null;
  afterData: Record<string, unknown>;
}): ProjectAuditRecordTemplate {
  let changedFields: string[] | null = null;
  if (params.beforeData) {
    const keys = new Set([...Object.keys(params.beforeData), ...Object.keys(params.afterData)]);
    changedFields = Array.from(keys).filter(
      (k) => JSON.stringify(params.beforeData?.[k]) !== JSON.stringify(params.afterData[k])
    );
  }
  return {
    company_id: params.companyId,
    project_id: params.projectId,
    actor_id: params.actorId,
    entity_type: 'projects',
    entity_id: params.projectId,
    action: params.action,
    outcome: 'allowed',
    before_data: params.beforeData ?? null,
    after_data: params.afterData,
    changed_fields: changedFields,
  };
}
