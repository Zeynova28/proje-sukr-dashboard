// RAUMOPS ERP — Excel / CSV Poz İçe Aktarma Hattı (Backend Çekirdek)
// Durum makinesi: indirildi -> hash_hesaplandi -> ayristirildi -> normalize_edildi
// -> dogrulandi -> karsilastirildi -> onizleme_hazir -> onay_bekliyor -> onaylandi -> yayimlandi

import { createHash } from 'node:crypto';
import * as XLSX from 'xlsx';
import {
  normalizeCurrency,
  normalizeDescription,
  NormalizeError,
  normalizeNumber,
  normalizePozCode,
  normalizeUnitStrict,
} from './normalize';

export type ImportPipelineState =
  | 'indirildi'
  | 'hash_hesaplandi'
  | 'ayristirildi'
  | 'normalize_edildi'
  | 'dogrulandi'
  | 'karsilastirildi'
  | 'onizleme_hazir'
  | 'onay_bekliyor'
  | 'onaylandi'
  | 'yayimlandi'
  | 'hatali'
  | 'iptal'
  | 'geri_alindi';

export type TargetField =
  | 'poz_no'
  | 'name'
  | 'unit'
  | 'unit_price'
  | 'currency'
  | 'work_group'
  | 'sub_group'
  | 'technical_spec';

export interface ColumnMappingSuggestion {
  mapping: Partial<Record<TargetField, string>>;
  confidence: Partial<Record<TargetField, number>>; // 0..100
  unmatchedHeaders: string[];
}

export interface ParsedSpreadsheet {
  fileFormat: 'xlsx' | 'csv';
  sheetNames: string[];
  selectedSheet: string;
  encoding?: 'utf-8' | 'windows-1254';
  delimiter?: ',' | ';' | '\t';
  headers: string[];
  rows: Array<Record<string, unknown>>;
}

export interface NormalizedPozRow {
  rowNumber: number;
  poz_no: string;
  normalize_kod: string;
  name: string;
  unit: string;
  unit_price: number;
  currency: string;
  work_group: string;
  sub_group: string;
  technical_spec: string;
  rawRow: Record<string, unknown>;
}

export interface ImportValidationError {
  row_number: number;
  poz_no: string;
  field: string;
  error_code: string;
  error_message: string;
  raw_value: unknown;
  severity: 'error' | 'warning';
}

export type PipelineChangeType =
  | 'yeni'
  | 'fiyat_degisti'
  | 'aciklama_degisti'
  | 'birim_degisti'
  | 'kod_degisti_olasi'
  | 'silindi'
  | 'degismedi'
  | 'mukerrer';

export interface ExistingPozSnapshot {
  id: string;
  poz_no: string;
  normalize_kod?: string | null;
  name: string;
  unit: string;
  unit_price: number;
  work_group?: string;
  technical_spec?: string;
  source_id?: string | null;
  is_archived?: boolean;
}

export interface StagingDiffRow {
  row_number: number;
  poz_no: string;
  normalize_kod: string;
  old_name: string;
  new_name: string;
  old_unit: string;
  new_unit: string;
  old_price: number | null;
  new_price: number | null;
  price_diff: number | null;
  price_diff_pct: number | null;
  work_group: string;
  technical_spec: string;
  change_type: PipelineChangeType;
  existing_position_id: string | null;
  requires_manual_decision: boolean;
  raw_payload: Record<string, unknown>;
}

export interface PreviewSummary {
  state: ImportPipelineState;
  total_rows: number;
  valid_rows: number;
  error_count: number;
  error_ratio: number;
  error_threshold: number;
  can_publish: boolean;
  block_reason: string | null;
  counts: Record<PipelineChangeType, number>;
  errors: ImportValidationError[];
  diff_rows: StagingDiffRow[];
}

