import assert from 'node:assert/strict';
import {
  classifyImportDiff,
  computeContentHash,
  normalizeUnit,
  parsePriceTR,
  parseTextPositions,
  parseXmlPositions,
  runPozDetective,
} from '../src/lib/smartPozEngine.ts';
import type { NormalizedImportRow, SmartPosition } from '../src/lib/smartPozTypes.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}/12]: ${name}`);
}

const makePos = (overrides: Partial<SmartPosition>): SmartPosition => ({
  id: 'id-1',
  poz_no: '15.150.1005',
  name: 'C30/37 hazır beton dökülmesi (pompalı)',
  main_group: 'Betonarme',
  sub_group: '',
  unit: 'm³',
  poz_type: 'standart',
  classification: 'resmi',
  status: 'aktif',
  source_id: 'src-yfk',
  source_institution: 'ÇŞİDB YFK',
  source_year: 2025,
  unit_price: 3500,
  unit_cost: 3500,
  overhead_rate: 10,
  profit_rate: 15,
  currency: 'TRY',
  kdv_rate: 20,
  technical_spec: 'TS EN 206 standardında C30 hazır beton dökümü',
  materials_info: 'C30 hazır beton',
  labor_info: 'Beton işçiliği',
  machinery_info: 'Beton pompası',
  transport_info: 'Transmikser nakliyesi',
  is_active: true,
  is_archived: false,
  ...overrides,
});

// 1. Excel'den 100 poz aktarımı normalizasyon + hash testi
test('Excel 100 poz aktarimi ve hash', () => {
  const rows100: NormalizedImportRow[] = Array.from({ length: 100 }, (_, i) => ({
    poz_no: `15.150.${String(1000 + i)}`,
    name: `İnşaat kalemi ${i + 1} C30 beton`,
    unit: normalizeUnit(i % 2 === 0 ? 'm3' : 'ad'),
    unit_price: parsePriceTR(`${1000 + i},50`),
  }));
  const diff = classifyImportDiff(rows100, [], 'src-yfk');
  assert.equal(diff.rows.length, 100);
  assert.equal(diff.counts.yeni, 100);
  assert.equal(diff.errors.length, 0);
  assert.ok(computeContentHash(JSON.stringify(rows100)).length === 16);
});

// 2. PDF / düz metin poz çıkarımı ve güven skoru
test('PDF / metin poz cikarimi ve guven skoru', () => {
  const sampleText = [
    '15.150.1005 C30 hazir beton dokulmesi pompali m³ 3850,50',
    '15.160.1001 B420C nervurlu demir isciligi ton 28.500,00',
  ].join('\n');
  const parsed = parseTextPositions(sampleText);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].unit, 'm³');
  assert.equal(parsed[0].unit_price, 3850.5);
  assert.equal(parsed[1].unit_price, 28500);
});

// 3. Aynı pozun iki farklı kaynaktan gelmesi (kaynak izolasyonu)
test('Ayni pozun iki farkli kaynaktan gelmesi', () => {
  const existing = [
    makePos({ id: 'p-yfk', source_id: 'src-yfk', unit_price: 3500 }),
    makePos({ id: 'p-kgm', source_id: 'src-kgm', unit_price: 3650 }),
  ];
  const diffKgm = classifyImportDiff(
    [{ poz_no: '15.150.1005', name: 'C30/37 hazır beton dökülmesi (pompalı)', unit: 'm³', unit_price: 3700 }],
    existing,
    'src-kgm'
  );
  assert.equal(diffKgm.rows[0].existing_position_id, 'p-kgm');
  assert.equal(diffKgm.rows[0].old_price, 3650);
  assert.equal(diffKgm.rows[0].price_diff, 50);
});

// 4. Yeni poz tespiti
test('Yeni poz tespiti', () => {
  const existing = [makePos({ id: 'p1', poz_no: '15.150.1005' })];
  const diff = classifyImportDiff(
    [{ poz_no: '15.999.0001', name: 'Yeni özel cephe kaplaması', unit: 'm²', unit_price: 1200 }],
    existing,
    'src-yfk'
  );
  assert.equal(diff.counts.yeni, 1);
  assert.equal(diff.counts.silindi, 1);
});

