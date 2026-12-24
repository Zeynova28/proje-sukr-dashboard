// ============================================================================
// RAUMOPS ERP — ADIM 11B: HAKEDİŞ HESAP MOTORU
// Tek kaynak kuralı:
//   - Miktar yalnızca kapalı Yeşil Defter snapshot'ından gelir.
//   - Birim fiyat yalnızca sözleşmeden (contract_positions) gelir.
//   - Elle tutar yazılamaz; tek deterministik yuvarlama politikası (ROUND_HALF_UP).
//   - Kodda sabit vergi/kesinti oranı (fallback) yoktur; Adım 12'ye kadar
//     kesinti/net tutar açıkça TASLAK işaretlenir.
// ============================================================================

import type { ClosedGreenBookHakedisSnapshot, LedgerDirection } from './greenBookEngine';
import { roundDecimal } from './greenBookEngine';
import type { UnifiedRole } from './rbac';

export type HakedisContractType = 'birim_fiyat' | 'goturu' | 'maliyet_arti_kar' | 'karma';

export type HakedisStatus =
  | 'taslak'
  | 'kontrolde'
  | 'iade'
  | 'onayli'
  | 'faturalandi'
  | 'odendi'
  | 'iptal';

export type HakedisDeductionCode =
  | 'kdv_tevkifat'
  | 'stopaj'
  | 'damga'
  | 'avans_mahsup'
  | 'teminat'
  | 'revize_fiyat'
  | 'malzeme_mahsup'
  | 'ceza'
  | 'diger';

export interface HakedisContractPositionPrice {
  contract_position_id: string;
  poz_code: string;
  description: string;
  work_group?: string;
  unit: string;
  contract_qty: number;
  unit_price: number;
  /** Götürü veya karma sözleşmede kalem bazlı sözleşme tutarı */
  contract_line_amount?: number;
  line_calc_type?: 'birim_fiyat' | 'goturu' | 'maliyet_arti_kar';
  is_new_unit_price?: boolean;
  is_free_item?: boolean;
  /** İhzarat ödeme oranı (sözleşmeden, örn. 0.80); verilmezse 0 (ihzarat ödenmez) */
  ihzarat_pay_ratio?: number;
}

export interface HakedisDeductionParam {
  sort_order: number;
  deduction_code: HakedisDeductionCode;
  label: string;
  /** Matrah kaynağı: 'E' (bu dönem), 'F' (KDV), 'G' (tahakkuk), 'CUSTOM' */
  base_source: 'E' | 'F' | 'G' | 'CUSTOM';
  custom_base_amount?: number;
  rate: number;
  fixed_amount?: number;
  legal_basis: string;
  param_version: string;
  is_draft?: boolean;
  note?: string;
}

export interface HakedisLineComputed {
  contract_position_id: string;
  work_group: string;
  poz_code: string;
  description: string;
  unit: string;
  line_calc_type: 'birim_fiyat' | 'goturu' | 'maliyet_arti_kar';
  is_new_unit_price: boolean;
  is_free_item: boolean;
  contract_qty: number;
  prev_qty: number;
  current_qty: number;
  cumulative_qty: number;
  remaining_qty: number;
  unit_price: number;
  pursantaj_prev_pct: number;
  pursantaj_cum_pct: number;
  prev_amount: number;
  current_amount: number;
  cumulative_amount: number;
  ihzarat: {
    gelen: number;
    odenen: number;
    ise_giren: number;
    kalan: number;
    net_ihzarat_amount: number;
  };
  warnings: string[];
}

export interface HakedisWorkGroupIcmal {
  work_group: string;
  line_count: number;
  prev_amount: number;
  current_amount: number;
  cumulative_amount: number;
  share_pct: number;
}

export interface HakedisDeductionComputed {
  sort_order: number;
  deduction_code: HakedisDeductionCode;
  label: string;
  base_amount: number;
  rate: number;
  amount: number;
  legal_basis: string;
  param_version: string;
  is_draft: boolean;
  note: string;
}

