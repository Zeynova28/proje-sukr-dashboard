// RAUMOPS ERP — Katı Normalizasyon Modülü (Bölüm 5)
// Tahmin yapmaz: tanınmayan birim, belirsiz sayı veya geçersiz para biriminde hata fırlatır.

export class NormalizeError extends Error {
  code: string;
  field: string;
  rawValue: unknown;

  constructor(code: string, field: string, message: string, rawValue: unknown) {
    super(message);
    this.name = 'NormalizeError';
    this.code = code;
    this.field = field;
    this.rawValue = rawValue;
  }
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF\u00AD]/g;

/**
 * Poz kodunu orijinal ve normalize edilmiş olarak döndürür.
 * - Gizli/zero-width karakterler ve fazla boşluklar temizlenir.
 * - Türkçe İ/ı duyarlı büyük harfe çevrilir.
 */
export function normalizePozCode(raw: unknown): { original: string; normalized: string } {
  const original = String(raw ?? '').replace(ZERO_WIDTH_RE, '').trim();
  if (!original) {
    throw new NormalizeError('EMPTY_POZ_CODE', 'poz_no', 'Poz kodu boş olamaz.', raw);
  }
  const normalized = original
    .replace(/\s+/g, '')
    .replace(/i/g, 'İ')
    .replace(/ı/g, 'I')
    .toLocaleUpperCase('tr-TR')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\\]/g, '/');

  if (!/^[A-Z0-9ÇĞİÖŞÜ.\-/]+$/.test(normalized)) {
    throw new NormalizeError('INVALID_POZ_CODE', 'poz_no', `Geçersiz poz kodu karakteri: "${original}"`, raw);
  }
  return { original, normalized };
}

const UNIT_DICTIONARY: Record<string, string> = {
  'm2': 'm²',
  'm²': 'm²',
  'm^2': 'm²',
  'metrekare': 'm²',
  'mkare': 'm²',
  'm3': 'm³',
  'm³': 'm³',
  'm^3': 'm³',
  'metrekup': 'm³',
  'metreküp': 'm³',
  'mkup': 'm³',
  'm': 'm',
  'mt': 'm',
  'm.': 'm',
  'metre': 'm',
  'mtul': 'm',
  'mtül': 'm',
  'cm': 'cm',
  'mm': 'mm',
  'km': 'km',
  'kg': 'kg',
  'kg.': 'kg',
  'kilogram': 'kg',
  'gr': 'gr',
  'g': 'gr',
  'ton': 'ton',
  't': 'ton',
  'tn': 'ton',
  'ad': 'adet',
  'ad.': 'adet',
  'adet': 'adet',
  'adt': 'adet',
  'pcs': 'adet',
  'saat': 'saat',
  'sa': 'saat',
  'sa.': 'saat',
  'h': 'saat',
  'gun': 'gün',
  'gün': 'gün',
  'lt': 'lt',
  'l': 'lt',
  'litre': 'lt',
  'takim': 'takım',
  'takım': 'takım',
  'tk': 'takım',
  'set': 'takım',
  'goturu': 'götürü',
  'götürü': 'götürü',
  'gt': 'götürü',
  'paket': 'paket',
  'pkt': 'paket',
  'kutu': 'kutu',
  'torba': 'torba',
  'sefer': 'sefer',
  'ay': 'ay',
  'dekar': 'dekar',
  'hektar': 'hektar',
};

/**
 * Birim sözlüğü normalizasyonu.
 * Tanınmayan birimde tahmin YAPMAZ, NormalizeError fırlatır.
 */
export function normalizeUnitStrict(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(ZERO_WIDTH_RE, '')
    .trim()
    .replace(/\s+/g, '');

  if (!cleaned) {
    throw new NormalizeError('EMPTY_UNIT', 'unit', 'Birim boş olamaz.', raw);
  }

  const key = cleaned.toLocaleLowerCase('tr-TR');
  const mapped = UNIT_DICTIONARY[key];
  if (!mapped) {
    throw new NormalizeError('UNKNOWN_UNIT', 'unit', `Tanınmayan birim: "${cleaned}"`, raw);
  }
  return mapped;
}

/**
 * Sayı/fiyat normalizasyonu.
 * "1.234,56" (TR) ve "1,234.56" (EN) biçimlerini algılar;
 * belirsiz, boş, negatif veya geçersiz girişte NormalizeError fırlatır.
 */
