// Kullanım (dashboard klasöründe): node --env-file=.env.local scripts/import-excel.ts [excel-yolu]
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { parseConstructionExcel } from '../src/lib/excelParser.ts';
import { importProject, splitProjects } from '../src/lib/importProject.ts';

const file = process.argv[2] ?? '../PROJE-Yönetim+Programı.xlsm';
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { persistSession: false },
});

const parsed = parseConstructionExcel(new Uint8Array(readFileSync(file)), basename(file));
for (const p of splitProjects(parsed)) {
  const id = await importProject(supabase, p.name, p, (m) => console.log('  ' + m));
  console.log(`✓ ${p.name} -> ${id}`);
}
