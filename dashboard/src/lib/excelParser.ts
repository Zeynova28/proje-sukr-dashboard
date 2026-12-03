import * as XLSX from 'xlsx';

export interface ParsedItem {
  name: string;
  category: string | null;
  weight: number;
  floorRates: Record<string, number>;
}

export interface ParsedBlock {
  name: string;
  floors: string[];
  items: ParsedItem[];
}

export interface ParsedContract {
  contractor_name: string;
  scope: string;
  status: 'completed' | 'remaining';
}

export interface ParsedNote {
  blockName: string;
  note_type: 'ongoing' | 'planned';
  content: string;
}

export interface ParsedSnapshot {
  snapshot_date: string; // YYYY-MM-DD
  overall_progress: number;
  block_breakdown: Record<string, number>;
}

export interface ParsedProjectData {
  projectName: string;
  blocks: ParsedBlock[];
  contracts: ParsedContract[];
  notes: ParsedNote[];
  snapshots: ParsedSnapshot[];
  workItemNames: string[];
}

type Cell = string | number | boolean | Date | null;
type Row = Cell[];

const SUMMARY_KEYWORDS = ['TOPLAM', 'TOTAL', 'İLERLEME', 'OLMASI', 'GENEL'];

/** Sayfayı A1'den başlayan mutlak koordinatlarla okur (ref B2'den başlasa bile). */
function readSheet(ws: XLSX.WorkSheet): Row[] {
  if (!ws['!ref']) return [];
  const range = XLSX.utils.decode_range(ws['!ref']);
  range.s.r = 0;
  range.s.c = 0;
  return XLSX.utils.sheet_to_json<Row>(ws, { header: 1, defval: null, range, raw: true });
}

const str = (v: Cell) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());
const isBool = (v: Cell) => typeof v === 'boolean';

function toRate(v: Cell): number | null {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v > 1 ? Math.min(1, v / 100) : Math.max(0, v);
  return null;
}

function toIsoDate(v: Cell): string | null {
  if (typeof v === 'number' && v > 30000 && v < 80000) {
    // Excel seri tarihi -> ISO (1899-12-30 tabanlı)
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10);
  }
  const m = str(v).match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

function parseBlockSheet(sheetName: string, rows: Row[]): ParsedBlock | null {
  // 1) "İMALAT AÇIKLAMASI" başlık hücresini bul
  let headerRow = -1;
  let descCol = -1;
  for (let r = 0; r < Math.min(12, rows.length) && headerRow < 0; r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      if (str(row[c]).toLocaleUpperCase('tr-TR').includes('İMALAT AÇIKLAMASI')) {
        headerRow = r;
        descCol = c;
        break;
      }
    }
  }
  if (headerRow < 0) return null;

  // 2) Kat / bölüm başlıkları: açıklama sütunundan hemen sonraki ardışık metin hücreleri
  const header = rows[headerRow] || [];
  const floors: string[] = [];
  for (let c = descCol + 1; c < header.length; c++) {
    const v = header[c];
    if (typeof v !== 'string' || !v.trim()) break;
    const up = v.toLocaleUpperCase('tr-TR');
    if (SUMMARY_KEYWORDS.some((k) => up.includes(k))) break;
    floors.push(str(v) === 'DURUMU' ? 'GENEL' : str(v));
  }
  if (floors.length === 0) return null;

  const dataRows = rows.slice(headerRow + 1).filter((r) => r && str(r[descCol]).length > 1);

  // 3) Onay kutusu (TRUE/FALSE) değerlerinin başladığı sütunu bul (A-H BLOK'ta başlıklardan 5 sütun sağda)
  let valueStart = -1;
  for (let s = descCol + 1; s <= descCol + 20; s++) {
    const boolCount = dataRows.filter((r) => isBool(r[s])).length;
    if (boolCount >= Math.max(1, dataRows.length * 0.3)) {
      valueStart = s;
      break;
    }
  }
  if (valueStart < 0) return null;

  // 4) İmalat satırlarını oku
  const items: ParsedItem[] = [];
  let category: string | null = null;
  for (const row of dataRows) {
    const name = str(row[descCol]);
    const up = name.toLocaleUpperCase('tr-TR');
    if (up.includes('TOPLAM')) continue;

    const vals = floors.map((_, i) => row[valueStart + i]);
    const hasValue = vals.some((v) => isBool(v));
    if (!hasValue) {
      category = name; // Ör: "MEKANİK TESİSAT İŞLERİ" gibi grup başlığı
      continue;
    }

    let weight = 1;
    if (typeof row[0] === 'number' && row[0] > 0) weight = row[0];
    else if (typeof row[valueStart - 1] === 'number' && (row[valueStart - 1] as number) > 0)
      weight = row[valueStart - 1] as number;

    const floorRates: Record<string, number> = {};
    floors.forEach((fl, i) => {
      floorRates[fl] = toRate(vals[i]) ?? 0;
    });
    items.push({ name, category, weight, floorRates });
  }

  return items.length ? { name: sheetName.trim(), floors, items } : null;
}

