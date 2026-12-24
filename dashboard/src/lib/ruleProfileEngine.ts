// ============================================================================
// RAUMOPS ERP — ÇİFT PROFİL SÜRÜMLÜ KURAL MOTORU (SPEC.md SIRA 1)
// - Sözleşme bazında profil: OZEL | KAMU (aynı projede birlikte bulunabilir)
// - Sözleşme tipi profilden ayrı: birim_fiyat | goturu_bedel | maliyet_arti_kar | karma
// - ÖZEL: Kurallar sözleşmeden; boşsa uygulanmaz, TBK md. 470 vd. uyarısı üretir
// - KAMU: Güncel resmî metin doğrulanıp onaylanmadan hazır gösterilmez (isReady=false)
// - "Bu neden?" (explainWhy), "Kural kalkanı" (runRuleShield), "Ne olur?" (simulateWhatIf)
// ============================================================================

import { roundMoney } from './sozlesmePozCalc';

export type RuleProfileCode = 'OZEL' | 'KAMU';
export type DualContractType = 'birim_fiyat' | 'goturu_bedel' | 'maliyet_arti_kar' | 'karma';

export interface RuleProfileRules {
  workIncrease: {
    goturuPct: number | null;
    birimFiyatPct: number | null;
    authorizedMaxPct: number | null;
    status?: 'ONAYLI' | 'DOGRULANMADI';
  };
  emptyClausePolicy: 'warn_tbk_470_no_assumption' | 'enforce_statutory';
  approvalFlow: 'two_stage' | 'single_stage';
  formTemplate: 'ozel_standart' | 'kamu_yigs';
}

export interface RuleProfileVersion {
  id: string;
  profileCode: RuleProfileCode;
  versionNo: number;
  versionLabel: string;
  effectiveFrom: string;
  legalBasisSummary: string;
  isReady: boolean;
  legalVerifiedBy?: string | null;
  legalVerifiedAt?: string | null;
  rules: RuleProfileRules;
}

export const DEFAULT_OZEL_PROFILE_V1: RuleProfileVersion = {
  id: 'global-ozel-v1',
  profileCode: 'OZEL',
  versionNo: 1,
  versionLabel: 'OZEL-v1.0',
  effectiveFrom: '2026-01-01',
  legalBasisSummary: 'TBK md. 470 vd. — Kurallar sözleşmeden gelir; boş şartlar uygulanmaz.',
  isReady: true,
  rules: {
    workIncrease: { goturuPct: null, birimFiyatPct: null, authorizedMaxPct: null, status: 'ONAYLI' },
    emptyClausePolicy: 'warn_tbk_470_no_assumption',
    approvalFlow: 'two_stage',
    formTemplate: 'ozel_standart',
  },
};

export const DEFAULT_KAMU_PROFILE_V1_DRAFT: RuleProfileVersion = {
  id: 'global-kamu-v1-draft',
  profileCode: 'KAMU',
  versionNo: 1,
  versionLabel: 'KAMU-v1.0-TASLAK',
  effectiveFrom: '2026-01-01',
  legalBasisSummary: '4734 / 4735 / YİGŞ — DOĞRULANMADI (güncel resmî metin ve kullanıcı onayı bekleniyor).',
  isReady: false,
  legalVerifiedBy: null,
  legalVerifiedAt: null,
  rules: {
    workIncrease: { goturuPct: 10, birimFiyatPct: 20, authorizedMaxPct: 40, status: 'DOGRULANMADI' },
    emptyClausePolicy: 'enforce_statutory',
    approvalFlow: 'two_stage',
    formTemplate: 'kamu_yigs',
  },
};

/** Yürürlükteki sözleşmenin profili değiştirilemez */
export function canChangeContractProfile(contractStatus: string): boolean {
  return contractStatus === 'taslak' || contractStatus === 'onayda';
}

// ----------------------------------------------------------------------------
// 1. "BU NEDEN?" — Yapılandırılmış Hesap Dayanak İzi
// ----------------------------------------------------------------------------

export interface WhyExplanation {
  code: string;
  label: string;
  amount: number;
  basis: string;
  ruleProfileCode: RuleProfileCode;
  ruleProfileVersion: string;
  matrah: number;
  formula: string;
  source: 'sozlesme' | 'kural_profili' | 'vergi_parametresi' | 'hesap';
}

export function buildWhyExplanation(input: WhyExplanation): WhyExplanation {
  return {
    ...input,
    amount: roundMoney(input.amount),
    matrah: roundMoney(input.matrah),
  };
}

// ----------------------------------------------------------------------------
// 2. "KURAL KALKANI" — Onay Öncesi Eksik ve Aykırılık Denetimi
// ----------------------------------------------------------------------------