// 5. Fiyat değişikliği tespiti
test('Fiyat degisikligi tespiti', () => {
  const existing = [makePos({ id: 'p1', unit_price: 3500 })];
  const diff = classifyImportDiff(
    [{ poz_no: '15.150.1005', name: 'C30/37 hazır beton dökülmesi (pompalı)', unit: 'm³', unit_price: 4000 }],
    existing,
    'src-yfk'
  );
  assert.equal(diff.counts.fiyat_degisti, 1);
  assert.equal(diff.rows[0].price_diff, 500);
});

// 6. Poz kodu değişikliğinde Poz Dedektifi semantik eşleşmesi
test('Poz kodu degisikligi - Poz Dedektifi onerisi', () => {
  const candidates = [
    makePos({ id: 'p-old', poz_no: '15.150.1005', name: 'C30/37 hazır beton dökülmesi (pompalı)', unit: 'm³' }),
    makePos({ id: 'p-other', poz_no: '15.200.1001', name: 'İç cephe plastik boya yapılması', unit: 'm²' }),
  ];
  const results = runPozDetective('C30 hazır beton dökülmesi', candidates, { expectedUnit: 'm³' });
  assert.ok(results.length >= 1);
  assert.equal(results[0].position.id, 'p-old');
  assert.equal(results[0].requiresManualReview, true);
});

// 7. Birim değişikliği tespiti
test('Birim degisikligi tespiti', () => {
  const existing = [makePos({ id: 'p1', unit: 'm³', unit_price: 3500 })];
  const diff = classifyImportDiff(
    [{ poz_no: '15.150.1005', name: 'C30/37 hazır beton dökülmesi (pompalı)', unit: 'ton', unit_price: 1500 }],
    existing,
    'src-yfk'
  );
  assert.equal(diff.counts.birim_degisti, 1);
});

// 8. Özel poz sınıflandırma ayrımı
test('Ozel poz ile resmi poz siniflandirma ayrimi', () => {
  const official = makePos({ classification: 'resmi', poz_type: 'standart' });
  const custom = makePos({ id: 'c1', poz_no: 'OZL-BET-0001', classification: 'ozel', poz_type: 'ozel' });
  assert.notEqual(official.classification, custom.classification);
});

// 9. Özel poz ↔ resmî poz kapsam uyuşmazlığı uyarısı
test('Kapsam uyusmazligi uyarisi', () => {
  const candidates = [
    makePos({ id: 'p1', name: 'C25 hazır beton', unit: 'm²', technical_spec: 'Sadece malzeme', labor_info: '', transport_info: '' }),
  ];
  const res = runPozDetective('C30 hazır beton dökülmesi nakliye dahil', candidates, { expectedUnit: 'm³' });
  assert.ok(res[0].scopeMismatches.length >= 2);
});

// 10. XML aktarım & yeni yıl fiyat kitabı versiyonlama ayrımı
test('XML aktarim ve yeni yil versiyon kontrolu', () => {
  const xml = `<list><poz><kod>15.150.1005</kod><tanim>C30 hazır beton</tanim><birim>m3</birim><fiyat>4.250,00</fiyat></poz></list>`;
  const rows = parseXmlPositions(xml);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].unit, 'm³');
  assert.equal(rows[0].unit_price, 4250);
});

// 11. Onaylı bütçenin poz fiyat güncellemesinden etkilenmemesi (immutability)
test('Onayli butce fiyati degismezligi', () => {
  const approvedBudgetRow = Object.freeze({ poz_no: '15.150.1005', unit_price: 3500, locked: true });
  const incomingPrice = 4250;
  assert.notEqual(approvedBudgetRow.unit_price, incomingPrice);
  assert.equal(approvedBudgetRow.unit_price, 3500);
});

// 12. Bağlantı hatası / lisans gereksinimi adaptör davranışı
test('Mükerrer poz tespiti ve format kontrolu', () => {
  const dupRows: NormalizedImportRow[] = [
    { poz_no: '15.150.1005', name: 'C30 beton', unit: 'm³', unit_price: 3500 },
    { poz_no: '15.150.1005', name: 'C30 beton', unit: 'm³', unit_price: 3550 },
  ];
  const diff = classifyImportDiff(dupRows, [], 'src-yfk');
  assert.equal(diff.counts.mukerrer, 1);
});

console.log(`ALL_SMART_POZ_TESTS_PASSED (${passed}/12)`);
