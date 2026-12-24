// ============================================================================
// RAUMOPS ERP — ADIM 8: SÖZLEŞME POZLARI, KEŞİF CETVELİ, İLAVE/EKSİLEN İŞ & SINIR MOTORU
// - Kütüphane snapshot (kütüphane güncellenince sözleşme pozu değişmez)
// - Götürü pursantaj %100 & keşif toplamı = sözleşme bedeli (±0,01 TL) kapısı
// - 4735 md.24 & YİGŞ md.21-22 parametrik sınır motoru (ek kesin teminat + %80 iş eksilişi)
// - Taşeron kârlılık hesabı + taşeron rolüne işveren fiyat gizleme
// ============================================================================

import { roundMoney, roundQty } from './sozlesmePozCalc';
import { normalizePozCode, normalizeUnitStrict } from './normalize';
import type { UnifiedRole } from './rbac';

export type PositionOrigin = 'sozlesme' | 'ilave_is' | 'eksilis' | 'yeni_birim_fiyat';
export type NewUnitPriceStatus = 'taslak' | 'teknik_kontrol' | 'onaylandi' | 'reddedildi' | 'iptal';

export interface ContractPositionRow {
  id: string;
  contract_id: string;
  row_no?: number;
  work_group?: string;
  poz_no: string;
  name: string;
  unit: string;
  position_origin: PositionOrigin;
  part_type?: 'birim_fiyat' | 'goturu_bedel'; // Karma sözleşmelerde kısım bazlı sınır için
  initial_qty?: number;
  change_qty?: number;
  contract_qty: number;
  realized_qty?: number;
  unit_price: number;
  library_unit_price?: number | null;
  library_source_period?: string;
  price_diff_reason?: string;
  cumulative_qty?: number;
  overrun_limit_pct?: number;
  parent_employer_position_id?: string | null;
  employer_unit_price?: number | null;
  pursantaj_rate?: number;
  row_version?: number;
  is_cancelled?: boolean;
}

export interface ContractPositionsSummary {
  originalTotal: number;
  extraWorkTotal: number;
  deductionWorkTotal: number;
  newUnitPriceTotal: number;
  grandTotal: number;
  netChangePct: number;
  exceedsWorkIncreaseLimit: boolean;
}

/** Poz satırının 5 sütunlu defteri: İlk | Değişiklik | Güncel | Gerçekleşen | Kalan */
export function computePositionLedger(row: ContractPositionRow) {
  const initialQty = roundQty(Number(row.initial_qty ?? (row.position_origin === 'sozlesme' ? row.contract_qty : 0)));
  const changeQty = roundQty(
    Number(row.change_qty ?? (row.position_origin === 'sozlesme' ? 0 : row.contract_qty))
  );
  const currentQty = roundQty(initialQty + changeQty);
  const realizedQty = roundQty(Number(row.realized_qty ?? row.cumulative_qty ?? 0));
  const remainingQty = roundQty(currentQty - realizedQty);
  const currentAmount = roundMoney(currentQty * Number(row.unit_price || 0));
  const libraryDiff =
    row.library_unit_price !== null && row.library_unit_price !== undefined
      ? roundMoney(Number(row.unit_price || 0) - Number(row.library_unit_price))
      : 0;
  return { initialQty, changeQty, currentQty, realizedQty, remainingQty, currentAmount, libraryDiff };
}

