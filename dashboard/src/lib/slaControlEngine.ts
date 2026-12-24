// ============================================================================
// RAUMOPS ERP — SLA KONTROL KULESİ & İKİ DÖNEMLİ TAŞERON BAKİYE DEVRİ MOTORU
// - Sabit sihirli vergi/teminat/stopaj/SLA sayısı YOKTUR; tüm eşikler parametre!
// - İş günü ve tatil takvimi opsiyonlu SLA hesabı: ZAMANINDA | RISKTE | SLA_ASILDI
// - NORMAL / MINHA / REVISION_ADJUST + Avans / Teminat / Malzeme İrsaliyesi / Stopaj
//   dönemlik bakiye devri ve mükerrer mahsup engeli.
// ============================================================================

import { roundDecimal } from './greenBookEngine';
import { roundMoney } from './hakedisEngine';

export type SlaState = 'ZAMANINDA' | 'RISKTE' | 'SLA_ASILDI' | 'SLA_KURALI_YOK';

export interface SlaRuleConfig {
  id: string;
  entity_type: 'hakedis_reports' | 'metraj_atasman' | 'green_book_periods';
  stage_status: string;
  warning_hours: number;
  breach_hours: number;
  business_days_only: boolean;
  escalation_role: string;
}

export interface SlaEvaluationResult {
  sla_state: SlaState;
  elapsed_hours: number;
  remaining_to_breach_hours: number | null;
  should_escalate: boolean;
  escalation_role: string | null;
}

/**
 * Computes elapsed hours between enteredAt and now.
 * When businessDaysOnly is true, weekends (Sat/Sun) and listed YYYY-MM-DD holidays are excluded.
 */
export function computeElapsedHours(params: {
  enteredAt: Date;
  now: Date;
  businessDaysOnly: boolean;
  holidays?: Set<string>;
}): number {
  const { enteredAt, now, businessDaysOnly, holidays = new Set<string>() } = params;
  if (now.getTime() <= enteredAt.getTime()) return 0;

  if (!businessDaysOnly) {
    return roundDecimal((now.getTime() - enteredAt.getTime()) / 3_600_000, 2);
  }

  let totalMs = 0;
  let cursor = new Date(enteredAt.getTime());
  const endMs = now.getTime();

  while (cursor.getTime() < endMs) {
    const dayStartUtc = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate());
    const nextDayMs = dayStartUtc + 86_400_000;
    const sliceEnd = Math.min(nextDayMs, endMs);

    const dow = cursor.getUTCDay(); // 0=Sun, 6=Sat
    const ymd = cursor.toISOString().slice(0, 10);
    const isWorkingDay = dow !== 0 && dow !== 6 && !holidays.has(ymd);

    if (isWorkingDay) {
      totalMs += sliceEnd - cursor.getTime();
    }
    cursor = new Date(sliceEnd);
  }

  return roundDecimal(totalMs / 3_600_000, 2);
}

export function evaluateSlaStatus(params: {
  rule: SlaRuleConfig | null;
  enteredAt: Date;
  now: Date;
  holidays?: Set<string>;
}): SlaEvaluationResult {
  const { rule, enteredAt, now, holidays } = params;
  if (!rule) {
    return {
      sla_state: 'SLA_KURALI_YOK',
      elapsed_hours: computeElapsedHours({ enteredAt, now, businessDaysOnly: false }),
      remaining_to_breach_hours: null,
      should_escalate: false,
      escalation_role: null,
    };
  }

  const elapsed = computeElapsedHours({
    enteredAt,
    now,
    businessDaysOnly: rule.business_days_only,
    holidays,
  });
  const remaining = roundDecimal(rule.breach_hours - elapsed, 2);

  if (elapsed >= rule.breach_hours) {
    return {
      sla_state: 'SLA_ASILDI',
      elapsed_hours: elapsed,
      remaining_to_breach_hours: remaining,
      should_escalate: true,
      escalation_role: rule.escalation_role,
    };
  }
  if (elapsed >= rule.warning_hours) {
    return {
      sla_state: 'RISKTE',
      elapsed_hours: elapsed,
      remaining_to_breach_hours: remaining,
      should_escalate: false,
      escalation_role: rule.escalation_role,
    };
  }
  return {
    sla_state: 'ZAMANINDA',
    elapsed_hours: elapsed,
    remaining_to_breach_hours: remaining,
    should_escalate: false,
    escalation_role: rule.escalation_role,
  };
}

