// ============================================================================
// RAUMOPS ERP — ADIM 12B: VERGİ, KESİNTİ, FİYAT FARKI & TCMB KUR MOTORU
// Altın Kural (K3): Kodda HİÇBİR vergi, tevkifat, stopaj veya damga oranı
// sabit/fallback olarak gömülmez. Eksik parametrede açık hata fırlatılır.
// ============================================================================

import { roundMoney } from './sozlesmePozCalc';

export type TaxParamCode =
  | 'kdv'
  | 'kdv_tevkifat'
  | 'kdv_tevkifat_alt_sinir'
  | 'kdv_tevkifat_sozlesme_esik'
  | 'stopaj'
  | 'damga';

export type TaxApprovalStatus = 'mali_musavir_onayi_bekliyor' | 'onaylandi' | 'arsiv';
export type SectorScope = 'kamu' | 'ozel' | 'genel';
export type BuyerTaxCategory = 'belirlenmis_alici' | 'kdv_mukellefi' | 'diger';
export type DeductionBaseType = 'I' | 'I_PLUS_FF';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR';
export type FxRateType = 'forex_buying' | 'forex_selling' | 'effective_buying' | 'effective_selling';

export interface TaxParameterRecord {
  id: string;
  param_code: TaxParamCode;
  /** Oran parametreleri için ondalık oran (ör. 0.20 = %20, 0.40 = 4/10, 0.00948 = binde 9,48); eşik parametreleri için TL tutar */
  value: number;
  valid_from: string; // YYYY-MM-DD
  valid_to?: string | null; // YYYY-MM-DD | null
  sector_scope?: SectorScope;
  buyer_tax_category?: BuyerTaxCategory | null;
  legal_basis?: string;
  version_tag?: string;
  approval_status: TaxApprovalStatus;
  contract_id?: string | null;
}

export class MissingTaxParameterError extends Error {
  public readonly code = 'MISSING_TAX_PARAMETER' as const;
  public readonly paramCode: TaxParamCode;
  public readonly asOfDate: string;

  constructor(paramCode: TaxParamCode, asOfDate: string) {
    super(`MISSING_TAX_PARAMETER: '${paramCode}' parametresi ${asOfDate} tarihi için veritabanında tanımlı değil (fallback yasak).`);
    this.name = 'MissingTaxParameterError';
    this.paramCode = paramCode;
    this.asOfDate = asOfDate;
  }
}

export interface PriceDiffWeights {
  a: number;
  b1: number;
  b2: number;
  b3: number;
  b4: number;
  b5: number;
  c: number;
}

export interface PriceDiffInput {
  enabled: boolean;
  profile: 'ozel' | 'kamu';
  officialTextVerified?: boolean;
  baseAmount: number;
  weights?: PriceDiffWeights;
  baseIndices?: Partial<Record<'b1' | 'b2' | 'b3' | 'b4' | 'b5' | 'c', number>>;
  currentIndices?: Partial<Record<'b1' | 'b2' | 'b3' | 'b4' | 'b5' | 'c', number>>;
  baseMonth?: string;
  applyMonth?: string;
  formulaVersion?: string;
}

export interface PriceDiffResult {
  amount: number;
  pn: number;
  formula: string;
  formulaVersion: string;
}

export interface OtherDeductionItem {
  code: string;
  label: string;
  amount: number;
}

export interface HakedisTaxCalcInput {
  asOfDate: string; // YYYY-MM-DD
  contractId: string;
  sectorType: 'kamu' | 'ozel';
  contractRole: 'isveren' | 'taseron';
  buyerTaxCategory: BuyerTaxCategory;
  isMultiYear: boolean;
  /** KDV dahil güncel sözleşme bedeli (KDV mükellefi alıcı eşiği kontrolü için) */
  contractAmountWithKdv: number;
  /** Bu dönem imalat tutarı (I) */
  currentManufacturingAmount: number;
  /** Fiyat farkı girdisi */
  priceDiff?: PriceDiffInput;
  /** Taşeron sözleşmesinde ana sözleşmeden gelen tevkifat önerisi */
  parentContractWithholdingApplies?: boolean;
  /** Taşeron tevkifat önerisinden bilinçli sapma (gerekçe + onay zorunlu) */
  withholdingOverride?: {
    applies: boolean;
    reason: string;
    approvedBy: string;
  };
  /** Avans mahsubu ayarları */
  advance?: {
    rate: number; // ör. 0.10
    baseType?: DeductionBaseType; // varsayılan 'I'
    remainingBalance: number;
  };
  /** Nakit teminat ayarları */
  retention?: {
    rate: number; // ör. 0.05
    baseType?: DeductionBaseType; // varsayılan 'I_PLUS_FF'
  };
  /** Diğer kesintiler (ceza, nefaset, malzeme mahsubu vb.) */
  otherDeductions?: OtherDeductionItem[];
  /** Veritabanından yüklenmiş tarihli parametre listesi */
  parameters: TaxParameterRecord[];
}