/** Kütüphane pozundan bağımsız kopya (snapshot) üretir; kütüphane güncellenince sözleşme pozu etkilenmez */
export function snapshotFromLibraryPosition(
  libPos: { id: string; poz_no: string; name: string; unit: string; unit_price: number; source_period: string },
  contractId: string,
  contractQty: number,
  overrideUnitPrice?: number,
  priceDiffReason?: string
): { ok: true; row: ContractPositionRow; priceDiff: number } | { ok: false; error: string } {
  const finalPrice = overrideUnitPrice !== undefined ? Number(overrideUnitPrice) : Number(libPos.unit_price);
  const diff = roundMoney(finalPrice - Number(libPos.unit_price));
  if (diff !== 0 && (!priceDiffReason || priceDiffReason.trim().length < 3)) {
    return {
      ok: false,
      error: 'Sözleşme birim fiyatı kütüphane fiyatından farklı olduğunda fark gerekçesi (en az 3 karakter) zorunludur.',
    };
  }
  return {
    ok: true,
    priceDiff: diff,
    row: {
      id: `cp-${libPos.id}`,
      contract_id: contractId,
      poz_no: libPos.poz_no,
      name: libPos.name,
      unit: libPos.unit,
      position_origin: 'sozlesme',
      initial_qty: roundQty(contractQty),
      change_qty: 0,
      contract_qty: roundQty(contractQty),
      realized_qty: 0,
      unit_price: roundQty(finalPrice),
      library_unit_price: roundQty(libPos.unit_price),
      library_source_period: libPos.source_period,
      price_diff_reason: priceDiffReason?.trim() || '',
      row_version: 1,
    },
  };
}

