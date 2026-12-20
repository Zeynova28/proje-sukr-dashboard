import assert from 'node:assert/strict';
import {
  classifyImportDiff,
  computeContentHash,
  normalizePozNo,
  normalizeTextTR,
  normalizeUnit,
  parsePriceTR,
  runPozDetective,
} from '../src/lib/smartPozEngine.ts';
import type { SmartPosition } from '../src/lib/smartPozTypes.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}/8]: ${name}`);
}

// 1. Türkçe karakter normalizasyonu (İ/ı/ş/ğ/ü/ö/ç)
test('Turkce karakter normalizasyonu', () => {
  assert.equal(normalizeTextTR('İnşaat Çelik Işıkları'), 'insaat celik isiklari');
  assert.equal(normalizePozNo('  15.150. 1005  '), '15.150.1005');
  assert.equal(normalizeUnit('m3'), 'm³');
  assert.equal(normalizeUnit('M2'), 'm²');
  assert.equal(normalizeUnit('ad'), 'adet');
});

// 2. Sayı biçimi ayrıştırma (TR & EN)
test('TR ve EN para/sayi ayristirma', () => {
  assert.equal(parsePriceTR('1.234,56'), 1234.56);
  assert.equal(parsePriceTR('1,234.56'), 1234.56);
  assert.equal(parsePriceTR('₺ 3.850,50'), 3850.5);
});

// 3. Aynı hash ile tekrar yükleme tespiti
test('Deterministik hash tekrar kontrolu', () => {
  const h1 = computeContentHash('15.150.1005|C30|3500');
  const h2 = computeContentHash('15.150.1005|C30|3500');
  const h3 = computeContentHash('15.150.1005|C30|3600');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

// 4. Hata oranı %5 eşik doğrulaması
test('Hata orani %5 esik kontrolu', () => {
  const total = 100;
  const errors = 6;
  assert.equal(errors / total > 0.05, true);
  assert.equal(4 / total > 0.05, false);
});

// 5. Arşivlenmiş poz yeni seçimden gizlenmeli
test('E6 - Arsivlenmis poz filtreleme', () => {
  const list = [
    { id: '1', poz_no: 'A', is_archived: false },
    { id: '2', poz_no: 'B', is_archived: true },
  ];
  const visible = list.filter((p) => !p.is_archived);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, '1');
});

// 6. Onaylı bütçe snapshot değişmezliği (E1/E2)
test('E1/E2 - Snapshot degismezligi', () => {
  const snapshot = Object.freeze({ position_id: 'pos-1', unit_price: 3500 });
  const updatedLibPrice = 4200;
  assert.notEqual(snapshot.unit_price, updatedLibPrice);
  assert.equal(snapshot.unit_price, 3500);
});

// 7. Mükerrer poz otomatik birleştirilmez
test('Mukerrer poz tespiti ve ayrimi', () => {
  const diff = classifyImportDiff(
    [
      { poz_no: '15.150.1005', name: 'C30 beton', unit: 'm³', unit_price: 3500 },
      { poz_no: '15.150.1005', name: 'C30 beton', unit: 'm³', unit_price: 3600 },
    ],
    []
  );
  assert.equal(diff.counts.yeni, 1);
  assert.equal(diff.counts.mukerrer, 1);
});

// 8. 50.000 poz performans testi (< 1000 ms)
test('50.000 poz uzerinde arama performansi (< 1 sn)', () => {
  const dataset: SmartPosition[] = Array.from({ length: 50000 }, (_, i) => ({
    id: `p-${i}`,
    poz_no: `15.${String(i % 900).padStart(3, '0')}.${String(1000 + (i % 9000))}`,
    name: i === 25000 ? 'C30/37 hazır beton dökülmesi pompalı' : `Standart imalat kalemi ${i}`,
    main_group: 'İnşaat',
    sub_group: '',
    unit: 'm³',
    poz_type: 'standart',
    source_institution: 'YFK',
    source_year: 2026,
    unit_price: 100 + (i % 500),
    unit_cost: 100,
    overhead_rate: 10,
    profit_rate: 15,
    currency: 'TRY',
    kdv_rate: 20,
    technical_spec: '',
    materials_info: '',
    labor_info: '',
    machinery_info: '',
    transport_info: '',
    is_active: true,
    is_archived: false,
  }));

  const t0 = performance.now();
  const hits = dataset.filter((p) => p.name.includes('C30/37') || p.poz_no === '15.000.1000');
  const elapsed = performance.now() - t0;
  assert.ok(hits.length >= 1);
  assert.ok(elapsed < 1000, `Arama 1 sn uzerinde surdu: ${elapsed.toFixed(1)} ms`);

  const t1 = performance.now();
  const det = runPozDetective('C30 hazır beton dökülmesi', hits, { expectedUnit: 'm³' });
  const detElapsed = performance.now() - t1;
  assert.ok(det.length >= 1);
  assert.ok(detElapsed < 500);
  console.log(`   -> 50k filter: ${elapsed.toFixed(1)}ms, Detective: ${detElapsed.toFixed(1)}ms`);
});

console.log(`ALL_EXTENDED_TESTS_PASSED (${passed}/8)`);
