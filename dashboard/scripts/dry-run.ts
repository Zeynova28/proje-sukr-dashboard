// Kullanım: node scripts/dry-run.ts  -> Excel'i ayrıştırır, veritabanına yazmadan özet basar
import { readFileSync } from 'node:fs';
import { parseConstructionExcel } from '../src/lib/excelParser.ts';

const file = '../PROJE-Yönetim+Programı.xlsm';
const data = parseConstructionExcel(new Uint8Array(readFileSync(file)), 'PROJE-Yönetim+Programı.xlsm');
console.log('Proje:', data.projectName);
for (const b of data.blocks) {
  const tw = b.items.reduce((s, i) => s + i.weight * b.floors.length, 0);
  const dw = b.items.reduce((s, i) => s + i.weight * Object.values(i.floorRates).reduce((a, c) => a + c, 0), 0);
  console.log(`  ${b.name.padEnd(28)} kat=${b.floors.length} kalem=${String(b.items.length).padStart(3)} ilerleme=%${((dw / tw) * 100).toFixed(1)}  [${b.floors.join(', ')}]`);
}
console.log('Sözleşme:', data.contracts.length, data.contracts.slice(0, 3));
console.log('Not:', data.notes.length, data.notes.slice(0, 4));
console.log('Haftalık:', data.snapshots.map((s) => `${s.snapshot_date} (${Object.keys(s.block_breakdown).length} alan)`));
console.log('Toplam benzersiz imalat:', data.workItemNames.length);
