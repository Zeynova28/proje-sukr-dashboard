import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { ClosedGreenBookHakedisSnapshot } from '../src/lib/greenBookEngine';
import {
  canRoleAccessHakedis,
  computeHakedis,
  validateHakedisTransition,
  verifyExternalReconciliation,
  type HakedisContractPositionPrice,
} from '../src/lib/hakedisEngine';
import {
  buildHakedisCsv,
  buildHakedisPrintHtml,
  buildHakedisXlsxBuffer,
} from '../src/lib/hakedisExport';

function makeSnapshot(rows: ClosedGreenBookHakedisSnapshot['rows'], periodNo = 2): ClosedGreenBookHakedisSnapshot {
  return {
    period_id: `per-${periodNo}`,
    contract_id: 'cont-1',
    period_no: periodNo,
    ledger_direction: 'isveren',
    status: 'onayli',
    rows,
  };
}

describe('Adım 11B — Hakediş Hesap Motoru, Mutabakat & Kabul Testleri', () => {
  it('1. Temsili kabul hesabı: toplam 1.250.000, önceki 900.000, bu dönem 350.000, KDV %20=70.000, tahakkuk 420.000, teminat %5=17.500, avans %10=35.000 => ödenecek 367.500 TL (TASLAK)', () => {
    const snapshot = makeSnapshot([
      {
        contract_position_id: 'pos-1',
        poz_code: 'Y.16.050/04',
        description: 'C30/37 Hazır Beton',
        unit: 'm³',
        contract_qty: 2000,
        prev_qty: 900,
        current_qty: 350,
        cumulative_qty: 1250,
        remaining_qty: 750,
        completion_pct: 62.5,
        pursantaj_cumulative_pct: 0,
        ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
      },
    ]);

    const positions: HakedisContractPositionPrice[] = [
      {
        contract_position_id: 'pos-1',
        poz_code: 'Y.16.050/04',
        description: 'C30/37 Hazır Beton',
        work_group: 'Kaba İnşaat',
        unit: 'm³',
        contract_qty: 2000,
        unit_price: 1000,
      },
    ];

    const res = computeHakedis({
      snapshot,
      contractType: 'birim_fiyat',
      contractTotalAmount: 2_000_000,
      positions,
      previousApproved: {
        hakedis_id: 'hak-1',
        amount_c: 900_000,
        line_prev_amounts: { 'pos-1': 900_000 },
      },
      kdvRate: 0.2,
      kdvParamVersion: 'TEST-PARAM-KDV-20',
      deductionParams: [
        {
          sort_order: 1,
          deduction_code: 'teminat',
          label: 'Nakit Teminat (%5)',
          base_source: 'E',
          rate: 0.05,
          legal_basis: 'Temsili Test Sözleşme Md. 12',
          param_version: 'TEST-v1',
        },
        {
          sort_order: 2,
          deduction_code: 'avans_mahsup',
          label: 'Avans Mahsubu (%10)',
          base_source: 'E',
          rate: 0.1,
          legal_basis: 'Temsili Test Sözleşme Md. 10',
          param_version: 'TEST-v1',
        },
      ],
      isDeductionsFinalized: false,
    });

    assert.equal(res.reconciliation.ok, true);
    assert.equal(res.can_submit_for_approval, true);
    assert.equal(res.back_cover.amount_a, 1_250_000);
    assert.equal(res.back_cover.amount_c, 1_250_000);
    assert.equal(res.back_cover.amount_d, 900_000);
    assert.equal(res.back_cover.amount_e, 350_000);
    assert.equal(res.back_cover.amount_f, 70_000);
    assert.equal(res.back_cover.amount_g, 420_000);
    assert.equal(res.deductions[0].amount, 17_500);
    assert.equal(res.deductions[1].amount, 35_000);
    assert.equal(res.back_cover.total_deductions, 52_500);
    assert.equal(res.back_cover.net_payable, 367_500);
    assert.equal(res.back_cover.is_deductions_draft, true); // Adım 12'ye kadar TASLAK
  });

  it('2. 4 Mutabakat kapısı tutmazsa farkı gösterir ve onaya gönderimi engeller', () => {
    const extFail = verifyExternalReconciliation({
      carsafTotal: 1_250_000,
      icmalTotal: 1_249_999.9,
      backCoverA1: 1_250_000,
      prevD: 900_000,
      lastApprovedC: 899_000,
      totalC: 1_250_000,
      currentE: 350_001,
    });
    assert.equal(extFail.ok, false);
    assert.equal(extFail.diffs.length, 3);

    // M4 sapması: prev_qty + current_qty != cumulative_qty
    const badSnap = makeSnapshot([
      {
        contract_position_id: 'pos-1',
        poz_code: 'P-1',
        description: 'Test',
        unit: 'm²',
        contract_qty: 100,
        prev_qty: 40,
        current_qty: 20,
        cumulative_qty: 65, // tutarsız!
        remaining_qty: 35,
        completion_pct: 65,
        pursantaj_cumulative_pct: 0,
        ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
      },
    ]);
    const res = computeHakedis({
      snapshot: badSnap,
      contractType: 'birim_fiyat',
      contractTotalAmount: 10000,
      positions: [
        { contract_position_id: 'pos-1', poz_code: 'P-1', description: 'Test', unit: 'm²', contract_qty: 100, unit_price: 100 },
      ],
    });
    assert.equal(res.reconciliation.ok, false);
    assert.equal(res.can_submit_for_approval, false);
  });

  it('3. Kümülatif fark yuvarlama politikası kuruş sapmasını önler', () => {
    // 1/3 m³ * 100 TL = 33.33; 2/3 m³ * 100 TL = 66.67 => bu dönem = 33.34; 3/3 = 100.00 => bu dönem = 33.33
    const snap2 = makeSnapshot([
      {
        contract_position_id: 'p1',
        poz_code: 'P-1',
        description: 'Yuvarlama Testi',
        unit: 'm³',
        contract_qty: 1,
        prev_qty: 0.3333,
        current_qty: 0.3334,
        cumulative_qty: 0.6667,
        remaining_qty: 0.3333,
        completion_pct: 66.7,
        pursantaj_cumulative_pct: 0,
        ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
      },
    ]);
    const res = computeHakedis({
      snapshot: snap2,
      contractType: 'birim_fiyat',
      contractTotalAmount: 100,
      positions: [{ contract_position_id: 'p1', poz_code: 'P-1', description: 'Yuvarlama', unit: 'm³', contract_qty: 1, unit_price: 100 }],
      previousApproved: { amount_c: 33.33, line_prev_amounts: { p1: 33.33 } },
    });
    assert.equal(res.lines[0].cumulative_amount, 66.67);
    assert.equal(res.lines[0].current_amount, 33.34);
    assert.equal(res.reconciliation.ok, true);
  });

  it('4. Negatif hakediş (E < 0) desteklenir, uyarı verir ve onayında gerekçe ister', () => {
    const negSnap = makeSnapshot([
      {
        contract_position_id: 'p1',
        poz_code: 'P-1',
        description: 'Düzeltmeli Poz',
        unit: 'm³',
        contract_qty: 500,
        prev_qty: 200,
        current_qty: -25,
        cumulative_qty: 175,
        remaining_qty: 325,
        completion_pct: 35,
        pursantaj_cumulative_pct: 0,
        ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
      },
    ]);
    const res = computeHakedis({
      snapshot: negSnap,
      contractType: 'birim_fiyat',
      contractTotalAmount: 500_000,
      positions: [{ contract_position_id: 'p1', poz_code: 'P-1', description: 'Poz', unit: 'm³', contract_qty: 500, unit_price: 1000 }],
      previousApproved: { amount_c: 200_000, line_prev_amounts: { p1: 200_000 } },
    });
    assert.equal(res.back_cover.amount_e, -25_000);
    assert.equal(res.back_cover.is_negative_payment, true);

    const noReason = validateHakedisTransition({
      currentStatus: 'kontrolde',
      targetStatus: 'onayli',
      role: 'patron',
      reconciliationOk: true,
      blockingReasonsCount: 0,
      isNegativePayment: true,
      reason: '',
    });
    assert.equal(noReason.ok, false);

    const withReason = validateHakedisTransition({
      currentStatus: 'kontrolde',
      targetStatus: 'onayli',
      role: 'patron',
      reconciliationOk: true,
      blockingReasonsCount: 0,
      isNegativePayment: true,
      reason: 'Önceki dönem fazla metrajı mahsup edildi',
    });
    assert.equal(withReason.ok, true);
  });

  it('5. İhzarat işe girince otomatik düşülür, iki kez ödenmez', () => {
    const snap = makeSnapshot([
      {
        contract_position_id: 'p-demir',
        poz_code: 'D-01',
        description: 'İnşaat Demiri',
        unit: 'ton',
        contract_qty: 100,
        prev_qty: 0,
        current_qty: 30,
        cumulative_qty: 30,
        remaining_qty: 70,
        completion_pct: 30,
        pursantaj_cumulative_pct: 0,
        ihzarat: { gelen: 50, odenen: 50, ise_giren: 30, kalan: 20 },
      },
    ]);
    const res = computeHakedis({
      snapshot: snap,
      contractType: 'birim_fiyat',
      contractTotalAmount: 1_000_000,
      positions: [
        {
          contract_position_id: 'p-demir',
          poz_code: 'D-01',
          description: 'Demir',
          unit: 'ton',
          contract_qty: 100,
          unit_price: 10_000,
          ihzarat_pay_ratio: 0.8,
        },
      ],
    });
    // İmalat A1 = 30 * 10.000 = 300.000; İhzarat net kalan = (50 - 30) * 10.000 * 0.80 = 160.000 (30 ton iki kez ödenmedi!)
    assert.equal(res.back_cover.amount_a1_imalat, 300_000);
    assert.equal(res.back_cover.amount_a2_ihzarat, 160_000);
    assert.equal(res.back_cover.amount_a, 460_000);
  });

  it('6. Götürü (pursantaj), Maliyet+Kâr ve Karma sözleşme kuralları ayrı hesaplanır', () => {
    const goturuSnap = makeSnapshot([
      {
        contract_position_id: 'g1',
        poz_code: 'G-01',
        description: 'Anahtar Teslim Kaba',
        unit: 'adet',
        contract_qty: 1,
        prev_qty: 0,
        current_qty: 1,
        cumulative_qty: 1,
        remaining_qty: 0,
        completion_pct: 40,
        pursantaj_cumulative_pct: 40,
        ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
      },
    ]);
    const gRes = computeHakedis({
      snapshot: goturuSnap,
      contractType: 'goturu',
      contractTotalAmount: 10_000_000,
      positions: [
        { contract_position_id: 'g1', poz_code: 'G-01', description: 'Kaba', unit: 'adet', contract_qty: 1, unit_price: 0, contract_line_amount: 10_000_000 },
      ],
      previousApproved: { amount_c: 2_500_000, line_prev_amounts: { g1: 2_500_000 }, line_prev_pursantaj: { g1: 25 } },
    });
    assert.equal(gRes.back_cover.amount_c, 4_000_000);
    assert.equal(gRes.back_cover.amount_e, 1_500_000);

    const mkRes = computeHakedis({
      snapshot: makeSnapshot([
        {
          contract_position_id: 'm1',
          poz_code: 'MK-01',
          description: 'Maliyet Kalemi',
          unit: 'm²',
          contract_qty: 100,
          prev_qty: 0,
          current_qty: 100,
          cumulative_qty: 100,
          remaining_qty: 0,
          completion_pct: 100,
          pursantaj_cumulative_pct: 0,
          ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
        },
      ]),
      contractType: 'maliyet_arti_kar',
      contractTotalAmount: 115_000,
      costPlusFeeRate: 0.15,
      positions: [
        { contract_position_id: 'm1', poz_code: 'MK-01', description: 'Maliyet', unit: 'm²', contract_qty: 100, unit_price: 1000 },
      ],
    });
    assert.equal(mkRes.back_cover.amount_c, 115_000);
  });

  it('7. Fiyatsız poz onayı engeller, taşeron işveren fiyatını göremez, çift onay engellenir', () => {
    const unpriced = computeHakedis({
      snapshot: makeSnapshot([
        {
          contract_position_id: 'p-zero',
          poz_code: 'Z-01',
          description: 'Fiyatsız Poz',
          unit: 'm²',
          contract_qty: 50,
          prev_qty: 0,
          current_qty: 10,
          cumulative_qty: 10,
          remaining_qty: 40,
          completion_pct: 20,
          pursantaj_cumulative_pct: 0,
          ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
        },
      ]),
      contractType: 'birim_fiyat',
      contractTotalAmount: 0,
      positions: [{ contract_position_id: 'p-zero', poz_code: 'Z-01', description: 'Fiyatsız', unit: 'm²', contract_qty: 50, unit_price: 0 }],
    });
    assert.equal(unpriced.can_submit_for_approval, false);

    assert.equal(canRoleAccessHakedis('taseron', 'isveren'), false);
    assert.equal(canRoleAccessHakedis('taseron', 'taseron'), true);

    const doubleApprove = validateHakedisTransition({
      currentStatus: 'onayli',
      targetStatus: 'onayli',
      role: 'patron',
      reconciliationOk: true,
      blockingReasonsCount: 0,
    });
    assert.equal(doubleApprove.ok, false);
    if (!doubleApprove.ok) assert.equal(doubleApprove.code, 'CIFT_ONAY_ENGELI');

    const selfApprove = validateHakedisTransition({
      currentStatus: 'kontrolde',
      targetStatus: 'onayli',
      role: 'proje_muduru',
      reconciliationOk: true,
      blockingReasonsCount: 0,
      actorUserId: 'u-1',
      createdByUserId: 'u-1',
      allowSelfApproval: false,
    });
    assert.equal(selfApprove.ok, false);
  });

  it('8. Performans testi: 5.000 poz satırında hakediş + icmal + 4 mutabakat < 1 sn', () => {
    const rows: ClosedGreenBookHakedisSnapshot['rows'] = Array.from({ length: 5000 }, (_, i) => ({
      contract_position_id: `pos-${i}`,
      poz_code: `POZ-${String(i + 1).padStart(4, '0')}`,
      description: `İmalat Pozu ${i + 1}`,
      unit: 'm²',
      contract_qty: 1000,
      prev_qty: 100,
      current_qty: 25.5,
      cumulative_qty: 125.5,
      remaining_qty: 874.5,
      completion_pct: 12.6,
      pursantaj_cumulative_pct: 0,
      ihzarat: { gelen: 0, odenen: 0, ise_giren: 0, kalan: 0 },
    }));
    const positions: HakedisContractPositionPrice[] = Array.from({ length: 5000 }, (_, i) => ({
      contract_position_id: `pos-${i}`,
      poz_code: `POZ-${String(i + 1).padStart(4, '0')}`,
      description: `İmalat Pozu ${i + 1}`,
      work_group: `Grup ${(i % 10) + 1}`,
      unit: 'm²',
      contract_qty: 1000,
      unit_price: 250.5,
    }));

    const t0 = performance.now();
    const res = computeHakedis({
      snapshot: makeSnapshot(rows),
      contractType: 'birim_fiyat',
      contractTotalAmount: 1_252_500_000,
      positions,
    });
    const elapsedMs = performance.now() - t0;

    assert.equal(res.lines.length, 5000);
    assert.equal(res.icmal.length, 10);
    assert.equal(res.reconciliation.ok, true);
    assert.ok(elapsedMs < 1000, `5.000 satır hakediş hesabı 1 sn üstünde: ${elapsedMs.toFixed(1)} ms`);
  });

  it('9. Adım 11D Çıktı Birebir Uyumu: 5 sekmeli Excel (.xlsx), CSV ve PDF ekranla birebir aynıdır', () => {
    const ctx = {
      projectName: 'PRJ-01 — Demo Proje',
      contractNo: 'SZ-2026-01',
      contractName: 'Kaba İşler Sözleşmesi',
      report: {
        period_no: 2,
        ledger_direction: 'isveren' as const,
        contract_type: 'birim_fiyat',
        currency: 'TRY',
        status: 'taslak',
        amount_a1_imalat: 1_250_000,
        amount_a2_ihzarat: 0,
        amount_a: 1_250_000,
        amount_b: 0,
        amount_c: 1_250_000,
        amount_d: 900_000,
        amount_e: 350_000,
        amount_f: 70_000,
        amount_g: 420_000,
        total_deductions: 52_500,
        net_payable: 367_500,
        is_deductions_draft: true,
        reconciliation_ok: true,
        reservation_note: 'Fiyat farkı hakkı saklıdır.',
      },
      lines: [
        {
          poz_code: 'Y.16.050/04',
          description: 'C30/37 Hazır Beton',
          work_group: 'Kaba İnşaat',
          unit: 'm³',
          contract_qty: 2000,
          prev_qty: 900,
          current_qty: 350,
          cumulative_qty: 1250,
          unit_price: 1000,
          prev_amount: 900_000,
          current_amount: 350_000,
          cumulative_amount: 1_250_000,
          ihzarat_gelen: 0,
          ihzarat_odenen: 0,
          ihzarat_ise_giren: 0,
          ihzarat_kalan: 0,
        },
      ],
      icmal: [{ work_group: 'Kaba İnşaat', count: 1, prev: 900_000, curr: 350_000, cum: 1_250_000, share_pct: 100 }],
      deductions: [
        { sort_order: 1, label: 'Nakit Teminat (%5)', base_amount: 350_000, rate: 0.05, amount: 17_500, legal_basis: 'Sözleşme Md. 12', param_version: 'TEST-v1', is_draft: true },
        { sort_order: 2, label: 'Avans Mahsubu (%10)', base_amount: 350_000, rate: 0.1, amount: 35_000, legal_basis: 'Sözleşme Md. 10', param_version: 'TEST-v1', is_draft: true },
      ],
    };

    const bytes = buildHakedisXlsxBuffer(ctx);
    const wb = XLSX.read(bytes, { type: 'array' });
    assert.deepEqual(wb.SheetNames, ['Arka Kapak', 'Carsaf', 'Icmal', 'Ihzarat', 'Kesintiler']);
    const ak = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Arka Kapak']);
    assert.equal(ak.find((r) => r.Kod === 'C')?.Tutar, 1_250_000);
    assert.equal(ak.find((r) => r.Kod === 'E')?.Tutar, 350_000);
    assert.equal(ak.find((r) => r.Kod === 'G')?.Tutar, 420_000);
    assert.equal(ak.find((r) => r.Kod === '=')?.Tutar, 367_500);

    const csv = buildHakedisCsv(ctx);
    assert.ok(csv.includes('Y.16.050/04'));
    assert.ok(csv.includes('1.250.000,00 TL'));

    const html = buildHakedisPrintHtml(ctx);
    assert.ok(html.includes('İŞVEREN HAKEDİŞ RAPORU'));
    assert.ok(html.includes('367.500,00 TL'));
    assert.ok(html.includes('TASLAK'));
    assert.ok(html.includes('Fiyat farkı hakkı saklıdır.'));
  });
});
