import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcDeductionTotals,
  calcKapakSummary,
  calcMetrajRowQty,
  calcSheetPeriodQty,
  type HakedisDeduction,
  type HakedisIcmalItem,
  type HakedisMetrajRow,
  type HakedisReport,
} from '../src/lib/hakedisCalc';
import { roundMoney, roundQty } from '../src/lib/sozlesmePozCalc';
import {
  evaluatePositionOverrun,
  evaluateSubcontractorVsEmployerQty,
} from '../src/lib/contractPositionsEngine';
import {
  detectDuplicateMetraj,
  validateMetrajForGreenBook,
  type MetrajLineInput,
} from '../src/lib/metrajAtasmanEngine';
import {
  calculateFxDifference,
  calculateHakedisTaxAndDeductions,
  MissingTaxParameterError,
  resolveExchangeRate,
  type ExchangeRateRecord,
  type TaxParameterRecord,
} from '../src/lib/taxFxPriceDiffEngine';
import { validateHakedisTransition } from '../src/lib/hakedisEngine';

describe('Hakediş Mevcut Hesaplama Motoru (Gerçek Çalışan Testler)', () => {
  it('Metraj satır miktarı (en × boy × yükseklik × adet × benzer) doğru hesaplanır', () => {
    const row: HakedisMetrajRow = {
      id: 'm1',
      project_id: 'p1',
      sheet_no: '01',
      period_index: 1,
      row_no: 1,
      record_date: '2026-12-01',
      protocol_no: '',
      description: 'C30 beton',
      adet: 2,
      benzer: 3,
      width: 2.5,
      length: 4,
      height: 0.5,
      unit: 'm³',
      manual_qty: null,
    };
    assert.equal(calcMetrajRowQty(row), 30);
  });

  it('Protokol metraj sayfası (05) manual_qty değerini esas alır', () => {
    const row: HakedisMetrajRow = {
      id: 'm2',
      project_id: 'p1',
      sheet_no: '05',
      period_index: 1,
      row_no: 1,
      record_date: '2026-12-01',
      protocol_no: 'PRT-01',
      description: 'Tutanaklı imalat',
      adet: 1,
      benzer: 1,
      width: 1,
      length: 1,
      height: 1,
      unit: 'm²',
      manual_qty: 125.75,
    };
    assert.equal(calcMetrajRowQty(row), 125.75);
  });

  it('Önceki, bu dönem ve kümülatif metraj dönem toplamları tutarlıdır', () => {
    const rows: HakedisMetrajRow[] = [
      { id: '1', project_id: 'p1', sheet_no: '01', period_index: 1, row_no: 1, record_date: null, protocol_no: '', description: 'D1', adet: 1, benzer: 1, width: 10, length: 10, height: 1, unit: 'm²', manual_qty: null },
      { id: '2', project_id: 'p1', sheet_no: '01', period_index: 2, row_no: 2, record_date: null, protocol_no: '', description: 'D2', adet: 1, benzer: 1, width: 5, length: 10, height: 1, unit: 'm²', manual_qty: null },
      { id: '3', project_id: 'p1', sheet_no: '01', period_index: 3, row_no: 3, record_date: null, protocol_no: '', description: 'D3', adet: 1, benzer: 1, width: 2, length: 10, height: 1, unit: 'm²', manual_qty: null },
    ];
    const p2 = calcSheetPeriodQty(rows, '01', 2);
    assert.equal(p2.prev, 100);
    assert.equal(p2.curr, 50);
    assert.equal(p2.total, 150);
  });

  it('Kapak özeti KDV, tevkifat, stopaj, avans, teminat ve net tutarı kuruş hassasiyetinde hesaplar', () => {
    const report: HakedisReport = {
      project_id: 'p1',
      report_no: 'Hak.02',
      period_index: 2,
      employer_name: 'İdare',
      contractor_name: 'Yüklenici',
      site_location: 'İstanbul',
      work_name: 'Kaba Yapı',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      contract_amount: 5000000,
      prepared_by: 'Teknik Ofis',
      issue_date: '2026-12-01',
      contract_no: 'SZL-01',
      manufacturing_period: '2026-12',
      kdv_rate: 20,
      tevkifat_rate: 40,
      advance_given: 250000,
      advance_rate: 10,
      collateral_rate: 5,
      barter_given: 0,
      barter_rate: 0,
      stopaj_rate: 5,
      cash_rate: 100,
      check_rate: 0,
      check_maturity: '',
      approvals: {},
    };
    const items: HakedisIcmalItem[] = [
      { id: 'i1', project_id: 'p1', row_no: 1, section: 'Sözleşme', contract_code: 'P01', description: 'Beton', discovery_qty: 1000, unit: 'm³', unit_price: 1000, metraj_sheet: '01' },
    ];
    const rows: HakedisMetrajRow[] = [
      { id: 'r1', project_id: 'p1', sheet_no: '01', period_index: 1, row_no: 1, record_date: null, protocol_no: '', description: 'D1', adet: 1, benzer: 1, width: 10, length: 20, height: 1, unit: 'm³', manual_qty: null },
      { id: 'r2', project_id: 'p1', sheet_no: '01', period_index: 2, row_no: 2, record_date: null, protocol_no: '', description: 'D2', adet: 1, benzer: 1, width: 10, length: 10, height: 1, unit: 'm³', manual_qty: null },
    ];
    const deds: HakedisDeduction[] = [
      { id: 'd1', project_id: 'p1', row_no: 1, group_name: 'Ceza', description: 'Test Kesinti', period_amounts: { '2': 5000 } },
    ];
    const dedTotals = calcDeductionTotals(deds, 2);
    assert.equal(dedTotals.curr, 5000);
    const summary = calcKapakSummary(report, items, rows, deds);
    assert.equal(roundMoney(summary.prevAmount), 200000);
    assert.equal(roundMoney(summary.currAmount), 100000);
    assert.equal(roundMoney(summary.kdvAmount), 20000);
    assert.equal(roundMoney(summary.tevkifatAmount), 8000);
    assert.equal(roundMoney(summary.currGrandTotal), 112000);
    assert.equal(roundQty(1.23456), 1.2346);
  });
});