// ============================================================================
// İKİ (VEYA ÇOK) DÖNEMLİ TAŞERON HAKEDİŞ + KESİNTİ BAKİYE DEVRİ MOTORU
// ============================================================================
export type WorkEntryType = 'NORMAL' | 'MINHA' | 'REVISION_ADJUST';

export interface SubcontractorPozSpec {
  poz_code: string;
  description: string;
  unit: string;
  contract_qty: number;
  unit_price: number;
}

export interface SubcontractorPeriodEntry {
  period_no: number;
  poz_code: string;
  entry_type: WorkEntryType;
  quantity: number;
  atasman_no: string;
}

export interface MaterialOffsetInput {
  period_no: number;
  dispatch_doc_no: string;
  material_name: string;
  amount: number;
}

export interface SubcontractorDeductionParams {
  /** Başlangıç verilen avans bakiyesi */
  opening_advance_balance: number;
  /** Sözleşmeden gelen avans mahsup oranı (örn. 0.10) */
  advance_recovery_rate: number;
  /** Sözleşmeden gelen nakit teminat oranı (örn. 0.05) */
  retention_rate: number;
  /** Veritabanı parametresinden gelen stopaj oranı (örn. 0.05; yıllara yaygın değilse 0) */
  stopaj_rate: number;
  /** Keşif aşımına izin var mı? (false ise aşım onay kilidi tetikler) */
  allow_qty_overrun: boolean;
}

export interface SubcontractorPeriodResult {
  period_no: number;
  poz_rows: Array<{
    poz_code: string;
    contract_qty: number;
    prev_cum_qty: number;
    curr_period_qty: number;
    total_cum_qty: number;
    unit_price: number;
    prev_cum_amount: number;
    curr_period_amount: number;
    total_cum_amount: number;
    is_overrun: boolean;
    overrun_qty: number;
  }>;
  gross_previous: number;
  gross_current: number;
  gross_cumulative: number;
  deductions: {
    avans_mahsup: number;
    nakit_teminat: number;
    malzeme_mahsup: number;
    stopaj: number;
    total_deductions: number;
  };
  net_payable: number;
  carryover_balances: {
    remaining_advance: number;
    cumulative_retention_held: number;
  };
  has_overrun: boolean;
  approval_blocked_by_overrun: boolean;
}