export interface RuleShieldFinding {
  code: string;
  severity: 'blocker' | 'warning';
  field?: string;
  message: string;
  legalRef?: string;
}

export interface RuleShieldInput {
  profile: RuleProfileVersion;
  contractStatus: string;
  previousProfileVersionId?: string | null;
  contractType: DualContractType;
  currency: 'TRY' | 'USD' | 'EUR';
  fxExemptionReason?: string;
  initialAmount: number;
  proposedCurrentAmount: number;
  costPlusFeeRate?: number | null;
  paymentTermDays?: number | null;
  delayPenaltyDailyRate?: number | null;
  workIncreaseLimitPct?: number | null;
  hasAuthorizedIncreaseDecision?: boolean;
  taxParamsAccountingApproved?: boolean;
}

export interface RuleShieldResult {
  canApprove: boolean;
  blockers: RuleShieldFinding[];
  warnings: RuleShieldFinding[];
}

export function runRuleShield(input: RuleShieldInput): RuleShieldResult {
  const blockers: RuleShieldFinding[] = [];
  const warnings: RuleShieldFinding[] = [];

  // 1) KAMU profili doğrulanıp onaylanmadan hazır gösterilmez
  if (input.profile.profileCode === 'KAMU' && !input.profile.isReady) {
    blockers.push({
      code: 'KAMU_PROFILE_NOT_VERIFIED',
      severity: 'blocker',
      field: 'rule_profile_version_id',
      message: 'KAMU kural profili güncel resmî metinden doğrulanıp onaylanmadan kullanılamaz (DOĞRULANMADI).',
      legalRef: '4734 / 4735 / YİGŞ',
    });
  }

  // 2) Yürürlükteki sözleşmede profil değişimi engeli
  if (
    input.previousProfileVersionId &&
    input.previousProfileVersionId !== input.profile.id &&
    !canChangeContractProfile(input.contractStatus)
  ) {
    blockers.push({
      code: 'ACTIVE_CONTRACT_PROFILE_LOCKED',
      severity: 'blocker',
      field: 'rule_profile_version_id',
      message: `Yürürlükteki sözleşmenin (${input.contractStatus}) kural profili değiştirilemez.`,
    });
  }

  // 3) Maliyet + Kâr sözleşmesinde kâr/ücret oranı zorunlu
  if (input.contractType === 'maliyet_arti_kar' && (input.costPlusFeeRate == null || input.costPlusFeeRate < 0)) {
    blockers.push({
      code: 'MISSING_COST_PLUS_FEE',
      severity: 'blocker',
      field: 'cost_plus_fee_rate',
      message: 'Maliyet+kâr sözleşmesinde kâr/hizmet oranı belirtilmelidir.',
    });
  }

  // 4) Dövizli sözleşmede 32 sayılı Karar istisna gerekçesi
  if (input.currency !== 'TRY' && !(input.fxExemptionReason || '').trim()) {
    blockers.push({
      code: 'MISSING_FX_EXEMPTION',
      severity: 'blocker',
      field: 'fx_exemption_reason',
      message: 'Dövizli sözleşmede 32 sayılı Karar istisna gerekçesi zorunludur.',
      legalRef: 'Türk Parası Kıymetini Koruma Hakkında 32 Sayılı Karar',
    });
  }

  // 5) ÖZEL profilde boş ticari şartlar için TBK md. 470 vd. hukuki boşluk uyarısı (varsayım YOK)
  if (input.profile.profileCode === 'OZEL') {
    if (input.paymentTermDays == null) {
      warnings.push({
        code: 'TBK_470_GAP_PAYMENT_TERM',
        severity: 'warning',
        field: 'payment_term_days',
        message: 'Ödeme vadesi sözleşmede boş bırakıldı; varsayım yapılmayacaktır (TBK md. 470 vd.).',
        legalRef: 'TBK md. 470 vd.',
      });
    }
    if (input.delayPenaltyDailyRate == null) {
      warnings.push({
        code: 'TBK_470_GAP_DELAY_PENALTY',
        severity: 'warning',
        field: 'delay_penalty_daily_rate',
        message: 'Gecikme cezası oranı sözleşmede boş; ceza otomatik uygulanmayacaktır (TBK md. 470 vd.).',
        legalRef: 'TBK md. 470 vd.',
      });
    }
    if (input.workIncreaseLimitPct == null) {
      warnings.push({
        code: 'TBK_470_GAP_INCREASE_LIMIT',
        severity: 'warning',
        field: 'work_increase_limit',
        message: 'İş artış sınırı sözleşmede tanımlı değil; varsayılan sınır uygulanmayacaktır (TBK md. 470 vd.).',
        legalRef: 'TBK md. 470 vd.',
      });
    }
  }

  // 6) İş artışı sınır kontrolü (sürümlü kural profili + sözleşme kuralı)
  const increasePct =
    input.initialAmount > 0
      ? roundMoney(((input.proposedCurrentAmount - input.initialAmount) / input.initialAmount) * 100)
      : 0;

  let limitPct: number | null = input.workIncreaseLimitPct ?? null;
  if (input.profile.profileCode === 'KAMU') {
    if (input.contractType === 'goturu_bedel') {
      limitPct = input.profile.rules.workIncrease.goturuPct;
    } else if (input.contractType === 'birim_fiyat') {
      limitPct = input.hasAuthorizedIncreaseDecision
        ? input.profile.rules.workIncrease.authorizedMaxPct
        : input.profile.rules.workIncrease.birimFiyatPct;
    }
  }

  if (limitPct != null && increasePct > limitPct) {
    blockers.push({
      code: 'WORK_INCREASE_LIMIT_EXCEEDED',
      severity: 'blocker',
      field: 'proposedCurrentAmount',
      message: `İş artışı (%${increasePct}) izin verilen sınırı (%${limitPct}) aşıyor.`,
      legalRef: input.profile.legalBasisSummary,
    });
  }

  // 7) Vergi parametreleri muhasebe onayı uyarısı
  if (input.taxParamsAccountingApproved === false) {
    warnings.push({
      code: 'TAX_PARAMS_UNAPPROVED',
      severity: 'warning',
      message: 'Vergi ve kesinti parametreleri henüz muhasebe tarafından onaylanmamış.',
    });
  }

  return {
    canApprove: blockers.length === 0,
    blockers,
    warnings,
  };
}