export interface ExplainLine {
  code: string;
  label: string;
  base: number;
  rate: number | null;
  amount: number;
  formula: string;
  legalBasis: string;
  versionTag: string;
  approvalStatus: TaxApprovalStatus | 'sozlesme';
}

export interface ParameterSnapshotItem {
  id: string;
  param_code: TaxParamCode;
  value: number;
  valid_from: string;
  valid_to: string | null;
  version_tag: string;
  approval_status: TaxApprovalStatus;
}

export interface HakedisTaxCalcResult {
  asOfDate: string;
  currentManufacturing: number; // I
  priceDiffAmount: number; // FF
  grossExclKdv: number; // M_brut = I + FF
  kdvAmount: number; // KDV
  grossInclKdv: number; // M_kdvli = M_brut + KDV
  withholdingApplied: boolean;
  withholdingAmount: number; // TEV
  invoicePayable: number; // F_net = M_kdvli - TEV
  stopajAmount: number; // STP
  stampTaxAmount: number; // DMG
  advanceOffsetAmount: number; // AVN
  advanceRemainingAfter: number;
  advanceMovement: { movement_type: 'mahsup'; amount: number } | null;
  retentionAmount: number; // TEM
  retentionMovement: { movement_type: 'tutulan'; amount: number } | null;
  otherDeductionsTotal: number; // DIG
  totalDeductions: number; // STP + DMG + AVN + TEM + DIG
  netPayable: number; // NET = F_net - totalDeductions
  isDraftBadge: boolean;
  unapprovedParameterCodes: TaxParamCode[];
  parameterSnapshot: ReadonlyArray<ParameterSnapshotItem>;
  explainLines: ExplainLine[];
}

export interface ExchangeRateRecord {
  currency: CurrencyCode;
  rate_date: string; // YYYY-MM-DD (talep/geçerlilik tarihi)
  published_date: string; // YYYY-MM-DD (TCMB yayım tarihi)
  forex_buying: number;
  forex_selling: number;
  effective_buying?: number;
  effective_selling?: number;
  source: 'TCMB_AUTO' | 'MANUAL';
  manual_reason?: string;
  entered_by?: string;
}

export interface ResolvedFxRate {
  currency: CurrencyCode;
  requestedDate: string;
  publishedDate: string;
  rateType: FxRateType;
  rate: number;
  source: 'BASE_TRY' | 'TCMB_AUTO' | 'MANUAL';
  isHolidayFallback: boolean;
  manualReason?: string;
}

export interface FxDifferenceReport {
  currency: CurrencyCode;
  foreignAmount: number;
  lockedRate: number;
  currentRate: number;
  lockedTryAmount: number;
  currentTryAmount: number;
  fxDifferenceTry: number;
}

