'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  supabase,
  fetchAll,
  Project,
  Block,
  WorkItem,
  ProgressEntry,
  Contract,
  BlockNote,
  WeeklySnapshot,
} from '@/lib/supabase';
import { importProject } from '@/lib/importProject';
import { Navbar } from '@/components/dashboard/Navbar';
import { KpiGrid } from '@/components/dashboard/KpiGrid';
import { BlockOverview } from '@/components/dashboard/BlockOverview';
import { ProgressMatrix } from '@/components/dashboard/ProgressMatrix';
import { WeeklyComparison } from '@/components/dashboard/WeeklyComparison';
import { ContractsTable } from '@/components/dashboard/ContractsTable';

type Tab = 'overview' | 'matrix' | 'weekly' | 'contracts';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Blok Bazlı İlerleme' },
  { id: 'matrix', label: 'Blok × Kat İmalat Matrisi' },
  { id: 'weekly', label: 'Haftalık Karşılaştırma' },
  { id: 'contracts', label: 'Sözleşmeler & Taşeronlar' },
];

export default function ConstructionDashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [notes, setNotes] = useState<BlockNote[]>([]);
  const [snapshots, setSnapshots] = useState<WeeklySnapshot[]>([]);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchProjects = useCallback(async (selectId?: string) => {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    setProjects(data ?? []);
    setProjectId((cur) => selectId ?? (cur && data?.some((p) => p.id === cur) ? cur : data?.[0]?.id ?? null));
  }, []);

  const fetchDetails = useCallback(async (pid: string) => {
    setLoading(true);
    try {
      const [b, w, e, c, n, s] = await Promise.all([
        fetchAll<Block>('blocks', pid, 'sort_order'),
        fetchAll<WorkItem>('work_items', pid, 'sort_order'),
        fetchAll<ProgressEntry>('progress_entries', pid),
        fetchAll<Contract>('contracts', pid, 'created_at'),
        fetchAll<BlockNote>('block_notes', pid, 'created_at'),
        fetchAll<WeeklySnapshot>('weekly_snapshots', pid, 'snapshot_date'),
      ]);
      setBlocks(b);
      setWorkItems(w);
      setEntries(e);
      setContracts(c);
      setNotes(n);
      setSnapshots(s);
      setBlockId(b[0]?.id ?? null);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    if (projectId) fetchDetails(projectId);
  }, [projectId, fetchDetails]);

  const handleCreateProject = async () => {
    const name = prompt('Yeni İnşaat Projesi Adı:');
    if (!name) return;
    setLoading(true);
    const floors = ['BODRUM KAT', 'ZEMİN KAT', '1.KAT', '2.KAT', 'ÇATI KATI'];
    const items = [
      'TUĞLA DUVAR',
      'CEPHE KARA SIVA',
      'MANTOLAMA',
      'ELEKTRİK DAİRE İÇİ BORULAMA',
      'MEKANİK TESİSAT',
      'ŞAP',
      'SATEN ALÇI',
      'BOYA',
    ];
    try {
      const id = await importProject(supabase, name, {
        blocks: ['A BLOK', 'B BLOK'].map((bn) => ({
          name: bn,
          floors,
          items: items.map((it) => ({
            name: it,
            category: null,
            weight: 1,
            floorRates: Object.fromEntries(floors.map((f) => [f, 0])),
          })),
        })),
        contracts: [],
        notes: [],
        snapshots: [],
      });
      await fetchProjects(id);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProject = async () => {
    const p = projects.find((x) => x.id === projectId);
    if (!p || !confirm(`"${p.name}" projesi ve tüm verileri silinsin mi?`)) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    setStatusMsg(`"${p.name}" silindi.`);
    setProjectId(null);
    fetchProjects();
  };

  const toggleCell = async (
    entry: ProgressEntry | undefined,
    bId: string,
    wiId: string,
    floor: string
  ) => {
    if (!projectId) return;
    const cur = entry ? Number(entry.completion_rate) : 0;
    const next = cur === 0 ? 0.5 : cur < 1 ? 1 : 0;

    if (entry) {
      setEntries((prev) => prev.map((p) => (p.id === entry.id ? { ...p, completion_rate: next } : p)));
      const { error } = await supabase
        .from('progress_entries')
        .update({ completion_rate: next })
        .eq('id', entry.id);
      if (error) setStatusMsg(`Hata: ${error.message}`);
    } else {
      const wi = workItems.find((w) => w.id === wiId);
      const { data, error } = await supabase
        .from('progress_entries')
        .insert({
          project_id: projectId,
          block_id: bId,
          work_item_id: wiId,
          floor_name: floor,
          completion_rate: next,
          weight: wi?.weight ?? 1,
        })
        .select()
        .single();
      if (error) setStatusMsg(`Hata: ${error.message}`);
      if (data) setEntries((prev) => [...prev, data]);
    }
  };

  const entryIndex = useMemo(() => {
    const m = new Map<string, ProgressEntry>();
    entries.forEach((e) => m.set(`${e.block_id}|${e.work_item_id}|${e.floor_name}`, e));
    return m;
  }, [entries]);

  const blockStats = useMemo(() => {
    return blocks.map((b) => {
      let done = 0;
      let total = 0;
      entries.forEach((e) => {
        if (e.block_id !== b.id) return;
        const w = Number(e.weight ?? 1);
        total += w;
        done += w * Number(e.completion_rate);
      });
      return { ...b, progress: total ? done / total : 0, total };
    });
  }, [blocks, entries]);

  const overall = useMemo(() => {
    const t = blockStats.reduce((s, b) => s + b.total, 0);
    return t ? blockStats.reduce((s, b) => s + b.progress * b.total, 0) / t : 0;
  }, [blockStats]);

  const selectedBlock = blocks.find((b) => b.id === blockId);
  const blockItems = useMemo(() => {
    if (!selectedBlock) return [];
    const ids = new Set(entries.filter((e) => e.block_id === selectedBlock.id).map((e) => e.work_item_id));
    return workItems.filter((w) => ids.has(w.id));
  }, [selectedBlock, entries, workItems]);

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950">
      <Navbar
        projects={projects}
        projectId={projectId}
        onSelectProject={setProjectId}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {statusMsg && (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-xs text-zinc-700 shadow-xs">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="text-zinc-400 hover:text-zinc-900">
              Kapat
            </button>
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            Veriler yükleniyor...
          </div>
        )}

        <KpiGrid
          overall={overall}
          blockCount={blocks.length}
          workItemCount={workItems.length}
          entryCount={entries.length}
          contracts={contracts}
        />

        <div className="flex gap-1 overflow-x-auto border-b border-zinc-200">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === t.id
                  ? 'border-zinc-900 text-zinc-950'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <BlockOverview
            blockStats={blockStats}
            notes={notes}
            onSelectBlock={(id) => {
              setBlockId(id);
              setTab('matrix');
            }}
          />
        )}

        {tab === 'matrix' && (
          <ProgressMatrix
            blocks={blocks}
            selectedBlock={selectedBlock}
            blockId={blockId}
            blockProgress={blockStats.find((b) => b.id === blockId)?.progress ?? 0}
            blockItems={blockItems}
            entryIndex={entryIndex}
            onSelectBlock={setBlockId}
            onToggleCell={toggleCell}
          />
        )}

        {tab === 'weekly' && <WeeklyComparison blockStats={blockStats} snapshots={snapshots} />}

        {tab === 'contracts' && <ContractsTable contracts={contracts} />}
      </main>
    </div>
  );
}
