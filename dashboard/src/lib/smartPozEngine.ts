// RAUMOPS ERP — Akıllı Poz Motoru (Normalizasyon, Poz Dedektifi, Diff, Adaptörler)

import type {
  DetectiveMatchResult,
  ImportChangeType,
  NormalizedImportRow,
  SmartPosition,
} from './smartPozTypes.ts';

/** Türkçe karakterleri arama için normalize eder */
export function normalizeTextTR(input: unknown): string {
  return String(input ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s./-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Birimleri kanonik hale getirir (örn. "m3" -> "m³", "ad" -> "adet") */
export function normalizeUnit(raw: unknown): string {
  const pre = String(raw ?? '')
    .trim()
    .replace(/³/g, '3')
    .replace(/²/g, '2');
  const u = normalizeTextTR(pre);
  if (!u) return 'adet';
  if (['m3', 'm^3', 'metrekup', 'm³'].includes(u)) return 'm³';
  if (['m2', 'm^2', 'metrekare', 'm²'].includes(u)) return 'm²';
  if (['m', 'mt', 'metre', 'mtul', 'm.'].includes(u)) return 'm';
  if (['kg', 'kilogram'].includes(u)) return 'kg';
  if (['ton', 't', 'tn'].includes(u)) return 'ton';
  if (['ad', 'adet', 'adt', 'pcs'].includes(u)) return 'adet';
  if (['saat', 'sa', 'h'].includes(u)) return 'saat';
  if (['gun', 'gün', 'd'].includes(u)) return 'gün';
  if (['lt', 'l', 'litre'].includes(u)) return 'lt';
  if (['takim', 'tk', 'set'].includes(u)) return 'takım';
  if (['goturu', 'gt', 'lumpsum'].includes(u)) return 'götürü';
  return String(raw ?? '').trim();
}

/** Poz kodunu temizler */
export function normalizePozNo(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, '').toUpperCase();
}

/** Türkçe/İngilizce sayı biçimlerini güvenli parse eder */
export function parsePriceTR(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? '').trim().replace(/[₺€$\sTLtl]/g, '');
  if (!s) return 0;
  // Hem nokta hem virgül varsa son ayırıcı ondalıktır
  if (s.includes('.') && s.includes(',')) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      return Number(s.replace(/\./g, '').replace(',', '.')) || 0;
    }
    return Number(s.replace(/,/g, '')) || 0;
  }
  if (s.includes(',')) {
    return Number(s.replace(',', '.')) || 0;
  }
  return Number(s) || 0;
}