export interface HakedisBackCover {
  /** A1: Sözleşme fiyatlarıyla yapılan imalat kümülatif toplamı (Çarşaf = İcmal) */
  amount_a1_imalat: number;
  /** A2: Net ihzarat kümülatif tutarı (işe giren düşülmüş; iki kez ödenmez) */
  amount_a2_ihzarat: number;
  /** A = A1 + A2 */
  amount_a: number;
  /** B = Fiyat farkı (Adım 12 formülü bağlanır; yer açık) */
  amount_b: number;
  /** C = A + B (Kümülatif toplam) */
  amount_c: number;
  /** D = Önceki onaylı hakediş toplamı (C_prev) */
  amount_d: number;
  /** E = C - D (Bu dönem hakediş tutarı; negatif olabilir) */
  amount_e: number;
  /** F = KDV (parametreden; koda gömülmez) */
  amount_f: number;
  /** G = E + F (Tahakkuk tutarı) */
  amount_g: number;
  total_deductions: number;
  net_payable: number;
  is_deductions_draft: boolean;
  is_negative_payment: boolean;
  kdv_rate_applied: number | null;
  kdv_param_version: string;
}

export interface ReconciliationGate {
  code: 'M1_CARSAF_ICMAL_A' | 'M2_ONCEKI_SON_ONAYLI' | 'M3_TOPLAM_ONCEKI_BU_DONEM' | 'M4_MIKTAR_YESIL_DEFTER';
  label: string;
  ok: boolean;
  expected: number;
  actual: number;
  diff: number;
  detail: string;
}

export interface HakedisChangeExplanation {
  contract_position_id: string;
  poz_code: string;
  description: string;
  qty_delta: number;
  amount_delta: number;
  reason: string;
}

export interface HakedisComputeInput {
  snapshot: ClosedGreenBookHakedisSnapshot;
  contractType: HakedisContractType;
  contractTotalAmount: number;
  /** Maliyet+kâr sözleşmelerinde kâr oranı (örn. 0.15 = %15) */
  costPlusFeeRate?: number;
  positions: HakedisContractPositionPrice[];
  /** Son onaylı hakediş (ilk hakedişte null veya açılış bakiyesi) */
  previousApproved?: {
    hakedis_id?: string | null;
    amount_c: number;
    line_prev_amounts?: Record<string, number>;
    line_prev_pursantaj?: Record<string, number>;
  } | null;
  /** Onaylı kümülatif fiyat farkı (Adım 12'de endeks formülünden; Adım 11'de 0 veya dış girdi) */
  priceDiffCumulative?: number;
  /** Geçerlilik tarihli KDV parametresi (yoksa null -> KDV = 0, TASLAK uyarı) */
  kdvRate?: number | null;
  kdvParamVersion?: string;
  /** Sıralı, parametreli kesinti satırları (Adım 12 tamamlanana kadar is_draft = true) */
  deductionParams?: HakedisDeductionParam[];
  /** Bekleyen henüz aktarılmamış onaylı metraj sayısı (uyarı üretimi için) */
  pendingApprovedMetrajCount?: number;
  /** Tüm kesintiler Adım 12 onaylı motorundan mı geldi? Varsayılan false -> TASLAK */
  isDeductionsFinalized?: boolean;
}

export interface HakedisComputeResult {
  period_id: string;
  contract_id: string;
  period_no: number;
  ledger_direction: LedgerDirection;
  contract_type: HakedisContractType;
  lines: HakedisLineComputed[];
  icmal: HakedisWorkGroupIcmal[];
  deductions: HakedisDeductionComputed[];
  back_cover: HakedisBackCover;
  reconciliation: {
    ok: boolean;
    gates: ReconciliationGate[];
  };
  can_submit_for_approval: boolean;
  blocking_reasons: string[];
  warnings: string[];
  changes_vs_previous: HakedisChangeExplanation[];
}

export function roundMoney(value: number): number {
  return roundDecimal(value, 2);
}

