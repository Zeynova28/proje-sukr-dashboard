// ============================================================================
// RAUMOPS ERP — ADIM 5: FİRMA, CARİ VE MAHAL DOĞRULAMA, MASKELEME & MÜKERRER
// ============================================================================

import type { UnifiedRole } from './rbac';

export type PartyType =
  | 'isveren'
  | 'musteri'
  | 'tedarikci'
  | 'taseron'
  | 'personel'
  | 'kamu'
  | 'diger';

export type BuyerTaxCategory = 'belirlenmis_alici' | 'kdv_mukellefi' | 'diger';

export interface FieldValidation {
  valid: boolean;
  error?: string;
  hint?: string;
}

/** 10 haneli VKN (mod-10) veya 11 haneli TCKN (mod-10/11) yerel kontrol hanesi doğrulaması */
export function validateTurkishTaxId(raw: string): FieldValidation {
  const digits = (raw || '').replace(/\s+/g, '');
  if (!digits) return { valid: true };
  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      error: 'Vergi/TC Kimlik No yalnızca rakamlardan oluşmalıdır.',
      hint: 'Boşluk veya harf kullanmadan 10 (VKN) veya 11 (TCKN) rakam girin.',
    };
  }
  if (digits.length === 10) {
    // Resmî VKN kontrol hanesi algoritması
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      const d = Number(digits[i]);
      const v1 = (d + (9 - i)) % 10;
      const v2 = (v1 * Math.pow(2, 9 - i)) % 9;
      sum += v1 !== 0 && v2 === 0 ? 9 : v2;
    }
    const expectedCheck = (10 - (sum % 10)) % 10;
    if (Number(digits[9]) !== expectedCheck) {
      return {
        valid: false,
        error: 'VKN kontrol hanesi geçersiz.',
        hint: '10 haneli Vergi Kimlik Numarasını vergi levhasından kontrol edin.',
      };
    }
    return { valid: true };
  }
  if (digits.length === 11) {
    if (digits[0] === '0') {
      return { valid: false, error: 'TCKN 0 ile başlayamaz.', hint: '11 haneli TCKN ilk hanesi 1-9 olmalıdır.' };
    }
    const n = digits.split('').map(Number);
    const oddSum = n[0] + n[2] + n[4] + n[6] + n[8];
    const evenSum = n[1] + n[3] + n[5] + n[7];
    const d10 = ((oddSum * 7 - evenSum) % 10 + 10) % 10;
    const d11 = (n.slice(0, 10).reduce((a, b) => a + b, 0)) % 10;
    if (n[9] !== d10 || n[10] !== d11) {
      return {
        valid: false,
        error: 'TCKN kontrol hanesi geçersiz.',
        hint: '11 haneli TC Kimlik Numarasını kimlik belgesinden kontrol edin.',
      };
    }
    return { valid: true };
  }
  return {
    valid: false,
    error: `Vergi/TC Kimlik No ${digits.length} haneli olamaz.`,
    hint: 'Şirketler için 10 haneli VKN, şahıslar için 11 haneli TCKN girin.',
  };
}

/** Türkiye IBAN (TR + 24 rakam = 26 karakter) + ISO 13616 Mod-97 doğrulaması */
export function validateTurkishIban(raw: string): FieldValidation {
  const cleaned = (raw || '').replace(/\s+/g, '').toUpperCase();
  if (!cleaned) return { valid: true };
  if (!/^TR\d{24}$/.test(cleaned)) {
    return {
      valid: false,
      error: 'Geçersiz Türkiye IBAN biçimi.',
      hint: 'TR ile başlayan toplam 26 karakter (TR + 24 rakam) girin.',
    };
  }
  // ISO 13616 Mod-97: ilk 4 karakteri sona taşı, harfleri sayıya çevir (T=29, R=27)
  const rearranged = cleaned.slice(4) + '2927' + cleaned.slice(2, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i++) {
    remainder = (remainder * 10 + Number(rearranged[i])) % 97;
  }
  if (remainder !== 1) {
    return {
      valid: false,
      error: 'IBAN kontrol hanesi (Mod-97) hatalı.',
      hint: 'Banka hesap numarasındaki rakamları kontrol edin.',
    };
  }
  return { valid: true };
}

/** Kişisel/finansal veri maskeleme (TCKN & IBAN) */
export function maskTaxId(raw: string): string {
  const d = (raw || '').replace(/\s+/g, '');
  if (d.length === 11) return `${d.slice(0, 2)}*******${d.slice(-2)}`;
  if (d.length === 10) return `${d.slice(0, 2)}******${d.slice(-2)}`;
  return d ? '***' : '';
}

export function maskIban(raw: string): string {
  const c = (raw || '').replace(/\s+/g, '').toUpperCase();
  if (c.length < 8) return c ? 'TR****' : '';
  return `${c.slice(0, 4)} **** **** **** **** ${c.slice(-4)}`;
}

const SENSITIVE_REVEAL_ROLES = new Set<UnifiedRole>(['sistem_yoneticisi', 'patron', 'muhasebe']);

export function canRevealSensitiveCardField(role: UnifiedRole): boolean {
  return SENSITIVE_REVEAL_ROLES.has(role);
}

export interface PartyInput {
  party_code: string;
  party_type: PartyType;
  name: string;
  tax_no?: string;
  tax_office?: string;
  buyer_tax_category?: BuyerTaxCategory;
  iban?: string;
  email?: string;
  payment_term_days?: number;
}