/** Basit deterministik hash (Web Crypto olmayan ortamlarda da çalışır) */
export function computeContentHash(content: string): string {
  let h1 = 0xdeadbeef ^ content.length;
  let h2 = 0x41c6ce57 ^ content.length;
  for (let i = 0; i < content.length; i++) {
    const ch = content.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

const QUALITY_CLASS_REGEX = /\b(c\d{2}(?:\/\d{2})?|b\d{3}c?|s\d{3}|dn\d{2,4}|pn\d{1,2}|ip\d{2}|ts\s?\d+|en\s?\d+)\b/gi;
const MATERIAL_TOKENS = ['beton', 'demir', 'celik', 'tugla', 'gazbeton', 'alci', 'siva', 'boya', 'seramik', 'mermer', 'kablo', 'boru', 'yalitim', 'membran', 'asfalt', 'kilit', 'parke', 'kazi', 'dolgu', 'kalip'];

/** Poz Dedektifi: Çok kriterli semantik ve teknik benzerlik motoru */
export function runPozDetective(
  query: string,
  candidates: SmartPosition[],
  options?: { expectedUnit?: string; maxResults?: number }
): DetectiveMatchResult[] {
  const normQ = normalizeTextTR(query);
  if (!normQ) return [];

  const qTokens = Array.from(new Set(normQ.split(' ').filter((t) => t.length >= 2)));
  const qClasses = (normQ.match(QUALITY_CLASS_REGEX) || []).map((c) => c.replace(/\s+/g, ''));
  const qMaterials = MATERIAL_TOKENS.filter((m) => normQ.includes(m));
  const qHasLabor = /iscilik|montaj|uygulama|dokum|dokulmesi|yapilmasi/.test(normQ);
  const qHasTransport = /nakliye|tasima|pompa|sevk/.test(normQ);
  const expectedUnit = options?.expectedUnit ? normalizeUnit(options.expectedUnit) : '';

  const results: DetectiveMatchResult[] = candidates.map((pos) => {
    const pName = normalizeTextTR(pos.name);
    const pSpec = normalizeTextTR(`${pos.technical_spec} ${pos.materials_info} ${pos.labor_info} ${pos.transport_info}`);
    const pFull = `${pName} ${pSpec} ${normalizeTextTR(pos.poz_no)}`;
    const pUnit = normalizeUnit(pos.unit);
    const pClasses = (pFull.match(QUALITY_CLASS_REGEX) || []).map((c) => c.replace(/\s+/g, ''));
    const pHasLabor = /iscilik|montaj|uygulama|dokum|dokulmesi|yapilmasi/.test(pFull);
    const pHasTransport = /nakliye|tasima|pompa|sevk/.test(pFull);

    // 1. Açıklama benzerliği (0-40)
    let matchedTokens = 0;
    for (const t of qTokens) {
      if (pName.includes(t)) matchedTokens += 1;
      else if (pFull.includes(t)) matchedTokens += 0.6;
    }
    const descriptionScore = qTokens.length > 0 ? Math.min(40, Math.round((matchedTokens / qTokens.length) * 40)) : 0;

    // 2. Birim uyumu (0-15)
    let unitScore = 10;
    const scopeMismatches: string[] = [];
    if (expectedUnit) {
      if (pUnit === expectedUnit) {
        unitScore = 15;
      } else {
        unitScore = 0;
        scopeMismatches.push(`Birim uyuşmazlığı: aranan "${expectedUnit}", poz "${pUnit}"`);
      }
    }

    // 3. Teknik tarif uyumu (0-15)
    const specMatches = qTokens.filter((t) => pSpec.includes(t)).length;
    const specScore = qTokens.length > 0 ? Math.min(15, Math.round((specMatches / qTokens.length) * 15)) : 0;

    // 4. Malzeme uyumu (0-10)
    let materialScore = 10;
    if (qMaterials.length > 0) {
      const matHit = qMaterials.filter((m) => pFull.includes(m)).length;
      materialScore = Math.round((matHit / qMaterials.length) * 10);
      if (matHit === 0) {
        scopeMismatches.push(`Malzeme uyuşmazlığı: "${qMaterials.join(', ')}" poz tanımında bulunamadı`);
      }
    }

    // 5. Kalite sınıfı uyumu (0-10)
    let qualityClassScore = 10;
    if (qClasses.length > 0) {
      const classHit = qClasses.filter((c) => pClasses.some((pc) => pc.startsWith(c) || c.startsWith(pc))).length;
      if (classHit === qClasses.length) {
        qualityClassScore = 10;
      } else if (classHit > 0) {
        qualityClassScore = 5;
        scopeMismatches.push(`Kalite sınıfı kısmi uyum: aranan "${qClasses.join(', ')}"`);
      } else {
        qualityClassScore = 0;
        scopeMismatches.push(`Kalite sınıfı farklı: aranan "${qClasses.join(', ')}", poz "${pClasses.join(', ') || 'belirtilmemiş'}"`);
      }
    }

    // 6. İşçilik / Nakliye kapsam uyumu (0-10)
    let scopeScore = 10;
    if (qHasLabor && !pHasLabor) {
      scopeScore -= 5;
      scopeMismatches.push('İşçilik/döküm kapsamı poz tarifinde açıkça yer almıyor');
    }
    if (qHasTransport && !pHasTransport) {
      scopeScore -= 5;
      scopeMismatches.push('Nakliye/pompa kapsamı poz tarifinde açıkça yer almıyor');
    }

    const totalScore = Math.max(
      0,
      Math.min(100, descriptionScore + unitScore + specScore + materialScore + qualityClassScore + scopeScore)
    );

    return {
      position: pos,
      totalScore,
      breakdown: {
        descriptionScore,
        unitScore,
        specScore,
        materialScore,
        qualityClassScore,
        scopeScore,
      },
      scopeMismatches,
      requiresManualReview: true, // AI/semantik öneri asla otomatik kesin eşleşme değildir
    };
  });

  return results
    .filter((r) => r.totalScore >= 20)
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, options?.maxResults ?? 25);
}

export interface DiffClassifiedRow {
  poz_no: string;
  old_name: string;
  new_name: string;
  old_unit: string;
  new_unit: string;
  old_price: number | null;
  new_price: number;
  price_diff: number | null;
  work_group: string;
  technical_spec: string;
  change_type: ImportChangeType;
  confidence_score: number;
  existing_position_id: string | null;
}

/** Gelen satırları mevcut kütüphane pozlarıyla karşılaştırıp sınıflandırır */
export function classifyImportDiff(
  incoming: NormalizedImportRow[],
  existingPositions: SmartPosition[],
  sourceId?: string | null
): {
  rows: DiffClassifiedRow[];
  counts: Record<ImportChangeType, number>;
  errors: Array<{ row_number: number; poz_no: string; error_code: string; error_message: string }>;
} {
  const existingByCode = new Map<string, SmartPosition>();
  for (const p of existingPositions) {
    const key = normalizePozNo(p.poz_no);
    // Aynı kaynak önceliklidir
    if (!existingByCode.has(key) || (sourceId && p.source_id === sourceId)) {
      existingByCode.set(key, p);
    }
  }

  const seenCodes = new Set<string>();
  const rows: DiffClassifiedRow[] = [];
  const errors: Array<{ row_number: number; poz_no: string; error_code: string; error_message: string }> = [];
  const counts: Record<ImportChangeType, number> = {
    yeni: 0,
    fiyat_degisti: 0,
    aciklama_degisti: 0,
    birim_degisti: 0,
    analiz_degisti: 0,
    silindi: 0,
    degismedi: 0,
    mukerrer: 0,
  };

  incoming.forEach((inc, idx) => {
    const code = normalizePozNo(inc.poz_no);
    const name = String(inc.name ?? '').trim();
    const unit = normalizeUnit(inc.unit);
    const price = Number.isFinite(inc.unit_price) ? Number(inc.unit_price) : 0;

    if (!code || !name) {
      errors.push({
        row_number: idx + 1,
        poz_no: code,
        error_code: 'MISSING_REQUIRED',
        error_message: 'Poz kodu ve açıklaması zorunludur.',
      });
      return;
    }

    if (seenCodes.has(code)) {
      counts.mukerrer += 1;
      rows.push({
        poz_no: code,
        old_name: '',
        new_name: name,
        old_unit: '',
        new_unit: unit,
        old_price: null,
        new_price: price,
        price_diff: null,
        work_group: inc.work_group || 'İnşaat',
        technical_spec: inc.technical_spec || '',
        change_type: 'mukerrer',
        confidence_score: inc.confidence_score ?? 100,
        existing_position_id: existingByCode.get(code)?.id ?? null,
      });
      return;
    }
    seenCodes.add(code);

    const existing = existingByCode.get(code);
    if (!existing) {
      counts.yeni += 1;
      rows.push({
        poz_no: code,
        old_name: '',
        new_name: name,
        old_unit: '',
        new_unit: unit,
        old_price: null,
        new_price: price,
        price_diff: null,
        work_group: inc.work_group || 'İnşaat',
        technical_spec: inc.technical_spec || '',
        change_type: 'yeni',
        confidence_score: inc.confidence_score ?? 100,
        existing_position_id: null,
      });
      return;
    }

    const oldPrice = Number(existing.unit_price || 0);
    const oldUnit = normalizeUnit(existing.unit);
    const oldName = String(existing.name || '').trim();
    const diff = Number((price - oldPrice).toFixed(4));

    let changeType: ImportChangeType = 'degismedi';
    if (oldUnit !== unit) {
      changeType = 'birim_degisti';
    } else if (Math.abs(diff) > 0.001) {
      changeType = 'fiyat_degisti';
    } else if (normalizeTextTR(oldName) !== normalizeTextTR(name)) {
      changeType = 'aciklama_degisti';
    }

    counts[changeType] += 1;
    rows.push({
      poz_no: code,
      old_name: oldName,
      new_name: name,
      old_unit: oldUnit,
      new_unit: unit,
      old_price: oldPrice,
      new_price: price,
      price_diff: diff,
      work_group: inc.work_group || existing.main_group || 'İnşaat',
      technical_spec: inc.technical_spec || existing.technical_spec || '',
      change_type: changeType,
      confidence_score: inc.confidence_score ?? 100,
      existing_position_id: existing.id,
    });
  });

  // Aynı kaynağa ait olup yeni yayında olmayan pozları 'silindi' olarak işaretle
  if (sourceId) {
    for (const p of existingPositions) {
      if (p.source_id === sourceId && !p.is_archived && !seenCodes.has(normalizePozNo(p.poz_no))) {
        counts.silindi += 1;
        rows.push({
          poz_no: normalizePozNo(p.poz_no),
          old_name: p.name,
          new_name: '',
          old_unit: normalizeUnit(p.unit),
          new_unit: '',
          old_price: Number(p.unit_price || 0),
          new_price: 0,
          price_diff: null,
          work_group: p.main_group,
          technical_spec: p.technical_spec,
          change_type: 'silindi',
          confidence_score: 100,
          existing_position_id: p.id,
        });
      }
    }
  }

  return { rows, counts, errors };
}

/** XML metninden poz satırlarını çıkarır (<poz><kod/><tanim/><birim/><fiyat/></poz> vb.) */
export function parseXmlPositions(xmlText: string): NormalizedImportRow[] {
  const rows: NormalizedImportRow[] = [];
  const itemMatches = xmlText.match(/<(?:poz|item|row|record)\b[^>]*>[\s\S]*?<\/(?:poz|item|row|record)>/gi) || [];
  const extract = (block: string, tags: string[]) => {
    for (const tag of tags) {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      if (m) return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
    }
    return '';
  };

  for (const block of itemMatches) {
    const poz_no = extract(block, ['poz_no', 'kod', 'pozKodu', 'code']);
    const name = extract(block, ['tanim', 'aciklama', 'ad', 'name', 'description']);
    const unit = extract(block, ['birim', 'unit']);
    const priceRaw = extract(block, ['fiyat', 'birim_fiyat', 'unit_price', 'price']);
    if (poz_no && name) {
      rows.push({
        poz_no,
        name,
        unit: normalizeUnit(unit),
        unit_price: parsePriceTR(priceRaw),
        work_group: extract(block, ['grup', 'is_grubu', 'group']) || 'İnşaat',
        technical_spec: extract(block, ['tarif', 'teknik_tarif', 'spec']) || '',
        confidence_score: 100,
      });
    }
  }
  return rows;
}

/** Düz metin / PDF satırlarından poz ve fiyat çıkarır (düşük güvenilirlik skorlarını işaretler) */
export function parseTextPositions(text: string): NormalizedImportRow[] {
  const rows: NormalizedImportRow[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lineRe = /^([A-Z0-9ÇĞİÖŞÜ]{1,6}(?:[.\-/][A-Z0-9]{1,6}){1,4})\s+(.+?)\s+(m³|m²|m3|m2|m|mt|kg|ton|adet|ad|saat|lt|takım|götürü)\s+([\d.,]+)$/i;

  for (const line of lines) {
    const m = line.match(lineRe);
    if (m) {
      const price = parsePriceTR(m[4]);
      const lowConf = m[2].length < 8 || price <= 0;
      rows.push({
        poz_no: m[1],
        name: m[2].trim(),
        unit: normalizeUnit(m[3]),
        unit_price: price,
        confidence_score: lowConf ? 62 : 88,
      });
    }
  }
  return rows;
}

/** Kaynak kurum adaptör bilgileri */
export const OFFICIAL_SOURCE_ADAPTERS: Record<
  string,
  { method: string; licenseRequired: boolean; notes: string }
> = {
  CSB_YFK: {
    method: 'Yayın kontrolü (web_check) + Resmî Excel/PDF dosya aktarımı',
    licenseRequired: false,
    notes: 'Resmî yayımlanan yıllık kitaplar üzerinden hash kontrollü takip.',
  },
  CSB_YFK_AYLIK: {
    method: 'Yayın kontrolü (web_check) + Aylık Excel/PDF dosya aktarımı',
    licenseRequired: false,
    notes: 'Aylık güncel rayiç listeleri.',
  },
  KGM: {
    method: 'Yayın kontrolü (web_check) + KGM Excel/PDF aktarımı',
    licenseRequired: false,
    notes: 'KGM Teknik Araştırma Dairesi yayınları.',
  },
  DSI: {
    method: 'Yayın kontrolü (web_check) + DSİ Excel/PDF aktarımı',
    licenseRequired: false,
    notes: 'DSİ birim fiyat cetvelleri.',
  },
  TEDAS: {
    method: 'Lisanslı dosya aktarımı (Excel/CSV/XML)',
    licenseRequired: true,
    notes: 'Abonelik ve kullanım şartları kapsamında yalnızca yetkili dosya aktarımı desteklenir.',
  },
};