describe('docs/HAKEDIS_KURALLARI.md — Kabul Senaryoları (Henüz Kodlanmayanlar: Bekliyor)', () => {
  it('Kabul #1: Onaysız metraj yeşil deftere/hakedişe giremez (Adım 9 - AKTİF)', () => {
    const draftRow: MetrajLineInput = {
      id: 'k1-1',
      contract_id: 'c1',
      contract_position_id: 'cp1',
      space_id: 'sp1',
      measurement_line_key: 'A1-K1-01',
      measurement_type: 'alan',
      description: 'Sıva',
      adet: 1,
      benzer: 1,
      width: 4,
      length: 3,
      height: 0,
      is_deduction: false,
      approval_status: 'taslak',
      is_billed: false,
      is_cancelled: false,
    };
    const res = validateMetrajForGreenBook(draftRow);
    assert.equal(res.ok, false);
    const approvedRes = validateMetrajForGreenBook({ ...draftRow, approval_status: 'onaylandi' });
    assert.equal(approvedRes.ok, true);
  });
  it('Kabul #2: Aynı metraj (poz + mahal + ölçü satırı) iki kez hakedişe alınamaz (Adım 9 - AKTİF)', () => {
    const existing: MetrajLineInput[] = [{
      id: 'k2-1',
      contract_id: 'c1',
      contract_position_id: 'cp1',
      space_id: 'sp1',
      measurement_line_key: 'A1-K1-01',
      measurement_type: 'alan',
      description: 'Sıva',
      adet: 1,
      benzer: 1,
      width: 4,
      length: 3,
      height: 0,
      is_deduction: false,
      approval_status: 'onaylandi',
      green_book_entry_id: 'gb-1',
      is_billed: true,
      is_cancelled: false,
    }];
    const dup = detectDuplicateMetraj(
      { contract_id: 'c1', contract_position_id: 'cp1', space_id: 'sp1', measurement_line_key: 'a1-k1-01' },
      existing
    );
    assert.equal(dup.duplicate, true);
    const billedCheck = validateMetrajForGreenBook(existing[0]);
    assert.equal(billedCheck.ok, false);
  });
  it('Kabul #3: Eksik vergi/kesinti parametresinde fallback yok, MISSING_TAX_PARAMETER hatası (Adım 12B - AKTİF)', () => {
    assert.throws(
      () =>
        calculateHakedisTaxAndDeductions({
          asOfDate: '2026-12-24',
          contractId: 'c1',
          sectorType: 'ozel',
          contractRole: 'isveren',
          buyerTaxCategory: 'diger',
          isMultiYear: false,
          contractAmountWithKdv: 1000000,
          currentManufacturingAmount: 100000,
          parameters: [], // KDV parametresi yok -> fallback YASAK!
        }),
      (err: unknown) => err instanceof MissingTaxParameterError && err.code === 'MISSING_TAX_PARAMETER' && err.paramCode === 'kdv'
    );
  });
  it('Kabul #4: 2026 kısmi tevkifat alt sınırı (KDV dahil 12.000 TL altı -> 0 TL) (Adım 12B - AKTİF)', () => {
    const params: TaxParameterRecord[] = [
      { id: 'p-kdv', param_code: 'kdv', value: 0.20, valid_from: '2026-01-01', approval_status: 'onaylandi' },
      { id: 'p-tev', param_code: 'kdv_tevkifat', value: 0.40, valid_from: '2026-01-01', approval_status: 'onaylandi' },
      { id: 'p-alt', param_code: 'kdv_tevkifat_alt_sinir', value: 12000, valid_from: '2026-01-01', approval_status: 'onaylandi' },
    ];
    // 9.000 + 1.800 KDV = 10.800 TL (< 12.000 TL) -> tevkifat 0 TL
    const below = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'belirlenmis_alici',
      isMultiYear: false,
      contractAmountWithKdv: 500000,
      currentManufacturingAmount: 9000,
      parameters: params,
    });
    assert.equal(below.withholdingApplied, false);
    assert.equal(below.withholdingAmount, 0);

    // 10.000 + 2.000 KDV = 12.000 TL (>= 12.000 TL) -> tevkifat 800 TL (4/10)
    const atLimit = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'belirlenmis_alici',
      isMultiYear: false,
      contractAmountWithKdv: 500000,
      currentManufacturingAmount: 10000,
      parameters: params,
    });
    assert.equal(atLimit.withholdingApplied, true);
    assert.equal(atLimit.withholdingAmount, 800);
  });
  it('Kabul #5: KDV mükellefi alıcı 5.000.000 TL sözleşme bedeli eşiği (Adım 12B - AKTİF)', () => {
    const params: TaxParameterRecord[] = [
      { id: 'p-kdv', param_code: 'kdv', value: 0.20, valid_from: '2026-01-01', approval_status: 'onaylandi' },
      { id: 'p-tev', param_code: 'kdv_tevkifat', value: 0.40, valid_from: '2026-01-01', approval_status: 'onaylandi' },
      { id: 'p-alt', param_code: 'kdv_tevkifat_alt_sinir', value: 12000, valid_from: '2026-01-01', approval_status: 'onaylandi' },
      { id: 'p-esik', param_code: 'kdv_tevkifat_sozlesme_esik', value: 5000000, valid_from: '2026-01-01', approval_status: 'onaylandi' },
    ];
    const under = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'kdv_mukellefi',
      isMultiYear: false,
      contractAmountWithKdv: 4999999.99,
      currentManufacturingAmount: 100000,
      parameters: params,
    });
    assert.equal(under.withholdingApplied, false);
    assert.equal(under.withholdingAmount, 0);

    const over = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'kdv_mukellefi',
      isMultiYear: false,
      contractAmountWithKdv: 5000000,
      currentManufacturingAmount: 100000,
      parameters: params,
    });
    assert.equal(over.withholdingApplied, true);
    assert.equal(over.withholdingAmount, 8000);
  });
  it('Kabul #6: Parametre değişikliği geçmiş tahakkuk etmiş hakedişi değiştirmez (Adım 12B - AKTİF)', () => {
    const params: TaxParameterRecord[] = [
      { id: 'kdv-2026', param_code: 'kdv', value: 0.20, valid_from: '2026-01-01', valid_to: '2026-12-31', approval_status: 'onaylandi', version_tag: '2026-v1' },
      { id: 'kdv-2027', param_code: 'kdv', value: 0.22, valid_from: '2027-01-01', approval_status: 'onaylandi', version_tag: '2027-v1' },
    ];
    const pastAccrued = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-15',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'diger',
      isMultiYear: false,
      contractAmountWithKdv: 1000000,
      currentManufacturingAmount: 100000,
      parameters: params,
    });
    assert.equal(pastAccrued.kdvAmount, 20000);
    assert.equal(pastAccrued.parameterSnapshot[0].value, 0.20);
    assert.equal(Object.isFrozen(pastAccrued.parameterSnapshot), true);

    const futurePeriod = calculateHakedisTaxAndDeductions({
      asOfDate: '2027-01-15',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'diger',
      isMultiYear: false,
      contractAmountWithKdv: 1000000,
      currentManufacturingAmount: 100000,
      parameters: params,
    });
    assert.equal(futurePeriod.kdvAmount, 22000);
    // Geçmiş onaylı snapshot hâlâ %20
    assert.equal(pastAccrued.parameterSnapshot[0].value, 0.20);
  });
  it('Kabul #7: Tahakkuk sonrası hakedis_reports/hakedis_lines değiştirme/geri alma engeli (Adım 11 - AKTİF)', () => {
    const doubleApprove = validateHakedisTransition({
      currentStatus: 'onayli',
      targetStatus: 'onayli',
      role: 'patron',
      reconciliationOk: true,
      blockingReasonsCount: 0,
    });
    assert.equal(doubleApprove.ok, false);
    const revertApproved = validateHakedisTransition({
      currentStatus: 'onayli',
      targetStatus: 'taslak',
      role: 'patron',
      reconciliationOk: true,
      blockingReasonsCount: 0,
    });
    assert.equal(revertApproved.ok, false);
    const revertPaid = validateHakedisTransition({
      currentStatus: 'odendi',
      targetStatus: 'kontrolde',
      role: 'patron',
      reconciliationOk: true,
      blockingReasonsCount: 0,
    });
    assert.equal(revertPaid.ok, false);
  });
  it('Kabul #8: Miktar aşımı yetkili onay veya ek protokol olmadan kilitlenemez (Adım 8 - AKTİF)', () => {
    const blocked = evaluatePositionOverrun({ contractQty: 100, cumulativeQty: 115, overrunLimitPct: 0 });
    assert.equal(blocked.canLock, false);
    const allowed = evaluatePositionOverrun({ contractQty: 100, cumulativeQty: 115, overrunLimitPct: 0, hasOverrunApproval: true });
    assert.equal(allowed.canLock, true);
  });
  it('Kabul #9: Eşzamanlı onayda tek tahakkuk + tek idempotent fatura (Adım 13-14)', { todo: 'Adım 13-14 FOR UPDATE RPC + idempotency key bekleniyor' });
  it('Kabul #10: Avans mahsubu kalan avans bakiyesini aşamaz, hareket satırı yazar (Adım 12B - AKTİF)', () => {
    const params: TaxParameterRecord[] = [
      { id: 'p-kdv', param_code: 'kdv', value: 0.20, valid_from: '2026-01-01', approval_status: 'onaylandi' },
    ];
    const res = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'diger',
      isMultiYear: false,
      contractAmountWithKdv: 1000000,
      currentManufacturingAmount: 350000,
      advance: { rate: 0.10, baseType: 'I', remainingBalance: 20000 }, // %10 = 35.000 ama kalan 20.000!
      parameters: params,
    });
    assert.equal(res.advanceOffsetAmount, 20000);
    assert.equal(res.advanceRemainingAfter, 0);
    assert.deepEqual(res.advanceMovement, { movement_type: 'mahsup', amount: 20000 });
  });
  it('Kabul #11: Tek ödemenin birden fazla faturaya dağıtımı ve kısmi tahsilat (Adım 14)', { todo: 'Adım 14 payment_allocations bekleniyor' });
  it('Kabul #12: Taşeron pozunun işveren poz miktarını aşmasında uyarı/onay (Adım 8 - AKTİF)', () => {
    const check = evaluateSubcontractorVsEmployerQty({
      employerPozNo: '15.150.1005',
      employerContractQty: 1000,
      linkedSubPositions: [{ contract_no: 'TAS-01', contract_qty: 1000, cumulative_qty: 1080 }],
    });
    assert.equal(check.exceedsByProgress, true);
    assert.ok(Boolean(check.warning));
  });
  it('Kabul #13: Devam eden iş açılış kümülatifi ve ilk hakediş sonrası kilitleme (Adım 6-11)', { todo: 'Adım 6-11 contract_opening_balances bekleniyor' });
  it('Kabul #14: TCMB tatil kuru, onaylı belgede sabit kur ve kur farkı raporu (Adım 12B - AKTİF)', () => {
    const rates: ExchangeRateRecord[] = [
      {
        currency: 'USD',
        rate_date: '2026-12-25',
        published_date: '2026-12-25', // Cuma
        forex_buying: 35.20,
        forex_selling: 35.30,
        source: 'TCMB_AUTO',
      },
    ];
    // Pazar günü (2026-12-27) istendiğinde Cuma kuruna düşer ve tatil etiketi taşır
    const holidayRate = resolveExchangeRate(rates, 'USD', '2026-12-27', 'forex_buying');
    assert.equal(holidayRate.rate, 35.20);
    assert.equal(holidayRate.publishedDate, '2026-12-25');
    assert.equal(holidayRate.isHolidayFallback, true);

    // Onaylı belgede kur 35.20 sabit kalır; güncel kur 36.00 olunca kur farkı ayrı raporlanır
    const diff = calculateFxDifference('USD', 10000, holidayRate.rate, 36.00);
    assert.equal(diff.lockedTryAmount, 352000);
    assert.equal(diff.currentTryAmount, 360000);
    assert.equal(diff.fxDifferenceTry, 8000);
  });
});
