import assert from 'node:assert/strict';
import {
  normalizeCurrency,
  normalizeDescription,
  NormalizeError,
  normalizeNumber,
  normalizePozCode,
  normalizeUnitStrict,
} from '../src/lib/normalize.ts';

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed += 1;
}
function fails(name: string, fn: () => void, expectedCode?: string) {
  assert.throws(
    fn,
    (err: unknown) => {
      assert.ok(err instanceof NormalizeError, `${name}: NormalizeError bekleniyordu`);
      if (expectedCode) assert.equal(err.code, expectedCode, `${name}: kod uyusmadi`);
      return true;
    },
    `${name}: hata firlatmadi`
  );
  passed += 1;
}

// --- POZ KODU TESTLERI (10) ---
ok('poz1: standart kod', () => assert.deepEqual(normalizePozCode('15.150.1005'), { original: '15.150.1005', normalized: '15.150.1005' }));
ok('poz2: bosluk temizleme', () => assert.equal(normalizePozCode('  15. 150.1005  ').normalized, '15.150.1005'));
ok('poz3: gizli zero-width', () => assert.equal(normalizePozCode('15\u200B.150\uFEFF.1005').normalized, '15.150.1005'));
ok('poz4: turkce kucuk i -> İ', () => assert.equal(normalizePozCode('işt-01').normalized, 'İŞT-01'));
ok('poz5: turkce kucuk ı -> I', () => assert.equal(normalizePozCode('ısı-01').normalized, 'ISI-01'));
ok('poz6: en-dash -> tire', () => assert.equal(normalizePozCode('OZL\u2013BET\u201401').normalized, 'OZL-BET-01'));
ok('poz7: ters egik cizgi -> /', () => assert.equal(normalizePozCode('A\\01').normalized, 'A/01'));
ok('poz8: orijinal kod korunur', () => assert.equal(normalizePozCode('ozl-bet-01').original, 'ozl-bet-01'));
fails('poz9: bos kod', () => normalizePozCode('   '), 'EMPTY_POZ_CODE');
fails('poz10: gecersiz karakter', () => normalizePozCode('15.150@#1'), 'INVALID_POZ_CODE');

// --- BIRIM TESTLERI (14) ---
ok('u1: m2 -> m²', () => assert.equal(normalizeUnitStrict('m2'), 'm²'));
ok('u2: M2 -> m²', () => assert.equal(normalizeUnitStrict('M2'), 'm²'));
ok('u3: m² -> m²', () => assert.equal(normalizeUnitStrict('m²'), 'm²'));
ok('u4: metrekare -> m²', () => assert.equal(normalizeUnitStrict('metrekare'), 'm²'));
ok('u5: m3 -> m³', () => assert.equal(normalizeUnitStrict('m3'), 'm³'));
ok('u6: m³ -> m³', () => assert.equal(normalizeUnitStrict('m³'), 'm³'));
ok('u7: mt -> m', () => assert.equal(normalizeUnitStrict('mt'), 'm'));
ok('u8: ad -> adet', () => assert.equal(normalizeUnitStrict('ad.'), 'adet'));
ok('u9: kg -> kg', () => assert.equal(normalizeUnitStrict('KG'), 'kg'));
ok('u10: ton -> ton', () => assert.equal(normalizeUnitStrict('tn'), 'ton'));
ok('u11: saat -> saat', () => assert.equal(normalizeUnitStrict('sa.'), 'saat'));
ok('u12: takim -> takım', () => assert.equal(normalizeUnitStrict('tk'), 'takım'));
fails('u13: bilinmeyen birim tahmin edilmez', () => normalizeUnitStrict('koli-x'), 'UNKNOWN_UNIT');
fails('u14: bos birim', () => normalizeUnitStrict(''), 'EMPTY_UNIT');

// --- SAYI / FIYAT TESTLERI (16) ---
ok('n1: TR 1.234,56', () => assert.equal(normalizeNumber('1.234,56'), 1234.56));
ok('n2: EN 1,234.56', () => assert.equal(normalizeNumber('1,234.56'), 1234.56));
ok('n3: TR buyuk 1.234.567,89', () => assert.equal(normalizeNumber('1.234.567,89'), 1234567.89));
ok('n4: EN buyuk 1,234,567.89', () => assert.equal(normalizeNumber('1,234,567.89'), 1234567.89));
ok('n5: TR tek virgul 3850,50', () => assert.equal(normalizeNumber('3850,50'), 3850.5));
ok('n6: TL sembollu', () => assert.equal(normalizeNumber('₺ 3.850,50 TL'), 3850.5));
ok('n7: TR binlik tek noktasiz coklu', () => assert.equal(normalizeNumber('1.234.567'), 1234567));
ok('n8: EN binlik coklu virgul', () => assert.equal(normalizeNumber('1,234,567'), 1234567));
ok('n9: tam sayi string', () => assert.equal(normalizeNumber('4200'), 4200));
ok('n10: number tipi', () => assert.equal(normalizeNumber(125.75), 125.75));
ok('n11: sifir izinli', () => assert.equal(normalizeNumber(0, { allowZero: true }), 0));
fails('n12: belirsiz 1,234 reddi', () => normalizeNumber('1,234'), 'AMBIGUOUS_NUMBER');
fails('n13: negatif reddi', () => normalizeNumber('-50,00'), 'NEGATIVE_NUMBER');
fails('n14: sifir reddi', () => normalizeNumber('0'), 'ZERO_NUMBER');
fails('n15: gecersiz metin', () => normalizeNumber('abc'), 'INVALID_NUMBER');
fails('n16: bos deger', () => normalizeNumber(''), 'EMPTY_NUMBER');

// --- ACIKLAMA TESTLERI (4) ---
ok('d1: fazla bosluk temizligi', () => assert.equal(normalizeDescription('  C30   hazır   beton  '), 'C30 hazır beton'));
ok('d2: Unicode NFC', () => assert.equal(normalizeDescription('C30 hazı\u0307r'.normalize('NFD')), 'C30 hazı\u0307r'.normalize('NFC')));
ok('d3: zero-width temizligi', () => assert.equal(normalizeDescription('Beton\u200B dökümü'), 'Beton dökümü'));
fails('d4: bos aciklama', () => normalizeDescription('   '), 'EMPTY_DESCRIPTION');

// --- PARA BIRIMI TESTLERI (4) ---
ok('c1: varsayilan TRY', () => assert.equal(normalizeCurrency(''), 'TRY'));
ok('c2: TL -> TRY', () => assert.equal(normalizeCurrency('tl'), 'TRY'));
ok('c3: EUR', () => assert.equal(normalizeCurrency('eur'), 'EUR'));
fails('c4: gecersiz para birimi', () => normalizeCurrency('XYZ'), 'INVALID_CURRENCY');

console.log(`ALL_NORMALIZE_TESTS_PASSED (${passed}/48)`);
