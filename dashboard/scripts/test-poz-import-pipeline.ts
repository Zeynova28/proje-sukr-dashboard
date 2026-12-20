import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildPreviewSummary,
  classifyDiff,
  computeSha256Hex,
  generatePozImportTemplateBuffer,
  parseSpreadsheetBuffer,
  suggestColumnMapping,
  validateAndNormalizeRows,
  type ExistingPozSnapshot,
  type TargetField,
} from '../src/lib/pozImportPipeline.ts';
import { requirePozPermission } from '../src/lib/pozPermissions.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}/9]: ${name}`);
}

function makeExcelBuffer(rows: Array<Record<string, unknown>>, sheetName = 'Pozlar'): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

// 1. 100 satırlık sentetik Excel: 100 satır staging'e, hatasızsa 100 poz yayımlanabilir
test('100 satirlik sentetik Excel ayristirma, dogrulama ve diff', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({
    'Poz No': `TEST-15.${String(100 + i)}`,
    'Poz Açıklaması': `TEST C30 hazır beton dökülmesi kalem ${i + 1}`,
    Birim: i % 2 === 0 ? 'm3' : 'ad',
    'B.F.': `${1000 + i},50`,
    'İş Grubu': 'Betonarme',
  }));
  const buf = makeExcelBuffer(rows);
  const parsed = parseSpreadsheetBuffer(buf, 'test_100.xlsx');
  assert.equal(parsed.rows.length, 100);
  const map = suggestColumnMapping(parsed.headers);
  const validated = validateAndNormalizeRows(parsed.rows, map.mapping);
  assert.equal(validated.validRows.length, 100);
  assert.equal(validated.errors.length, 0);
  const diff = classifyDiff(validated.validRows, validated.duplicateRows, []);
  const preview = buildPreviewSummary(parsed.rows.length, validated.validRows.length, diff, validated.errors);
  assert.equal(preview.counts.yeni, 100);
  assert.equal(preview.can_publish, true);
});

