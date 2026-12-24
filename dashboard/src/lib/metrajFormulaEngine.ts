// ============================================================================
// RAUMOPS ERP — ADIM 9B: METRAJ HESAP MOTORU, GÜVENLİ FORMÜL AYRIŞTIRICI,
// KÖPRÜLÜ METRAJ (DAG), BİRİM AĞIRLIK PARAMETRELERİ VE 12 DİSİPLİN ŞABLONU
// - eval / new Function KESİNLİKLE YOKTUR (Safe Recursive-Descent AST)
// - Ondalık hassasiyet: ara hesap 6 ondalık, satır miktarı 4 ondalık
// ============================================================================

import { roundQty } from './sozlesmePozCalc';

export type MetrajRowKind = 'olcu' | 'minha' | 'ara_toplam' | 'bolum' | 'aciklama';
export type MetrajEntryKind = 'imalat' | 'ihzarat';
export type MetrajWorkflowStatus = 'taslak' | 'kontrol' | 'onaylandi' | 'iade' | 'hakediste' | 'iptal';

export type DisciplineCode =
  | 'kazi_dolgu'
  | 'beton'
  | 'kalip'
  | 'donati'
  | 'celik_profil'
  | 'duvar_siva_boya'
  | 'yalitim_cati_cephe'
  | 'kaplama_dograma'
  | 'mekanik'
  | 'elektrik'
  | 'ozel_isler'
  | 'peyzaj_altyapi';

export interface DisciplineTemplate {
  code: DisciplineCode;
  name: string;
  prerequisiteDiscipline: DisciplineCode | null;
  defaultUnit: string;
  defaultFormula: string;
  detailed: boolean;
  columns: Array<'benzer' | 'adet' | 'boy' | 'en' | 'yukseklik' | 'birim_agirlik' | 'formül'>;
  deductionNote: string;
}