export function normalizeNumber(
  raw: unknown,
  options?: { field?: string; allowZero?: boolean; allowNegative?: boolean }
): number {
  const field = options?.field ?? 'unit_price';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      throw new NormalizeError('INVALID_NUMBER', field, 'Geçersiz sayısal değer.', raw);
    }
    if (!options?.allowNegative && raw < 0) {
      throw new NormalizeError('NEGATIVE_NUMBER', field, 'Sayı negatif olamaz.', raw);
    }
    if (!options?.allowZero && raw === 0) {
      throw new NormalizeError('ZERO_NUMBER', field, 'Sayı sıfır olamaz.', raw);
    }
    return raw;
  }

  const s = String(raw ?? '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/[₺€$£\s]/g, '')
    .replace(/TL$/i, '')
    .trim();

  if (!s) {
    throw new NormalizeError('EMPTY_NUMBER', field, 'Sayısal alan boş olamaz.', raw);
  }

  if (!/^-?[\d.,]+$/.test(s)) {
    throw new NormalizeError('INVALID_NUMBER', field, `Geçersiz sayı biçimi: "${s}"`, raw);
  }

  const dots = (s.match(/\./g) || []).length;
  const commas = (s.match(/,/g) || []).length;
  let canonical = s;

  if (dots > 0 && commas > 0) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      // TR biçimi: 1.234,56
      canonical = s.replace(/\./g, '').replace(',', '.');
    } else {
      // EN biçimi: 1,234.56
      canonical = s.replace(/,/g, '');
    }
  } else if (commas === 1) {
    // Tek virgül: ondalık (1234,56) veya belirsiz binlik (1,234)
    const [, dec] = s.split(',');
    if (dec.length === 3 && /^\d{1,3}$/.test(s.split(',')[0].replace('-', ''))) {
      throw new NormalizeError('AMBIGUOUS_NUMBER', field, `Belirsiz sayı biçimi: "${s}"`, raw);
    }
    canonical = s.replace(',', '.');
  } else if (commas > 1) {
    // Çoklu virgül: yalnızca geçerli EN binlik (1,234,567) ise kabul et
    if (!/^-?\d{1,3}(,\d{3})+$/.test(s)) {
      throw new NormalizeError('AMBIGUOUS_NUMBER', field, `Belirsiz sayı biçimi: "${s}"`, raw);
    }
    canonical = s.replace(/,/g, '');
  } else if (dots > 1) {
    // Çoklu nokta: yalnızca geçerli TR binlik (1.234.567) ise kabul et
    if (!/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
      throw new NormalizeError('AMBIGUOUS_NUMBER', field, `Belirsiz sayı biçimi: "${s}"`, raw);
    }
    canonical = s.replace(/\./g, '');
  }

  const num = Number(canonical);
  if (!Number.isFinite(num)) {
    throw new NormalizeError('INVALID_NUMBER', field, `Sayı ayrıştırılamadı: "${s}"`, raw);
  }
  if (!options?.allowNegative && num < 0) {
    throw new NormalizeError('NEGATIVE_NUMBER', field, `Negatif değer kabul edilmez: ${num}`, raw);
  }
  if (!options?.allowZero && num === 0) {
    throw new NormalizeError('ZERO_NUMBER', field, 'Sıfır değer kabul edilmez.', raw);
  }
  return num;
}

/**
 * Açıklama normalizasyonu: Unicode NFC + fazla boşluk temizliği. İçerik değiştirilmez.
 */
export function normalizeDescription(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .normalize('NFC')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    throw new NormalizeError('EMPTY_DESCRIPTION', 'description', 'Poz açıklaması boş olamaz.', raw);
  }
  return cleaned;
}

const VALID_CURRENCIES = new Set(['TRY', 'USD', 'EUR', 'GBP']);

/** Para birimi normalizasyonu: varsayılan TRY */
export function normalizeCurrency(raw?: unknown): string {
  const s = String(raw ?? '').replace(ZERO_WIDTH_RE, '').trim().toUpperCase();
  if (!s || s === 'TL' || s === '₺') return 'TRY';
  if (!VALID_CURRENCIES.has(s)) {
    throw new NormalizeError('INVALID_CURRENCY', 'currency', `Desteklenmeyen para birimi: "${s}"`, raw);
  }
  return s;
}
