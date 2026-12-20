// ============================================================================
// ŞANTİYE ERP - MERKEZİ HASSAS HESAPLAMA VE YETKİ SERVİSİ
// Kayan nokta hatalarını önlemek için ölçekli tamsayı/decimal yuvarlama kullanır.
// ============================================================================

import type { Profile } from './supabase';
import type {
  ContractDeductionRule,
  ContractPosition,
  ContractPursantajItem,
  ErpRoleKey,
  PositionAnalysisResource,
  RolePermissions,
} from './sozlesmePozTypes';

/** Kuruş hassasiyetinde (2 ondalık) tutarlı yuvarlama */
export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/** Miktar ve birim fiyat hassasiyetinde (4 ondalık) yuvarlama */
export function roundQty(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

/** Türkçe para formatı */
export function fmtCurrencyTR(val: number, currency = 'TRY'): string {
  const safe = Number.isFinite(val) ? val : 0;
  try {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: currency || 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(safe)} ${currency}`;
  }
}

/** Türkçe sayı formatı */
export function fmtNumberTR(val: number, decimals = 2): string {
  const safe = Number.isFinite(val) ? val : 0;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

/** GG.AA.YYYY Türkçe tarih formatı */
export function fmtDateTR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

/** Özel poz numarası üretici (örn: OZL-BET-0001) */
export function generateCustomPozNo(mainGroup: string, existingCount: number): string {
  const prefixMap: Record<string, string> = {
    'İnşaat': 'INS',
    Betonarme: 'BET',
    Mimari: 'MIM',
    Elektrik: 'ELE',
    Mekanik: 'MEK',
    'Altyapı': 'ALT',
    Peyzaj: 'PEY',
    Yol: 'YOL',
    'İşçilik': 'ISC',
    Malzeme: 'MLZ',
    Nakliye: 'NAK',
    Makine: 'MAK',
  };
  const code = prefixMap[mainGroup] || 'OZL';
  return `OZL-${code}-${String(existingCount + 1).padStart(4, '0')}`;
}

/** Otomatik sözleşme numarası üretici */
export function generateContractNo(projectCode: string | undefined, existingCount: number): string {
  const year = new Date().getFullYear();
  const pCode = (projectCode || 'PRJ').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  return `SZL-${pCode}-${year}-${String(existingCount + 1).padStart(3, '0')}`;
}

// ============================================================================
// BİRİM FİYAT ANALİZ HESAPLAMA MOTORU
// ============================================================================
export function calcAnalysisTotals(
  resources: Pick<PositionAnalysisResource, 'quantity' | 'waste_rate' | 'unit_price'>[],
  overheadRate: number,
  profitRate: number,
  profitBasis: 'direct' | 'direct_plus_overhead' = 'direct_plus_overhead'
) {
  let directCost = 0;
  const rowTotals = resources.map((r) => {
    const effectiveQty = roundQty(Number(r.quantity || 0) * (1 + Number(r.waste_rate || 0) / 100));
    const total = roundQty(effectiveQty * Number(r.unit_price || 0));
    directCost = roundQty(directCost + total);
    return total;
  });

  const overheadAmount = roundQty(directCost * (Number(overheadRate || 0) / 100));
  const profitBase = profitBasis === 'direct' ? directCost : roundQty(directCost + overheadAmount);
  const profitAmount = roundQty(profitBase * (Number(profitRate || 0) / 100));
  const calculatedUnitPrice = roundMoney(directCost + overheadAmount + profitAmount);

  return {
    rowTotals,
    directCost: roundMoney(directCost),
    overheadAmount: roundMoney(overheadAmount),
    profitAmount: roundMoney(profitAmount),
    calculatedUnitPrice,
  };
}

// ============================================================================
// SÖZLEŞME POZU / KEŞİF HESAPLAMA MOTORU
// ============================================================================
export function calcContractPositionMetrics(pos: Pick<
  ContractPosition,
  'contract_qty' | 'unit_price' | 'prev_approved_qty' | 'curr_approved_qty'
>) {
  const contractQty = Number(pos.contract_qty || 0);
  const unitPrice = Number(pos.unit_price || 0);
  const prevApproved = Number(pos.prev_approved_qty || 0);
  const currApproved = Number(pos.curr_approved_qty || 0);

  const totalAmount = roundMoney(contractQty * unitPrice);
  const cumulativeQty = roundQty(prevApproved + currApproved);
  const remainingQty = roundQty(contractQty - cumulativeQty);
  const realizationPct = contractQty > 0 ? roundMoney((cumulativeQty / contractQty) * 100) : 0;
  const currPeriodAmount = roundMoney(currApproved * unitPrice);
  const cumulativeAmount = roundMoney(cumulativeQty * unitPrice);
  const isOverLimit = cumulativeQty > contractQty && contractQty > 0;

  return {
    totalAmount,
    cumulativeQty,
    remainingQty,
    realizationPct,
    currPeriodAmount,
    cumulativeAmount,
    isOverLimit,
  };
}

// ============================================================================
// GÖTÜRÜ BEDEL PURSANTAJ HESAPLAMA MOTORU
// ============================================================================
export function calcPursantajSummary(
  contractAmount: number,
  items: Pick<ContractPursantajItem, 'pursantaj_rate' | 'prev_progress_rate' | 'curr_progress_rate'>[]
) {
  let totalPursantajRate = 0;
  let totalPrevAmount = 0;
  let totalCurrAmount = 0;
  let hasOver100 = false;

  const rows = items.map((item) => {
    const pRate = Number(item.pursantaj_rate || 0);
    const prevP = Number(item.prev_progress_rate || 0);
    const currP = Number(item.curr_progress_rate || 0);
    const cumP = roundMoney(prevP + currP);
    if (cumP > 100) hasOver100 = true;

    const groupAmount = roundMoney(contractAmount * (pRate / 100));
    const prevAmount = roundMoney(groupAmount * (prevP / 100));
    const currAmount = roundMoney(groupAmount * (currP / 100));
    const cumAmount = roundMoney(prevAmount + currAmount);

    totalPursantajRate = roundMoney(totalPursantajRate + pRate);
    totalPrevAmount = roundMoney(totalPrevAmount + prevAmount);
    totalCurrAmount = roundMoney(totalCurrAmount + currAmount);

    return {
      groupAmount,
      prevAmount,
      currAmount,
      cumAmount,
      cumProgressRate: cumP,
      isOver100: cumP > 100,
    };
  });

  return {
    rows,
    totalPursantajRate,
    isPursantajValid: Math.abs(totalPursantajRate - 100) < 0.01,
    hasOver100,
    totalPrevAmount,
    totalCurrAmount,
    totalCumAmount: roundMoney(totalPrevAmount + totalCurrAmount),
  };
}

// ============================================================================
// FİYAT FARKI HESAPLAMA MOTORU
// ============================================================================
export function calcPriceAdjustment(params: {
  periodWorkAmount: number;
  baseIndex: number;
  currentIndex: number;
  weightMaterial: number;
  weightLabor: number;
  weightMachinery: number;
  weightOther: number;
  formulaType: 'kamu_pn' | 'ozel_oran';
}) {
  const weightsSum = roundQty(
    Number(params.weightMaterial || 0) +
      Number(params.weightLabor || 0) +
      Number(params.weightMachinery || 0) +
      Number(params.weightOther || 0)
  );
  const isWeightValid = Math.abs(weightsSum - 1) < 0.001;
  const baseIdx = Number(params.baseIndex || 0);
  const currIdx = Number(params.currentIndex || 0);

  if (baseIdx <= 0) {
    return { weightsSum, isWeightValid, pn: 1, adjustmentAmount: 0 };
  }

  const ratio = currIdx / baseIdx;
  const pn =
    params.formulaType === 'kamu_pn'
      ? Number((0.9 * (weightsSum * ratio) + 0.1).toFixed(6))
      : Number((weightsSum * ratio).toFixed(6));

  const adjustmentAmount = roundMoney(Number(params.periodWorkAmount || 0) * (pn - 1));
  return { weightsSum, isWeightValid, pn, adjustmentAmount };
}

// ============================================================================
// KESİNTİ VE VERGİ HESAPLAMA MOTORU (Sıralı, parametrik)
// ============================================================================
export function calcDynamicDeductions(
  currWorkAmount: number,
  kdvRate: number,
  rules: ContractDeductionRule[]
) {
  const kdvAmount = roundMoney(currWorkAmount * (kdvRate / 100));
  const kdvIncludedTotal = roundMoney(currWorkAmount + kdvAmount);

  const sorted = [...rules]
    .filter((r) => r.is_active)
    .sort((a, b) => a.calc_order - b.calc_order);

  let totalDeductions = 0;
  const breakdown = sorted.map((rule) => {
    let amount = 0;
    if (rule.calc_method === 'sabit') {
      amount = roundMoney(Number(rule.fixed_amount || 0));
    } else {
      const base =
        rule.basis === 'kdv_tutari'
          ? kdvAmount
          : rule.basis === 'kdv_dahil_tutar'
            ? kdvIncludedTotal
            : currWorkAmount;
      amount = roundMoney(base * (Number(rule.rate || 0) / 100));
    }
    totalDeductions = roundMoney(totalDeductions + amount);
    return { rule, amount };
  });

  const netPayable = roundMoney(Math.max(0, kdvIncludedTotal - totalDeductions));
  return {
    kdvAmount,
    kdvIncludedTotal,
    totalDeductions,
    netPayable,
    breakdown,
  };
}

// ============================================================================
// ROL VE YETKİ YÖNETİMİ
// ============================================================================
export function resolveErpRole(profile: Profile | null | undefined): ErpRoleKey {
  if (!profile) return 'TEKNIK_OFIS';
  if (profile.role === 'admin') return 'ADMIN';
  const pos = (profile.position || '').toLowerCase();
  if (pos.includes('proje müdür') || pos.includes('proje mudur')) return 'PROJE_MUDURU';
  if (pos.includes('finans')) return 'FINANS';
  if (pos.includes('muhasebe')) return 'MUHASEBE';
  if (pos.includes('satın alma') || pos.includes('satin alma')) return 'SATIN_ALMA';
  if (profile.customer_role === 'sef' || pos.includes('şantiye şef') || pos.includes('santiye sef'))
    return 'SANTIYE_SEFI';
  if (profile.customer_role === 'muteahhit') return 'ADMIN';
  return 'TEKNIK_OFIS';
}

export function getRolePermissions(role: ErpRoleKey): RolePermissions {
  switch (role) {
    case 'ADMIN':
      return {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canApprove: true,
        canExport: true,
        canViewFinancials: true,
        canOverrideQtyLimit: true,
      };
    case 'PROJE_MUDURU':
      return {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: false,
        canApprove: true,
        canExport: true,
        canViewFinancials: true,
        canOverrideQtyLimit: true,
      };
    case 'TEKNIK_OFIS':
      return {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: false,
        canApprove: false,
        canExport: true,
        canViewFinancials: true,
        canOverrideQtyLimit: false,
      };
    case 'FINANS':
    case 'MUHASEBE':
      return {
        canView: true,
        canCreate: false,
        canEdit: true,
        canDelete: false,
        canApprove: true,
        canExport: true,
        canViewFinancials: true,
        canOverrideQtyLimit: false,
      };
    case 'SATIN_ALMA':
      return {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: false,
        canApprove: false,
        canExport: true,
        canViewFinancials: false,
        canOverrideQtyLimit: false,
      };
    case 'SANTIYE_SEFI':
    default:
      return {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: false,
        canApprove: false,
        canExport: false,
        canViewFinancials: false,
        canOverrideQtyLimit: false,
      };
  }
}
