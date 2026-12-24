// ============================================================================
// RAUMOPS ERP — ADIM 7: ÖZEL POZ, BİRİM FİYAT ANALİZİ, POZ DEDEKTİFİ & EŞLEŞTİRME
// ============================================================================

import { roundMoney, roundQty } from './sozlesmePozCalc';
import { normalizePozCode, normalizeUnitStrict } from './normalize';

export type ResourceCategory = 'malzeme' | 'iscilik' | 'makine' | 'nakliye' | 'taseron' | 'diger';
export type CustomPriceMethod = 'detayli_analiz' | 'manuel' | 'tedarikci_teklifi' | 'mevcut_pozdan_kopya';

export interface AnalysisLineInput {
  resource_type: ResourceCategory;
  resource_code: string;
  resource_name: string;
  unit: string;
  quantity: number;
  waste_rate: number; // % (örn. 5 = %5 fire)
  unit_price: number;
}

export interface AnalysisSummaryResult {
  lines: Array<AnalysisLineInput & { effective_qty: number; total_amount: number }>;
  byCategory: Record<ResourceCategory, number>;
  directCost: number;
  overheadAmount: number;
  profitAmount: number;
  calculatedUnitPrice: number;
}

/** Birim fiyat analizi deterministik hesabı (fire, genel gider, kâr dahil) */
export function computePositionAnalysis(
  items: AnalysisLineInput[],
  overheadRate = 10,
  profitRate = 15
): AnalysisSummaryResult {
  const byCategory: Record<ResourceCategory, number> = {
    malzeme: 0,
    iscilik: 0,
    makine: 0,
    nakliye: 0,
    taseron: 0,
    diger: 0,
  };

  const lines = items.map((it) => {
    const qty = Math.max(0, Number(it.quantity || 0));
    const waste = Math.max(0, Number(it.waste_rate || 0));
    const up = Math.max(0, Number(it.unit_price || 0));
    const effective_qty = roundQty(qty * (1 + waste / 100));
    const total_amount = roundMoney(effective_qty * up);
    byCategory[it.resource_type] = roundMoney(byCategory[it.resource_type] + total_amount);
    return { ...it, effective_qty, total_amount };
  });

  const directCost = roundMoney(lines.reduce((s, l) => s + l.total_amount, 0));
  const overheadAmount = roundMoney(directCost * (Math.max(0, overheadRate) / 100));
  const profitAmount = roundMoney((directCost + overheadAmount) * (Math.max(0, profitRate) / 100));
  const calculatedUnitPrice = roundMoney(directCost + overheadAmount + profitAmount);

  return { lines, byCategory, directCost, overheadAmount, profitAmount, calculatedUnitPrice };
}

/** Mevcut bir pozun analizini başka bir poza şablon olarak kopyalar */
export function cloneAnalysisAsTemplate(
  sourceItems: AnalysisLineInput[],
  sourceTitle: string
): { title: string; versionNo: number; items: AnalysisLineInput[] } {
  return {
    title: `${sourceTitle} (Şablon Kopyası)`,
    versionNo: 1,
    items: sourceItems.map((it) => ({ ...it })),
  };
}

export interface CustomPozInput {
  poz_no: string;
  name: string;
  main_group: string;
  unit: string;
  technical_spec: string;
  price_method: CustomPriceMethod;
  unit_price: number;
  price_date: string;
  source_note: string;
  is_vat_included: boolean;
}

export function validateCustomPozInput(input: CustomPozInput): Record<string, { error: string; hint?: string }> {
  const errs: Record<string, { error: string; hint?: string }> = {};
  try {
    normalizePozCode(input.poz_no);
  } catch (e) {
    errs.poz_no = { error: (e as Error).message, hint: 'Örn: OZL-BET-001' };
  }
  if (!input.name?.trim() || input.name.trim().length < 4) {
    errs.name = { error: 'Poz açıklaması en az 4 karakter olmalıdır.' };
  }
  try {
    normalizeUnitStrict(input.unit);
  } catch (e) {
    errs.unit = { error: (e as Error).message, hint: 'Standart birim seçin (m³, m², kg, ton, adet, m).' };
  }
  if (!input.technical_spec?.trim() || input.technical_spec.trim().length < 5) {
    errs.technical_spec = { error: 'Teknik tarif en az 5 karakter olmalıdır.' };
  }
  if (!Number.isFinite(Number(input.unit_price)) || Number(input.unit_price) <= 0) {
    errs.unit_price = { error: 'Birim fiyat 0’dan büyük olmalıdır.' };
  }
  if (!input.price_date?.trim()) {
    errs.price_date = { error: 'Fiyat tarihi zorunludur.' };
  }
  return errs;
}

