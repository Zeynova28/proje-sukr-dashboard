import type { SupabaseClient } from '@supabase/supabase-js';
import type { ParsedBlock, ParsedProjectData } from './excelParser';
import { ensureStandardWorkItems } from './workItemTemplates';

const chunk = <T,>(arr: T[], size: number) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, ctx: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${ctx}: ${error.message}`);
  return data;
}

// Aynı isimli kalem farklı gruplarda olabilir (ör. Mekanik/Elektrik altında "Sayaç Montajları")
const itemKey = (name: string, category: string | null) => `${category ?? ''}::${name}`;

export type ImportPayload = Pick<ParsedProjectData, 'contracts' | 'notes' | 'snapshots'> & { blocks: ParsedBlock[] };

/** Ayrıştırılmış Excel verisini tek bir proje olarak Supabase'e yazar. Proje id döner. */
export async function importProject(
  supabase: SupabaseClient,
  name: string,
  data: ImportPayload,
  onProgress?: (msg: string) => void
): Promise<string> {
  const log = onProgress ?? (() => {});
  log(`"${name}" projesi oluşturuluyor...`);
  const proj = await must(supabase.from('projects').insert({ name, status: 'active' }).select().single(), 'Proje');
  const projectId: string = (proj as { id: string }).id;

  // İmalat kalemleri (grup + isim bazında benzersiz)
  const wiMap = new Map<string, { name: string; weight: number; category: string | null }>();
  for (const b of data.blocks)
    for (const it of b.items) {
      const k = itemKey(it.name, it.category);
      if (!wiMap.has(k)) wiMap.set(k, { name: it.name, weight: it.weight, category: it.category });
    }

  const wiKeys = Array.from(wiMap.keys());
  const wiIds = new Map<string, string>();
  for (const part of chunk(wiKeys, 500)) {
    const rows = await must(
      supabase
        .from('work_items')
        .insert(part.map((k) => ({ project_id: projectId, ...wiMap.get(k)!, section: 'ince', sort_order: wiKeys.indexOf(k) })))
        .select('id,name,category'),
      'İmalat kalemleri'
    );
    (rows as { id: string; name: string; category: string | null }[]).forEach((r) =>
      wiIds.set(itemKey(r.name, r.category), r.id)
    );
  }
  log(`${wiIds.size} imalat kalemi eklendi.`);

  // Bloklar
  const blockRows = await must(
    supabase
      .from('blocks')
      .insert(data.blocks.map((b, i) => ({ project_id: projectId, name: b.name, floors: b.floors, sort_order: i })))
      .select('id,name'),
    'Bloklar'
  );
  const blockIds = new Map((blockRows as { id: string; name: string }[]).map((r) => [r.name, r.id]));

  // İlerleme kayıtları (ağırlık blok bazında saklanır — Excel ile birebir hesap için)
  const seen = new Set<string>();
  const entries = data.blocks.flatMap((b) =>
    b.items.flatMap((it) =>
      Object.entries(it.floorRates)
        .map(([floor, rate]) => ({
          project_id: projectId,
          block_id: blockIds.get(b.name)!,
          work_item_id: wiIds.get(itemKey(it.name, it.category))!,
          floor_name: floor,
          completion_rate: rate,
          weight: it.weight,
        }))
        .filter((e) => {
          const k = `${e.block_id}|${e.work_item_id}|${e.floor_name}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        })
    )
  );
  let done = 0;
  for (const part of chunk(entries, 500)) {
    await must(supabase.from('progress_entries').insert(part), 'İlerleme kayıtları');
    done += part.length;
    log(`İlerleme kayıtları: ${done}/${entries.length}`);
  }

  if (data.contracts.length)
    await must(
      supabase.from('contracts').insert(data.contracts.map((c) => ({ ...c, project_id: projectId }))),
      'Sözleşmeler'
    );

  const notes = data.notes
    .filter((n) => blockIds.has(n.blockName))
    .map((n) => ({ project_id: projectId, block_id: blockIds.get(n.blockName)!, note_type: n.note_type, content: n.content }));
  if (notes.length) await must(supabase.from('block_notes').insert(notes), 'Blok notları');

  if (data.snapshots.length)
    await must(
      supabase.from('weekly_snapshots').insert(data.snapshots.map((s) => ({ ...s, project_id: projectId }))),
      'Haftalık özet'
    );

  await ensureStandardWorkItems(
    supabase,
    projectId,
    wiKeys.map((k, idx) => ({
      id: wiIds.get(k)!,
      project_id: projectId,
      code: null,
      name: wiMap.get(k)!.name,
      category: wiMap.get(k)!.category,
      section: 'ince',
      unit: null,
      weight: wiMap.get(k)!.weight,
      sort_order: idx,
    }))
  );

  log(`Tamamlandı: ${data.blocks.length} blok, ${entries.length} kayıt, ${data.contracts.length} sözleşme, ${notes.length} not.`);
  return projectId;
}

/** Excel'deki iki blok setini ayırır: harf bloklar (A–H) + saha alanları ana proje, numaralı bloklar ayrı proje. */
export function splitProjects(data: ParsedProjectData): ({ name: string } & ImportPayload)[] {
  const isNumbered = (n: string) => /^\d+\s*\.\s*BLOK$/i.test(n.trim()) || /^PROJE\d+/i.test(n.trim());
  const numbered = data.blocks.filter((b) => isNumbered(b.name));
  const main = data.blocks.filter((b) => !isNumbered(b.name));
  const result: ({ name: string } & ImportPayload)[] = [];
  if (main.length)
    result.push({ name: data.projectName, blocks: main, contracts: data.contracts, notes: data.notes, snapshots: data.snapshots });
  if (numbered.length)
    result.push({ name: `${data.projectName} (1–5 Blok Seti)`, blocks: numbered, contracts: [], notes: [], snapshots: [] });
  return result;
}
