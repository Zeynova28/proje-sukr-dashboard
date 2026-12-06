'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  supabase,
  fetchAll,
  Project,
  Block,
  WorkItem,
  WorkSection,
  ProgressEntry,
  Contract,
  BlockNote,
  WeeklySnapshot,
} from '@/lib/supabase';
import { importProject } from '@/lib/importProject';
import {
  ALL_SECTION_TABS,
  ensureStandardWorkItems,
  isOtherBlockName,
  isSingleFloorSection,
  OTHER_SECTION_TABS,
  SECTION_TABS,
} from '@/lib/workItemTemplates';
import { AppShell } from '@/components/layout/AppShell';
import { NAV_ITEMS, type DashboardTab } from '@/components/layout/Sidebar';
import { PlanGuard } from '@/components/auth/PlanGuard';
import type { Profile } from '@/lib/supabase';
import { KpiGrid } from '@/components/dashboard/KpiGrid';
import { BlockOverview } from '@/components/dashboard/BlockOverview';
import {
  ProgressMatrix,
  type NewWorkItemInput,
  type UpdateWorkItemInput,
} from '@/components/dashboard/ProgressMatrix';
import { WeeklyComparison } from '@/components/dashboard/WeeklyComparison';
import { ContractsTable, type ContractInput } from '@/components/dashboard/ContractsTable';
import { CostBudgetView } from '@/components/dashboard/CostBudgetView';
import { ProcurementView } from '@/components/dashboard/ProcurementView';
import { AgendaView } from '@/components/dashboard/AgendaView';
import { AgencyManagementView } from '@/components/dashboard/AgencyManagementView';
import { ProjectOverviewDiary } from '@/components/dashboard/ProjectOverviewDiary';
import { TasksView } from '@/components/dashboard/TasksView';
import { SupportTicketsView } from '@/components/dashboard/SupportTicketsView';
import { ProjectTrackingView } from '@/components/dashboard/ProjectTrackingView';

const STORAGE_PROJECT_KEY = 'proje_sukr_project_id';
const STORAGE_BLOCK_KEY = 'proje_sukr_block_id';
const STORAGE_SECTION_KEY = 'proje_sukr_matrix_section';

const TAB_SLUGS: Partial<Record<DashboardTab, string>> = {
  overview: 'overview',
  panel: 'panel',
  tasks: 'gorevler',
  support: 'destek',
  planner: 'plan-editoru',
  matrix: 'matris',
  weekly: 'haftalik',
  contracts: 'sozlesmeler',
  cost: 'maliyet',
  procurement: 'satin-alma',
  agenda: 'ajanda',
  agency: 'ajans',
};

export function DashboardView({
  activeTab,
  projectCode,
}: {
  activeTab: DashboardTab;
  projectCode?: string;
}) {
  return (
    <PlanGuard>
      {(profile) => (
        <DashboardContent activeTab={activeTab} projectCode={projectCode} profile={profile} />
      )}
    </PlanGuard>
  );
}