/** Gerçek SHA-256 hex digest */
export function computeSha256Hex(buffer: Uint8Array | Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/** CSV kodlama algılama (UTF-8 vs Windows-1254 Türkçe) */
export function decodeCsvBuffer(buffer: Uint8Array): { text: string; encoding: 'utf-8' | 'windows-1254' } {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return { text: utf8.replace(/^\uFEFF/, ''), encoding: 'utf-8' };
  } catch {
    const win1254 = new TextDecoder('windows-1254').decode(buffer);
    return { text: win1254, encoding: 'windows-1254' };
  }
}

/** CSV ayırıcı algılama (';', ',' veya '\t') */
export function detectCsvDelimiter(text: string): ';' | ',' | '\t' {
  const firstLine = (text.split(/\r?\n/).find((l) => l.trim().length > 0) || '');
  const semi = (firstLine.match(/;/g) || []).length;
  const comma = (firstLine.match(/,/g) || []).length;
  const tab = (firstLine.match(/\t/g) || []).length;
  if (tab > semi && tab > comma) return '\t';
  if (semi >= comma) return ';';
  return ',';
}

/** .xlsx veya .csv dosyasını ayrıştırır (çok sayfalı Excel'de sayfa seçimi destekli) */
export function parseSpreadsheetBuffer(
  buffer: Uint8Array | Buffer,
  fileName: string,
  options?: { sheetName?: string; sheetIndex?: number }
): ParsedSpreadsheet {
  const ext = fileName.toLowerCase().endsWith('.csv') ? 'csv' : 'xlsx';

  if (ext === 'csv') {
    const { text, encoding } = decodeCsvBuffer(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer));
    const delimiter = detectCsvDelimiter(text);
    const wb = XLSX.read(text, { type: 'string', FS: delimiter, raw: true });
    const sheetName = wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { fileFormat: 'csv', sheetNames: wb.SheetNames, selectedSheet: sheetName, encoding, delimiter, headers, rows };
  }

  const wb = XLSX.read(buffer, { type: 'buffer', raw: true });
  const sheetNames = wb.SheetNames;
  const selectedSheet =
    (options?.sheetName && sheetNames.includes(options.sheetName) ? options.sheetName : undefined) ??
    (typeof options?.sheetIndex === 'number' && sheetNames[options.sheetIndex] ? sheetNames[options.sheetIndex] : undefined) ??
    sheetNames[0];

  const ws = wb.Sheets[selectedSheet];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { fileFormat: 'xlsx', sheetNames, selectedSheet, headers, rows };
}

const HEADER_SYNONYMS: Record<TargetField, string[]> = {
  poz_no: ['poz no', 'poz kodu', 'pozkodu', 'poz_no', 'kod', 'code', 'kalem no'],
  name: ['poz açıklaması', 'aciklama', 'açıklama', 'tanım', 'tanim', 'poz adı', 'poz adi', 'ad', 'name', 'description', 'imalat'],
  unit: ['birim', 'brm', 'unit', 'ölçü birimi', 'olcu birimi'],
  unit_price: ['birim fiyat', 'b.f.', 'bf', 'b.f', 'fiyat', 'birim_fiyat', 'unit price', 'unit_price', 'price'],
  currency: ['para birimi', 'döviz', 'doviz', 'currency', 'pb'],
  work_group: ['iş grubu', 'is grubu', 'grup', 'ana grup', 'work_group', 'group', 'kategori'],
  sub_group: ['alt grup', 'alt iş grubu', 'alt is grubu', 'sub_group'],
  technical_spec: ['teknik tarif', 'tarif', 'şartname', 'sartname', 'technical_spec', 'spec', 'açıklama detay'],
};

