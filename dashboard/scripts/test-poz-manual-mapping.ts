import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  invertHeaderMapping,
  matchSavedTemplate,
  parseSpreadsheetBuffer,
  validateAndNormalizeRows,
  validateColumnMapping,
} from '../src/lib/pozImportPipeline.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}/6]: ${name}`);
}

// 1. Bilinmeyen başlıklar manuel eşleme ile import tamamlanıyor
test('Bilinmeyen basliklar manuel esleme ile dogrulaniyor', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      { 'Kalem Kodu': 'TEST-M-01', 'Kalem Tanımı': 'TEST Hazır beton C30', Ölçü: 'm3', 'Fiyat TL': '3.500,00' },
    ]),
    'Sayfa1'
  );
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const parsed = parseSpreadsheetBuffer(buf, 'bilinmeyen.xlsx');
  const manual = { poz_no: 'Kalem Kodu', name: 'Kalem Tanımı', unit: 'Ölçü', unit_price: 'Fiyat TL' };
  const check = validateColumnMapping(manual, parsed.headers);
  assert.equal(check.valid, true);
  const res = validateAndNormalizeRows(parsed.rows, manual);
  assert.equal(res.validRows.length, 1);
  assert.equal(res.validRows[0].unit, 'm³');
  assert.equal(res.validRows[0].unit_price, 3500);
});

// 2. Zorunlu alan eşlenmeyince önizleme alınamıyor
test('Zorunlu alan eksikse valid=false', () => {
  const res = validateColumnMapping({ poz_no: 'A', name: 'B', unit: 'C' }, ['A', 'B', 'C', 'D']);
  assert.equal(res.valid, false);
  assert.deepEqual(res.missingRequired, ['unit_price']);
});

// 3. Aynı hedef alana çift eşleme engelleniyor
test('Ayni hedef alana cift esleme engelleniyor', () => {
  const inv = invertHeaderMapping({
    'Sütun 1': 'poz_no',
    'Sütun 2': 'poz_no',
    'Sütun 3': 'name',
    'Sütun 4': 'unit',
    'Sütun 5': 'unit_price',
  });
  assert.deepEqual(inv.duplicateTargets, ['poz_no']);
});

// 4. Kaydedilen şablon ikinci dosyada otomatik uygulanıyor
test('Kayitli sablon ikinci dosyada otomatik oneriliyor', () => {
  const headers = ['Kalem Kodu', 'Kalem Tanımı', 'Ölçü', 'Fiyat TL', 'Not'];
  const tpl = matchSavedTemplate(headers, [
    {
      template_name: 'Ozel Firma Sablonu',
      mapping_json: { poz_no: 'Kalem Kodu', name: 'Kalem Tanımı', unit: 'Ölçü', unit_price: 'Fiyat TL' },
    },
  ]);
  assert.ok(tpl !== null);
  assert.equal(tpl?.template_name, 'Ozel Firma Sablonu');
});

// 5. Geçersiz hedef alan API doğrulamasında reddediliyor (4xx)
test('Gecersiz hedef alan ve dosyada olmayan baslik reddediliyor', () => {
  const badTarget = validateColumnMapping(
    { poz_no: 'A', name: 'B', unit: 'C', unit_price: 'D', hacked_field: 'E' } as Record<string, string>,
    ['A', 'B', 'C', 'D', 'E']
  );
  assert.equal(badTarget.valid, false);
  assert.deepEqual(badTarget.invalidTargets, ['hacked_field']);

  const badHeader = validateColumnMapping(
    { poz_no: 'OLMAYAN', name: 'B', unit: 'C', unit_price: 'D' },
    ['A', 'B', 'C', 'D']
  );
  assert.equal(badHeader.valid, false);
  assert.deepEqual(badHeader.invalidHeaders, ['OLMAYAN']);
});

// 6. Eksik zorunlu alanlı eşleme sunucu doğrulamasında reddediliyor
test('Sunucu zorunlu alan kontrolu bos eslemeyi reddeder', () => {
  const res = validateColumnMapping({}, ['A', 'B']);
  assert.equal(res.valid, false);
  assert.equal(res.missingRequired.length, 4);
});

console.log(`ALL_MANUAL_MAPPING_TESTS_PASSED (${passed}/6)`);