function DashboardContent({
  activeTab,
  projectCode,
  profile,
}: {
  activeTab: DashboardTab;
  projectCode?: string;
  profile: Profile;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [notes, setNotes] = useState<BlockNote[]>([]);
  const [snapshots, setSnapshots] = useState<WeeklySnapshot[]>([]);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<WorkSection>('kaba');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [headerSearch, setHeaderSearch] = useState('');
  const [addItemModalOpen, setAddItemModalOpen] = useState(false);
  const [addContractModalOpen, setAddContractModalOpen] = useState(false);
  const [addProcurementModalOpen, setAddProcurementModalOpen] = useState(false);
  const [addAgendaModalOpen, setAddAgendaModalOpen] = useState(false);
  const [addAgencyModalOpen, setAddAgencyModalOpen] = useState(false);

  const closeAddItemModal = useCallback(() => setAddItemModalOpen(false), []);
  const closeAddContractModal = useCallback(() => setAddContractModalOpen(false), []);
  const closeAddProcurementModal = useCallback(() => setAddProcurementModalOpen(false), []);
  const closeAddAgendaModal = useCallback(() => setAddAgendaModalOpen(false), []);
  const closeAddAgencyModal = useCallback(() => setAddAgencyModalOpen(false), []);

  const selectProject = useCallback((id: string | null) => {
    setProjectId(id);
    if (typeof window !== 'undefined') {
      if (id) window.sessionStorage.setItem(STORAGE_PROJECT_KEY, id);
      else window.sessionStorage.removeItem(STORAGE_PROJECT_KEY);
    }
  }, []);

  const selectSection = useCallback((sec: WorkSection) => {
    setActiveSection(sec);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(STORAGE_SECTION_KEY, sec);
    }
  }, []);

  const selectBlock = useCallback(
    (id: string | null) => {
      setBlockId(id);
      if (typeof window !== 'undefined') {
        if (id) window.sessionStorage.setItem(STORAGE_BLOCK_KEY, id);
        else window.sessionStorage.removeItem(STORAGE_BLOCK_KEY);
      }
      const targetBlock = blocks.find((b) => b.id === id);
      if (targetBlock) {
        const isOther = isOtherBlockName(targetBlock.name);
        if (isOther && !OTHER_SECTION_TABS.some((t) => t.id === activeSection)) {
          selectSection('sosyal_tesis');
        } else if (!isOther && !SECTION_TABS.some((t) => t.id === activeSection)) {
          selectSection('kaba');
        }
      }
    },
    [blocks, activeSection, selectSection]
  );

  const fetchProjects = useCallback(
    async (selectId?: string) => {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) return setStatusMsg(`Hata: ${error.message}`);
      const list = data ?? [];
      setProjects(list);

      const saved =
        typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_PROJECT_KEY) : null;

      let chosen: Project | undefined;
      if (selectId) {
        chosen = list.find((p) => p.id === selectId);
      } else if (projectCode) {
        chosen = list.find((p) => p.code === projectCode) ?? list[0];
      } else {
        chosen =
          (saved ? list.find((p) => p.id === saved) : undefined) ?? list[0];
      }

      const nextId = chosen?.id ?? null;
      selectProject(nextId);

      if (chosen?.code && chosen.code !== projectCode) {
        const slug = TAB_SLUGS[activeTab] ?? 'overview';
        router.replace(`/${chosen.code}/${slug}`);
      }
    },
    [activeTab, projectCode, router, selectProject]
  );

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

      const savedBlock = typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_BLOCK_KEY) : null;
      const nextBlockId = savedBlock && b.some((x) => x.id === savedBlock) ? savedBlock : b[0]?.id ?? null;
      setBlockId(nextBlockId);

      try {
        const added = await ensureStandardWorkItems(supabase, pid, w);
        if (added.length) setWorkItems([...w, ...added]);
      } catch (tplErr) {
        console.warn('Standart imalat kalemleri senkronize edilemedi:', tplErr);
      }
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const savedSec = typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_SECTION_KEY) : null;
    const id = setTimeout(() => {
      if (
        savedSec &&
        ALL_SECTION_TABS.some((tab) => tab.id === savedSec)
      ) {
        setActiveSection(savedSec as WorkSection);
      }
      void fetchProjects();
    }, 0);
    return () => clearTimeout(id);
  }, [fetchProjects]);

  useEffect(() => {
    if (!projectId) return;
    const id = setTimeout(() => {
      void fetchDetails(projectId);
    }, 0);
    return () => clearTimeout(id);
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
      selectProject(id);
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
    selectProject(null);
    fetchProjects();
  };

  const toggleCell = async (
    entry: ProgressEntry | undefined,
    bId: string,
    wiId: string,
    floor: string
  ) => {
    if (!projectId) return;
    const done = entry ? Number(entry.completion_rate) >= 1 : false;
    const next = done ? 0 : 1;

    if (entry) {
      const nowIso = new Date().toISOString();
      setEntries((prev) =>
        prev.map((p) =>
          p.id === entry.id ? { ...p, completion_rate: next, recorded_at: nowIso } : p
        )
      );
      const { error } = await supabase
        .from('progress_entries')
        .update({ completion_rate: next, recorded_at: nowIso })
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

  const handleAddWorkItem = async (input: NewWorkItemInput): Promise<boolean> => {
    if (!projectId) return false;
    try {
      const secItems = workItems.filter((w) => (w.section ?? 'ince') === activeSection);
      const maxOrder = workItems.reduce((m, w) => Math.max(m, w.sort_order ?? 0), 0);
      const { data, error } = await supabase
        .from('work_items')
        .insert({
          project_id: projectId,
          code: String(secItems.length + 1),
          name: input.name,
          unit: input.unit,
          category: input.category,
          section: activeSection,
          weight: input.weight,
          sort_order: maxOrder + 1,
        })
        .select('*')
        .single();
      if (error) throw error;

      const created = data as WorkItem;
      setWorkItems((prev) => [...prev, created]);

      if (selectedBlock) {
        const targetFloor = selectedBlock.floors[0] || 'TAMAMLANMA';
        const { data: entryData, error: entryErr } = await supabase
          .from('progress_entries')
          .insert({
            project_id: projectId,
            block_id: selectedBlock.id,
            work_item_id: created.id,
            floor_name: targetFloor,
            completion_rate: 0,
            weight: input.weight,
          })
          .select('*')
          .single();
        if (entryErr) throw entryErr;
        if (entryData) setEntries((prev) => [...prev, entryData as ProgressEntry]);
      }

      setStatusMsg(`"${created.name}" kalemi eklendi.`);
      return true;
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
      return false;
    }
  };

  const handleUpdateWorkItem = async (item: WorkItem, input: UpdateWorkItemInput): Promise<boolean> => {
    try {
      const { error } = await supabase.from('work_items').update(input).eq('id', item.id);
      if (error) throw error;

      const { error: entryErr } = await supabase
        .from('progress_entries')
        .update({ weight: input.weight })
        .eq('work_item_id', item.id);
      if (entryErr) throw entryErr;

      setWorkItems((prev) => prev.map((w) => (w.id === item.id ? { ...w, ...input } : w)));
      setEntries((prev) => prev.map((e) => (e.work_item_id === item.id ? { ...e, weight: input.weight } : e)));
      setStatusMsg(`"${input.name}" güncellendi.`);
      return true;
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
      return false;
    }
  };

  const handleDeleteWorkItem = async (item: WorkItem): Promise<boolean> => {
    if (!confirm(`"${item.name}" imalat kalemi ve buna bağlı ilerleme kayıtları silinsin mi?`)) return false;
    try {
      const { error: entryErr } = await supabase.from('progress_entries').delete().eq('work_item_id', item.id);
      if (entryErr) throw entryErr;
      const { error } = await supabase.from('work_items').delete().eq('id', item.id);
      if (error) throw error;

      setWorkItems((prev) => prev.filter((w) => w.id !== item.id));
      setEntries((prev) => prev.filter((e) => e.work_item_id !== item.id));
      setStatusMsg(`"${item.name}" silindi.`);
      return true;
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
      return false;
    }
  };

  const entryIndex = useMemo(() => {
    const m = new Map<string, ProgressEntry>();
    entries.forEach((e) => m.set(`${e.block_id}|${e.work_item_id}|${e.floor_name}`, e));
    return m;
  }, [entries]);

  const blockInceIds = useMemo(() => {
    const map = new Map<string, Set<string>>();
    entries.forEach((e) => {
      if (!map.has(e.block_id)) map.set(e.block_id, new Set());
      map.get(e.block_id)!.add(e.work_item_id);
    });
    return map;
  }, [entries]);

  const getBlockSectionItems = useCallback(
    (bId: string, sec: WorkSection) => {
      const ids = blockInceIds.get(bId);
      if (!ids) return [];
      return workItems.filter((w) => (w.section ?? 'ince') === sec && ids.has(w.id));
    },
    [workItems, blockInceIds]
  );

  const calcSectionProgress = useCallback(
    (b: Block, items: WorkItem[], sec: WorkSection) => {
      let done = 0;
      let total = 0;
      const singleFloor = isSingleFloorSection(sec);
      const targetFloors = singleFloor
        ? [b.floors[0] || 'TAMAMLANMA']
        : b.floors;

      items.forEach((wi) => {
        const firstEntryWeight = b.floors.length
          ? entryIndex.get(`${b.id}|${wi.id}|${b.floors[0]}`)?.weight
          : undefined;
        const w = Number(firstEntryWeight ?? wi.weight ?? 1);
        targetFloors.forEach((fl) => {
          const rate = Number(entryIndex.get(`${b.id}|${wi.id}|${fl}`)?.completion_rate ?? 0);
          total += w;
          done += w * rate;
        });
      });
      return { progress: total ? done / total : 0, done, total };
    },
    [entryIndex]
  );

  const blockStats = useMemo(() => {
    const SECTION_WEIGHTS: Record<WorkSection, number> = {
      hafriyat: 0.08,
      temel: 0.1,
      kaba: 0.22,
      duvar: 0.1,
      cati: 0.08,
      mekanik: 0.14,
      ince: 0.18,
      elektrik: 0.1,
      sosyal_tesis: 0.25,
      peyzaj: 0.25,
      cevre_duzenleme: 0.25,
      otopark: 0.25,
    };
    return blocks.map((b) => {
      const sectionProgress: Record<WorkSection, number> = {
        hafriyat: 0,
        temel: 0,
        kaba: 0,
        duvar: 0,
        cati: 0,
        mekanik: 0,
        ince: 0,
        elektrik: 0,
        sosyal_tesis: 0,
        peyzaj: 0,
        cevre_duzenleme: 0,
        otopark: 0,
      };
      let total = 0;
      let populatedSum = 0;
      let populatedCount = 0;
      const blockItemIds = blockInceIds.get(b.id);
      const activeTabsForBlock = isOtherBlockName(b.name) ? OTHER_SECTION_TABS : SECTION_TABS;

      ALL_SECTION_TABS.forEach(({ id: sec }) => {
        const secItems = getBlockSectionItems(b.id, sec);
        const res = calcSectionProgress(b, secItems, sec);
        sectionProgress[sec] = res.progress;
        total += res.total;
        if (blockItemIds) {
          const blockOnlyItems = secItems.filter((wi) => blockItemIds.has(wi.id));
          if (blockOnlyItems.length > 0) {
            const blockRes = calcSectionProgress(b, blockOnlyItems, sec);
            populatedSum += blockRes.progress;
            populatedCount++;
          }
        }
      });
      const progress = activeTabsForBlock.reduce(
        (sum, { id: sec }) => sum + sectionProgress[sec] * SECTION_WEIGHTS[sec],
        0
      );
      const activeProgress = populatedCount > 0 ? populatedSum / populatedCount : 0;
      return { ...b, progress, activeProgress, total, sectionProgress };
    });
  }, [blocks, calcSectionProgress, getBlockSectionItems, blockInceIds]);

  const overall = useMemo(() => {
    return blockStats.length
      ? blockStats.reduce((s, b) => s + b.progress, 0) / blockStats.length
      : 0;
  }, [blockStats]);

  const selectedBlock = blocks.find((b) => b.id === blockId);
  const selectedBlockStats = blockStats.find((b) => b.id === blockId);

  useEffect(() => {
    if (!selectedBlock) return;
    const isOther = isOtherBlockName(selectedBlock.name);
    if (isOther && !OTHER_SECTION_TABS.some((t) => t.id === activeSection)) {
      const id = setTimeout(() => selectSection('sosyal_tesis'), 0);
      return () => clearTimeout(id);
    }
    if (!isOther && !SECTION_TABS.some((t) => t.id === activeSection)) {
      const id = setTimeout(() => selectSection('kaba'), 0);
      return () => clearTimeout(id);
    }
  }, [selectedBlock, activeSection, selectSection]);

  const sectionItems = useMemo(() => {
    if (!selectedBlock) return [];
    return getBlockSectionItems(selectedBlock.id, activeSection);
  }, [selectedBlock, activeSection, getBlockSectionItems]);

  const sectionCounts = useMemo<Record<WorkSection, number>>(() => {
    if (!selectedBlock) {
      return {
        hafriyat: 0,
        temel: 0,
        kaba: 0,
        duvar: 0,
        cati: 0,
        mekanik: 0,
        ince: 0,
        elektrik: 0,
        sosyal_tesis: 0,
        peyzaj: 0,
        cevre_duzenleme: 0,
        otopark: 0,
      };
    }
    return {
      hafriyat: getBlockSectionItems(selectedBlock.id, 'hafriyat').length,
      temel: getBlockSectionItems(selectedBlock.id, 'temel').length,
      kaba: getBlockSectionItems(selectedBlock.id, 'kaba').length,
      duvar: getBlockSectionItems(selectedBlock.id, 'duvar').length,
      cati: getBlockSectionItems(selectedBlock.id, 'cati').length,
      mekanik: getBlockSectionItems(selectedBlock.id, 'mekanik').length,
      ince: getBlockSectionItems(selectedBlock.id, 'ince').length,
      elektrik: getBlockSectionItems(selectedBlock.id, 'elektrik').length,
      sosyal_tesis: getBlockSectionItems(selectedBlock.id, 'sosyal_tesis').length,
      peyzaj: getBlockSectionItems(selectedBlock.id, 'peyzaj').length,
      cevre_duzenleme: getBlockSectionItems(selectedBlock.id, 'cevre_duzenleme').length,
      otopark: getBlockSectionItems(selectedBlock.id, 'otopark').length,
    };
  }, [selectedBlock, getBlockSectionItems]);

  const handleAddContract = async (input: ContractInput) => {
    if (!projectId) return;
    const { data, error } = await supabase
      .from('contracts')
      .insert({
        project_id: projectId,
        contractor_name: input.contractor_name,
        scope: input.scope,
        phone: input.phone || null,
        amount: input.amount,
        paid_amount: input.paid_amount,
        status: input.status,
      })
      .select()
      .single();
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    if (data) setContracts((prev) => [...prev, data as Contract]);
  };

  const handleUpdateContract = async (id: string, input: ContractInput) => {
    const { data, error } = await supabase
      .from('contracts')
      .update({
        contractor_name: input.contractor_name,
        scope: input.scope,
        phone: input.phone || null,
        amount: input.amount,
        paid_amount: input.paid_amount,
        status: input.status,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    if (data) setContracts((prev) => prev.map((c) => (c.id === id ? (data as Contract) : c)));
  };

  const handleDeleteContract = async (id: string) => {
    const { error } = await supabase.from('contracts').delete().eq('id', id);
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    setContracts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveBlockNotes = async (bId: string, ongoing: string[], planned: string[]) => {
    if (!projectId) return;
    const { error: delErr } = await supabase.from('block_notes').delete().eq('block_id', bId);
    if (delErr) return setStatusMsg(`Hata: ${delErr.message}`);

    const rows = [
      ...ongoing.slice(0, 3).map((content) => ({
        project_id: projectId,
        block_id: bId,
        note_type: 'ongoing' as const,
        content,
      })),
      ...planned.slice(0, 2).map((content) => ({
        project_id: projectId,
        block_id: bId,
        note_type: 'planned' as const,
        content,
      })),
    ];

    let inserted: BlockNote[] = [];
    if (rows.length > 0) {
      const { data, error: insErr } = await supabase.from('block_notes').insert(rows).select();
      if (insErr) return setStatusMsg(`Hata: ${insErr.message}`);
      inserted = (data ?? []) as BlockNote[];
    }

    setNotes((prev) => [...prev.filter((n) => n.block_id !== bId), ...inserted]);
  };

  const activeProject = projects.find((p) => p.id === projectId);
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <AppShell
      title={activeNav?.label ?? 'Şantiye Paneli'}
      subtitle={
        activeTab === 'procurement'
          ? `${activeProject?.name ?? 'Proje seçin'} · Saha ve teknik ofis satın alma talepleri`
          : activeProject?.name ?? 'Proje seçin'
      }
      activeTab={activeTab}
      onSelectTab={(t) => {
        if (t === 'depo') {
          router.push('/materials/overview');
          return;
        }
        if (
          [
            'hakedis',
            'butce',
            'satinalma',
            'saha',
            'teknik-ofis',
            'ihale',
            'finans',
            'ik-puantaj',
            'kalite-isg',
            'satis',
            'raporlama',
          ].includes(t)
        ) {
          router.push(`/moduller/${t}`);
          return;
        }
        if (t === 'admin') {
          router.push('/admin');
          return;
        }
        const code = activeProject?.code ?? projectCode;
        const slug = TAB_SLUGS[t] ?? 'overview';
        router.push(code ? `/${code}/${slug}` : `/${slug}`);
      }}
      projects={projects}
      projectId={projectId}
      onSelectProject={(id) => {
        selectProject(id);
        const next = projects.find((p) => p.id === id);
        if (next?.code) {
          const slug = TAB_SLUGS[activeTab] ?? 'overview';
          router.push(`/${next.code}/${slug}`);
        }
      }}
      onCreateProject={handleCreateProject}
      onDeleteProject={handleDeleteProject}
      profile={profile}
      onSignOut={async () => {
        await supabase.auth.signOut();
        router.replace('/giris');
      }}
      headerAction={
        <div className="flex items-center gap-2">
          {(activeTab === 'panel' ||
            activeTab === 'matrix' ||
            activeTab === 'contracts' ||
            activeTab === 'procurement' ||
            activeTab === 'agenda' ||
            activeTab === 'agency') && (
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder={
                  activeTab === 'panel'
                    ? 'Blok ara...'
                    : activeTab === 'matrix'
                    ? 'İmalat kalemi ara...'
                    : activeTab === 'contracts'
                    ? 'Taşeron, kapsam ara...'
                    : activeTab === 'procurement'
                    ? 'Talep no, başlık, kalem ara...'
                    : activeTab === 'agency'
                    ? 'Üye, pozisyon, rol ara...'
                    : 'Günlük iş, malzeme ara...'
                }
                className="h-8 w-48 lg:w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>
          )}

          {activeTab === 'matrix' && (
            <Button variant="default" size="sm" onClick={() => setAddItemModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              İmalat Kalemi Ekle
            </Button>
          )}
          {activeTab === 'contracts' && (
            <Button variant="default" size="sm" onClick={() => setAddContractModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Sözleşme Ekle
            </Button>
          )}
          {activeTab === 'procurement' && (
            <Button
              size="sm"
              onClick={() => setAddProcurementModalOpen(true)}
              className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Yeni Talep
            </Button>
          )}
          {activeTab === 'agenda' && (
            <Button variant="default" size="sm" onClick={() => setAddAgendaModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Günlük Ekle
            </Button>
          )}
          {activeTab === 'agency' && (
            <Button variant="default" size="sm" onClick={() => setAddAgencyModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Üye Ekle
            </Button>
          )}
        </div>
      }
    >
      {statusMsg && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs text-zinc-700 dark:text-zinc-300 shadow-xs">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100">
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

      {activeTab === 'panel' && (
        <KpiGrid
          overall={overall}
          overallSubtitle="Ağırlıklı ortalama"
          blockCount={blocks.length}
          workItemCount={workItems.length}
          entryCount={entries.length}
          contracts={contracts}
        />
      )}

      {activeTab === 'overview' && (
        <ProjectOverviewDiary
          projectId={projectId}
          projectName={activeProject?.name ?? 'Proje'}
          overallProgress={overall}
          blockStats={blockStats}
          workItems={workItems}
          entries={entries}
        />
      )}

      {activeTab === 'tasks' && (
        <TasksView
          projectId={projectId}
          blocks={blocks}
          defaultAssignee={profile.full_name || profile.email}
        />
      )}

      {activeTab === 'support' && (
        <SupportTicketsView projectId={projectId} profile={profile} />
      )}

      {activeTab === 'planner' && (
        <ProjectTrackingView
          projectId={projectId}
          blocks={blockStats}
          overall={overall}
          onNavigateToMatrix={(bId, sec) => {
            selectBlock(bId);
            if (sec) selectSection(sec);
            const code = activeProject?.code ?? projectCode;
            router.push(code ? `/${code}/matris` : '/matris');
          }}
        />
      )}

      {activeTab === 'panel' && (
        <BlockOverview
          blockStats={
            headerSearch.trim()
              ? blockStats.filter((b) =>
                  b.name.toLowerCase().includes(headerSearch.trim().toLowerCase())
                )
              : blockStats
          }
          notes={notes}
          onSaveBlockNotes={handleSaveBlockNotes}
          onGoToMatrix={(id) => {
            selectBlock(id);
            const code = activeProject?.code ?? projectCode;
            router.push(code ? `/${code}/matris` : '/matris');
          }}
        />
      )}

      {activeTab === 'matrix' && (
        <ProgressMatrix
          blocks={blocks}
          selectedBlock={selectedBlock}
          blockId={blockId}
          blockProgress={selectedBlockStats?.progress ?? 0}
          sectionProgress={
            selectedBlockStats?.sectionProgress ?? {
              hafriyat: 0,
              temel: 0,
              kaba: 0,
              duvar: 0,
              cati: 0,
              mekanik: 0,
              ince: 0,
              elektrik: 0,
              sosyal_tesis: 0,
              peyzaj: 0,
              cevre_duzenleme: 0,
              otopark: 0,
            }
          }
          sectionCounts={sectionCounts}
          activeSection={activeSection}
          onSelectSection={selectSection}
          sectionItems={sectionItems}
          allWorkItems={workItems}
          entryIndex={entryIndex}
          onSelectBlock={selectBlock}
          onToggleCell={toggleCell}
          onAddWorkItem={handleAddWorkItem}
          onUpdateWorkItem={handleUpdateWorkItem}
          onDeleteWorkItem={handleDeleteWorkItem}
          searchQuery={headerSearch}
          addModalOpen={addItemModalOpen}
          onCloseAddModal={closeAddItemModal}
        />
      )}

      {activeTab === 'weekly' && <WeeklyComparison blockStats={blockStats} snapshots={snapshots} />}

      {activeTab === 'contracts' && (
        <ContractsTable
          contracts={contracts}
          searchQuery={headerSearch}
          addModalOpen={addContractModalOpen}
          onCloseAddModal={closeAddContractModal}
          onAddContract={handleAddContract}
          onUpdateContract={handleUpdateContract}
          onDeleteContract={handleDeleteContract}
        />
      )}

      {activeTab === 'cost' && (
        <CostBudgetView
          project={activeProject}
          blocks={blocks}
          contracts={contracts}
          onAddContract={handleAddContract}
          onUpdateContract={handleUpdateContract}
          onDeleteContract={handleDeleteContract}
        />
      )}

      {activeTab === 'procurement' && (
        <ProcurementView
          project={activeProject}
          blocks={blocks}
          searchQuery={headerSearch}
          addModalOpen={addProcurementModalOpen}
          onCloseAddModal={closeAddProcurementModal}
        />
      )}

      {activeTab === 'agenda' && (
        <AgendaView
          project={activeProject}
          searchQuery={headerSearch}
          addModalOpen={addAgendaModalOpen}
          onCloseAddModal={closeAddAgendaModal}
        />
      )}

      {activeTab === 'agency' && (
        <AgencyManagementView
          project={activeProject}
          blocks={blocks}
          profile={profile}
          searchQuery={headerSearch}
          addModalOpen={addAgencyModalOpen}
          onCloseAddModal={closeAddAgencyModal}
        />
      )}
    </AppShell>
  );
}