export interface DetectiveCandidate {
  id: string;
  poz_no: string;
  name: string;
  unit: string;
  technical_spec?: string;
  unit_price: number;
  source_institution: string;
  source_year: number;
}

export interface DetectiveMatch {
  candidate: DetectiveCandidate;
  score: number; // 0..100
  isAutoExactMatch: false; // Kural: yapay zekâ/semantik öneri asla otomatik kesin eşleşme değildir
  mismatches: string[];
}

const GRADE_RE = /\b(C\d{2}(?:\/\d{2})?|S\d{3}[A-Z]?|B\d{3}[A-Z]?|PN\d+)\b/gi;

function tokenizeTR(text: string): string[] {
  return (text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/** Poz Dedektifi: Poz kodu bilmeden açıklamadan ağırlıklı arama + açık kapsam uyuşmazlığı raporu */
export function searchPozDetective(
  queryText: string,
  candidates: DetectiveCandidate[],
  desiredUnit?: string
): DetectiveMatch[] {
  const qTokens = new Set(tokenizeTR(queryText));
  if (qTokens.size === 0) return [];
  const qGrades = (queryText.match(GRADE_RE) || []).map((g) => g.toUpperCase());
  const qWantsTransport = /nakliye|taşıma|tasima/i.test(queryText);

  const scored: DetectiveMatch[] = [];

  for (const c of candidates) {
    const cTokens = new Set(tokenizeTR(`${c.name} ${c.technical_spec || ''}`));
    let overlap = 0;
    for (const t of qTokens) {
      if (cTokens.has(t)) overlap += 1;
    }
    if (overlap === 0) continue;

    let score = Math.round((overlap / qTokens.size) * 70);
    const mismatches: string[] = [];

    // Birim uyumu
    if (desiredUnit) {
      try {
        if (normalizeUnitStrict(desiredUnit) === normalizeUnitStrict(c.unit)) {
          score += 15;
        } else {
          mismatches.push(`Birim uyuşmazlığı: aranan "${desiredUnit}", poz birimi "${c.unit}".`);
        }
      } catch {
        mismatches.push(`Birim karşılaştırılamadı ("${desiredUnit}" vs "${c.unit}").`);
      }
    } else {
      score += 10;
    }

    // Kalite / dayanım sınıfı uyumu (örn. C30 vs C25)
    const cGrades = (`${c.name} ${c.technical_spec || ''}`.match(GRADE_RE) || []).map((g) => g.toUpperCase());
    if (qGrades.length > 0) {
      const matchedGrade = qGrades.some((qg) => cGrades.some((cg) => cg.startsWith(qg) || qg.startsWith(cg)));
      if (matchedGrade) {
        score += 15;
      } else {
        mismatches.push(
          `Kalite sınıfı uyuşmazlığı: aranan ${qGrades.join('/')}, pozda ${cGrades.length ? cGrades.join('/') : 'belirtilmemiş'}.`
        );
      }
    }

    // Nakliye kapsamı uyarısı
    if (qWantsTransport && !/nakliye|taşıma|tasima/i.test(`${c.name} ${c.technical_spec || ''}`)) {
      mismatches.push('Nakliye kapsamı poz tarifinde açıkça belirtilmemiş.');
    }

    scored.push({
      candidate: c,
      score: Math.min(100, score),
      isAutoExactMatch: false,
      mismatches,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 20);
}

/** Eşleşen resmî poz değiştiğinde özel poza bildirim üretir, özel poz analizini DEĞİŞTİRMEZ */
export function evaluateMappingChangeAlert(input: {
  customPozNo: string;
  customAnalysisSnapshot: AnalysisLineInput[];
  officialOld: { poz_no: string; unit_price: number; name: string };
  officialNew: { poz_no: string; unit_price: number; name: string };
}): {
  alertRequired: boolean;
  changes: string[];
  customAnalysisUnchanged: AnalysisLineInput[];
} {
  const changes: string[] = [];
  if (input.officialOld.poz_no !== input.officialNew.poz_no) {
    changes.push(`Resmî poz kodu değişti: ${input.officialOld.poz_no} → ${input.officialNew.poz_no}`);
  }
  if (roundMoney(input.officialOld.unit_price) !== roundMoney(input.officialNew.unit_price)) {
    changes.push(`Resmî fiyat değişti: ${input.officialOld.unit_price} → ${input.officialNew.unit_price}`);
  }
  if (input.officialOld.name.trim() !== input.officialNew.name.trim()) {
    changes.push('Resmî poz açıklaması güncellendi.');
  }
  return {
    alertRequired: changes.length > 0,
    changes,
    // Kural: Özel pozun analizi asla kendiliğinden değiştirilmez
    customAnalysisUnchanged: input.customAnalysisSnapshot.map((l) => ({ ...l })),
  };
}