export function resolveTaxParameter(
  parameters: TaxParameterRecord[],
  paramCode: TaxParamCode,
  asOfDate: string,
  options?: { contractId?: string; sectorType?: 'kamu' | 'ozel'; buyerTaxCategory?: BuyerTaxCategory }
): TaxParameterRecord {
  const active = parameters.filter((p) => {
    if (p.param_code !== paramCode) return false;
    if (p.approval_status === 'arsiv') return false;
    if (p.valid_from > asOfDate) return false;
    if (p.valid_to && p.valid_to < asOfDate) return false;
    if (p.contract_id && options?.contractId && p.contract_id !== options.contractId) return false;
    if (p.contract_id && !options?.contractId) return false;
    if (p.sector_scope && p.sector_scope !== 'genel' && options?.sectorType && p.sector_scope !== options.sectorType) {
      return false;
    }
    if (p.buyer_tax_category && options?.buyerTaxCategory && p.buyer_tax_category !== options.buyerTaxCategory) {
      return false;
    }
    return true;
  });

  if (active.length === 0) {
    throw new MissingTaxParameterError(paramCode, asOfDate);
  }

  // Öncelik: sözleşme istisnası > sektör/alıcı özgüllüğü > en güncel valid_from
  active.sort((a, b) => {
    const aContract = a.contract_id ? 1 : 0;
    const bContract = b.contract_id ? 1 : 0;
    if (aContract !== bContract) return bContract - aContract;

    const aSpec = (a.sector_scope && a.sector_scope !== 'genel' ? 1 : 0) + (a.buyer_tax_category ? 1 : 0);
    const bSpec = (b.sector_scope && b.sector_scope !== 'genel' ? 1 : 0) + (b.buyer_tax_category ? 1 : 0);
    if (aSpec !== bSpec) return bSpec - aSpec;

    return b.valid_from.localeCompare(a.valid_from);
  });

  return active[0];
}

export function calculatePriceAdjustment(input: PriceDiffInput): PriceDiffResult {
  if (!input.enabled) {
    return {
      amount: 0,
      pn: 1,
      formula: 'Sözleşmede fiyat farkı kapalı (FF = 0,00)',
      formulaVersion: input.formulaVersion ?? 'disabled',
    };
  }

  if (input.profile === 'kamu' && !input.officialTextVerified) {
    throw new Error('KAMU_FF_DOGRULANMADI: Kamu 4734 Fiyat Farkı Esasları resmî metni doğrulanmadan etkinleştirilemez.');
  }

  if (!input.weights) {
    throw new Error('INVALID_PRICE_DIFF_WEIGHTS: Fiyat farkı açık sözleşmede ağırlık katsayıları zorunludur.');
  }

  const w = input.weights;
  const weightSum = Number((w.a + w.b1 + w.b2 + w.b3 + w.b4 + w.b5 + w.c).toFixed(4));
  if (Math.abs(weightSum - 1) > 0.00005) {
    throw new Error(`INVALID_PRICE_DIFF_WEIGHTS: Ağırlık katsayıları toplamı 1,0000 olmalıdır (mevcut: ${weightSum.toFixed(4)}).`);
  }

  const keys: Array<'b1' | 'b2' | 'b3' | 'b4' | 'b5' | 'c'> = ['b1', 'b2', 'b3', 'b4', 'b5', 'c'];
  let pn = w.a;
  const terms: string[] = [`a(${w.a})`];

  for (const k of keys) {
    const coeff = w[k];
    if (coeff <= 0) continue;
    const i0 = input.baseIndices?.[k];
    const inVal = input.currentIndices?.[k];
    if (!i0 || i0 <= 0 || !inVal || inVal <= 0) {
      throw new Error(`MISSING_PRICE_INDEX: '${k}' katsayısı için temel/uygulama endeks değeri eksik.`);
    }
    const ratio = inVal / i0;
    pn += coeff * ratio;
    terms.push(`${k}(${coeff})×(${inVal}/${i0})`);
  }

  const roundedPn = Number(pn.toFixed(6));
  const amount = roundMoney(input.baseAmount * (roundedPn - 1));
  return {
    amount,
    pn: roundedPn,
    formula: `FF = ${input.baseAmount.toFixed(2)} × (Pn(${roundedPn}) - 1) | Pn = ${terms.join(' + ')}`,
    formulaVersion: input.formulaVersion ?? (input.profile === 'kamu' ? 'kamu_4734_v1' : 'ozel_pn_v1'),
  };
}