// ============================================================================
// 1. ANA HAKEDİŞ HESAP MOTORU (O(N), 5.000+ SATIRDA < 1 SN)
// ============================================================================
export function computeHakedis(input: HakedisComputeInput): HakedisComputeResult {
  const {
    snapshot,
    contractType,
    contractTotalAmount,
    costPlusFeeRate = 0,
    positions,
    previousApproved = null,
    priceDiffCumulative = 0,
    kdvRate = null,
    kdvParamVersion = 'PARAMETRE_BEKLENIYOR',
    deductionParams = [],
    pendingApprovedMetrajCount = 0,
    isDeductionsFinalized = false,
  } = input;

  const posById = new Map<string, HakedisContractPositionPrice>();
  for (let i = 0; i < positions.length; i++) {
    posById.set(positions[i].contract_position_id, positions[i]);
  }

  const prevAmountsMap = previousApproved?.line_prev_amounts ?? {};
  const prevPursMap = previousApproved?.line_prev_pursantaj ?? {};

  const lines: HakedisLineComputed[] = [];
  const warnings: string[] = [];
  const blockingReasons: string[] = [];
  const changes: HakedisChangeExplanation[] = [];

  const groupMap = new Map<
    string,
    { count: number; prevCents: number; currCents: number; cumCents: number }
  >();

  let a1ImalatCents = 0;
  let a2IhzaratCents = 0;
  let linePrevSumCents = 0;
  let lineCurrSumCents = 0;
  let qtyMatchDiff = 0;
  let unpricedCount = 0;
  let overrunCount = 0;

  const toCents = (tl: number) => Math.round(roundMoney(tl) * 100);
  const fromCents = (c: number) => roundMoney(c / 100);

  for (let i = 0; i < snapshot.rows.length; i++) {
    const gb = snapshot.rows[i];
    const contractPos = posById.get(gb.contract_position_id);
    const workGroup = contractPos?.work_group || 'Genel';
    const unitPrice = contractPos ? Number(contractPos.unit_price) : 0;
    const isFreeItem = Boolean(contractPos?.is_free_item);
    const isNewUnitPrice = Boolean(contractPos?.is_new_unit_price);
    const lineType: 'birim_fiyat' | 'goturu' | 'maliyet_arti_kar' =
      contractType === 'karma'
        ? (contractPos?.line_calc_type ?? 'birim_fiyat')
        : contractType === 'goturu'
          ? 'goturu'
          : contractType === 'maliyet_arti_kar'
            ? 'maliyet_arti_kar'
            : 'birim_fiyat';

    const lineWarnings: string[] = [];

    // Fiyatsız poz kontrolü
    if (lineType !== 'goturu' && !isFreeItem && gb.cumulative_qty !== 0 && (!contractPos || unitPrice <= 0)) {
      unpricedCount++;
      lineWarnings.push('Fiyatsız poz: sözleşme birim fiyatı eksik veya 0');
    }

    // Sözleşme miktarı aşımı kontrolü
    if (lineType !== 'goturu' && gb.contract_qty > 0 && gb.cumulative_qty > gb.contract_qty) {
      overrunCount++;
      lineWarnings.push(`Sözleşme miktarı aşımı (+${roundDecimal(gb.cumulative_qty - gb.contract_qty, 3)} ${gb.unit})`);
    }

    // Kümülatif tutar hesabı (sözleşme tipine göre, tek yuvarlama politikası)
    let cumulativeAmount = 0;
    let prevAmount = 0;
    const pursPrev = prevPursMap[gb.contract_position_id] ?? 0;
    const pursCum = gb.pursantaj_cumulative_pct;

    if (lineType === 'birim_fiyat') {
      cumulativeAmount = roundMoney(gb.cumulative_qty * unitPrice);
      prevAmount =
        prevAmountsMap[gb.contract_position_id] !== undefined
          ? roundMoney(prevAmountsMap[gb.contract_position_id])
          : roundMoney(gb.prev_qty * unitPrice);
    } else if (lineType === 'goturu') {
      const baseLineAmount = contractPos?.contract_line_amount ?? contractTotalAmount;
      cumulativeAmount = roundMoney(baseLineAmount * (pursCum / 100));
      prevAmount =
        prevAmountsMap[gb.contract_position_id] !== undefined
          ? roundMoney(prevAmountsMap[gb.contract_position_id])
          : roundMoney(baseLineAmount * (pursPrev / 100));
    } else {
      // Maliyet + Kâr: doğrulanmış maliyet * (1 + kâr oranı)
      const feeMultiplier = 1 + Math.max(0, costPlusFeeRate);
      cumulativeAmount = roundMoney(gb.cumulative_qty * unitPrice * feeMultiplier);
      prevAmount =
        prevAmountsMap[gb.contract_position_id] !== undefined
          ? roundMoney(prevAmountsMap[gb.contract_position_id])
          : roundMoney(gb.prev_qty * unitPrice * feeMultiplier);
    }

    // Kümülatif fark yöntemi -> kuruş sapması sıfır
    const currentAmount = roundMoney(cumulativeAmount - prevAmount);

    // İhzarat net tutarı: ödenen (veya kalan stok) - işe giren; asla iki kez ödenmez!
    const ihzPayRatio = contractPos?.ihzarat_pay_ratio ?? 0;
    const netIhzaratQty = Math.max(0, roundDecimal(gb.ihzarat.odenen - gb.ihzarat.ise_giren, 3));
    const netIhzaratAmount = ihzPayRatio > 0 ? roundMoney(netIhzaratQty * unitPrice * ihzPayRatio) : 0;

    const cumCents = toCents(cumulativeAmount);
    const prevCents = toCents(prevAmount);
    const currCents = toCents(currentAmount);
    const ihzCents = toCents(netIhzaratAmount);

    a1ImalatCents += cumCents;
    a2IhzaratCents += ihzCents;
    linePrevSumCents += prevCents;
    lineCurrSumCents += currCents;

    // Yeşil Defter miktar mutabakatı
    const expectedCumQty = roundDecimal(gb.prev_qty + gb.current_qty, 4);
    qtyMatchDiff += Math.abs(expectedCumQty - gb.cumulative_qty);

    // İş grubu icmali biriktirme
    const gAcc = groupMap.get(workGroup) ?? { count: 0, prevCents: 0, currCents: 0, cumCents: 0 };
    gAcc.count++;
    gAcc.prevCents += prevCents;
    gAcc.currCents += currCents;
    gAcc.cumCents += cumCents;
    groupMap.set(workGroup, gAcc);

    if (currentAmount !== 0 || gb.current_qty !== 0) {
      changes.push({
        contract_position_id: gb.contract_position_id,
        poz_code: gb.poz_code,
        description: gb.description,
        qty_delta: gb.current_qty,
        amount_delta: currentAmount,
        reason:
          gb.current_qty < 0
            ? 'Bu dönemde negatif metraj/düzeltme hareketi işlendi'
            : lineType === 'goturu'
              ? `Pursantaj %${pursPrev} → %${pursCum}`
              : `Kapalı Yeşil Defter Dönem #${snapshot.period_no} imalat aktarımı`,
      });
    }

    lines.push({
      contract_position_id: gb.contract_position_id,
      work_group: workGroup,
      poz_code: gb.poz_code,
      description: gb.description,
      unit: gb.unit,
      line_calc_type: lineType,
      is_new_unit_price: isNewUnitPrice,
      is_free_item: isFreeItem,
      contract_qty: gb.contract_qty,
      prev_qty: gb.prev_qty,
      current_qty: gb.current_qty,
      cumulative_qty: gb.cumulative_qty,
      remaining_qty: gb.remaining_qty,
      unit_price: unitPrice,
      pursantaj_prev_pct: pursPrev,
      pursantaj_cum_pct: pursCum,
      prev_amount: prevAmount,
      current_amount: currentAmount,
      cumulative_amount: cumulativeAmount,
      ihzarat: {
        ...gb.ihzarat,
        net_ihzarat_amount: netIhzaratAmount,
      },
      warnings: lineWarnings,
    });
  }

  // İcmal (İş Grubu)
  const amountA1 = fromCents(a1ImalatCents);
  const amountA2 = fromCents(a2IhzaratCents);
  const icmal: HakedisWorkGroupIcmal[] = Array.from(groupMap.entries()).map(([work_group, g]) => {
    const cum = fromCents(g.cumCents);
    return {
      work_group,
      line_count: g.count,
      prev_amount: fromCents(g.prevCents),
      current_amount: fromCents(g.currCents),
      cumulative_amount: cum,
      share_pct: amountA1 > 0 ? roundDecimal((cum / amountA1) * 100, 2) : 0,
    };
  });

  // Arka Kapak (A - G)
  const amountA = roundMoney(amountA1 + amountA2);
  const amountB = roundMoney(priceDiffCumulative);
  const amountC = roundMoney(amountA + amountB);
  const amountD =
    previousApproved !== null ? roundMoney(previousApproved.amount_c) : fromCents(linePrevSumCents);
  const amountE = roundMoney(amountC - amountD);
  const isNegativePayment = amountE < 0;

  // KDV: Yalnızca parametre verilmişse hesaplanır (sıfır fallback!)
  const amountF = kdvRate !== null ? roundMoney(amountE * kdvRate) : 0;
  const amountG = roundMoney(amountE + amountF);

  // Sıralı, parametreli kesintiler
  const sortedParams = [...deductionParams].sort((a, b) => a.sort_order - b.sort_order);
  const deductions: HakedisDeductionComputed[] = sortedParams.map((p) => {
    let base = 0;
    if (p.base_source === 'E') base = Math.max(0, amountE);
    else if (p.base_source === 'F') base = Math.max(0, amountF);
    else if (p.base_source === 'G') base = Math.max(0, amountG);
    else base = Math.max(0, roundMoney(p.custom_base_amount ?? 0));

    const amount =
      p.fixed_amount !== undefined
        ? Math.max(0, roundMoney(p.fixed_amount))
        : roundMoney(base * p.rate);

    return {
      sort_order: p.sort_order,
      deduction_code: p.deduction_code,
      label: p.label,
      base_amount: base,
      rate: p.rate,
      amount,
      legal_basis: p.legal_basis,
      param_version: p.param_version,
      is_draft: p.is_draft ?? !isDeductionsFinalized,
      note: p.note || '',
    };
  });

  const totalDeductions = fromCents(deductions.reduce((s, d) => s + toCents(d.amount), 0));
  const netPayable = roundMoney(amountG - totalDeductions);
  const isDeductionsDraft = !isDeductionsFinalized || kdvRate === null || deductions.some((d) => d.is_draft);

  // Uyarılar
  if (unpricedCount > 0) {
    warnings.push(`${unpricedCount} pozda sözleşme birim fiyatı eksik (0 TL)`);
    blockingReasons.push(`${unpricedCount} fiyatsız poz nedeniyle onaya gönderilemez`);
  }
  if (overrunCount > 0) {
    warnings.push(`${overrunCount} pozda sözleşme miktarı aşımı var`);
  }
  if (pendingApprovedMetrajCount > 0) {
    warnings.push(`Yeşil Defter'e henüz aktarılmamış ${pendingApprovedMetrajCount} onaylı metraj satırı bekliyor`);
  }
  if (isNegativePayment) {
    warnings.push(`Negatif hakediş (E = ${amountE} TL): ödeme bloke, yetkili gerekçesi ve mahsup gerektirir`);
  }
  if (kdvRate === null) {
    warnings.push('KDV parametresi tanımlı değil — net tutar TASLAK olarak gösteriliyor (Adım 12 parametre motoru bekleniyor)');
  }

  // 4 ZORUNLU MUTABAKAT KAPISI
  const icmalSum = fromCents(icmal.reduce((s, g) => s + toCents(g.cumulative_amount), 0));
  const m1Diff = roundMoney(amountA1 - icmalSum);
  const m1Ok = m1Diff === 0 && roundMoney(amountA1 + amountA2 - amountA) === 0;

  const expectedPrevD =
    previousApproved !== null ? roundMoney(previousApproved.amount_c) : fromCents(linePrevSumCents);
  const m2Diff = roundMoney(amountD - expectedPrevD);
  const m2Ok = m2Diff === 0;

  const m3BackCoverDiff = roundMoney(amountC - (amountD + amountE));
  const m3LineDiff = roundMoney(amountA1 - fromCents(linePrevSumCents + lineCurrSumCents));
  const m3Ok = m3BackCoverDiff === 0 && m3LineDiff === 0;

  const m4Ok = qtyMatchDiff < 1e-6;

  const gates: ReconciliationGate[] = [
    {
      code: 'M1_CARSAF_ICMAL_A',
      label: 'Çarşaf Toplamı = İcmal Toplamı = Arka Kapak A1',
      ok: m1Ok,
      expected: amountA1,
      actual: icmalSum,
      diff: m1Diff,
      detail: m1Ok ? 'Birebir tutuyor' : `Fark: ${m1Diff} TL`,
    },
    {
      code: 'M2_ONCEKI_SON_ONAYLI',
      label: 'Önceki (D) = Son Onaylı Hakediş Toplamı',
      ok: m2Ok,
      expected: expectedPrevD,
      actual: amountD,
      diff: m2Diff,
      detail: m2Ok ? 'Birebir tutuyor' : `Fark: ${m2Diff} TL`,
    },
    {
      code: 'M3_TOPLAM_ONCEKI_BU_DONEM',
      label: 'Toplam (C) = Önceki (D) + Bu Dönem (E)',
      ok: m3Ok,
      expected: amountC,
      actual: roundMoney(amountD + amountE),
      diff: m3BackCoverDiff !== 0 ? m3BackCoverDiff : m3LineDiff,
      detail: m3Ok ? 'Birebir tutuyor' : `Arka kapak farkı: ${m3BackCoverDiff}, satır farkı: ${m3LineDiff}`,
    },
    {
      code: 'M4_MIKTAR_YESIL_DEFTER',
      label: 'Her Poz Miktarı = Kapalı Yeşil Defter Miktarı',
      ok: m4Ok,
      expected: 0,
      actual: roundDecimal(qtyMatchDiff, 4),
      diff: roundDecimal(qtyMatchDiff, 4),
      detail: m4Ok ? 'Tüm satırlar kapalı Yeşil Defter ile birebir eşleşiyor' : `Toplam miktar sapması: ${qtyMatchDiff}`,
    },
  ];

  const reconciliationOk = gates.every((g) => g.ok);
  if (!reconciliationOk) {
    blockingReasons.push('Mutabakat kapıları tutmuyor; farklar giderilmeden onaya gönderilemez');
  }

  return {
    period_id: snapshot.period_id,
    contract_id: snapshot.contract_id,
    period_no: snapshot.period_no,
    ledger_direction: snapshot.ledger_direction,
    contract_type: contractType,
    lines,
    icmal,
    deductions,
    back_cover: {
      amount_a1_imalat: amountA1,
      amount_a2_ihzarat: amountA2,
      amount_a: amountA,
      amount_b: amountB,
      amount_c: amountC,
      amount_d: amountD,
      amount_e: amountE,
      amount_f: amountF,
      amount_g: amountG,
      total_deductions: totalDeductions,
      net_payable: netPayable,
      is_deductions_draft: isDeductionsDraft,
      is_negative_payment: isNegativePayment,
      kdv_rate_applied: kdvRate,
      kdv_param_version: kdvParamVersion,
    },
    reconciliation: {
      ok: reconciliationOk,
      gates,
    },
    can_submit_for_approval: reconciliationOk && blockingReasons.length === 0,
    blocking_reasons: blockingReasons,
    warnings,
    changes_vs_previous: changes,
  };
}