function normHeader(h: string): string {
  return h
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Başlık eşanlamlı sözlüğüyle sütun eşleme önerir.
 * Kullanıcı şablonu veya manuel eşleme verildiyse önceliklidir.
 */
export const REQUIRED_TARGET_FIELDS: TargetField[] = ['poz_no', 'name', 'unit', 'unit_price'];

export const ALL_TARGET_FIELDS: TargetField[] = [
  'poz_no',
  'name',
  'unit',
  'unit_price',
  'currency',
  'work_group',
  'sub_group',
  'technical_spec',
];

export interface MappingValidationResult {
  valid: boolean;
  errors: string[];
  missingRequired: TargetField[];
  duplicateTargets: TargetField[];
  invalidHeaders: string[];
  invalidTargets: string[];
}

export function validateColumnMapping(
  mapping: Record<string, string | undefined>,
  fileHeaders: string[],
  options?: { requireAllMandatory?: boolean }
): MappingValidationResult {
  const requireAll = options?.requireAllMandatory ?? true;
  const headerSet = new Set(fileHeaders);
  const validTargets = new Set<string>(ALL_TARGET_FIELDS);
  const usedTargets = new Set<string>();
  const duplicateTargets: TargetField[] = [];
  const invalidHeaders: string[] = [];
  const invalidTargets: string[] = [];
  const errors: string[] = [];

  for (const [target, header] of Object.entries(mapping)) {
    if (!header) continue;
    if (!validTargets.has(target)) {
      invalidTargets.push(target);
      errors.push(`Geçersiz hedef alan: "${target}"`);
      continue;
    }
    if (!headerSet.has(header)) {
      invalidHeaders.push(header);
      errors.push(`Dosyada bulunmayan başlık: "${header}"`);
      continue;
    }
    if (usedTargets.has(target)) {
      duplicateTargets.push(target as TargetField);
      errors.push(`Birden fazla sütun "${target}" alanına eşlenmiş.`);
    }
    usedTargets.add(target);
  }

  const missingRequired: TargetField[] = [];
  if (requireAll) {
    for (const req of REQUIRED_TARGET_FIELDS) {
      if (!mapping[req] || !headerSet.has(mapping[req]!)) {
        missingRequired.push(req);
      }
    }
    if (missingRequired.length > 0) {
      errors.push(`Eksik zorunlu alanlar: ${missingRequired.join(', ')}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    missingRequired,
    duplicateTargets,
    invalidHeaders,
    invalidTargets,
  };
}

export function invertHeaderMapping(
  byHeader: Record<string, TargetField | 'ignore'>
): {
  mapping: Partial<Record<TargetField, string>>;
  duplicateTargets: TargetField[];
  missingRequired: TargetField[];
} {
  const mapping: Partial<Record<TargetField, string>> = {};
  const duplicateSet = new Set<TargetField>();

  for (const [header, target] of Object.entries(byHeader)) {
    if (target === 'ignore') continue;
    if (mapping[target]) {
      duplicateSet.add(target);
    } else {
      mapping[target] = header;
    }
  }

  const missingRequired = REQUIRED_TARGET_FIELDS.filter((req) => !mapping[req]);
  return { mapping, duplicateTargets: Array.from(duplicateSet), missingRequired };
}

export function matchSavedTemplate(
  fileHeaders: string[],
  templates: Array<{ template_name: string; mapping_json: Record<string, string> }>
): { template_name: string; mapping_json: Partial<Record<TargetField, string>> } | null {
  const headerSet = new Set(fileHeaders);
  let best: { template_name: string; mapping_json: Partial<Record<TargetField, string>> } | null = null;
  let bestHits = 0;

  for (const tpl of templates) {
    const entries = Object.entries(tpl.mapping_json || {}).filter(([, h]) => h && headerSet.has(h));
    if (entries.length >= 3 && entries.length > bestHits) {
      bestHits = entries.length;
      best = {
        template_name: tpl.template_name,
        mapping_json: Object.fromEntries(entries) as Partial<Record<TargetField, string>>,
      };
    }
  }
  return best;
}

export function suggestColumnMapping(
  headers: string[],
  overrideMapping?: Partial<Record<TargetField, string>>
): ColumnMappingSuggestion {
  const mapping: Partial<Record<TargetField, string>> = {};
  const confidence: Partial<Record<TargetField, number>> = {};
  const usedHeaders = new Set<string>();

  // 1) Kayıtlı şablon / manuel eşleme önceliği
  if (overrideMapping) {
    for (const [field, header] of Object.entries(overrideMapping) as Array<[TargetField, string | undefined]>) {
      if (header && headers.includes(header)) {
        mapping[field] = header;
        confidence[field] = 100;
        usedHeaders.add(header);
      }
    }
  }

  // 2) Otomatik eşanlamlı sözlük
  for (const field of Object.keys(HEADER_SYNONYMS) as TargetField[]) {
    if (mapping[field]) continue;
    const syns = HEADER_SYNONYMS[field].map(normHeader);
    let bestHeader: string | undefined;
    let bestScore = 0;

    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const nh = normHeader(h);
      if (syns.includes(nh)) {
        bestHeader = h;
        bestScore = 100;
        break;
      }
      if (syns.some((s) => nh.includes(s) || s.includes(nh))) {
        if (78 > bestScore) {
          bestHeader = h;
          bestScore = 78;
        }
      }
    }

    if (bestHeader) {
      mapping[field] = bestHeader;
      confidence[field] = bestScore;
      usedHeaders.add(bestHeader);
    }
  }

  return {
    mapping,
    confidence,
    unmatchedHeaders: headers.filter((h) => !usedHeaders.has(h)),
  };
}

/** normalize.ts ile katı doğrulama ve normalizasyon */
export function validateAndNormalizeRows(
  rawRows: Array<Record<string, unknown>>,
  mapping: Partial<Record<TargetField, string>>
): {
  validRows: NormalizedPozRow[];
  errors: ImportValidationError[];
  duplicateRows: Array<{ rowNumber: number; poz_no: string; normalize_kod: string; rawRow: Record<string, unknown> }>;
} {
  const validRows: NormalizedPozRow[] = [];
  const errors: ImportValidationError[] = [];
  const duplicateRows: Array<{ rowNumber: number; poz_no: string; normalize_kod: string; rawRow: Record<string, unknown> }> = [];
  const seenCodes = new Set<string>();

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // Excel'de başlık 1. satır
    const get = (field: TargetField) => {
      const col = mapping[field];
      return col ? rawRow[col] : '';
    };

    const rowErrors: ImportValidationError[] = [];
    let pozOriginal = '';
    let pozNorm = '';
    let name = '';
    let unit = '';
    let unitPrice = 0;
    let currency = 'TRY';

    try {
      const p = normalizePozCode(get('poz_no'));
      pozOriginal = p.original;
      pozNorm = p.normalized;
    } catch (e) {
      const ne = e instanceof NormalizeError ? e : null;
      rowErrors.push({
        row_number: rowNumber,
        poz_no: String(get('poz_no') ?? ''),
        field: 'poz_no',
        error_code: ne?.code ?? 'INVALID_POZ_CODE',
        error_message: (e as Error).message,
        raw_value: get('poz_no'),
        severity: 'error',
      });
    }

    try {
      name = normalizeDescription(get('name'));
    } catch (e) {
      const ne = e instanceof NormalizeError ? e : null;
      rowErrors.push({
        row_number: rowNumber,
        poz_no: pozOriginal,
        field: 'name',
        error_code: ne?.code ?? 'EMPTY_DESCRIPTION',
        error_message: (e as Error).message,
        raw_value: get('name'),
        severity: 'error',
      });
    }

    try {
      unit = normalizeUnitStrict(get('unit'));
    } catch (e) {
      const ne = e instanceof NormalizeError ? e : null;
      rowErrors.push({
        row_number: rowNumber,
        poz_no: pozOriginal,
        field: 'unit',
        error_code: ne?.code ?? 'UNKNOWN_UNIT',
        error_message: (e as Error).message,
        raw_value: get('unit'),
        severity: 'error',
      });
    }

    try {
      unitPrice = normalizeNumber(get('unit_price'), { field: 'unit_price', allowZero: false, allowNegative: false });
    } catch (e) {
      const ne = e instanceof NormalizeError ? e : null;
      rowErrors.push({
        row_number: rowNumber,
        poz_no: pozOriginal,
        field: 'unit_price',
        error_code: ne?.code ?? 'INVALID_NUMBER',
        error_message: (e as Error).message,
        raw_value: get('unit_price'),
        severity: 'error',
      });
    }

    try {
      currency = normalizeCurrency(get('currency'));
    } catch (e) {
      const ne = e instanceof NormalizeError ? e : null;
      rowErrors.push({
        row_number: rowNumber,
        poz_no: pozOriginal,
        field: 'currency',
        error_code: ne?.code ?? 'INVALID_CURRENCY',
        error_message: (e as Error).message,
        raw_value: get('currency'),
        severity: 'error',
      });
    }

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
      return;
    }

    if (seenCodes.has(pozNorm)) {
      duplicateRows.push({ rowNumber, poz_no: pozOriginal, normalize_kod: pozNorm, rawRow });
      errors.push({
        row_number: rowNumber,
        poz_no: pozOriginal,
        field: 'poz_no',
        error_code: 'DUPLICATE_IN_FILE',
        error_message: `Dosya içinde mükerrer poz kodu: "${pozOriginal}"`,
        raw_value: pozOriginal,
        severity: 'warning',
      });
      return;
    }
    seenCodes.add(pozNorm);

    validRows.push({
      rowNumber,
      poz_no: pozOriginal,
      normalize_kod: pozNorm,
      name,
      unit,
      unit_price: unitPrice,
      currency,
      work_group: String(get('work_group') ?? '').trim() || 'İnşaat',
      sub_group: String(get('sub_group') ?? '').trim(),
      technical_spec: String(get('technical_spec') ?? '').trim(),
      rawRow,
    });
  });

  return { validRows, errors, duplicateRows };
}

function tokenJaccard(a: string, b: string): number {
  const tok = (s: string) =>
    new Set(
      s
        .toLocaleLowerCase('tr-TR')
        .replace(/[^a-z0-9çğıöşü\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2)
    );
  const sA = tok(a);
  const sB = tok(b);
  if (sA.size === 0 || sB.size === 0) return 0;
  let inter = 0;
  for (const t of sA) if (sB.has(t)) inter += 1;
  return inter / (sA.size + sB.size - inter);
}

/**
 * Gelen normalize satırları mevcut pozlarla kıyaslar ve her satırı sınıflandırır:
 * yeni | fiyat_degisti | aciklama_degisti | birim_degisti | kod_degisti_olasi | silindi | degismedi | mukerrer
 */
export function classifyDiff(
  validRows: NormalizedPozRow[],
  duplicateRows: Array<{ rowNumber: number; poz_no: string; normalize_kod: string; rawRow: Record<string, unknown> }>,
  existingPositions: ExistingPozSnapshot[],
  options?: { sourceId?: string | null; markMissingAsDeleted?: boolean }
): { rows: StagingDiffRow[]; counts: Record<PipelineChangeType, number> } {
  const counts: Record<PipelineChangeType, number> = {
    yeni: 0,
    fiyat_degisti: 0,
    aciklama_degisti: 0,
    birim_degisti: 0,
    kod_degisti_olasi: 0,
    silindi: 0,
    degismedi: 0,
    mukerrer: 0,
  };

  const existingByNorm = new Map<string, ExistingPozSnapshot>();
  for (const p of existingPositions) {
    const key = p.normalize_kod || normalizePozCode(p.poz_no).normalized;
    if (!existingByNorm.has(key) || (options?.sourceId && p.source_id === options.sourceId)) {
      existingByNorm.set(key, p);
    }
  }

  const seenExistingIds = new Set<string>();
  const rows: StagingDiffRow[] = [];

  for (const inc of validRows) {
    const existing = existingByNorm.get(inc.normalize_kod);
    if (existing) {
      seenExistingIds.add(existing.id);
      const oldPrice = Number(existing.unit_price || 0);
      const diff = Number((inc.unit_price - oldPrice).toFixed(4));
      const pct = oldPrice > 0 ? Number(((diff / oldPrice) * 100).toFixed(2)) : null;

      let changeType: PipelineChangeType = 'degismedi';
      if (existing.unit !== inc.unit) {
        changeType = 'birim_degisti';
      } else if (Math.abs(diff) > 0.001) {
        changeType = 'fiyat_degisti';
      } else if (existing.name.trim() !== inc.name.trim()) {
        changeType = 'aciklama_degisti';
      }

      counts[changeType] += 1;
      rows.push({
        row_number: inc.rowNumber,
        poz_no: inc.poz_no,
        normalize_kod: inc.normalize_kod,
        old_name: existing.name,
        new_name: inc.name,
        old_unit: existing.unit,
        new_unit: inc.unit,
        old_price: oldPrice,
        new_price: inc.unit_price,
        price_diff: diff,
        price_diff_pct: pct,
        work_group: inc.work_group,
        technical_spec: inc.technical_spec,
        change_type: changeType,
        existing_position_id: existing.id,
        requires_manual_decision: changeType === 'birim_degisti',
        raw_payload: inc.rawRow,
      });
      continue;
    }

    // Kod eşleşmedi: aynı birim ve yüksek açıklama benzerliğiyle "kod_degisti_olasi" kontrolü (ASLA otomatik birleştirmez)
    let likelyMatch: ExistingPozSnapshot | null = null;
    let bestSim = 0;
    for (const candidate of existingPositions) {
      if (candidate.is_archived || seenExistingIds.has(candidate.id)) continue;
      if (candidate.unit !== inc.unit) continue;
      const sim = tokenJaccard(candidate.name, inc.name);
      if (sim >= 0.72 && sim > bestSim) {
        bestSim = sim;
        likelyMatch = candidate;
      }
    }

    if (likelyMatch) {
      counts.kod_degisti_olasi += 1;
      rows.push({
        row_number: inc.rowNumber,
        poz_no: inc.poz_no,
        normalize_kod: inc.normalize_kod,
        old_name: `${likelyMatch.poz_no}: ${likelyMatch.name}`,
        new_name: inc.name,
        old_unit: likelyMatch.unit,
        new_unit: inc.unit,
        old_price: Number(likelyMatch.unit_price || 0),
        new_price: inc.unit_price,
        price_diff: Number((inc.unit_price - Number(likelyMatch.unit_price || 0)).toFixed(4)),
        price_diff_pct: null,
        work_group: inc.work_group,
        technical_spec: inc.technical_spec,
        change_type: 'kod_degisti_olasi',
        existing_position_id: likelyMatch.id,
        requires_manual_decision: true,
        raw_payload: inc.rawRow,
      });
      continue;
    }

    counts.yeni += 1;
    rows.push({
      row_number: inc.rowNumber,
      poz_no: inc.poz_no,
      normalize_kod: inc.normalize_kod,
      old_name: '',
      new_name: inc.name,
      old_unit: '',
      new_unit: inc.unit,
      old_price: null,
      new_price: inc.unit_price,
      price_diff: null,
      price_diff_pct: null,
      work_group: inc.work_group,
      technical_spec: inc.technical_spec,
      change_type: 'yeni',
      existing_position_id: null,
      requires_manual_decision: false,
      raw_payload: inc.rawRow,
    });
  }

  // Dosya içi mükerrerler otomatik birleştirilmez, karar istenir
  for (const dup of duplicateRows) {
    counts.mukerrer += 1;
    rows.push({
      row_number: dup.rowNumber,
      poz_no: dup.poz_no,
      normalize_kod: dup.normalize_kod,
      old_name: '',
      new_name: '',
      old_unit: '',
      new_unit: '',
      old_price: null,
      new_price: null,
      price_diff: null,
      price_diff_pct: null,
      work_group: '',
      technical_spec: '',
      change_type: 'mukerrer',
      existing_position_id: existingByNorm.get(dup.normalize_kod)?.id ?? null,
      requires_manual_decision: true,
      raw_payload: dup.rawRow,
    });
  }

  // Kaynakta olup yeni yayında olmayan pozlar
  if (options?.markMissingAsDeleted && options?.sourceId) {
    for (const p of existingPositions) {
      if (p.source_id === options.sourceId && !p.is_archived && !seenExistingIds.has(p.id)) {
        counts.silindi += 1;
        rows.push({
          row_number: 0,
          poz_no: p.poz_no,
          normalize_kod: p.normalize_kod || normalizePozCode(p.poz_no).normalized,
          old_name: p.name,
          new_name: '',
          old_unit: p.unit,
          new_unit: '',
          old_price: Number(p.unit_price || 0),
          new_price: null,
          price_diff: null,
          price_diff_pct: null,
          work_group: p.work_group || 'İnşaat',
          technical_spec: p.technical_spec || '',
          change_type: 'silindi',
          existing_position_id: p.id,
          requires_manual_decision: true,
          raw_payload: {},
        });
      }
    }
  }

  return { rows, counts };
}

/** Önizleme özeti ve hata oranı eşik kapısı (varsayılan %5) */
export function buildPreviewSummary(
  totalRows: number,
  validCount: number,
  diff: { rows: StagingDiffRow[]; counts: Record<PipelineChangeType, number> },
  errors: ImportValidationError[],
  errorThreshold = 0.05
): PreviewSummary {
  const hardErrors = errors.filter((e) => e.severity === 'error');
  const errorRatio = totalRows > 0 ? Number((hardErrors.length / totalRows).toFixed(4)) : 0;
  const blocked = errorRatio > errorThreshold;
  return {
    state: blocked ? 'hatali' : 'onizleme_hazir',
    total_rows: totalRows,
    valid_rows: validCount,
    error_count: hardErrors.length,
    error_ratio: errorRatio,
    error_threshold: errorThreshold,
    can_publish: !blocked && diff.rows.length > 0,
    block_reason: blocked
      ? `Hata oranı (%${(errorRatio * 100).toFixed(1)}) izin verilen eşiği (%${(errorThreshold * 100).toFixed(1)}) aştı. Yayım engellendi.`
      : null,
    counts: diff.counts,
    errors,
    diff_rows: diff.rows,
  };
}

/** İndirilebilir 2 sayfalı Excel şablonu (Pozlar + Analiz, "TEST" etiketli sentetik örnekler) */
export function generatePozImportTemplateBuffer(): Buffer {
  const pozSample = [
    {
      'Poz No': 'TEST-15.150.1005',
      'Poz Açıklaması': 'TEST C30/37 hazır beton dökülmesi (pompalı)',
      Birim: 'm³',
      'Birim Fiyat': 3850.5,
      'Para Birimi': 'TRY',
      'İş Grubu': 'Betonarme',
      'Alt Grup': 'Kaba Yapı',
      'Teknik Tarif': 'TEST sentetik örnek satır — silip kendi verinizi giriniz.',
    },
    {
      'Poz No': 'TEST-15.160.1001',
      'Poz Açıklaması': 'TEST B420C nervürlü betonarme çeliği işçiliği',
      Birim: 'ton',
      'Birim Fiyat': 28500,
      'Para Birimi': 'TRY',
      'İş Grubu': 'Demir',
      'Alt Grup': 'Kaba Yapı',
      'Teknik Tarif': 'TEST sentetik örnek satır.',
    },
  ];

  const analizSample = [
    {
      'Poz No': 'TEST-15.150.1005',
      'Kaynak Kodu': 'TEST-MLZ-001',
      'Kaynak Adı': 'TEST C30/37 Hazır Beton',
      Tür: 'malzeme',
      Sarfiyat: 1.02,
      Birim: 'm³',
      'Rayiç Fiyat': 3400,
      'Fire %': 2,
    },
    {
      'Poz No': 'TEST-15.150.1005',
      'Kaynak Kodu': 'TEST-ISC-001',
      'Kaynak Adı': 'TEST Beton Döküm İşçiliği',
      Tür: 'iscilik',
      Sarfiyat: 0.25,
      Birim: 'saat',
      'Rayiç Fiyat': 350,
      'Fire %': 0,
    },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pozSample), 'Pozlar');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(analizSample), 'Analiz');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