/** 12 Disiplin (İlk 3 detaylı şablon: Beton, Kalıp, Donatı; tümü düzenlenebilir) */
export const DEFAULT_DISCIPLINE_TEMPLATES: DisciplineTemplate[] = [
  {
    code: 'beton',
    name: 'Beton İşleri',
    prerequisiteDiscipline: 'donati',
    defaultUnit: 'm³',
    defaultFormula: 'benzer * adet * boy * en * yukseklik',
    detailed: true,
    columns: ['benzer', 'adet', 'boy', 'en', 'yukseklik', 'formül'],
    deductionNote: 'Boşluk düşümü yalnızca poz tarifi / sözleşme eşiğine göre uygulanır.',
  },
  {
    code: 'kalip',
    name: 'Kalıp İşleri',
    prerequisiteDiscipline: 'kazi_dolgu',
    defaultUnit: 'm²',
    defaultFormula: 'benzer * adet * boy * yukseklik',
    detailed: true,
    columns: ['benzer', 'adet', 'boy', 'en', 'yukseklik', 'formül'],
    deductionNote: 'Pencere/kapı boşluk düşüm sınırı poz tarifinden veya sözleşmeden okunur.',
  },
  {
    code: 'donati',
    name: 'Donatı (Betonarme Demiri)',
    prerequisiteDiscipline: 'kalip',
    defaultUnit: 'kg',
    defaultFormula: 'benzer * adet * boy * birim_agirlik',
    detailed: true,
    columns: ['benzer', 'adet', 'boy', 'birim_agirlik', 'formül'],
    deductionNote: 'Birim ağırlık TS 708 parametresinden; bindirme/fire yalnızca poz/sözleşmeden gelir.',
  },
  { code: 'kazi_dolgu', name: 'Kazı ve Dolgu', prerequisiteDiscipline: null, defaultUnit: 'm³', defaultFormula: 'benzer * adet * boy * en * yukseklik', detailed: false, columns: ['benzer', 'adet', 'boy', 'en', 'yukseklik', 'formül'], deductionNote: 'Şev/kabarma katsayısı sözleşmeden alınır.' },
  { code: 'celik_profil', name: 'Çelik Profil', prerequisiteDiscipline: 'beton', defaultUnit: 'kg', defaultFormula: 'benzer * adet * boy * birim_agirlik', detailed: false, columns: ['benzer', 'adet', 'boy', 'birim_agirlik', 'formül'], deductionNote: 'Birim ağırlık TS EN 10365 parametresinden alınır.' },
  { code: 'duvar_siva_boya', name: 'Duvar, Sıva ve Boya', prerequisiteDiscipline: 'beton', defaultUnit: 'm²', defaultFormula: 'benzer * adet * boy * yukseklik', detailed: false, columns: ['benzer', 'adet', 'boy', 'yukseklik', 'formül'], deductionNote: 'Boşluk düşümü poz tarifine göre yapılır.' },
  { code: 'yalitim_cati_cephe', name: 'Yalıtım, Çatı ve Cephe', prerequisiteDiscipline: 'duvar_siva_boya', defaultUnit: 'm²', defaultFormula: 'benzer * adet * boy * en', detailed: false, columns: ['benzer', 'adet', 'boy', 'en', 'formül'], deductionNote: 'Bini/fire sözleşme şartından okunur.' },
  { code: 'kaplama_dograma', name: 'Kaplama ve Doğrama', prerequisiteDiscipline: 'duvar_siva_boya', defaultUnit: 'm²', defaultFormula: 'benzer * adet * boy * en', detailed: false, columns: ['benzer', 'adet', 'boy', 'en', 'formül'], deductionNote: 'Fire oranı yalnızca poz/sözleşmeden alınır.' },
  { code: 'mekanik', name: 'Mekanik Tesisat', prerequisiteDiscipline: 'duvar_siva_boya', defaultUnit: 'mt', defaultFormula: 'benzer * adet * boy', detailed: false, columns: ['benzer', 'adet', 'boy', 'formül'], deductionNote: 'Boru ağırlığı/bağlantı parçası poz tarifinden.' },
  { code: 'elektrik', name: 'Elektrik Tesisatı', prerequisiteDiscipline: 'duvar_siva_boya', defaultUnit: 'mt', defaultFormula: 'benzer * adet * boy', detailed: false, columns: ['benzer', 'adet', 'boy', 'formül'], deductionNote: 'Kablo/tava metrajı proje revizyonuna bağlıdır.' },
  { code: 'ozel_isler', name: 'Perdah Dışı Özel İşler', prerequisiteDiscipline: null, defaultUnit: 'adet', defaultFormula: 'benzer * adet', detailed: false, columns: ['benzer', 'adet', 'boy', 'en', 'yukseklik', 'formül'], deductionNote: 'Özel imalat tutanak/formülüne göre.' },
  { code: 'peyzaj_altyapi', name: 'Peyzaj ve Altyapı', prerequisiteDiscipline: 'kazi_dolgu', defaultUnit: 'm²', defaultFormula: 'benzer * adet * boy * en', detailed: false, columns: ['benzer', 'adet', 'boy', 'en', 'formül'], deductionNote: 'Altyapı hatları proje revizyonuna bağlıdır.' },
];

export interface UnitWeightParam {
  category: 'donati' | 'celik_profil' | 'sac' | 'boru' | 'diger';
  code: string;
  label: string;
  unit: string;
  unitWeight: number;
  standardSource: string;
  validFrom: string;
}