// ----------------------------------------------------------------------------
// 3. "NE OLUR DENEMESİ" — Kayıtları Değiştirmeden Etki Simülasyonu (Pure)
// ----------------------------------------------------------------------------

export interface WhatIfSimulationInput {
  baseShieldInput: RuleShieldInput;
  directCostAmount: number;
  hypotheticalDeltaAmount: number;
  hypotheticalFeeRate?: number | null;
}

export interface WhatIfSimulationResult {
  mutatedSource: false;
  baseTotal: number;
  simulatedTotal: number;
  deltaAmount: number;
  deltaPct: number;
  shieldBefore: RuleShieldResult;
  shieldAfter: RuleShieldResult;
  explanations: WhyExplanation[];
}

export function simulateWhatIf(input: WhatIfSimulationInput): WhatIfSimulationResult {
  const { baseShieldInput } = input;
  const feeRateBefore = baseShieldInput.costPlusFeeRate ?? 0;
  const feeRateAfter = input.hypotheticalFeeRate ?? feeRateBefore;

  const baseTotal =
    baseShieldInput.contractType === 'maliyet_arti_kar'
      ? roundMoney(input.directCostAmount * (1 + feeRateBefore))
      : roundMoney(baseShieldInput.proposedCurrentAmount);

  const simDirect = roundMoney(input.directCostAmount + input.hypotheticalDeltaAmount);
  const simulatedTotal =
    baseShieldInput.contractType === 'maliyet_arti_kar'
      ? roundMoney(simDirect * (1 + feeRateAfter))
      : roundMoney(baseShieldInput.proposedCurrentAmount + input.hypotheticalDeltaAmount);

  const deltaAmount = roundMoney(simulatedTotal - baseTotal);
  const deltaPct = baseTotal > 0 ? roundMoney((deltaAmount / baseTotal) * 100) : 0;

  const shieldBefore = runRuleShield({ ...baseShieldInput });
  const shieldAfter = runRuleShield({
    ...baseShieldInput,
    proposedCurrentAmount: simulatedTotal,
    costPlusFeeRate: feeRateAfter,
  });

  const explanations: WhyExplanation[] = [
    buildWhyExplanation({
      code: 'WHAT_IF_TOTAL',
      label:
        baseShieldInput.contractType === 'maliyet_arti_kar'
          ? 'Simüle Edilen Maliyet + Kâr Toplamı'
          : 'Simüle Edilen Güncel Sözleşme Bedeli',
      amount: simulatedTotal,
      basis: baseShieldInput.profile.legalBasisSummary,
      ruleProfileCode: baseShieldInput.profile.profileCode,
      ruleProfileVersion: baseShieldInput.profile.versionLabel,
      matrah: baseShieldInput.contractType === 'maliyet_arti_kar' ? simDirect : baseTotal,
      formula:
        baseShieldInput.contractType === 'maliyet_arti_kar'
          ? `${simDirect} × (1 + ${feeRateAfter})`
          : `${baseTotal} + (${input.hypotheticalDeltaAmount})`,
      source: 'hesap',
    }),
  ];

  return {
    mutatedSource: false,
    baseTotal,
    simulatedTotal,
    deltaAmount,
    deltaPct,
    shieldBefore,
    shieldAfter,
    explanations,
  };
}
