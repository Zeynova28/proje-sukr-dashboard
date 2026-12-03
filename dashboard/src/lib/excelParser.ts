import * as XLSX from 'xlsx';

export interface ParsedBlock {
  name: string;
  floors: string[];
  items: {
    name: string;
    weight: number;
    floorRates: Record<string, number>;
  }[];
}

export interface ParsedContract {
  contractor_name: string;
  scope: string;
  status: 'completed' | 'remaining';
}

export interface ParsedProjectData {
  projectName: string;
  blocks: ParsedBlock[];
  contracts: ParsedContract[];
  workItemNames: string[];
}

export function parseConstructionExcel(buffer: ArrayBuffer, fileName: string): ParsedProjectData {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const blocks: ParsedBlock[] = [];
  const contracts: ParsedContract[] = [];
  const workItemSet = new Set<string>();

  let projectName = fileName.replace(/\.(xlsm|xlsx|xls)$/i, '');

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
      header: 1,
      defval: null,
    });

    // Sözleşmeler sayfası kontrolü
    if (sheetName.toUpperCase().includes('SÖZLEŞME')) {
      const status: 'completed' | 'remaining' = sheetName.toUpperCase().includes('KALAN')
        ? 'remaining'
        : 'completed';

      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (!row) continue;
        // Proje adını B2'den yakalamaya çalış
        if (r === 1 && row[1] && typeof row[1] === 'string' && row[1].includes('PROJESİ')) {
          projectName = row[1].replace(/SÖZLEŞME.*/i, '').trim();
        }
        // Başlık satırını atla, firma ismi olan satırları al
        const noVal = row[1];
        const firmVal = row[2];
        const scopeVal = row[3];
        if (
          typeof noVal === 'number' &&
          firmVal &&
          typeof firmVal === 'string' &&
          firmVal.trim().length > 1
        ) {
          contracts.push({
            contractor_name: firmVal.trim(),
            scope: scopeVal ? String(scopeVal).trim() : 'Belirtilmemiş',
            status,
          });
        }
      }
      continue;
    }

    // Blok / Alan sayfası kontrolü (İMALAT AÇIKLAMASI başlığını ara)
    let headerRowIdx = -1;
    let descColIdx = -1;
    for (let r = 0; r < Math.min(10, rows.length); r++) {
      const row = rows[r];
      if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (typeof cell === 'string' && cell.toUpperCase().includes('İMALAT AÇIKLAMASI')) {
          headerRowIdx = r;
          descColIdx = c;
          break;
        }
      }
      if (headerRowIdx !== -1) break;
    }

    if (headerRowIdx !== -1 && descColIdx !== -1) {
      const headerRow = rows[headerRowIdx];
      const floors: { index: number; name: string }[] = [];

      // Açıklama sütunundan sonraki boş olmayan sütunları kat olarak al (TOPLAM/1/0 gibi özet sütunlarına kadar)
      for (let c = descColIdx + 1; c < headerRow.length; c++) {
        const val = headerRow[c];
        if (val === null || val === undefined || val === '') continue;
        const strVal = String(val).trim();
        if (
          strVal === '1' ||
          strVal === '0' ||
          strVal.toUpperCase().includes('TOPLAM') ||
          strVal.toUpperCase().includes('TOTAL') ||
          strVal.toUpperCase().includes('İLERLEME')
        ) {
          break;
        }
        floors.push({ index: c, name: strVal });
      }

      if (floors.length === 0) continue;

      const items: ParsedBlock['items'] = [];
      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (!row) continue;
        const itemName = row[descColIdx];
        if (!itemName || typeof itemName !== 'string' || itemName.trim().length < 2) continue;

        const cleanName = itemName.trim();
        if (cleanName.toUpperCase().includes('TOPLAM')) continue;

        const weightRaw = row[0];
        const weight = typeof weightRaw === 'number' && weightRaw > 0 ? weightRaw : 1;

        const floorRates: Record<string, number> = {};
        let hasAnyRate = false;
        for (const fl of floors) {
          // Bazı blok sayfalarında kat değerleri sağdaki 0/1 matrisinde veya doğrudan kat sütununda olabilir
          const rawVal = row[fl.index];
          let rate = 0;
          if (typeof rawVal === 'number') {
            rate = rawVal > 1 ? Math.min(1, rawVal / 100) : Math.max(0, rawVal);
            hasAnyRate = true;
          }
          floorRates[fl.name] = rate;
        }

        if (hasAnyRate || items.length < 60) {
          workItemSet.add(cleanName);
          items.push({
            name: cleanName,
            weight,
            floorRates,
          });
        }
      }

      if (items.length > 0) {
        blocks.push({
          name: sheetName,
          floors: floors.map((f) => f.name),
          items,
        });
      }
    }
  }

  return {
    projectName,
    blocks,
    contracts,
    workItemNames: Array.from(workItemSet),
  };
}