function parseContracts(rows: Row[], status: 'completed' | 'remaining'): { list: ParsedContract[]; title: string | null } {
  const list: ParsedContract[] = [];
  let title: string | null = null;
  for (const row of rows) {
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      const v = row[c];
      if (!title && typeof v === 'string' && v.toLocaleUpperCase('tr-TR').includes('PROJESİ')) title = str(v);
      if (typeof v === 'number' && Number.isInteger(v) && typeof row[c + 1] === 'string') {
        const a = str(row[c + 1]);
        const b = typeof row[c + 2] === 'string' ? str(row[c + 2]) : '';
        if (a.length < 2) continue;
        list.push(
          b
            ? { contractor_name: a, scope: b, status }
            : { contractor_name: 'Belirlenmedi', scope: a, status }
        );
        break;
      }
    }
  }
  return { list, title };
}

function parseNotes(blockName: string, rows: Row[]): ParsedNote[] {
  const notes: ParsedNote[] = [];
  let hdr = -1;
  let ongoingCol = -1;
  let plannedCol = -1;
  rows.forEach((row, r) => {
    (row || []).forEach((v, c) => {
      const up = str(v).toLocaleUpperCase('tr-TR');
      if (up.includes('DEVAM EDEN')) { hdr = r; ongoingCol = c; }
      if (up.includes('PLANLANAN')) { hdr = r; plannedCol = c; }
    });
  });
  if (hdr < 0) return notes;
  for (let r = hdr + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    if (ongoingCol >= 0 && str(row[ongoingCol]).length > 1)
      notes.push({ blockName, note_type: 'ongoing', content: str(row[ongoingCol]) });
    if (plannedCol >= 0 && str(row[plannedCol]).length > 1)
      notes.push({ blockName, note_type: 'planned', content: str(row[plannedCol]) });
  }
  return notes;
}

function parseWeekly(rows: Row[]): ParsedSnapshot[] {
  // Tarih başlık satırını bul (en az bir tarih içeren ilk satır), altındaki satırlar: [ad, değer, değer...]
  for (let r = 0; r < Math.min(10, rows.length); r++) {
    const row = rows[r] || [];
    const dateCols: { c: number; date: string }[] = [];
    row.forEach((v, c) => {
      const d = toIsoDate(v);
      if (d) dateCols.push({ c, date: d });
    });
    if (dateCols.length === 0) continue;
    // Sadece ilk tablo (birbirine bitişik tarih sütunları)
    const first = dateCols[0].c;
    const cols = dateCols.filter((d, i) => d.c === first + i);
    const nameCol = first - 1;
    const snaps = cols.map((d) => ({ snapshot_date: d.date, overall_progress: 0, block_breakdown: {} as Record<string, number> }));
    for (let rr = r + 1; rr < rows.length; rr++) {
      const rw = rows[rr] || [];
      const name = str(rw[nameCol]);
      if (!name) continue;
      cols.forEach((d, i) => {
        if (typeof rw[d.c] === 'number') snaps[i].block_breakdown[name] = rw[d.c] as number;
      });
    }
    snaps.forEach((s) => {
      const vals = Object.values(s.block_breakdown);
      s.overall_progress = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    });
    return snaps.filter((s) => Object.keys(s.block_breakdown).length > 0);
  }
  return [];
}

export function parseConstructionExcel(buffer: ArrayBuffer | Uint8Array, fileName: string): ParsedProjectData {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const blocks: ParsedBlock[] = [];
  const contracts: ParsedContract[] = [];
  const notes: ParsedNote[] = [];
  let snapshots: ParsedSnapshot[] = [];
  let projectName = fileName.replace(/\.(xlsm|xlsx|xls)$/i, '');

  for (const sheetName of workbook.SheetNames) {
    const rows = readSheet(workbook.Sheets[sheetName]);
    const up = sheetName.toLocaleUpperCase('tr-TR');

    if (up.includes('SÖZLEŞME')) {
      const { list, title } = parseContracts(rows, up.includes('KALAN') ? 'remaining' : 'completed');
      contracts.push(...list);
      if (title) projectName = title.replace(/[-\s]*SÖZLEŞME.*$/i, '').trim();
      continue;
    }
    if (up.endsWith(' DURUM')) {
      notes.push(...parseNotes(sheetName.replace(/\s*DURUM$/i, '').trim(), rows));
      continue;
    }
    if (up.includes('HAFTALIK KARŞILAŞTIRMA')) {
      snapshots = parseWeekly(rows);
      continue;
    }
    const block = parseBlockSheet(sheetName, rows);
    if (block) blocks.push(block);
  }

  const workItemNames = Array.from(new Set(blocks.flatMap((b) => b.items.map((i) => i.name))));
  return { projectName, blocks, contracts, notes, snapshots, workItemNames };
}