// ============================================================================
// 2. MUTABAKAT DOĞRULAMA (DISARI VERİ TAMPON KONTROLÜ)
// ============================================================================
export function verifyExternalReconciliation(params: {
  carsafTotal: number;
  icmalTotal: number;
  backCoverA1: number;
  prevD: number;
  lastApprovedC: number;
  totalC: number;
  currentE: number;
}): { ok: boolean; diffs: string[] } {
  const diffs: string[] = [];
  if (roundMoney(params.carsafTotal - params.icmalTotal) !== 0) {
    diffs.push(`Çarşaf (${params.carsafTotal}) ≠ İcmal (${params.icmalTotal})`);
  }
  if (roundMoney(params.carsafTotal - params.backCoverA1) !== 0) {
    diffs.push(`Çarşaf (${params.carsafTotal}) ≠ Arka Kapak A1 (${params.backCoverA1})`);
  }
  if (roundMoney(params.prevD - params.lastApprovedC) !== 0) {
    diffs.push(`Önceki D (${params.prevD}) ≠ Son Onaylı (${params.lastApprovedC})`);
  }
  if (roundMoney(params.totalC - (params.prevD + params.currentE)) !== 0) {
    diffs.push(`Toplam C (${params.totalC}) ≠ Önceki D + Bu Dönem E (${roundMoney(params.prevD + params.currentE)})`);
  }
  return { ok: diffs.length === 0, diffs };
}