/** Kaynağı belirtilmiş başlangıç birim ağırlık parametre tablosu (TS 708 & TS EN 10365) */
export const PARAMETRIC_UNIT_WEIGHTS: UnitWeightParam[] = [
  { category: 'donati', code: 'Q8', label: 'Ø8 Nervürlü Demir', unit: 'kg/m', unitWeight: 0.395, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q10', label: 'Ø10 Nervürlü Demir', unit: 'kg/m', unitWeight: 0.617, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q12', label: 'Ø12 Nervürlü Demir', unit: 'kg/m', unitWeight: 0.888, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q14', label: 'Ø14 Nervürlü Demir', unit: 'kg/m', unitWeight: 1.208, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q16', label: 'Ø16 Nervürlü Demir', unit: 'kg/m', unitWeight: 1.578, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q18', label: 'Ø18 Nervürlü Demir', unit: 'kg/m', unitWeight: 2.000, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q20', label: 'Ø20 Nervürlü Demir', unit: 'kg/m', unitWeight: 2.466, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q22', label: 'Ø22 Nervürlü Demir', unit: 'kg/m', unitWeight: 2.984, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q25', label: 'Ø25 Nervürlü Demir', unit: 'kg/m', unitWeight: 3.853, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q28', label: 'Ø28 Nervürlü Demir', unit: 'kg/m', unitWeight: 4.834, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'donati', code: 'Q32', label: 'Ø32 Nervürlü Demir', unit: 'kg/m', unitWeight: 6.313, standardSource: 'TS 708', validFrom: '2020-01-01' },
  { category: 'celik_profil', code: 'IPE200', label: 'IPE 200 Profil', unit: 'kg/m', unitWeight: 22.4, standardSource: 'TS EN 10365', validFrom: '2020-01-01' },
  { category: 'celik_profil', code: 'HEA200', label: 'HEA 200 Profil', unit: 'kg/m', unitWeight: 42.3, standardSource: 'TS EN 10365', validFrom: '2020-01-01' },
  { category: 'celik_profil', code: 'HEB200', label: 'HEB 200 Profil', unit: 'kg/m', unitWeight: 61.3, standardSource: 'TS EN 10365', validFrom: '2020-01-01' },
  { category: 'celik_profil', code: 'UPN200', label: 'UPN 200 Profil', unit: 'kg/m', unitWeight: 25.3, standardSource: 'TS EN 10365', validFrom: '2020-01-01' },
];

export function resolveUnitWeightParam(
  code: string,
  table: UnitWeightParam[] = PARAMETRIC_UNIT_WEIGHTS
): UnitWeightParam | null {
  const norm = code.trim().toUpperCase().replace(/^Ø/, 'Q');
  return table.find((p) => p.code.toUpperCase() === norm) ?? null;
}

// ----------------------------------------------------------------------------
// 1. GÜVENLİ FORMÜL AYRIŞTIRICI (eval YOK, Recursive-Descent AST)
// ----------------------------------------------------------------------------

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const ALLOWED_VARS = new Set([
  'benzer',
  'adet',
  'boy',
  'en',
  'yukseklik',
  'birim_agirlik',
  'cap',
  'pi',
]);

const ALLOWED_FUNCS = new Set(['min', 'max', 'abs', 'round', 'sqrt']);

function tokenizeFormula(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error(`Geçersiz sayı biçimi: ${numStr}.`);
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error(`Geçersiz sayı: ${numStr}`);
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) id += s[i++];
      const lower = id.toLowerCase();
      if (!ALLOWED_VARS.has(lower) && !ALLOWED_FUNCS.has(lower)) {
        throw new Error(`İzin verilmeyen değişken veya fonksiyon: "${id}"`);
      }
      tokens.push({ type: 'ident', value: lower });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    throw new Error(`Formülde geçersiz karakter: "${ch}"`);
  }
  return tokens;
}

export interface FormulaVariables {
  benzer?: number;
  adet?: number;
  boy?: number;
  en?: number;
  yukseklik?: number;
  birim_agirlik?: number;
  cap?: number;
}

