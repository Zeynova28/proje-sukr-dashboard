// ============================================================================
// RAUMOPS ERP — PROJE MODELLEME 3 ADIMLI SİHİRBAZ DOĞRULAMA & KART SAĞLIĞI MOTORU
// Sabit varlık kimlikleri, revizyon ağacı (Rev. 0 -> Rev. 1), kilit koruması ve
// yalnızca iskelet kopyalama (metraj/hakediş geçmişi ASLA taşınmaz).
// ============================================================================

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