export function calculateHakedisTaxAndDeductions(input: HakedisTaxCalcInput): HakedisTaxCalcResult {
  const usedParams: TaxParameterRecord[] = [];
  const explainLines: ExplainLine[] = [];

  const trackParam = (p: TaxParameterRecord): TaxParameterRecord => {
    if (!usedParams.some((u) => u.id === p.id)) {
      usedParams.push(p);
    }
    return p;
  };

  // 1. Bu dönem imalat (I)
  const currentManufacturing = roundMoney(input.currentManufacturingAmount);

  // 2. Fiyat farkı (FF)
  const ffRes = input.priceDiff
    ? calculatePriceAdjustment({ ...input.priceDiff, baseAmount: input.priceDiff.baseAmount ?? currentManufacturing })
    : { amount: 0, pn: 1, formula: 'Fiyat farkı tanımlı değil (0,00)', formulaVersion: 'none' };
  const priceDiffAmount = ffRes.amount;
  if (input.priceDiff?.enabled) {
    explainLines.push({
      code: 'FF',
      label: 'Fiyat Farkı',
      base: currentManufacturing,
      rate: Number((ffRes.pn - 1).toFixed(6)),
      amount: priceDiffAmount,
      formula: ffRes.formula,
      legalBasis: input.sectorType === 'kamu' ? '4734 Fiyat Farkı Esasları' : 'Sözleşme Fiyat Farkı Maddesi',
      versionTag: ffRes.formulaVersion,
      approvalStatus: 'sozlesme',
    });
  }

  // 3. KDV Hariç Brüt (M_brut = I + FF)
  const grossExclKdv = roundMoney(currentManufacturing + priceDiffAmount);

  // 4. KDV (DB parametresi zorunlu — fallback YOK)
  const kdvParam = trackParam(
    resolveTaxParameter(input.parameters, 'kdv', input.asOfDate, {
      contractId: input.contractId,
      sectorType: input.sectorType,
    })
  );
  const kdvAmount = roundMoney(grossExclKdv * kdvParam.value);
  explainLines.push({
    code: 'KDV',
    label: 'Katma Değer Vergisi',
    base: grossExclKdv,
    rate: kdvParam.value,
    amount: kdvAmount,
    formula: `ROUND(${grossExclKdv.toFixed(2)} × ${kdvParam.value}, 2)`,
    legalBasis: kdvParam.legal_basis ?? '3065 s. KDVK',
    versionTag: kdvParam.version_tag ?? kdvParam.valid_from,
    approvalStatus: kdvParam.approval_status,
  });

  // 5. KDV Dahil Toplam (M_kdvli)
  const grossInclKdv = roundMoney(grossExclKdv + kdvAmount);

  // 6. KDV Tevkifatı (3 ayrı senaryo)
  let withholdingApplied = false;
  let withholdingAmount = 0;
  let tevkifatReason = 'Tevkifat kapsamı dışında';
  let tevkifatRateUsed: number | null = null;
  let tevkifatParam: TaxParameterRecord | null = null;

  if (input.contractRole === 'taseron') {
    const suggested = Boolean(input.parentContractWithholdingApplies);
    let finalApplies = suggested;
    if (input.withholdingOverride) {
      if (input.withholdingOverride.applies !== suggested) {
        if (!input.withholdingOverride.reason || input.withholdingOverride.reason.trim().length < 5 || !input.withholdingOverride.approvedBy) {
          throw new Error('WITHHOLDING_OVERRIDE_REQUIRES_REASON_AND_APPROVAL: Taşeron tevkifat önerisinden sapma için en az 5 karakter gerekçe ve yetkili onayı zorunludur.');
        }
        finalApplies = input.withholdingOverride.applies;
        tevkifatReason = `Ana sözleşme önerisinden istisna (${input.withholdingOverride.reason.trim()})`;
      } else {
        tevkifatReason = 'Ana sözleşme tevkifat durumu ile uyumlu';
      }
    } else {
      tevkifatReason = suggested ? 'Ana sözleşmeden otomatik önerilen taşeron tevkifatı' : 'Ana sözleşme tevkifat kapsamı dışında';
    }

    if (finalApplies) {
      const altSinirParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat_alt_sinir', input.asOfDate));
      if (grossInclKdv >= altSinirParam.value) {
        tevkifatParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat', input.asOfDate, { contractId: input.contractId }));
        withholdingApplied = true;
        tevkifatRateUsed = tevkifatParam.value;
        withholdingAmount = roundMoney(kdvAmount * tevkifatParam.value);
      } else {
        tevkifatReason = `KDV dahil tutar (${grossInclKdv.toFixed(2)}) alt sınırın (${altSinirParam.value.toFixed(2)}) altında`;
      }
    }
  } else if (input.buyerTaxCategory === 'belirlenmis_alici') {
    const altSinirParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat_alt_sinir', input.asOfDate));
    if (grossInclKdv >= altSinirParam.value) {
      tevkifatParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat', input.asOfDate, { contractId: input.contractId }));
      withholdingApplied = true;
      tevkifatRateUsed = tevkifatParam.value;
      withholdingAmount = roundMoney(kdvAmount * tevkifatParam.value);
      tevkifatReason = `Belirlenmiş alıcı (KDV dahil >= ${altSinirParam.value.toFixed(2)} TL)`;
    } else {
      tevkifatReason = `Kısmi tevkifat alt sınırı (${altSinirParam.value.toFixed(2)} TL) altında -> 0,00 TL`;
    }
  } else if (input.buyerTaxCategory === 'kdv_mukellefi') {
    const esikParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat_sozlesme_esik', input.asOfDate));
    const altSinirParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat_alt_sinir', input.asOfDate));
    if (input.contractAmountWithKdv >= esikParam.value && grossInclKdv >= altSinirParam.value) {
      tevkifatParam = trackParam(resolveTaxParameter(input.parameters, 'kdv_tevkifat', input.asOfDate, { contractId: input.contractId }));
      withholdingApplied = true;
      tevkifatRateUsed = tevkifatParam.value;
      withholdingAmount = roundMoney(kdvAmount * tevkifatParam.value);
      tevkifatReason = `KDV mükellefi alıcı (Sözleşme >= ${esikParam.value.toFixed(2)} TL ve belge >= ${altSinirParam.value.toFixed(2)} TL)`;
    } else {
      tevkifatReason = input.contractAmountWithKdv < esikParam.value
        ? `Sözleşme bedeli (${input.contractAmountWithKdv.toFixed(2)} TL) KDV mükellefi eşiğinin (${esikParam.value.toFixed(2)} TL) altında`
        : `Belge tutarı alt sınırın (${altSinirParam.value.toFixed(2)} TL) altında`;
    }
  }

  explainLines.push({
    code: 'TEV',
    label: 'KDV Tevkifatı',
    base: kdvAmount,
    rate: tevkifatRateUsed,
    amount: withholdingAmount,
    formula: withholdingApplied ? `ROUND(${kdvAmount.toFixed(2)} × ${tevkifatRateUsed}, 2) — ${tevkifatReason}` : `0,00 — ${tevkifatReason}`,
    legalBasis: tevkifatParam?.legal_basis ?? 'KDV Genel Uygulama Tebliği (Yapım İşleri)',
    versionTag: tevkifatParam?.version_tag ?? input.asOfDate,
    approvalStatus: tevkifatParam?.approval_status ?? 'sozlesme',
  });

  // 7. Fatura Ödenecek (F_net = M_kdvli - TEV)
  const invoicePayable = roundMoney(grossInclKdv - withholdingAmount);

  // 8. Stopaj (yalnızca yıllara yaygın işlerde, matrah M_brut)
  let stopajAmount = 0;
  if (input.isMultiYear) {
    const stopajParam = trackParam(resolveTaxParameter(input.parameters, 'stopaj', input.asOfDate, { contractId: input.contractId }));
    stopajAmount = roundMoney(grossExclKdv * stopajParam.value);
    explainLines.push({
      code: 'STP',
      label: 'Yıllara Yaygın İş Stopajı',
      base: grossExclKdv,
      rate: stopajParam.value,
      amount: stopajAmount,
      formula: `ROUND(${grossExclKdv.toFixed(2)} × ${stopajParam.value}, 2)`,
      legalBasis: stopajParam.legal_basis ?? 'GVK md. 94 / KVK md. 15',
      versionTag: stopajParam.version_tag ?? stopajParam.valid_from,
      approvalStatus: stopajParam.approval_status,
    });
  }

  // 9. Damga Vergisi (yalnızca kamu hakedişinde, KDV hariç matrah M_brut)
  let stampTaxAmount = 0;
  if (input.sectorType === 'kamu') {
    const damgaParam = trackParam(resolveTaxParameter(input.parameters, 'damga', input.asOfDate, { contractId: input.contractId, sectorType: 'kamu' }));
    stampTaxAmount = roundMoney(grossExclKdv * damgaParam.value);
    explainLines.push({
      code: 'DMG',
      label: 'Hakediş Damga Vergisi (KDV Hariç)',
      base: grossExclKdv,
      rate: damgaParam.value,
      amount: stampTaxAmount,
      formula: `ROUND(${grossExclKdv.toFixed(2)} × ${damgaParam.value}, 2)`,
      legalBasis: damgaParam.legal_basis ?? '488 s. Damga Vergisi Kanunu',
      versionTag: damgaParam.version_tag ?? damgaParam.valid_from,
      approvalStatus: damgaParam.approval_status,
    });
  }

  // 10. Avans Mahsubu (varsayılan matrah I; kalan bakiyeyi ASLA aşamaz)
  let advanceOffsetAmount = 0;
  let advanceRemainingAfter = roundMoney(input.advance?.remainingBalance ?? 0);
  let advanceMovement: { movement_type: 'mahsup'; amount: number } | null = null;
  if (input.advance && input.advance.rate > 0 && input.advance.remainingBalance > 0) {
    const advBase = input.advance.baseType === 'I_PLUS_FF' ? grossExclKdv : currentManufacturing;
    const rawAdvance = roundMoney(Math.max(0, advBase * input.advance.rate));
    advanceOffsetAmount = roundMoney(Math.min(rawAdvance, input.advance.remainingBalance));
    advanceRemainingAfter = roundMoney(input.advance.remainingBalance - advanceOffsetAmount);
    if (advanceOffsetAmount > 0) {
      advanceMovement = { movement_type: 'mahsup', amount: advanceOffsetAmount };
    }
    explainLines.push({
      code: 'AVN',
      label: 'Avans Mahsubu',
      base: advBase,
      rate: input.advance.rate,
      amount: advanceOffsetAmount,
      formula: `MIN(ROUND(${advBase.toFixed(2)} × ${input.advance.rate}, 2), KalanAvans(${input.advance.remainingBalance.toFixed(2)}))`,
      legalBasis: 'Sözleşme Avans Maddesi',
      versionTag: input.advance.baseType ?? 'I',
      approvalStatus: 'sozlesme',
    });
  }

  // 11. Nakit Teminat (varsayılan matrah I + FF)
  let retentionAmount = 0;
  let retentionMovement: { movement_type: 'tutulan'; amount: number } | null = null;
  if (input.retention && input.retention.rate > 0) {
    const retBase = input.retention.baseType === 'I' ? currentManufacturing : grossExclKdv;
    retentionAmount = roundMoney(Math.max(0, retBase * input.retention.rate));
    if (retentionAmount > 0) {
      retentionMovement = { movement_type: 'tutulan', amount: retentionAmount };
    }
    explainLines.push({
      code: 'TEM',
      label: 'Nakit Teminat Kesintisi',
      base: retBase,
      rate: input.retention.rate,
      amount: retentionAmount,
      formula: `ROUND(${retBase.toFixed(2)} × ${input.retention.rate}, 2)`,
      legalBasis: 'Sözleşme Teminat Maddesi',
      versionTag: input.retention.baseType ?? 'I_PLUS_FF',
      approvalStatus: 'sozlesme',
    });
  }

  // 12. Diğer kesintiler
  const otherDeductionsTotal = roundMoney(
    (input.otherDeductions ?? []).reduce((acc, item) => acc + Math.max(0, item.amount), 0)
  );
  for (const d of input.otherDeductions ?? []) {
    if (d.amount <= 0) continue;
    explainLines.push({
      code: d.code,
      label: d.label,
      base: d.amount,
      rate: null,
      amount: roundMoney(d.amount),
      formula: `Doğrudan kesinti (${roundMoney(d.amount).toFixed(2)})`,
      legalBasis: 'Sözleşme / Tutanak',
      versionTag: 'manual',
      approvalStatus: 'sozlesme',
    });
  }

  // 13. Net Ödenecek & Değişmez Parametre Snapshot'ı
  const totalDeductions = roundMoney(stopajAmount + stampTaxAmount + advanceOffsetAmount + retentionAmount + otherDeductionsTotal);
  const netPayable = roundMoney(invoicePayable - totalDeductions);

  const unapprovedParameterCodes = usedParams
    .filter((p) => p.approval_status !== 'onaylandi')
    .map((p) => p.param_code);

  const parameterSnapshot: ReadonlyArray<ParameterSnapshotItem> = Object.freeze(
    usedParams.map((p) =>
      Object.freeze({
        id: p.id,
        param_code: p.param_code,
        value: p.value,
        valid_from: p.valid_from,
        valid_to: p.valid_to ?? null,
        version_tag: p.version_tag ?? p.valid_from,
        approval_status: p.approval_status,
      })
    )
  );

  return {
    asOfDate: input.asOfDate,
    currentManufacturing,
    priceDiffAmount,
    grossExclKdv,
    kdvAmount,
    grossInclKdv,
    withholdingApplied,
    withholdingAmount,
    invoicePayable,
    stopajAmount,
    stampTaxAmount,
    advanceOffsetAmount,
    advanceRemainingAfter,
    advanceMovement,
    retentionAmount,
    retentionMovement,
    otherDeductionsTotal,
    totalDeductions,
    netPayable,
    isDraftBadge: unapprovedParameterCodes.length > 0,
    unapprovedParameterCodes,
    parameterSnapshot,
    explainLines,
  };
}

