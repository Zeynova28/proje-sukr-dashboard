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
  fmtCurrencyTR,
  fmtNumberTR,
  fmtDateTR,
} from '../src/lib/sozlesmePozCalc.ts';
import { buildPdfBytes, toPdfSafeText } from '../src/lib/pdfExport.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}/20]: ${name}`);
}

// 1. Para yuvarlama (IEEE 754 koruması)
test('Para yuvarlama hassasiyeti', () => {
  assert.equal(roundMoney(100.126), 100.13);
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
});

// 2. Miktar yuvarlama hassasiyeti
test('Miktar 4 ondalik yuvarlama', () => {
  assert.equal(roundQty(1.23456), 1.2346);
  assert.equal(roundQty(0.12341), 0.1234);
});

// 3. Özel poz numarası üretimi
test('Ozel poz no uretimi (OZL-XXX-0001)', () => {
  assert.equal(generateCustomPozNo('Betonarme', 0), 'OZL-BET-0001');
  assert.equal(generateCustomPozNo('Elektrik', 11), 'OZL-ELE-0012');
});

// 4. Sözleşme numarası üretimi
test('Sozlesme no uretimi', () => {
  assert.match(generateContractNo('ABC', 2), /^SZL-ABC-\d{4}-003$/);
});

// 5. Birim fiyat analiz motoru (direct_plus_overhead)
test('Birim fiyat analizi (dogrudan + genel gider uzerinden kar)', () => {
  const a = calcAnalysisTotals(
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
  assert.equal(a.directCost, 3766);
  assert.equal(a.overheadAmount, 376.6);
  assert.equal(a.profitAmount, 621.39);
  assert.equal(a.calculatedUnitPrice, 4763.99);
});

// 6. Birim fiyat analiz motoru (direct + fire %)
test('Birim fiyat analizi (fire orani ve dogrudan kar matrahi)', () => {
  const a = calcAnalysisTotals([{ quantity: 10, waste_rate: 10, unit_price: 100 }], 10, 20, 'direct');
  assert.equal(a.directCost, 1100);
  assert.equal(a.overheadAmount, 110);
  assert.equal(a.profitAmount, 220);
  assert.equal(a.calculatedUnitPrice, 1430);
});

// 7. Poz metrikleri (normal sınır içi)
test('Poz metrikleri - normal gerceklesme', () => {
  const m = calcContractPositionMetrics({
    contract_qty: 100,
    unit_price: 250,
    prev_approved_qty: 40,
    curr_approved_qty: 30,
  });
  assert.equal(m.totalAmount, 25000);
  assert.equal(m.cumulativeQty, 70);
  assert.equal(m.remainingQty, 30);
  assert.equal(m.realizationPct, 70);
  assert.equal(m.isOverLimit, false);
});

// 8. Poz metrikleri (miktar aşım tespiti)
test('Poz metrikleri - miktar asimi uyarisi', () => {
  const m = calcContractPositionMetrics({
    contract_qty: 100,
    unit_price: 250,
    prev_approved_qty: 80,
    curr_approved_qty: 30,
  });
  assert.equal(m.isOverLimit, true);
  assert.equal(m.cumulativeQty, 110);
});

// 9. Poz metrikleri (sıfır sözleşme miktarı güvenliği)
test('Poz metrikleri - sifir miktar bolme guvenligi', () => {
  const m = calcContractPositionMetrics({
    contract_qty: 0,
    unit_price: 100,
    prev_approved_qty: 0,
    curr_approved_qty: 0,
  });
  assert.equal(m.realizationPct, 0);
  assert.equal(m.isOverLimit, false);
});

// 10. Götürü bedel pursantaj %100 geçerliliği
test('Pursantaj %100 kontrolu (gecerli)', () => {
  const pur = calcPursantajSummary(1_000_000, [
    { pursantaj_rate: 60, prev_progress_rate: 50, curr_progress_rate: 20 },
    { pursantaj_rate: 40, prev_progress_rate: 10, curr_progress_rate: 15 },
  ]);
  assert.equal(pur.isPursantajValid, true);
  assert.equal(pur.totalPursantajRate, 100);
  assert.equal(pur.totalCurrAmount, 180000);
});

// 11. Götürü bedel pursantaj geçersiz toplam uyarısı
test('Pursantaj %100 kontrolu (gecersiz toplam)', () => {
  const pur = calcPursantajSummary(500_000, [
    { pursantaj_rate: 50, prev_progress_rate: 0, curr_progress_rate: 10 },
    { pursantaj_rate: 30, prev_progress_rate: 0, curr_progress_rate: 10 },
  ]);
  assert.equal(pur.isPursantajValid, false);
  assert.equal(pur.totalPursantajRate, 80);
});

// 12. Pursantaj %100 aşım kontrolü
test('Pursantaj kalem %100 asim tespiti', () => {
  const pur = calcPursantajSummary(1_000_000, [
    { pursantaj_rate: 100, prev_progress_rate: 80, curr_progress_rate: 25 },
  ]);
  assert.equal(pur.rows[0].isOver100, true);
});

// 13. Fiyat farkı (kamu_pn) geçerli katsayı
test('Fiyat farki kamu_pn hesabi', () => {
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
});

// 14. Fiyat farkı (ozel_oran)
test('Fiyat farki ozel_oran hesabi', () => {
  const pf = calcPriceAdjustment({
    periodWorkAmount: 200000,
    baseIndex: 100,
    currentIndex: 125,
    weightMaterial: 0.5,
    weightLabor: 0.25,
    weightMachinery: 0.15,
    weightOther: 0.1,
    formulaType: 'ozel_oran',
  });
  assert.equal(pf.pn, 1.25);
  assert.equal(pf.adjustmentAmount, 50000);
});

// 15. Fiyat farkı katsayı toplam hatası
test('Fiyat farki katsayi toplam uyarisi', () => {
  const pf = calcPriceAdjustment({
    periodWorkAmount: 100000,
    baseIndex: 100,
    currentIndex: 110,
    weightMaterial: 0.5,
    weightLabor: 0.2,
    weightMachinery: 0.1,
    weightOther: 0.05,
    formulaType: 'kamu_pn',
  });
  assert.equal(pf.isWeightValid, false);
});

// 16. Dinamik kesinti hesabı (KDV tevkifat + teminat)
test('Dinamik kesintiler (KDV tevkifat + teminat)', () => {
  const ded = calcDynamicDeductions(100000, 20, [
    { deduction_type: 'kdv_tevkifat', name: 'KDV Tevkifat', calc_method: 'oran', rate: 40, fixed_amount: 0, basis: 'kdv_tutari', calc_order: 1, valid_from: null, valid_to: null, is_active: true },
    { deduction_type: 'teminat', name: 'Teminat', calc_method: 'oran', rate: 5, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 2, valid_from: null, valid_to: null, is_active: true },
  ]);
  assert.equal(ded.kdvAmount, 20000);
  assert.equal(ded.totalDeductions, 13000);
  assert.equal(ded.netPayable, 107000);
});

// 17. Dinamik kesinti (pasif kesinti dahil edilmemeli + sabit tutar)
test('Dinamik kesintiler (pasif haric, sabit tutar dahil)', () => {
  const ded = calcDynamicDeductions(50000, 20, [
    { deduction_type: 'diger', name: 'Pasif', calc_method: 'sabit', rate: 0, fixed_amount: 9999, basis: 'hakedis_tutari', calc_order: 1, valid_from: null, valid_to: null, is_active: false },
    { deduction_type: 'ceza', name: 'Gecikme Cezasi', calc_method: 'sabit', rate: 0, fixed_amount: 2500, basis: 'hakedis_tutari', calc_order: 2, valid_from: null, valid_to: null, is_active: true },
  ]);
  assert.equal(ded.totalDeductions, 2500);
  assert.equal(ded.netPayable, 57500);
});

// 18. Türkçe formatlayıcılar (para, sayı, tarih)
test('Turkce para/sayi/tarih formatlari', () => {
  assert.ok(fmtCurrencyTR(1250000.5).includes('1.250.000,50'));
  assert.equal(fmtNumberTR(1234.5, 2), '1.234,50');
  assert.equal(fmtDateTR('2026-12-20'), '20.12.2026');
});

// 19. PDF karakter dönüşümü
test('PDF Turkce karakter guvenli donusumu', () => {
  assert.equal(toPdfSafeText('Şantiye ğüşıöç ₺100'), 'Santiye gusioc TL 100');
});

// 20. Çok sayfalı gerçek PDF 1.4 üretimi
test('Cok sayfali gercek PDF 1.4 uretimi', () => {
  const pdfBytes = buildPdfBytes({
    filename: 'test.pdf',
    title: 'Test Raporu - Şantiye',
    columns: [
      { header: 'Poz No', widthRatio: 0.3 },
      { header: 'Açıklama', widthRatio: 0.5 },
      { header: 'Tutar', widthRatio: 0.2, align: 'right' },
    ],
    rows: Array.from({ length: 65 }, (_, i) => [
      `OZL-BET-${String(i + 1).padStart(4, '0')}`,
      `Kalem ${i + 1} - C30 Beton`,
      `${(i + 1) * 100} TL`,
    ]),
    summary: [{ label: 'Genel Toplam', value: '214.500,00 TL', bold: true }],
  });
  const pdfText = new TextDecoder().decode(pdfBytes);
  assert.ok(pdfText.startsWith('%PDF-1.4'), 'PDF header eksik');
  assert.ok(pdfText.includes('%%EOF'), 'PDF EOF eksik');
  assert.ok(pdfText.includes('Sayfa 2 / 2'), 'Cok sayfali PDF uretilmedi');
});

console.log(`ALL_ACCEPTANCE_TESTS_PASSED (${passed}/20)`);