// 2. Aynı dosyanın ikinci yüklenmesi SHA-256 ile yakalanıyor
test('Ayni dosyanin SHA-256 hash ile yakalanmasi', () => {
  const bufA = makeExcelBuffer([{ 'Poz No': 'TEST-01', Tanım: 'TEST Beton', Birim: 'm³', Fiyat: '100,00' }]);
  const bufB = makeExcelBuffer([{ 'Poz No': 'TEST-02', Tanım: 'TEST Demir', Birim: 'ton', Fiyat: '200,00' }]);
  const h1 = computeSha256Hex(bufA);
  const h2 = computeSha256Hex(bufA);
  const h3 = computeSha256Hex(bufB);
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

// 3. CSV ayırıcı (;) ve Türkçe karakter algılama
test('CSV ayirici (;) ve Turkce UTF-8 algilama', () => {
  const csv = '\uFEFFPoz Kodu;Açıklama;Birim;Birim Fiyat\nTEST-CSV-01;TEST Şantiye hazır beton dökümü;m³;3.850,50\n';
  const parsed = parseSpreadsheetBuffer(Buffer.from(csv, 'utf-8'), 'test.csv');
  assert.equal(parsed.fileFormat, 'csv');
  assert.equal(parsed.delimiter, ';');
  assert.equal(parsed.encoding, 'utf-8');
  const map = suggestColumnMapping(parsed.headers);
  const val = validateAndNormalizeRows(parsed.rows, map.mapping);
  assert.equal(val.validRows.length, 1);
  assert.equal(val.validRows[0].unit, 'm³');
  assert.equal(val.validRows[0].unit_price, 3850.5);
});

// 4. Fiyat değişikliği, yeni poz, birim değişikliği ve kod değişikliği (olası) sınıflandırması
test('Degisiklik turleri: yeni, fiyat, birim, kod_degisti_olasi', () => {
  const existing: ExistingPozSnapshot[] = [
    { id: 'e1', poz_no: 'TEST-100', name: 'TEST C30 beton', unit: 'm³', unit_price: 3000 },
    { id: 'e2', poz_no: 'TEST-200', name: 'TEST Duvar örme işçiliği', unit: 'm²', unit_price: 400 },
    { id: 'e3', poz_no: 'TEST-300', name: 'TEST Dış cephe taşyünü mantolama uygulaması', unit: 'm²', unit_price: 900 },
  ];
  const incoming = [
    { 'Poz No': 'TEST-100', Tanım: 'TEST C30 beton', Birim: 'm³', 'Birim Fiyat': 3500 }, // fiyat_degisti
    { 'Poz No': 'TEST-200', Tanım: 'TEST Duvar örme işçiliği', Birim: 'adet', 'Birim Fiyat': 400 }, // birim_degisti
    { 'Poz No': 'TEST-301', Tanım: 'TEST Dış cephe taşyünü mantolama uygulaması', Birim: 'm²', 'Birim Fiyat': 950 }, // kod_degisti_olasi
    { 'Poz No': 'TEST-400', Tanım: 'TEST Yeni özel korkuluk', Birim: 'm', 'Birim Fiyat': 1200 }, // yeni
  ];
  const map = suggestColumnMapping(Object.keys(incoming[0]));
  const val = validateAndNormalizeRows(incoming, map.mapping);
  const diff = classifyDiff(val.validRows, val.duplicateRows, existing);
  assert.equal(diff.counts.fiyat_degisti, 1);
  assert.equal(diff.counts.birim_degisti, 1);
  assert.equal(diff.counts.kod_degisti_olasi, 1);
  assert.equal(diff.counts.yeni, 1);
  // Kod değişti (olası) asla otomatik birleştirilmez
  const kodRow = diff.rows.find((r) => r.change_type === 'kod_degisti_olasi');
  assert.equal(kodRow?.requires_manual_decision, true);
});

// 5. Hatalı birimli satır yayımlanmıyor, errors listesinde görünüyor ve >%5 eşiği yayımı engelliyor
test('Hatali birim ve %5 hata esigi yayim engeli', () => {
  const rows = [
    { 'Poz No': 'TEST-OK-1', Tanım: 'TEST Beton', Birim: 'm³', 'Birim Fiyat': 3000 },
    { 'Poz No': 'TEST-BAD-1', Tanım: 'TEST Hatalı', Birim: 'koli-x', 'Birim Fiyat': 500 },
  ];
  const map = suggestColumnMapping(Object.keys(rows[0]));
  const val = validateAndNormalizeRows(rows, map.mapping);
  assert.equal(val.validRows.length, 1);
  assert.equal(val.errors[0].error_code, 'UNKNOWN_UNIT');
  assert.equal(val.errors[0].field, 'unit');
  assert.equal(val.errors[0].raw_value, 'koli-x');
  assert.equal(val.errors[0].row_number, 3);
  const diff = classifyDiff(val.validRows, val.duplicateRows, []);
  const preview = buildPreviewSummary(rows.length, val.validRows.length, diff, val.errors, 0.05);
  assert.equal(preview.can_publish, false);
});

// 6. Dosya içi mükerrer poz otomatik birleştirilmez
test('Dosya ici mukerrer kod tespiti', () => {
  const rows = [
    { 'Poz No': 'TEST-DUP', Tanım: 'TEST Kalem', Birim: 'm³', 'Birim Fiyat': 100 },
    { 'Poz No': 'TEST-DUP', Tanım: 'TEST Kalem', Birim: 'm³', 'Birim Fiyat': 120 },
  ];
  const map = suggestColumnMapping(Object.keys(rows[0]));
  const val = validateAndNormalizeRows(rows, map.mapping);
  const diff = classifyDiff(val.validRows, val.duplicateRows, []);
  assert.equal(diff.counts.yeni, 1);
  assert.equal(diff.counts.mukerrer, 1);
  const dup = diff.rows.find((r) => r.change_type === 'mukerrer');
  assert.equal(dup?.requires_manual_decision, true);
});

// 7. Yetkisiz kullanıcı yayımlayamıyor (403)
test('Yetkisiz kullanici yayimlayamiyor (403)', () => {
  const teknik = { role: 'user', customer_role: 'sef', plan: 'pro', plan_status: 'active' };
  const r = requirePozPermission(teknik, 'poz:approve_import');
  assert.equal(r.allowed, false);
  if (!r.allowed) assert.equal(r.status, 403);
});

// 8. Eşleme şablonu kaydedilip ikinci dosyada otomatik uygulanıyor
test('Kayitli esleme sablonunun ikinci dosyada otomatik uygulanmasi', () => {
  const savedTemplate: Partial<Record<TargetField, string>> = {
    poz_no: 'KOD_OZEL',
    name: 'IS_ACIKLAMA',
    unit: 'OLCU',
    unit_price: 'TUTAR_OZEL',
  };
  const headers = ['KOD_OZEL', 'IS_ACIKLAMA', 'OLCU', 'TUTAR_OZEL'];
  const applied = suggestColumnMapping(headers, savedTemplate);
  assert.deepEqual(applied.mapping, savedTemplate);
  assert.equal(applied.confidence.poz_no, 100);
  assert.equal(applied.unmatchedHeaders.length, 0);
});

// 9. İndirilebilir 2 sayfalı Excel şablonu üretimi (Pozlar + Analiz)
test('Indirilebilir 2 sayfali Excel sablonu (Pozlar + Analiz)', () => {
  const buf = generatePozImportTemplateBuffer();
  const wb = XLSX.read(buf, { type: 'buffer' });
  assert.deepEqual(wb.SheetNames, ['Pozlar', 'Analiz']);
  const pozParsed = parseSpreadsheetBuffer(buf, 'sablon.xlsx', { sheetName: 'Pozlar' });
  assert.equal(pozParsed.rows.length, 2);
  assert.ok(String(pozParsed.rows[0]['Poz No']).startsWith('TEST-'));
});

console.log(`ALL_IMPORT_PIPELINE_TESTS_PASSED (${passed}/9)`);