/** Onaya gönderme kapısı: Keşif toplamı = Sözleşme bedeli (±0,01 TL) & Götürüde pursantaj = %100 */
export function validateDiscoveryBeforeApproval(input: {
  contractType: 'birim_fiyat' | 'goturu_bedel' | 'karma';
  contractAmount: number;
  rows: ContractPositionRow[];
  toleranceTl?: number;
}): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const active = input.rows.filter((r) => !r.is_cancelled);
  if (active.length === 0) {
    errors.push('Keşif cetvelinde en az bir aktif poz bulunmalıdır.');
    return { ok: false, errors };
  }

  const tol = input.toleranceTl ?? 0.01;
  const discoveryTotal = roundMoney(
    active.reduce((s, r) => s + roundMoney(roundQty(r.contract_qty) * Number(r.unit_price || 0)), 0)
  );
  const diff = roundMoney(discoveryTotal - roundMoney(input.contractAmount));
  if (Math.abs(diff) > tol) {
    errors.push(
      `Keşif toplamı (${discoveryTotal.toFixed(2)} TL) sözleşme bedeliyle (${input.contractAmount.toFixed(2)} TL) uyuşmuyor (fark: ${diff.toFixed(2)} TL).`
    );
  }

  if (input.contractType === 'goturu_bedel') {
    const pctSum = roundMoney(active.reduce((s, r) => s + Number(r.pursantaj_rate || 0), 0));
    if (Math.abs(pctSum - 100) > 0.01) {
      errors.push(`Götürü bedel sözleşmede pursantaj toplamı %100 olmalıdır (mevcut: %${pctSum.toFixed(2)}).`);
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

/** 4735 md.24 + YİGŞ md.21-22 parametrik sınır, ek kesin teminat ve %80 iş eksilişi motoru */
export interface WorkChangeLimitParams {
  sector: 'kamu' | 'ozel';
  contractType: 'birim_fiyat' | 'goturu_bedel' | 'karma';
  initialTotal: number;
  currentTotal: number;
  // Karma sözleşme kısım tutarları (opsiyonel)
  goturuInitialTotal?: number;
  goturuCurrentTotal?: number;
  birimInitialTotal?: number;
  birimCurrentTotal?: number;
  // DB / sözleşme parametreleri (kodda uydurma yok)
  kamuGoturuLimitPct?: number; // Başlangıç parametresi: 10
  kamuBirimLimitPct?: number;  // Başlangıç parametresi: 20
  kamuAuthorizedMaxPct?: number; // Başlangıç parametresi: 40
  specialContractLimitPct?: number;
  additionalBondRatePct?: number; // Başlangıç parametresi: 6 (ek kesin teminat)
  warningRatio?: number; // Varsayılan 0.80 (%80 sınıra yaklaşma uyarısı)
  hasAuthorizedDecision?: boolean;
  authorizedDecisionReason?: string;
}

export function evaluateWorkChangeLimits(p: WorkChangeLimitParams): {
  appliedRuleLabel: string;
  increasePct: number;
  effectiveLimitPct: number;
  remainingLimitPct: number;
  approachingLimit: boolean;
  blocked: boolean;
  blockReason?: string;
  additionalPerformanceBond: number;
  below80DecreaseRule: boolean;
  decreaseCompensationEstimate: number;
} {
  const initial = roundMoney(p.initialTotal);
  const current = roundMoney(p.currentTotal);
  const delta = roundMoney(current - initial);
  const increasePct = initial > 0 ? roundMoney((delta / initial) * 100) : 0;
  const warnRatio = p.warningRatio ?? 0.8;

  let effectiveLimitPct = 0;
  let appliedRuleLabel = '';
  let blocked = false;
  let blockReason: string | undefined;

  if (p.sector === 'ozel') {
    effectiveLimitPct = Number(p.specialContractLimitPct ?? 20);
    appliedRuleLabel = `Özel Sözleşme Maddesi (%${effectiveLimitPct})`;
    if (increasePct > effectiveLimitPct && !p.authorizedDecisionReason?.trim()) {
      blocked = true;
      blockReason = `Özel sözleşme iş artışı sınırı (%${effectiveLimitPct}) aşıldı (%${increasePct}); yetkili gerekçesi zorunludur.`;
    }
  } else if (p.contractType === 'goturu_bedel') {
    effectiveLimitPct = Number(p.kamuGoturuLimitPct ?? 10);
    appliedRuleLabel = `4735 md.24 / YİGŞ md.21 — Götürü Bedel %${effectiveLimitPct} (DOĞRULANMADI/Parametrik)`;
    if (increasePct > effectiveLimitPct && !p.authorizedDecisionReason?.trim()) {
      blocked = true;
      blockReason = `Kamu götürü bedel iş artışı sınırı (%${effectiveLimitPct}) aşıldı (%${increasePct}).`;
    }
  } else if (p.contractType === 'birim_fiyat') {
    const baseLim = Number(p.kamuBirimLimitPct ?? 20);
    const maxLim = Number(p.kamuAuthorizedMaxPct ?? 40);
    effectiveLimitPct = p.hasAuthorizedDecision ? maxLim : baseLim;
    appliedRuleLabel = p.hasAuthorizedDecision
      ? `4735 md.24 / YİGŞ md.21 — Birim Fiyat Yetkili Karar %${maxLim} (DOĞRULANMADI/Parametrik)`
      : `4735 md.24 / YİGŞ md.21 — Birim Fiyat %${baseLim} (DOĞRULANMADI/Parametrik)`;
    if (increasePct > effectiveLimitPct) {
      blocked = true;
      blockReason = p.hasAuthorizedDecision
        ? `Azami yetkili karar sınırı (%${maxLim}) aşıldı (%${increasePct}).`
        : `Kamu birim fiyat %${baseLim} sınırı aşıldı (%${increasePct}); %${maxLim}'a kadar yetkili karar ve gerekçe gerekir.`;
    }
  } else {
    // Karma: kısım bazında ayrı değerlendir
    const gLim = Number(p.kamuGoturuLimitPct ?? 10);
    const bLim = p.hasAuthorizedDecision ? Number(p.kamuAuthorizedMaxPct ?? 40) : Number(p.kamuBirimLimitPct ?? 20);
    const gPct = p.goturuInitialTotal ? roundMoney(((Number(p.goturuCurrentTotal || 0) - p.goturuInitialTotal) / p.goturuInitialTotal) * 100) : 0;
    const bPct = p.birimInitialTotal ? roundMoney(((Number(p.birimCurrentTotal || 0) - p.birimInitialTotal) / p.birimInitialTotal) * 100) : 0;
    effectiveLimitPct = bLim;
    appliedRuleLabel = `4735 md.24 / YİGŞ md.21 — Karma Kısım Bazlı (Götürü %${gLim} / Birim %${bLim} — DOĞRULANMADI/Parametrik)`;
    if (gPct > gLim) {
      blocked = true;
      blockReason = `Karma sözleşme götürü kısım artışı (%${gPct}) sınırı (%${gLim}) aşıyor.`;
    } else if (bPct > bLim) {
      blocked = true;
      blockReason = `Karma sözleşme birim fiyat kısım artışı (%${bPct}) sınırı (%${bLim}) aşıyor.`;
    }
  }

  const remainingLimitPct = roundMoney(Math.max(0, effectiveLimitPct - Math.max(0, increasePct)));
  const approachingLimit = !blocked && increasePct >= effectiveLimitPct * warnRatio && increasePct > 0;

  // Ek kesin teminat: onaylı net iş artışı üzerinden (varsayılan %6 parametrik)
  const bondRate = Number(p.additionalBondRatePct ?? 6);
  const additionalPerformanceBond = delta > 0 ? roundMoney(delta * (bondRate / 100)) : 0;

  // %80 altı iş eksilişi ve %5 tazminat tahmini (4735 md.24 / YİGŞ md.21)
  const threshold80 = roundMoney(initial * 0.8);
  const below80DecreaseRule = p.sector === 'kamu' && initial > 0 && current < threshold80;
  const decreaseCompensationEstimate = below80DecreaseRule
    ? roundMoney((threshold80 - current) * 0.05)
    : 0;

  return {
    appliedRuleLabel,
    increasePct,
    effectiveLimitPct,
    remainingLimitPct,
    approachingLimit,
    blocked,
    blockReason,
    additionalPerformanceBond,
    below80DecreaseRule,
    decreaseCompensationEstimate,
  };
}

/** Taşeron pozunun işveren pozuna göre birim fiyat kârlılığı */
export function computeSubcontractorMargin(input: {
  employerUnitPrice: number;
  subcontractorUnitPrice: number;
  qty: number;
}): { unitMarginTl: number; unitMarginPct: number; totalMarginTl: number } {
  const emp = Number(input.employerUnitPrice || 0);
  const sub = Number(input.subcontractorUnitPrice || 0);
  const unitMarginTl = roundMoney(emp - sub);
  const unitMarginPct = emp > 0 ? roundMoney((unitMarginTl / emp) * 100) : 0;
  const totalMarginTl = roundMoney(unitMarginTl * roundQty(Number(input.qty || 0)));
  return { unitMarginTl, unitMarginPct, totalMarginTl };
}

/** KURAL: Taşeron rolü işveren birim fiyatlarını ve kârlılık marjını ASLA göremez */
export function redactEmployerPricesForRole<T extends { employer_unit_price?: number | null; unit_margin_tl?: number; unit_margin_pct?: number }>(
  role: UnifiedRole,
  rows: T[]
): T[] {
  if (role !== 'taseron') return rows;
  return rows.map((r) => {
    const copy = { ...r };
    delete copy.employer_unit_price;
    delete copy.unit_margin_tl;
    delete copy.unit_margin_pct;
    return copy;
  });
}

export function computeContractPositionTotals(
  rows: ContractPositionRow[],
  workIncreaseLimitPct = 20
): ContractPositionsSummary {
  let originalTotal = 0;
  let extraWorkTotal = 0;
  let deductionWorkTotal = 0;
  let newUnitPriceTotal = 0;

  for (const r of rows) {
    if (r.is_cancelled) continue;
    const line = roundMoney(roundQty(Number(r.contract_qty || 0)) * Number(r.unit_price || 0));
    if (r.position_origin === 'sozlesme') originalTotal = roundMoney(originalTotal + line);
    else if (r.position_origin === 'ilave_is') extraWorkTotal = roundMoney(extraWorkTotal + line);
    else if (r.position_origin === 'eksilis') deductionWorkTotal = roundMoney(deductionWorkTotal + line);
    else if (r.position_origin === 'yeni_birim_fiyat') newUnitPriceTotal = roundMoney(newUnitPriceTotal + line);
  }

  const grandTotal = roundMoney(originalTotal + extraWorkTotal + deductionWorkTotal + newUnitPriceTotal);
  const netDelta = roundMoney(grandTotal - originalTotal);
  const netChangePct = originalTotal > 0 ? roundMoney((netDelta / originalTotal) * 100) : 0;

  return {
    originalTotal,
    extraWorkTotal,
    deductionWorkTotal,
    newUnitPriceTotal,
    grandTotal,
    netChangePct,
    exceedsWorkIncreaseLimit: netChangePct > workIncreaseLimitPct,
  };
}

export function evaluatePositionOverrun(input: {
  contractQty: number;
  cumulativeQty: number;
  overrunLimitPct?: number;
  hasOverrunApproval?: boolean;
  hasApprovedAmendment?: boolean;
}): {
  exceeded: boolean;
  maxAllowedQty: number;
  excessQty: number;
  canLock: boolean;
  reason?: string;
} {
  const limitPct = Math.max(0, Number(input.overrunLimitPct ?? 0));
  const maxAllowedQty = roundQty(Number(input.contractQty || 0) * (1 + limitPct / 100));
  const cum = roundQty(Number(input.cumulativeQty || 0));
  const excessQty = roundQty(Math.max(0, cum - maxAllowedQty));
  const exceeded = cum > maxAllowedQty;

  if (!exceeded) {
    return { exceeded: false, maxAllowedQty, excessQty: 0, canLock: true };
  }
  const authorized = Boolean(input.hasOverrunApproval || input.hasApprovedAmendment);
  return {
    exceeded: true,
    maxAllowedQty,
    excessQty,
    canLock: authorized,
    reason: authorized
      ? undefined
      : `Miktar aşımı (${cum} > izin verilen ${maxAllowedQty}): Yetkili aşım onayı veya onaylı ek protokol olmadan kilitlenemez.`,
  };
}

export function evaluateSubcontractorVsEmployerQty(input: {
  employerPozNo: string;
  employerContractQty: number;
  linkedSubPositions: Array<{ contract_no: string; contract_qty: number; cumulative_qty: number }>;
}): {
  subContractQtySum: number;
  subCumulativeQtySum: number;
  exceedsByContract: boolean;
  exceedsByProgress: boolean;
  warning?: string;
} {
  const subContractQtySum = roundQty(
    input.linkedSubPositions.reduce((s, p) => s + Number(p.contract_qty || 0), 0)
  );
  const subCumulativeQtySum = roundQty(
    input.linkedSubPositions.reduce((s, p) => s + Number(p.cumulative_qty || 0), 0)
  );
  const empQty = roundQty(Number(input.employerContractQty || 0));
  const exceedsByContract = subContractQtySum > empQty;
  const exceedsByProgress = subCumulativeQtySum > empQty;

  let warning: string | undefined;
  if (exceedsByProgress) {
    warning = `Taşeron kümülatif metrajı (${subCumulativeQtySum}) bağlı işveren pozunu (${input.employerPozNo}: ${empQty}) aşıyor; yetkili onayı gereklidir.`;
  } else if (exceedsByContract) {
    warning = `Bağlı taşeron sözleşme miktarı (${subContractQtySum}) işveren poz miktarını (${input.employerPozNo}: ${empQty}) aşıyor.`;
  }

  return { subContractQtySum, subCumulativeQtySum, exceedsByContract, exceedsByProgress, warning };
}

const NUP_TRANSITIONS: Record<NewUnitPriceStatus, NewUnitPriceStatus[]> = {
  taslak: ['teknik_kontrol', 'iptal'],
  teknik_kontrol: ['onaylandi', 'reddedildi', 'iptal'],
  reddedildi: ['teknik_kontrol', 'iptal'],
  onaylandi: [],
  iptal: [],
};

const NUP_APPROVER_ROLES = new Set<UnifiedRole>(['proje_muduru', 'patron', 'sistem_yoneticisi']);

export function transitionNewUnitPrice(input: {
  currentStatus: NewUnitPriceStatus;
  toStatus: NewUnitPriceStatus;
  createdBy: string;
  actorId: string;
  actorRole: UnifiedRole;
  approvedPrice?: number;
  reason?: string;
  allowSelfApproval?: boolean;
}): { ok: true; nextStatus: NewUnitPriceStatus } | { ok: false; error: string } {
  const allowed = NUP_TRANSITIONS[input.currentStatus] || [];
  if (!allowed.includes(input.toStatus)) {
    return { ok: false, error: `Geçersiz yeni birim fiyat geçişi: ${input.currentStatus} → ${input.toStatus}` };
  }
  if (input.toStatus === 'onaylandi') {
    if (!NUP_APPROVER_ROLES.has(input.actorRole)) {
      return { ok: false, error: `Yeni birim fiyat onay yetkisi yok (${input.actorRole}).` };
    }
    if (input.createdBy === input.actorId && !input.allowSelfApproval) {
      return { ok: false, error: 'Kişi kendi önerdiği yeni birim fiyatı onaylayamaz.' };
    }
    if (!Number.isFinite(Number(input.approvedPrice)) || Number(input.approvedPrice) <= 0) {
      return { ok: false, error: 'Onaylanan birim fiyat 0’dan büyük olmalıdır.' };
    }
  }
  if ((input.toStatus === 'reddedildi' || input.toStatus === 'iptal') && (input.reason || '').trim().length < 3) {
    return { ok: false, error: 'Red veya iptal işleminde en az 3 karakterli gerekçe zorunludur.' };
  }
  return { ok: true, nextStatus: input.toStatus };
}

export function parseContractPositionsClipboard(
  tsvText: string,
  existingPozCodes: string[] = []
): {
  rows: Array<{ poz_no: string; name: string; unit: string; contract_qty: number; unit_price: number; total_amount: number }>;
  errors: string[];
  duplicates: string[];
} {
  const existingSet = new Set(existingPozCodes.map((p) => p.trim().toUpperCase()));
  const seenInPaste = new Set<string>();
  const rows: Array<{ poz_no: string; name: string; unit: string; contract_qty: number; unit_price: number; total_amount: number }> = [];
  const errors: string[] = [];
  const duplicates: string[] = [];

  const lines = (tsvText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lines.forEach((line, idx) => {
    const parts = line.split(/\t|;/).map((p) => p.trim());
    if (parts.length < 5) {
      errors.push(`Satır ${idx + 1}: Poz No, Açıklama, Birim, Miktar ve Birim Fiyat (5 sütun) gereklidir.`);
      return;
    }
    try {
      const { normalized } = normalizePozCode(parts[0]);
      const unit = normalizeUnitStrict(parts[2]);
      const qty = Number(parts[3].replace(',', '.'));
      const up = Number(parts[4].replace(',', '.'));
      if (!Number.isFinite(qty) || qty === 0 || !Number.isFinite(up) || up <= 0) {
        errors.push(`Satır ${idx + 1} (${parts[0]}): Geçersiz miktar veya birim fiyat.`);
        return;
      }
      if (existingSet.has(normalized) || seenInPaste.has(normalized)) {
        duplicates.push(normalized);
        return;
      }
      seenInPaste.add(normalized);
      rows.push({
        poz_no: normalized,
        name: parts[1],
        unit,
        contract_qty: roundQty(qty),
        unit_price: roundQty(up),
        total_amount: roundMoney(qty * up),
      });
    } catch (e) {
      errors.push(`Satır ${idx + 1}: ${(e as Error).message}`);
    }
  });

  return { rows, errors, duplicates };
}