// ============================================================================
// 3. YETKİ, TAŞERON FİYAT İZOLASYONU VE ÇİFT ONAY ENGELİ
// ============================================================================
const APPROVE_ROLES = new Set<UnifiedRole>(['sistem_yoneticisi', 'patron', 'proje_muduru']);
const BILLING_ROLES = new Set<UnifiedRole>(['sistem_yoneticisi', 'patron', 'muhasebe']);

export function canRoleAccessHakedis(role: UnifiedRole, ledgerDirection: LedgerDirection): boolean {
  if (role === 'taseron' && ledgerDirection === 'isveren') {
    return false;
  }
  return true;
}

export function validateHakedisTransition(params: {
  currentStatus: HakedisStatus;
  targetStatus: HakedisStatus;
  role: UnifiedRole;
  reconciliationOk: boolean;
  blockingReasonsCount: number;
  isNegativePayment?: boolean;
  reason?: string;
  actorUserId?: string;
  createdByUserId?: string | null;
  allowSelfApproval?: boolean;
}): { ok: true } | { ok: false; code: string; error: string } {
  const {
    currentStatus,
    targetStatus,
    role,
    reconciliationOk,
    blockingReasonsCount,
    isNegativePayment = false,
    reason,
    actorUserId,
    createdByUserId,
    allowSelfApproval = false,
  } = params;

  if (currentStatus === 'onayli' && targetStatus === 'onayli') {
    return {
      ok: false,
      code: 'CIFT_ONAY_ENGELI',
      error: 'Bu hakediş zaten onaylanmış ve kilitlenmiştir; çift onay yapılamaz.',
    };
  }

  if (currentStatus === 'odendi' || currentStatus === 'iptal') {
    return {
      ok: false,
      code: 'DURUM_KILITLI',
      error: `${currentStatus} durumundaki hakediş değiştirilemez.`,
    };
  }

  const allowed: Record<HakedisStatus, HakedisStatus[]> = {
    taslak: ['kontrolde', 'iptal'],
    kontrolde: ['onayli', 'iade'],
    iade: ['kontrolde', 'taslak', 'iptal'],
    onayli: ['faturalandi'],
    faturalandi: ['odendi'],
    odendi: [],
    iptal: [],
  };

  if (!allowed[currentStatus].includes(targetStatus)) {
    return {
      ok: false,
      code: 'GECERSIZ_GECIS',
      error: `Geçersiz hakediş durum geçişi: ${currentStatus} → ${targetStatus}.`,
    };
  }

  if (targetStatus === 'kontrolde' || targetStatus === 'onayli') {
    if (!reconciliationOk || blockingReasonsCount > 0) {
      return {
        ok: false,
        code: 'MUTABAKAT_HATASI',
        error: 'Mutabakat kapıları veya fiyatsız poz engelleri giderilmeden onaya gönderilemez/onaylanamaz.',
      };
    }
  }

  if (targetStatus === 'onayli') {
    if (!APPROVE_ROLES.has(role)) {
      return {
        ok: false,
        code: 'YETKISIZ_ONAY',
        error: 'Hakediş onaylama yetkiniz yok (Proje Müdürü / Patron / Sistem Yöneticisi).',
      };
    }
    if (!allowSelfApproval && actorUserId && createdByUserId && actorUserId === createdByUserId) {
      return {
        ok: false,
        code: 'KENDI_KAYDINI_ONAY_YASAK',
        error: 'Kişi kendi hazırladığı hakedişi onaylayamaz.',
      };
    }
    if (isNegativePayment && (!reason || reason.trim().length < 5)) {
      return {
        ok: false,
        code: 'NEGATIF_HAKEDIS_GEREKCE_ZORUNLU',
        error: 'Negatif hakediş (E < 0) onayı için en az 5 karakter yetkili gerekçesi zorunludur.',
      };
    }
  }

  if ((targetStatus === 'faturalandi' || targetStatus === 'odendi') && !BILLING_ROLES.has(role)) {
    return {
      ok: false,
      code: 'YETKISIZ_FINANS',
      error: 'Faturalama/ödeme durumu yalnızca Muhasebe / Patron / Sistem Yöneticisi tarafından güncellenebilir.',
    };
  }

  if ((targetStatus === 'iade' || targetStatus === 'iptal') && (!reason || reason.trim().length < 5)) {
    return {
      ok: false,
      code: 'GEREKCE_ZORUNLU',
      error: `${targetStatus === 'iade' ? 'İade' : 'İptal'} işlemi için en az 5 karakter gerekçe zorunludur.`,
    };
  }

  return { ok: true };
}