export function computeSubcontractorMultiPeriodLedger(params: {
  positions: SubcontractorPozSpec[];
  entries: SubcontractorPeriodEntry[];
  materialOffsets: MaterialOffsetInput[];
  deductionParams: SubcontractorDeductionParams;
  periods: number[];
}): { ok: true; results: SubcontractorPeriodResult[] } | { ok: false; code: string; error: string } {
  const { positions, entries, materialOffsets, deductionParams, periods } = params;

  // 1. Validate entries: MINHA must be negative, atasman_no required (kanıt zinciri)
  for (const e of entries) {
    if (!e.atasman_no || e.atasman_no.trim().length < 2) {
      return { ok: false, code: 'ATASMAN_ZORUNLU', error: `Ataçmansız satır hakedişe giremez (${e.poz_code}).` };
    }
    if (e.entry_type === 'MINHA' && e.quantity >= 0) {
      return { ok: false, code: 'MINHA_NEGATIF_OLMALI', error: `MINHA satırı negatif olmalıdır (${e.poz_code}).` };
    }
    if (e.entry_type !== 'MINHA' && e.quantity === 0) {
      return { ok: false, code: 'GECERSIZ_MIKTAR', error: `Miktar sıfır olamaz (${e.poz_code}).` };
    }
  }

  // 2. Validate material offsets: mandatory dispatch doc + NO duplicate irsaliye!
  const seenDispatches = new Set<string>();
  for (const m of materialOffsets) {
    const doc = (m.dispatch_doc_no || '').trim().toUpperCase();
    if (doc.length < 3) {
      return { ok: false, code: 'IRSALIYE_KANIT_ZORUNLU', error: 'Malzeme mahsubu için geçerli irsaliye no zorunludur.' };
    }
    if (seenDispatches.has(doc)) {
      return { ok: false, code: 'MUKERRER_MALZEME_MAHSUP', error: `Mükerrer malzeme mahsubu engellendi: ${doc}` };
    }
    seenDispatches.add(doc);
  }

  const sortedPeriods = [...periods].sort((a, b) => a - b);
  let remainingAdvance = roundMoney(deductionParams.opening_advance_balance);
  let cumulativeRetention = 0;
  let prevGrossCumulative = 0;
  const prevQtyByPoz = new Map<string, number>();
  const prevAmtByPoz = new Map<string, number>();

  const results: SubcontractorPeriodResult[] = [];

  for (const periodNo of sortedPeriods) {
    const periodEntries = entries.filter((e) => e.period_no === periodNo);
    const periodMaterials = materialOffsets.filter((m) => m.period_no === periodNo);

    const pozRows: SubcontractorPeriodResult['poz_rows'] = [];
    let grossCumulative = 0;
    let hasOverrun = false;

    for (const p of positions) {
      const prevQty = prevQtyByPoz.get(p.poz_code) ?? 0;
      const currQty = roundDecimal(
        periodEntries.filter((e) => e.poz_code === p.poz_code).reduce((s, e) => s + e.quantity, 0),
        4
      );
      const totalQty = roundDecimal(prevQty + currQty, 4);
      const prevAmt = prevAmtByPoz.get(p.poz_code) ?? 0;
      const totalAmt = roundMoney(totalQty * p.unit_price);
      const currAmt = roundMoney(totalAmt - prevAmt);
      const isOverrun = totalQty > p.contract_qty;
      const overrunQty = isOverrun ? roundDecimal(totalQty - p.contract_qty, 4) : 0;
      if (isOverrun) hasOverrun = true;

      grossCumulative = roundMoney(grossCumulative + totalAmt);
      prevQtyByPoz.set(p.poz_code, totalQty);
      prevAmtByPoz.set(p.poz_code, totalAmt);

      pozRows.push({
        poz_code: p.poz_code,
        contract_qty: p.contract_qty,
        prev_cum_qty: prevQty,
        curr_period_qty: currQty,
        total_cum_qty: totalQty,
        unit_price: p.unit_price,
        prev_cum_amount: prevAmt,
        curr_period_amount: currAmt,
        total_cum_amount: totalAmt,
        is_overrun: isOverrun,
        overrun_qty: overrunQty,
      });
    }

    const grossCurrent = roundMoney(grossCumulative - prevGrossCumulative);
    const positiveBase = Math.max(0, grossCurrent);

    const rawAdvance = roundMoney(positiveBase * deductionParams.advance_recovery_rate);
    const avansMahsup = roundMoney(Math.min(rawAdvance, remainingAdvance));
    remainingAdvance = roundMoney(remainingAdvance - avansMahsup);

    const nakitTeminat = roundMoney(positiveBase * deductionParams.retention_rate);
    cumulativeRetention = roundMoney(cumulativeRetention + nakitTeminat);

    const malzemeMahsup = roundMoney(periodMaterials.reduce((s, m) => s + m.amount, 0));
    const stopaj = roundMoney(positiveBase * deductionParams.stopaj_rate);

    const totalDeductions = roundMoney(avansMahsup + nakitTeminat + malzemeMahsup + stopaj);
    const netPayable = roundMoney(grossCurrent - totalDeductions);

    results.push({
      period_no: periodNo,
      poz_rows: pozRows,
      gross_previous: prevGrossCumulative,
      gross_current: grossCurrent,
      gross_cumulative: grossCumulative,
      deductions: {
        avans_mahsup: avansMahsup,
        nakit_teminat: nakitTeminat,
        malzeme_mahsup: malzemeMahsup,
        stopaj,
        total_deductions: totalDeductions,
      },
      net_payable: netPayable,
      carryover_balances: {
        remaining_advance: remainingAdvance,
        cumulative_retention_held: cumulativeRetention,
      },
      has_overrun: hasOverrun,
      approval_blocked_by_overrun: hasOverrun && !deductionParams.allow_qty_overrun,
    });

    prevGrossCumulative = grossCumulative;
  }

  return { ok: true, results };
}