/** 6 ondalık ölçekli ara yuvarlama (floating-point kaymasını önler) */
function round6(n: number): number {
  return Math.round((n + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function evaluateSafeFormula(
  expr: string,
  vars: FormulaVariables
): { ok: true; value: number } | { ok: false; error: string } {
  try {
    if (!expr || !expr.trim()) return { ok: false, error: 'Formül boş olamaz.' };
    if (expr.length > 240) return { ok: false, error: 'Formül 240 karakteri aşamaz.' };

    const tokens = tokenizeFormula(expr);
    if (tokens.length === 0) return { ok: false, error: 'Formül boş.' };

    const varMap: Record<string, number> = {
      benzer: Number(vars.benzer ?? 1),
      adet: Number(vars.adet ?? 1),
      boy: Number(vars.boy ?? 0),
      en: Number(vars.en ?? 0),
      yukseklik: Number(vars.yukseklik ?? 0),
      birim_agirlik: Number(vars.birim_agirlik ?? 0),
      cap: Number(vars.cap ?? 0),
      pi: Math.PI,
    };

    let pos = 0;

    const parseExpr = (): number => {
      let left = parseTerm();
      while (pos < tokens.length) {
        const tok = tokens[pos];
        if (tok.type !== 'op' || (tok.value !== '+' && tok.value !== '-')) break;
        pos++;
        const right = parseTerm();
        left = tok.value === '+' ? round6(left + right) : round6(left - right);
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseUnary();
      while (pos < tokens.length) {
        const tok = tokens[pos];
        if (tok.type !== 'op' || (tok.value !== '*' && tok.value !== '/')) break;
        pos++;
        const right = parseUnary();
        if (tok.value === '/') {
          if (Math.abs(right) < 1e-12) throw new Error('Sıfıra bölme hatası.');
          left = round6(left / right);
        } else {
          left = round6(left * right);
        }
      }
      return left;
    };

    const parseUnary = (): number => {
      const tok = tokens[pos];
      if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        pos++;
        const val = parseUnary();
        return tok.value === '-' ? round6(-val) : val;
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      const tok = tokens[pos];
      if (!tok) throw new Error('Beklenmeyen formül sonu.');
      if (tok.type === 'num') {
        pos++;
        return tok.value;
      }
      if (tok.type === 'ident') {
        pos++;
        if (ALLOWED_FUNCS.has(tok.value)) {
          if (tokens[pos]?.type !== 'lparen') throw new Error(`"${tok.value}" fonksiyonu parantez gerektirir.`);
          pos++;
          const args: number[] = [];
          if (tokens[pos]?.type !== 'rparen') {
            args.push(parseExpr());
            while (tokens[pos]?.type === 'comma') {
              pos++;
              args.push(parseExpr());
            }
          }
          if (tokens[pos]?.type !== 'rparen') throw new Error(`"${tok.value}" için kapanış parantezi eksik.`);
          pos++;
          if (args.length === 0) throw new Error(`"${tok.value}" en az 1 argüman gerektirir.`);
          if (tok.value === 'min') return Math.min(...args);
          if (tok.value === 'max') return Math.max(...args);
          if (tok.value === 'abs') return Math.abs(args[0]);
          if (tok.value === 'sqrt') {
            if (args[0] < 0) throw new Error('Negatif sayının karekökü alınamaz.');
            return round6(Math.sqrt(args[0]));
          }
          if (tok.value === 'round') {
            const decimals = args.length > 1 ? Math.max(0, Math.min(6, Math.trunc(args[1]))) : 0;
            const f = Math.pow(10, decimals);
            return Math.round((args[0] + Number.EPSILON) * f) / f;
          }
        }
        return varMap[tok.value] ?? 0;
      }
      if (tok.type === 'lparen') {
        pos++;
        const val = parseExpr();
        if (tokens[pos]?.type !== 'rparen') throw new Error('Kapanış parantezi ")" eksik.');
        pos++;
        return val;
      }
      throw new Error('Beklenmeyen ifade.');
    };

    const result = parseExpr();
    if (pos < tokens.length) throw new Error('Formül sonunda beklenmeyen fazladan ifade.');
    if (!Number.isFinite(result)) throw new Error('Hesap sonucu geçersiz.');
    return { ok: true, value: result };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Formül hatası.' };
  }
}

// ----------------------------------------------------------------------------
// 2. SATIR & CETVEL HESABI (Minha, Ara Toplam, Bölüm, Fire/Düşüm, İhzarat)
// ----------------------------------------------------------------------------

export interface MetrajSheetRow {
  id: string;
  rowKind: MetrajRowKind;
  entryKind: MetrajEntryKind;
  disciplineCode: DisciplineCode;
  status: MetrajWorkflowStatus;
  description: string;
  benzer?: number;
  adet?: number;
  boy?: number;
  en?: number;
  yukseklik?: number;
  birimAgirlik?: number;
  cap?: number;
  formulaExpr?: string;
  /** Poz tarifi veya sözleşmeden gelen fire oranı (0..1); uydurulmaz, varsayılan 0 */
  wasteRateFromRule?: number;
  /** Poz tarifi/sözleşmeden gelen boşluk düşüm alt eşiği (örn. kalıpta 2 m² altı düşülmez); tanımlı değilse 0 */
  minDeductionThresholdFromRule?: number;
  drawingId?: string | null;
  drawingRevision?: string;
  drawingRevAcknowledged?: boolean;
}

export interface EvaluatedMetrajRow {
  id: string;
  rowKind: MetrajRowKind;
  entryKind: MetrajEntryKind;
  computedQty: number;
  subtotalQty?: number;
  ignoredByDeductionRule?: boolean;
  drawingRevisionOutdated?: boolean;
  canSubmitForApproval: boolean;
  error?: string;
}

export interface SheetEvaluationResult {
  rows: EvaluatedMetrajRow[];
  imalatTotal: number;
  ihzaratTotal: number;
  errors: Array<{ rowId: string; error: string }>;
  outdatedDrawingRowIds: string[];
}

export function evaluateMetrajSheet(
  rows: MetrajSheetRow[],
  currentDrawings: Record<string, string> = {}
): SheetEvaluationResult {
  const evaluated: EvaluatedMetrajRow[] = [];
  const errors: Array<{ rowId: string; error: string }> = [];
  const outdatedDrawingRowIds: string[] = [];

  let runningSubtotal = 0;
  let imalatTotal = 0;
  let ihzaratTotal = 0;

  for (const row of rows) {
    const currentRev = row.drawingId ? currentDrawings[row.drawingId] : undefined;
    const drawingRevisionOutdated = Boolean(
      currentRev && row.drawingRevision && row.drawingRevision !== currentRev
    );
    if (drawingRevisionOutdated) outdatedDrawingRowIds.push(row.id);

    const canSubmitForApproval = !drawingRevisionOutdated || Boolean(row.drawingRevAcknowledged);

    if (row.rowKind === 'bolum') {
      runningSubtotal = 0;
      evaluated.push({
        id: row.id,
        rowKind: row.rowKind,
        entryKind: row.entryKind,
        computedQty: 0,
        drawingRevisionOutdated,
        canSubmitForApproval,
      });
      continue;
    }

    if (row.rowKind === 'aciklama') {
      evaluated.push({
        id: row.id,
        rowKind: row.rowKind,
        entryKind: row.entryKind,
        computedQty: 0,
        drawingRevisionOutdated,
        canSubmitForApproval,
      });
      continue;
    }

    if (row.rowKind === 'ara_toplam') {
      const sub = roundQty(runningSubtotal);
      runningSubtotal = 0;
      evaluated.push({
        id: row.id,
        rowKind: row.rowKind,
        entryKind: row.entryKind,
        computedQty: 0,
        subtotalQty: sub,
        drawingRevisionOutdated,
        canSubmitForApproval,
      });
      continue;
    }

    // olcu veya minha
    const expr = row.formulaExpr?.trim()
      ? row.formulaExpr
      : DEFAULT_DISCIPLINE_TEMPLATES.find((d) => d.code === row.disciplineCode)?.defaultFormula ||
        'benzer * adet * boy * en * yukseklik';

    const res = evaluateSafeFormula(expr, {
      benzer: row.benzer ?? 1,
      adet: row.adet ?? 1,
      boy: row.boy ?? 0,
      en: row.en ?? 0,
      yukseklik: row.yukseklik ?? 0,
      birim_agirlik: row.birimAgirlik ?? 0,
      cap: row.cap ?? 0,
    });

    if (!res.ok) {
      errors.push({ rowId: row.id, error: res.error });
      evaluated.push({
        id: row.id,
        rowKind: row.rowKind,
        entryKind: row.entryKind,
        computedQty: 0,
        drawingRevisionOutdated,
        canSubmitForApproval: false,
        error: res.error,
      });
      continue;
    }

    let qty = Math.abs(res.value);
    let ignoredByDeductionRule = false;

    if (row.rowKind === 'minha') {
      const threshold = Number(row.minDeductionThresholdFromRule ?? 0);
      if (threshold > 0 && qty < threshold) {
        qty = 0;
        ignoredByDeductionRule = true;
      } else {
        qty = -qty;
      }
    } else if (row.wasteRateFromRule && row.wasteRateFromRule > 0) {
      qty = round6(qty * (1 + row.wasteRateFromRule));
    }

    const finalQty = roundQty(qty);
    runningSubtotal = round6(runningSubtotal + finalQty);

    if (row.status !== 'iptal') {
      if (row.entryKind === 'ihzarat') ihzaratTotal = round6(ihzaratTotal + finalQty);
      else imalatTotal = round6(imalatTotal + finalQty);
    }

    evaluated.push({
      id: row.id,
      rowKind: row.rowKind,
      entryKind: row.entryKind,
      computedQty: finalQty,
      ignoredByDeductionRule,
      drawingRevisionOutdated,
      canSubmitForApproval,
    });
  }

  return {
    rows: evaluated,
    imalatTotal: roundQty(imalatTotal),
    ihzaratTotal: roundQty(ihzaratTotal),
    errors,
    outdatedDrawingRowIds,
  };
}

// ----------------------------------------------------------------------------
// 3. KÖPRÜLÜ METRAJ (DAG Döngü Engeli + Taslak Güncelleme + Onaylı Koruması)
// ----------------------------------------------------------------------------

export interface MetrajLinkEdge {
  sourceRowId: string;
  targetRowId: string;
  multiplier: number;
}

export interface BridgedNodeState {
  id: string;
  status: MetrajWorkflowStatus;
  computedQty: number;
}

export interface BridgedRevisionAlert {
  targetRowId: string;
  sourceRowId: string;
  currentApprovedQty: number;
  expectedQty: number;
  suggestedDeltaQty: number;
  message: string;
}

export function detectLinkCycle(
  edges: MetrajLinkEdge[],
  candidate?: MetrajLinkEdge
): { hasCycle: boolean; cyclePath?: string[] } {
  const all = candidate ? [...edges, candidate] : edges;
  const adj = new Map<string, string[]>();
  const nodes = new Set<string>();

  for (const e of all) {
    if (e.sourceRowId === e.targetRowId) {
      return { hasCycle: true, cyclePath: [e.sourceRowId, e.targetRowId] };
    }
    nodes.add(e.sourceRowId);
    nodes.add(e.targetRowId);
    const list = adj.get(e.sourceRowId) ?? [];
    list.push(e.targetRowId);
    adj.set(e.sourceRowId, list);
  }

  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=visited
  const stack: string[] = [];

  const dfs = (u: string): string[] | null => {
    state.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      const st = state.get(v) ?? 0;
      if (st === 1) {
        const idx = stack.indexOf(v);
        return [...stack.slice(idx), v];
      }
      if (st === 0) {
        const cyc = dfs(v);
        if (cyc) return cyc;
      }
    }
    stack.pop();
    state.set(u, 2);
    return null;
  };

  for (const n of nodes) {
    if ((state.get(n) ?? 0) === 0) {
      const cyc = dfs(n);
      if (cyc) return { hasCycle: true, cyclePath: cyc };
    }
  }
  return { hasCycle: false };
}

/**
 * Kaynak ölçü satırı değiştiğinde köprülü hedefleri topolojik sırada günceller:
 * - `taslak` hedefler otomatik güncellenir
 * - `onaylandi` / `hakediste` hedefler ASLA değişmez; fark düzeltme taslağı önerisi üretir
 */
export function propagateBridgedMetraj(
  changedSourceId: string,
  newSourceQty: number,
  nodes: BridgedNodeState[],
  edges: MetrajLinkEdge[]
): {
  ok: true;
  updatedDrafts: Array<{ rowId: string; prevQty: number; newQty: number }>;
  lockedRevisionAlerts: BridgedRevisionAlert[];
} | { ok: false; error: string } {
  const cyc = detectLinkCycle(edges);
  if (cyc.hasCycle) {
    return { ok: false, error: `Köprülü metraj döngüsü tespit edildi: ${cyc.cyclePath?.join(' → ')}` };
  }

  const nodeMap = new Map<string, BridgedNodeState>();
  for (const n of nodes) nodeMap.set(n.id, { ...n });
  const srcNode = nodeMap.get(changedSourceId);
  if (!srcNode) return { ok: false, error: 'Kaynak metraj satırı bulunamadı.' };
  srcNode.computedQty = roundQty(newSourceQty);

  const updatedDrafts: Array<{ rowId: string; prevQty: number; newQty: number }> = [];
  const lockedRevisionAlerts: BridgedRevisionAlert[] = [];

  // BFS propagation in DAG
  const queue: string[] = [changedSourceId];
  while (queue.length > 0) {
    const currId = queue.shift()!;
    const currNode = nodeMap.get(currId)!;
    const outgoing = edges.filter((e) => e.sourceRowId === currId);

    for (const edge of outgoing) {
      const target = nodeMap.get(edge.targetRowId);
      if (!target || target.status === 'iptal') continue;

      const expectedQty = roundQty(currNode.computedQty * edge.multiplier);
      if (target.status === 'onaylandi' || target.status === 'hakediste') {
        const delta = roundQty(expectedQty - target.computedQty);
        if (Math.abs(delta) > 0) {
          lockedRevisionAlerts.push({
            targetRowId: target.id,
            sourceRowId: currId,
            currentApprovedQty: target.computedQty,
            expectedQty,
            suggestedDeltaQty: delta,
            message: `Kaynak satır değişti ancak hedef onaylı/hakedişte olduğu için korunmuştur. Önerilen fark düzeltme taslağı: ${delta > 0 ? '+' : ''}${delta}`,
          });
        }
      } else {
        const prevQty = target.computedQty;
        if (prevQty !== expectedQty) {
          target.computedQty = expectedQty;
          updatedDrafts.push({ rowId: target.id, prevQty, newQty: expectedQty });
          queue.push(target.id);
        }
      }
    }
  }

  return { ok: true, updatedDrafts, lockedRevisionAlerts };
}

/** İmalat onaylandığında mevcut ihzarat bakiyesinden kullanıcı onaylı mahsup (minha) önerisi üretir */
export function buildIhzaratOffsetSuggestion(input: {
  approvedImalatQty: number;
  remainingIhzaratQty: number;
}): { shouldSuggest: boolean; suggestedMinhaQty: number; message: string } {
  const imalat = Math.max(0, Number(input.approvedImalatQty || 0));
  const ihzarat = Math.max(0, Number(input.remainingIhzaratQty || 0));
  if (imalat <= 0 || ihzarat <= 0) {
    return { shouldSuggest: false, suggestedMinhaQty: 0, message: '' };
  }
  const offset = roundQty(Math.min(imalat, ihzarat));
  return {
    shouldSuggest: true,
    suggestedMinhaQty: -offset,
    message: `Onaylanan ${imalat} imalat için kalan ihzarattan ${offset} mahsup (minha) satırı oluşturulsun mu?`,
  };
}
