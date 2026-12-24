import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubcontractorMultiPeriodLedger,
  evaluateSlaStatus,
  type SlaRuleConfig,
} from '../src/lib/slaControlEngine';

describe('RaumOps Hakediş SLA, İki Dönemli Taşeron Bakiye Devri & Regresyon Testleri (037)', () => {
  it('1. İki dönemli taşeron sayısal doğrulaması: NORMAL, MINHA, REVISION_ADJUST + avans/teminat/malzeme/stopaj bakiye devri', () => {
    const res = computeSubcontractorMultiPeriodLedger({
      positions: [
        { poz_code: 'POZ-01', description: 'Sıva İmalatı', unit: 'm²', contract_qty: 1000, unit_price: 200 },
        { poz_code: 'POZ-02', description: 'Boya İmalatı', unit: 'm²', contract_qty: 500, unit_price: 100 },
      ],
      entries: [
        // Dönem 1: POZ-01 400 (NORMAL) - 20 (MINHA) = 380 m² -> 76.000 TL; POZ-02 240 (NORMAL) -> 24.000 TL => Toplam Brüt = 100.000 TL
        { period_no: 1, poz_code: 'POZ-01', entry_type: 'NORMAL', quantity: 400, atasman_no: 'AT-01' },
        { period_no: 1, poz_code: 'POZ-01', entry_type: 'MINHA', quantity: -20, atasman_no: 'AT-01' },
        { period_no: 1, poz_code: 'POZ-02', entry_type: 'NORMAL', quantity: 240, atasman_no: 'AT-02' },
        // Dönem 2: POZ-01 +300 (NORMAL) - 10 (REVISION_ADJUST) = +290 m² (küm 670 -> 134.000); POZ-02 +120 (NORMAL) (küm 360 -> 36.000) => Küm = 170.000, Bu Dönem = 70.000 TL
        { period_no: 2, poz_code: 'POZ-01', entry_type: 'NORMAL', quantity: 300, atasman_no: 'AT-03' },
        { period_no: 2, poz_code: 'POZ-01', entry_type: 'REVISION_ADJUST', quantity: -10, atasman_no: 'AT-04' },
        { period_no: 2, poz_code: 'POZ-02', entry_type: 'NORMAL', quantity: 120, atasman_no: 'AT-05' },
      ],
      materialOffsets: [
        { period_no: 1, dispatch_doc_no: 'IRS-2026-001', material_name: 'Alçı Torba', amount: 8_000 },
        { period_no: 2, dispatch_doc_no: 'IRS-2026-002', material_name: 'Astar Boya', amount: 5_000 },
      ],
      deductionParams: {
        opening_advance_balance: 15_000, // Dönem 1: %10*100.000 = 10.000 (kalan 5.000); Dönem 2: min(%10*70.000=7.000, kalan 5.000) = 5.000 (kalan 0)!
        advance_recovery_rate: 0.1,
        retention_rate: 0.05,
        stopaj_rate: 0.05,
        allow_qty_overrun: false,
      },
      periods: [1, 2],
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    const [p1, p2] = res.results;

    // DÖNEM 1 doğrulama
    assert.equal(p1.gross_previous, 0);
    assert.equal(p1.gross_current, 100_000);
    assert.equal(p1.gross_cumulative, 100_000);
    assert.equal(p1.deductions.avans_mahsup, 10_000);
    assert.equal(p1.deductions.nakit_teminat, 5_000);
    assert.equal(p1.deductions.malzeme_mahsup, 8_000);
    assert.equal(p1.deductions.stopaj, 5_000);
    assert.equal(p1.deductions.total_deductions, 28_000);
    assert.equal(p1.net_payable, 72_000);
    assert.equal(p1.carryover_balances.remaining_advance, 5_000);
    assert.equal(p1.carryover_balances.cumulative_retention_held, 5_000);
    assert.equal(p1.has_overrun, false);

    // DÖNEM 2 doğrulama (kalan avans 5.000 TL tavanına çarpıyor, eksiye düşmüyor!)
    assert.equal(p2.gross_previous, 100_000);
    assert.equal(p2.gross_current, 70_000);
    assert.equal(p2.gross_cumulative, 170_000);
    assert.equal(p2.deductions.avans_mahsup, 5_000); // min(7.000, 5.000)
    assert.equal(p2.deductions.nakit_teminat, 3_500);
    assert.equal(p2.deductions.malzeme_mahsup, 5_000);
    assert.equal(p2.deductions.stopaj, 3_500);
    assert.equal(p2.deductions.total_deductions, 17_000);
    assert.equal(p2.net_payable, 53_000);
    assert.equal(p2.carryover_balances.remaining_advance, 0);
    assert.equal(p2.carryover_balances.cumulative_retention_held, 8_500);
    assert.equal(p2.approval_blocked_by_overrun, false);
  });

  it('2. Keşif aşımında allow_qty_overrun=false ise onay kilidi tetiklenir, aşım miktarı bayraklanır', () => {
    const res = computeSubcontractorMultiPeriodLedger({
      positions: [{ poz_code: 'POZ-01', description: 'Beton', unit: 'm³', contract_qty: 100, unit_price: 1000 }],
      entries: [{ period_no: 1, poz_code: 'POZ-01', entry_type: 'NORMAL', quantity: 115, atasman_no: 'AT-01' }],
      materialOffsets: [],
      deductionParams: {
        opening_advance_balance: 0,
        advance_recovery_rate: 0,
        retention_rate: 0,
        stopaj_rate: 0,
        allow_qty_overrun: false,
      },
      periods: [1],
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.results[0].has_overrun, true);
    assert.equal(res.results[0].poz_rows[0].overrun_qty, 15);
    assert.equal(res.results[0].approval_blocked_by_overrun, true);
  });

  it('3. Mükerrer malzeme/irsaliye mahsubu, eksik irsaliye ve ataçmansız satır reddedilir', () => {
    const dupMat = computeSubcontractorMultiPeriodLedger({
      positions: [{ poz_code: 'P1', description: 'İş', unit: 'm²', contract_qty: 100, unit_price: 100 }],
      entries: [{ period_no: 1, poz_code: 'P1', entry_type: 'NORMAL', quantity: 50, atasman_no: 'AT-01' }],
      materialOffsets: [
        { period_no: 1, dispatch_doc_no: 'IRS-999', material_name: 'Çimento', amount: 1000 },
        { period_no: 2, dispatch_doc_no: 'irs-999', material_name: 'Çimento Tekrar', amount: 1000 },
      ],
      deductionParams: { opening_advance_balance: 0, advance_recovery_rate: 0, retention_rate: 0, stopaj_rate: 0, allow_qty_overrun: true },
      periods: [1, 2],
    });
    assert.equal(dupMat.ok, false);
    if (!dupMat.ok) assert.equal(dupMat.code, 'MUKERRER_MALZEME_MAHSUP');

    const noAtasman = computeSubcontractorMultiPeriodLedger({
      positions: [{ poz_code: 'P1', description: 'İş', unit: 'm²', contract_qty: 100, unit_price: 100 }],
      entries: [{ period_no: 1, poz_code: 'P1', entry_type: 'NORMAL', quantity: 50, atasman_no: '' }],
      materialOffsets: [],
      deductionParams: { opening_advance_balance: 0, advance_recovery_rate: 0, retention_rate: 0, stopaj_rate: 0, allow_qty_overrun: true },
      periods: [1],
    });
    assert.equal(noAtasman.ok, false);
    if (!noAtasman.ok) assert.equal(noAtasman.code, 'ATASMAN_ZORUNLU');
  });

  it('4. SLA sınır testleri: takvim saati ve iş günü/tatil takvimi (ZAMANINDA | RISKTE | SLA_ASILDI)', () => {
    const calRule: SlaRuleConfig = {
      id: 'rule-1',
      entity_type: 'hakedis_reports',
      stage_status: 'kontrolde',
      warning_hours: 24,
      breach_hours: 48,
      business_days_only: false,
      escalation_role: 'patron',
    };

    const entered = new Date('2026-12-18T09:00:00Z'); // Cuma 09:00 UTC

    // 10 saat -> ZAMANINDA
    const s1 = evaluateSlaStatus({ rule: calRule, enteredAt: entered, now: new Date('2026-12-18T19:00:00Z') });
    assert.equal(s1.sla_state, 'ZAMANINDA');
    assert.equal(s1.should_escalate, false);

    // 30 saat -> RISKTE
    const s2 = evaluateSlaStatus({ rule: calRule, enteredAt: entered, now: new Date('2026-12-19T15:00:00Z') });
    assert.equal(s2.sla_state, 'RISKTE');
    assert.equal(s2.should_escalate, false);

    // 50 saat -> SLA_ASILDI + eskalasyon tetiği
    const s3 = evaluateSlaStatus({ rule: calRule, enteredAt: entered, now: new Date('2026-12-20T11:00:00Z') });
    assert.equal(s3.sla_state, 'SLA_ASILDI');
    assert.equal(s3.should_escalate, true);
    assert.equal(s3.escalation_role, 'patron');

    // İş günü + tatil takvimi: Cuma 09:00 -> Salı 09:00 (Cmt + Paz + Pzt resmi tatil hariç) => yalnızca 24 iş saati = RISKTE (48 saat aşılmadı!)
    const bizRule: SlaRuleConfig = { ...calRule, business_days_only: true };
    const holidays = new Set(['2026-12-21']); // Pazartesi tatil
    const sBiz = evaluateSlaStatus({
      rule: bizRule,
      enteredAt: entered,
      now: new Date('2026-12-22T09:00:00Z'), // Salı 09:00
      holidays,
    });
    assert.equal(sBiz.elapsed_hours, 24);
    assert.equal(sBiz.sla_state, 'RISKTE');
    assert.equal(sBiz.should_escalate, false);
  });
});
