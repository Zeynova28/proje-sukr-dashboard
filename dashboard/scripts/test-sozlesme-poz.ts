import assert from 'node:assert/strict';
import {
  roundMoney,
  roundQty,
  calcAnalysisTotals,
  calcContractPositionMetrics,
  calcPursantajSummary,
  calcPriceAdjustment,
  calcDynamicDeductions,
  generateCustomPozNo,
  generateContractNo,
} from '../src/lib/sozlesmePozCalc.ts';

// 1. Yuvarlama testleri
assert.equal(roundMoney(100.126), 100.13);
assert.equal(roundMoney(0.1 + 0.2), 0.3);
assert.equal(roundQty(1.23456), 1.2346);

// 2. Özel poz ve sözleşme no üretimi
assert.equal(generateCustomPozNo('Betonarme', 0), 'OZL-BET-0001');
assert.equal(generateCustomPozNo('Elektrik', 11), 'OZL-ELE-0012');
assert.match(generateContractNo('ABC', 2), /^SZL-ABC-\d{4}-003$/);

// 3. Birim fiyat analiz motoru
const analysis = calcAnalysisTotals(
  [
    { quantity: 1.02, waste_rate: 0, unit_price: 3300 },
    { quantity: 0.2, waste_rate: 0, unit_price: 250 },
    { quantity: 1, waste_rate: 0, unit_price: 250 },
    { quantity: 1, waste_rate: 0, unit_price: 100 },
  ],
  10,
  15,
  'direct_plus_overhead'
);
assert.equal(analysis.directCost, 3766);
assert.equal(analysis.overheadAmount, 376.6);
assert.equal(analysis.profitAmount, 621.39);
assert.equal(analysis.calculatedUnitPrice, 4763.99);

// 4. Sözleşme poz metrikleri & miktar aşım kontrolü
const posOk = calcContractPositionMetrics({
  contract_qty: 100,
  unit_price: 250,
  prev_approved_qty: 40,
  curr_approved_qty: 30,
});
assert.equal(posOk.totalAmount, 25000);
assert.equal(posOk.cumulativeQty, 70);
assert.equal(posOk.remainingQty, 30);
assert.equal(posOk.realizationPct, 70);
assert.equal(posOk.isOverLimit, false);

const posOver = calcContractPositionMetrics({
  contract_qty: 100,
  unit_price: 250,
  prev_approved_qty: 80,
  curr_approved_qty: 30,
});
assert.equal(posOver.isOverLimit, true);

// 5. Götürü bedel pursantaj kontrolü
const pur = calcPursantajSummary(1_000_000, [
  { pursantaj_rate: 60, prev_progress_rate: 50, curr_progress_rate: 20 },
  { pursantaj_rate: 40, prev_progress_rate: 10, curr_progress_rate: 15 },
]);
assert.equal(pur.isPursantajValid, true);
assert.equal(pur.totalPursantajRate, 100);
assert.equal(pur.totalCurrAmount, 180000);

// 6. Fiyat farkı Pn hesabı
const pf = calcPriceAdjustment({
  periodWorkAmount: 100000,
  baseIndex: 100,
  currentIndex: 120,
  weightMaterial: 0.5,
  weightLabor: 0.3,
  weightMachinery: 0.15,
  weightOther: 0.05,
  formulaType: 'kamu_pn',
});
assert.equal(pf.isWeightValid, true);
assert.equal(pf.pn, 1.18);
assert.equal(pf.adjustmentAmount, 18000);

// 7. Dinamik kesinti hesabı
const ded = calcDynamicDeductions(100000, 20, [
  { deduction_type: 'kdv_tevkifat', name: 'KDV Tevkifat', calc_method: 'oran', rate: 40, fixed_amount: 0, basis: 'kdv_tutari', calc_order: 1, valid_from: null, valid_to: null, is_active: true },
  { deduction_type: 'teminat', name: 'Teminat', calc_method: 'oran', rate: 5, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 2, valid_from: null, valid_to: null, is_active: true },
]);
assert.equal(ded.kdvAmount, 20000);
assert.equal(ded.totalDeductions, 13000);
assert.equal(ded.netPayable, 107000);

console.log('ALL_TESTS_PASSED (7/7)');