export function validatePartyInput(input: PartyInput): Record<string, FieldValidation> {
  const out: Record<string, FieldValidation> = {};
  if (!input.party_code?.trim()) {
    out.party_code = { valid: false, error: 'Cari kodu zorunludur.', hint: 'Örn: CARI-001' };
  }
  if (!input.name?.trim() || input.name.trim().length < 2) {
    out.name = { valid: false, error: 'Firma/Cari unvanı en az 2 karakter olmalıdır.', hint: 'Resmî unvanı yazın.' };
  }
  const taxCheck = validateTurkishTaxId(input.tax_no || '');
  if (!taxCheck.valid) out.tax_no = taxCheck;

  const ibanCheck = validateTurkishIban(input.iban || '');
  if (!ibanCheck.valid) out.iban = ibanCheck;

  if (input.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    out.email = { valid: false, error: 'Geçersiz e-posta adresi.', hint: 'Örn: muhasebe@firma.com' };
  }
  if (input.payment_term_days !== undefined && (input.payment_term_days < 0 || input.payment_term_days > 365)) {
    out.payment_term_days = { valid: false, error: 'Vade günü 0 ile 365 arasında olmalıdır.', hint: 'Varsayılan 30 gün.' };
  }
  return out;
}

/** Mükerrer cari tespiti (VKN/TCKN eşleşmesi veya normalize unvan benzerliği) */
export function findDuplicateParties(
  candidate: { name?: string; tax_no?: string },
  existing: Array<{ id: string; party_code: string; name: string; tax_no?: string }>
): Array<{ id: string; party_code: string; name: string; matchReason: 'vkn_eslesme' | 'unvan_benzer' }> {
  const cTax = (candidate.tax_no || '').replace(/\s+/g, '');
  const cName = (candidate.name || '').trim().toLocaleLowerCase('tr-TR');
  const hits: Array<{ id: string; party_code: string; name: string; matchReason: 'vkn_eslesme' | 'unvan_benzer' }> = [];

  for (const row of existing) {
    const rTax = (row.tax_no || '').replace(/\s+/g, '');
    if (cTax && rTax && cTax === rTax) {
      hits.push({ id: row.id, party_code: row.party_code, name: row.name, matchReason: 'vkn_eslesme' });
      continue;
    }
    const rName = (row.name || '').trim().toLocaleLowerCase('tr-TR');
    if (cName.length >= 4 && rName.length >= 4 && (rName.includes(cName) || cName.includes(rName))) {
      hits.push({ id: row.id, party_code: row.party_code, name: row.name, matchReason: 'unvan_benzer' });
    }
  }
  return hits;
}

/** Kullanıcı ayarlı remind_before_days ile belge/teminat/sigorta vade uyarısı */
export function evaluateDocumentReminder(
  expiryDateIso: string | null | undefined,
  remindBeforeDays: number,
  todayIso?: string
): { status: 'gecerli' | 'yaklasiyor' | 'suresi_doldu' | 'tarihsiz'; daysLeft: number | null; shouldNotify: boolean } {
  if (!expiryDateIso) return { status: 'tarihsiz', daysLeft: null, shouldNotify: false };
  const today = todayIso ? new Date(todayIso) : new Date();
  const exp = new Date(expiryDateIso);
  if (Number.isNaN(exp.getTime())) return { status: 'tarihsiz', daysLeft: null, shouldNotify: false };

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil((exp.setHours(0, 0, 0, 0) - today.setHours(0, 0, 0, 0)) / msPerDay);
  const leadDays = Math.max(0, Number(remindBeforeDays || 0));

  if (daysLeft < 0) return { status: 'suresi_doldu', daysLeft, shouldNotify: true };
  if (daysLeft <= leadDays) return { status: 'yaklasiyor', daysLeft, shouldNotify: true };
  return { status: 'gecerli', daysLeft, shouldNotify: false };
}

export interface SpaceRowInput {
  code: string;
  name: string;
  space_type: string;
  area_m2: number;
}

export function parseSpacesFromClipboard(tsvText: string): {
  rows: SpaceRowInput[];
  errors: string[];
} {
  const lines = (tsvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: SpaceRowInput[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    const parts = line.split(/\t|;/).map((p) => p.trim());
    if (parts.length < 2) {
      errors.push(`Satır ${idx + 1}: En az "Kod" ve "Mahal Adı" sütunları gerekli.`);
      return;
    }
    const code = parts[0];
    const name = parts[1];
    const space_type = parts[2] || 'mahal';
    const rawArea = (parts[3] || '0').replace(',', '.');
    const area_m2 = Number(rawArea);
    if (!Number.isFinite(area_m2) || area_m2 < 0) {
      errors.push(`Satır ${idx + 1} (${code}): Geçersiz alan değeri "${parts[3]}".`);
      return;
    }
    rows.push({ code, name, space_type, area_m2: Math.round(area_m2 * 100) / 100 });
  });

  return { rows, errors };
}

export function sumSpaceAreas(rows: Array<{ area_m2: number }>): number {
  const total = rows.reduce((acc, r) => acc + (Number.isFinite(Number(r.area_m2)) ? Number(r.area_m2) : 0), 0);
  return Math.round(total * 100) / 100;
}