/**
 * TCMB kur çözümleyici:
 * - TRY için doğrudan 1.0000 döner.
 * - Hafta sonu/tatil günlerinde talep tarihinden küçük-eşit en son yayımlanan TCMB kurunu
 *   publishedDate ve isHolidayFallback=true etiketiyle döner.
 * - Manuel girişte en az 5 karakter gerekçe ve kullanıcı zorunludur.
 */
export function resolveExchangeRate(
  rates: ExchangeRateRecord[],
  currency: CurrencyCode,
  requestedDate: string,
  rateType: FxRateType = 'forex_buying'
): ResolvedFxRate {
  if (currency === 'TRY') {
    return {
      currency: 'TRY',
      requestedDate,
      publishedDate: requestedDate,
      rateType,
      rate: 1,
      source: 'BASE_TRY',
      isHolidayFallback: false,
    };
  }

  const candidates = rates
    .filter((r) => r.currency === currency && r.published_date <= requestedDate)
    .sort((a, b) => b.published_date.localeCompare(a.published_date));

  if (candidates.length === 0) {
    throw new Error(`MISSING_EXCHANGE_RATE: ${currency} için ${requestedDate} veya öncesi TCMB/manuel kur kaydı bulunamadı.`);
  }

  const chosen = candidates[0];
  if (chosen.source === 'MANUAL' && (!chosen.manual_reason || chosen.manual_reason.trim().length < 5 || !chosen.entered_by)) {
    throw new Error('MANUAL_FX_REASON_REQUIRED: Manuel kur girişinde en az 5 karakter gerekçe ve kullanıcı kimliği zorunludur.');
  }

  const rawRate =
    rateType === 'forex_buying'
      ? chosen.forex_buying
      : rateType === 'forex_selling'
        ? chosen.forex_selling
        : rateType === 'effective_buying'
          ? chosen.effective_buying ?? chosen.forex_buying
          : chosen.effective_selling ?? chosen.forex_selling;

  if (!rawRate || rawRate <= 0) {
    throw new Error(`INVALID_EXCHANGE_RATE: ${currency} için geçersiz kur değeri.`);
  }

  return {
    currency,
    requestedDate,
    publishedDate: chosen.published_date,
    rateType,
    rate: Number(rawRate.toFixed(6)),
    source: chosen.source,
    isHolidayFallback: chosen.published_date < requestedDate,
    manualReason: chosen.manual_reason,
  };
}

/** Onaylı belgedeki sabit kur ile güncel kur arasındaki TL değer ve kur farkı raporu */
export function calculateFxDifference(
  currency: CurrencyCode,
  foreignAmount: number,
  lockedRate: number,
  currentRate: number
): FxDifferenceReport {
  const lockedTryAmount = roundMoney(foreignAmount * lockedRate);
  const currentTryAmount = roundMoney(foreignAmount * currentRate);
  return {
    currency,
    foreignAmount: roundMoney(foreignAmount),
    lockedRate,
    currentRate,
    lockedTryAmount,
    currentTryAmount,
    fxDifferenceTry: roundMoney(currentTryAmount - lockedTryAmount),
  };
}
