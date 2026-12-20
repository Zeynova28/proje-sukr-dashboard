'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  Download01Icon,
  PrinterIcon,
  RefreshIcon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Widget } from '@/components/ui/widget';
import { supabase, type Block, type Contract, type Project } from '@/lib/supabase';
import {
  BUDGET_MENU_ITEMS,
  type AnalysisComponentType,
  type BudgetAuditLog,
  type BudgetCostEntry,
  type BudgetOverheadAllocation,
  type BudgetPosition,
  type BudgetPositionAnalysis,
  type BudgetRevision,
  type BudgetSubTab,
  type BudgetVersion,
  type FinancialStage,
  type OverheadAllocationMethod,
  type SourceModule,
} from '@/lib/budgetPozTypes';
import { computeAllPozMetrics, computeProjectSummary } from '@/lib/budgetPozCalc';
import {
  createBudgetRevision,
  createBudgetVersion,
  createCostEntry,
  decideBudgetRevision,
  deleteAnalysisComponent,
  deleteBudgetPosition,
  deleteCostEntry,
  exportBudgetToExcel,
  fetchErpContractOptions,
  fetchLibraryPositions,
  loadBudgetBundle,
  saveAnalysisComponent,
  saveOverheadAllocations,
  syncFromHakedisIcmal,
  updateBudgetVersionStatus,
  upsertBudgetPosition,
  type ErpContractOption,
  type LibraryPositionOption,
} from '@/lib/budgetPozApi';
import {
  CostEntryModal,
  LibraryImportModal,
  PositionModal,
  RevisionModal,
  VersionModal,
} from '@/components/budget/BudgetModals';
import { BudgetOverviewPanel } from '@/components/budget/BudgetOverviewPanel';
import { BudgetPozDetailPanel } from '@/components/budget/BudgetPozDetailPanel';
import { PozYonetimiHub } from '@/components/poz/PozYonetimiHub';
import {
  ForecastEacPanel,
  OverheadPanel,
  PozBudgetTablePanel,
  ProfitabilityPanel,
  ProjectVersionsPanel,
  ReportsAndAuditPanel,
  RevisionsPanel,
  SourceCostEntriesPanel,
} from '@/components/budget/BudgetManagementPanels';
import type { ContractInput } from './ContractsTable';

interface CostBudgetViewProps {
  project: Project | undefined;
  blocks: Block[];
  contracts: Contract[];
  onAddContract: (input: ContractInput) => Promise<void>;
  onUpdateContract: (id: string, input: ContractInput) => Promise<void>;
  onDeleteContract: (id: string) => Promise<void>;
}

export function CostBudgetView({
  project,
  contracts,
}: CostBudgetViewProps) {
  const [activeTab, setActiveTab] = useState<BudgetSubTab>('genel');
  const [selectedPozId, setSelectedPozId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [versions, setVersions] = useState<BudgetVersion[]>([]);
  const [positions, setPositions] = useState<BudgetPosition[]>([]);
  const [analyses, setAnalyses] = useState<BudgetPositionAnalysis[]>([]);
  const [entries, setEntries] = useState<BudgetCostEntry[]>([]);
  const [revisions, setRevisions] = useState<BudgetRevision[]>([]);
  const [allocations, setAllocations] = useState<BudgetOverheadAllocation[]>([]);
  const [auditLogs, setAuditLogs] = useState<BudgetAuditLog[]>([]);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modallar
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<BudgetPosition | null>(null);
  const [defaultOverhead, setDefaultOverhead] = useState(false);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryDefaultPosId, setEntryDefaultPosId] = useState<string | undefined>(undefined);
  const [entryDefaultModule, setEntryDefaultModule] = useState<SourceModule>('satinalma');
  const [entryDefaultStage, setEntryDefaultStage] = useState<FinancialStage>('taahhut');

  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisionDefaultPosId, setRevisionDefaultPosId] = useState<string | undefined>(undefined);

  const [libModalOpen, setLibModalOpen] = useState(false);
  const [libItems, setLibItems] = useState<LibraryPositionOption[]>([]);
  const [erpContracts, setErpContracts] = useState<ErpContractOption[]>([]);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refresh = useCallback(async () => {
    if (!project?.id) return;
    setLoading(true);
    try {
      const [bundle, contractOpts] = await Promise.all([
        loadBudgetBundle(project.id),
        fetchErpContractOptions(project.id),
      ]);
      setErpContracts(contractOpts);
      setVersions(bundle.versions);
      setPositions(bundle.positions);
      setAnalyses(bundle.analyses);
      setEntries(bundle.entries);
      setRevisions(bundle.revisions);
      setAllocations(bundle.allocations);
      setAuditLogs(bundle.auditLogs);
      setSchemaMissing(bundle.schemaMissing);
      setLoadError(bundle.errorMessage ?? null);
      setSelectedPozId((prev) => prev || bundle.positions[0]?.id || null);
    } finally {
      setLoading(false);
    }
  }, [project?.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const currentVersion = useMemo(
    () => versions.find((v) => v.is_current) ?? versions[0] ?? null,
    [versions]
  );

  const metrics = useMemo(
    () => computeAllPozMetrics(positions, entries, allocations, analyses),
    [positions, entries, allocations, analyses]
  );

  const contractsTotal = useMemo(
    () => contracts.reduce((acc, c) => acc + Number(c.amount ?? 0), 0),
    [contracts]
  );

  const summary = useMemo(
    () =>
      computeProjectSummary(
        metrics,
        currentVersion?.contract_amount || Number(project?.approved_budget ?? 0) || contractsTotal
      ),
    [metrics, currentVersion?.contract_amount, project?.approved_budget, contractsTotal]
  );

  const existingPozCodes = useMemo(
    () => new Set(positions.map((p) => p.poz_code)),
    [positions]
  );

  const openSelectPoz = (posId: string) => {
    setSelectedPozId(posId);
    setActiveTab('poz-analiz');
  };

  const openNewEntry = (posId?: string, mod: SourceModule = 'satinalma', stage: FinancialStage = 'taahhut') => {
    if (positions.length === 0) {
      showToast('err', 'Önce en az bir poz bütçesi tanımlayın.');
      setEditingPos(null);
      setDefaultOverhead(false);
      setPosModalOpen(true);
      return;
    }
    setEntryDefaultPosId(posId || selectedPozId || positions[0]?.id);
    setEntryDefaultModule(mod);
    setEntryDefaultStage(stage);
    setEntryModalOpen(true);
  };

  const openLibraryImport = async () => {
    setLibModalOpen(true);
    const items = await fetchLibraryPositions();
    setLibItems(items);
  };

  const handleSavePosition = async (payload: Partial<BudgetPosition> & { poz_code: string; poz_name: string }) => {
    if (!project?.id) return;
    const res = await upsertBudgetPosition(
      project.id,
      { ...payload, budget_version_id: currentVersion?.id ?? null },
      editingPos?.id
    );
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', editingPos ? 'Poz güncellendi.' : 'Poz bütçeye eklendi.');
      if (res.data) setSelectedPozId(res.data.id);
      await refresh();
    }
  };

  const handleDeletePosition = async (pos: BudgetPosition) => {
    if (!project?.id) return;
    if (!confirm(`"${pos.poz_code} – ${pos.poz_name}" pozu ve bağlı tüm kayıtları silinsin mi?`)) return;
    const res = await deleteBudgetPosition(project.id, pos);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', 'Poz silindi.');
      await refresh();
    }
  };

  const handleSaveEntry = async (payload: Parameters<typeof createCostEntry>[1]) => {
    if (!project?.id) return;
    const res = await createCostEntry(project.id, payload);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', payload.over_budget_rate && payload.over_budget_rate > 0 ? 'Bütçe üstü uyarı: Kayıt onaya gönderildi.' : 'Hareket kaydedildi.');
      await refresh();
    }
  };

  const handleDeleteEntry = async (entry: BudgetCostEntry) => {
    if (!project?.id) return;
    if (!confirm(`"${entry.description}" kaydı silinsin mi?`)) return;
    const res = await deleteCostEntry(project.id, entry);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', 'Kayıt silindi.');
      await refresh();
    }
  };

  const handleCreateVersion = async (payload: Parameters<typeof createBudgetVersion>[1]) => {
    if (!project?.id) return;
    const res = await createBudgetVersion(project.id, payload);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', 'Bütçe versiyonu oluşturuldu.');
      await refresh();
    }
  };

  const handleChangeVersionStatus = async (v: BudgetVersion, status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'arsiv') => {
    if (!project?.id) return;
    const res = await updateBudgetVersionStatus(project.id, v.id, status, v.version_label);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', `${v.version_label} onaylandı.`);
      await refresh();
    }
  };

  const handleSyncHakedis = async () => {
    if (!project?.id) return;
    setSyncing(true);
    try {
      const res = await syncFromHakedisIcmal(project.id, existingPozCodes, currentVersion?.id ?? null);
      if (res.error) showToast('err', res.error);
      else showToast('ok', res.imported > 0 ? `Hakediş icmalinden ${res.imported} yeni poz aktarıldı.` : 'Aktarılacak yeni hakediş pozu bulunamadı.');
      await refresh();
    } finally {
      setSyncing(false);
    }
  };

  const handleImportLibItem = async (item: LibraryPositionOption) => {
    if (!project?.id) return;
    const cost = Number(item.unit_cost || item.unit_price || 0);
    const res = await upsertBudgetPosition(project.id, {
      budget_version_id: currentVersion?.id ?? null,
      position_library_id: item.id,
      poz_code: item.poz_no,
      poz_name: item.name,
      work_group: item.main_group || 'Kaba İnşaat',
      unit: item.unit || 'm²',
      initial_qty: 1,
      revised_qty: 1,
      initial_unit_cost: cost,
      revised_unit_cost: cost,
      revenue_unit_price: Number(item.unit_price || cost),
    });
    if (res.error) showToast('err', res.error);
    else {
      // Üç katman kuralı: project_positions snapshot + immutable position_usage_history kaydı
      void Promise.all([
        supabase.from('project_positions').insert({
          project_id: project.id,
          position_id: item.id,
          code: item.poz_no,
          description: item.name,
          unit: item.unit || 'm²',
          unit_price: Number(item.unit_price || cost),
          currency: 'TRY',
          vat_status: 'haric',
        }),
        supabase.from('position_usage_history').insert({
          position_id: item.id,
          project_id: project.id,
          project_name: project.name,
          module_name: 'butce',
          budget_version_label: currentVersion ? `v${currentVersion.version_no}` : 'v1',
          used_qty: 1,
          used_unit_price: Number(item.unit_price || cost),
          used_date: new Date().toISOString().slice(0, 10),
          approval_status: currentVersion?.status || 'taslak',
        }),
      ]);
      showToast('ok', `${item.poz_no} bütçeye eklendi ve proje poz anlık görüntüsü kaydedildi.`);
      await refresh();
    }
  };

  const handleSaveAnalysis = async (
    posId: string,
    payload: {
      component_type: AnalysisComponentType;
      component_name: string;
      unit: string;
      budget_unit_cost: number;
      actual_unit_cost: number;
      supplier_name?: string;
    }
  ) => {
    if (!project?.id) return;
    const res = await saveAnalysisComponent(project.id, posId, payload);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', 'Fiyat analizi bileşeni eklendi.');
      await refresh();
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    const res = await deleteAnalysisComponent(id);
    if (res.error) showToast('err', res.error);
    else await refresh();
  };

  const handleCreateRevision = async (
    pos: BudgetPosition,
    payload: {
      revision_type: 'miktar' | 'fiyat' | 'miktar_ve_fiyat' | 'yeni_poz' | 'kapsam_disi';
      new_qty: number;
      new_unit_cost: number;
      reason: string;
      requested_by: string;
    }
  ) => {
    if (!project?.id) return;
    const nextNo = revisions.filter((r) => r.budget_position_id === pos.id).length + 1;
    const res = await createBudgetRevision(project.id, pos, { ...payload, nextRevisionNo: nextNo });
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', 'Revizyon talebi onaya gönderildi.');
      await refresh();
    }
  };

  const handleDecideRevision = async (rev: BudgetRevision, approve: boolean, posCode: string) => {
    if (!project?.id) return;
    const res = await decideBudgetRevision(project.id, rev, approve, posCode);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', approve ? 'Revizyon onaylandı ve revize bütçeye işlendi.' : 'Revizyon reddedildi.');
      await refresh();
    }
  };

  const handleDistributeOverhead = async (
    overheadPosId: string,
    method: OverheadAllocationMethod,
    shares: { positionId: string; sharePercent: number; allocatedAmount: number }[]
  ) => {
    if (!project?.id) return;
    const res = await saveOverheadAllocations(project.id, overheadPosId, method, shares);
    if (res.error) showToast('err', res.error);
    else {
      showToast('ok', `Genel gider ${shares.length} imalat pozuna dağıtıldı.`);
      await refresh();
    }
  };

  if (!project) {
    return (
      <Widget className="py-12 text-center text-sm text-zinc-500">
        Bütçe ve Maliyet Yönetimi için lütfen sol menüden bir proje seçin.
      </Widget>
    );
  }

  return (
    <div className="space-y-4">
      {/* Üst Başlık & Aksiyon Çubuğu */}
      <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-zinc-200/80 dark:bg-zinc-900 dark:ring-zinc-800 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
            <HugeiconsIcon icon={Wallet01Icon} size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-zinc-950 dark:text-zinc-50">
                Bütçe ve Maliyet Yönetimi
              </h2>
              <Badge variant="default">Poz Merkezli</Badge>
              {currentVersion && (
                <Badge variant={currentVersion.status === 'onaylandi' ? 'success' : 'warning'}>
                  {currentVersion.version_label}
                </Badge>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              {project.name} · {positions.length} poz · {entries.length} hareket · Otomatik çift sayım korumalı
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}>
            <HugeiconsIcon icon={RefreshIcon} size={14} className={loading ? 'animate-spin' : ''} />
          </Button>
          <Button size="sm" onClick={() => { setEditingPos(null); setDefaultOverhead(false); setPosModalOpen(true); }}>
            <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1" /> Yeni Poz
          </Button>
          <Button size="sm" variant="outline" onClick={() => openNewEntry()}>
            Maliyet Kaydı
          </Button>
          <Button size="sm" variant="outline" onClick={() => exportBudgetToExcel(project.name, metrics, entries)}>
            <HugeiconsIcon icon={Download01Icon} size={14} className="mr-1" /> Excel
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <HugeiconsIcon icon={PrinterIcon} size={14} className="mr-1" /> PDF
          </Button>
        </div>
      </div>

      {/* Toast Bildirimi */}
      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm ${
            toast.type === 'ok'
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-600 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Migration Eksik Uyarısı */}
      {schemaMissing && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-xs text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-800">
          <HugeiconsIcon icon={Alert02Icon} size={20} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <div className="font-bold">Supabase Migration Kurulumu Gerekiyor</div>
            <p className="mt-1">
              Poz merkezli bütçe tabloları henüz veritabanında bulunamadı. Lütfen{' '}
              <code className="rounded bg-amber-200/70 px-1.5 py-0.5 font-mono text-[11px] dark:bg-amber-900">
                dashboard/supabase/migrations/012_butce_maliyet_poz_schema.sql
              </code>{' '}
              dosyasını Supabase SQL Editor&apos;da çalıştırıp ardından yenile butonuna basın.
            </p>
          </div>
        </div>
      )}

      {loadError && !schemaMissing && (
        <div className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-800 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200">
          Veri yükleme uyarısı: {loadError}
        </div>
      )}

      {/* 13 Öğeli Poz Merkezli Pill Menü Çubuğu */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {BUDGET_MENU_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              title={item.description}
              className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-amber-400 text-zinc-950 shadow-sm'
                  : 'bg-white text-zinc-600 ring-1 ring-zinc-200/80 hover:bg-zinc-50 hover:text-zinc-950 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800'
              }`}
            >
              {item.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Aktif Alt Ekran */}
      {activeTab === 'genel' && (
        <BudgetOverviewPanel
          summary={summary}
          metrics={metrics}
          positions={positions}
          entries={entries}
          onNavigateTab={setActiveTab}
          onSelectPoz={openSelectPoz}
          onOpenNewVersion={() => setVersionModalOpen(true)}
          onOpenNewEntry={() => openNewEntry()}
          onOpenNewRevision={() => {
            setRevisionDefaultPosId(selectedPozId || positions[0]?.id);
            setRevisionModalOpen(true);
          }}
        />
      )}

      {activeTab === 'projeler' && (
        <ProjectVersionsPanel
          versions={versions}
          summary={summary}
          onOpenNewVersion={() => setVersionModalOpen(true)}
          onChangeStatus={handleChangeVersionStatus}
          onSyncHakedis={handleSyncHakedis}
          onOpenLibraryImport={() => void openLibraryImport()}
          syncing={syncing}
        />
      )}

      {activeTab === 'poz-butce' && (
        <PozBudgetTablePanel
          metrics={metrics}
          onSelectPoz={openSelectPoz}
          onOpenNewPos={() => { setEditingPos(null); setDefaultOverhead(false); setPosModalOpen(true); }}
          onOpenEditPos={(pos) => { setEditingPos(pos); setDefaultOverhead(pos.is_overhead); setPosModalOpen(true); }}
          onDeletePos={handleDeletePosition}
          onOpenLibraryImport={() => void openLibraryImport()}
        />
      )}

      {activeTab === 'poz-yonetimi' && (
        <PozYonetimiHub projectId={project?.id} projectName={project?.name} />
      )}

      {activeTab === 'poz-analiz' && (
        <BudgetPozDetailPanel
          metricsList={metrics}
          selectedPozId={selectedPozId}
          onSelectPoz={setSelectedPozId}
          analyses={analyses}
          entries={entries}
          revisions={revisions}
          onOpenNewEntry={(posId, mod, st) => openNewEntry(posId, mod, st)}
          onOpenEditPosition={(pos) => { setEditingPos(pos); setDefaultOverhead(pos.is_overhead); setPosModalOpen(true); }}
          onOpenRevision={(posId) => { setRevisionDefaultPosId(posId); setRevisionModalOpen(true); }}
          onSaveAnalysisComponent={handleSaveAnalysis}
          onDeleteAnalysisComponent={handleDeleteAnalysis}
          onDeleteEntry={handleDeleteEntry}
        />
      )}

      {activeTab === 'malzeme' && (
        <SourceCostEntriesPanel
          title="Malzeme Maliyetleri (Satın Alma & Depo Tüketimi)"
          subtitle="Sipariş taahhüdü, stokta bekleyen malzeme ve depo çıkışı birbirinden ayrı izlenir"
          modules={['satinalma', 'depo']}
          defaultModule="depo"
          defaultStage="tuketim"
          entries={entries}
          positions={positions}
          onOpenNewEntry={(mod, st) => openNewEntry(undefined, mod, st)}
          onDeleteEntry={handleDeleteEntry}
          onSelectPoz={openSelectPoz}
        />
      )}

      {activeTab === 'iscilik' && (
        <SourceCostEntriesPanel
          title="İşçilik ve Puantaj Maliyetleri"
          subtitle="İK puantajından pozlara bağlanan doğrudan işçilik giderleri"
          modules={['ik_puantaj']}
          defaultModule="ik_puantaj"
          defaultStage="gerceklesen"
          entries={entries}
          positions={positions}
          onOpenNewEntry={(mod, st) => openNewEntry(undefined, mod, st)}
          onDeleteEntry={handleDeleteEntry}
          onSelectPoz={openSelectPoz}
        />
      )}

      {activeTab === 'taseron' && (
        <SourceCostEntriesPanel
          title="Taşeron Gider & İşveren Gelir Hakedişleri"
          subtitle="Taşeron gideri ile işveren gelir hakedişi aynı poz üzerinden karşılaştırılır ama ayrı tutulur"
          modules={['hakedis_taseron', 'hakedis_isveren']}
          defaultModule="hakedis_taseron"
          defaultStage="gerceklesen"
          entries={entries}
          positions={positions}
          onOpenNewEntry={(mod, st) => openNewEntry(undefined, mod, st)}
          onDeleteEntry={handleDeleteEntry}
          onSelectPoz={openSelectPoz}
        />
      )}

      {activeTab === 'makine' && (
        <SourceCostEntriesPanel
          title="Makine ve Ekipman Maliyetleri"
          subtitle="Kiralık ve özmal makine çalışma saatleri ve saha giderleri"
          modules={['makine']}
          defaultModule="makine"
          defaultStage="gerceklesen"
          entries={entries}
          positions={positions}
          onOpenNewEntry={(mod, st) => openNewEntry(undefined, mod, st)}
          onDeleteEntry={handleDeleteEntry}
          onSelectPoz={openSelectPoz}
        />
      )}

      {activeTab === 'genel-gider' && (
        <OverheadPanel
          metrics={metrics}
          allocations={allocations}
          onOpenNewOverhead={() => { setEditingPos(null); setDefaultOverhead(true); setPosModalOpen(true); }}
          onDistribute={handleDistributeOverhead}
          onOpenNewEntry={(posId) => openNewEntry(posId, 'genel_gider', 'gerceklesen')}
        />
      )}

      {activeTab === 'revizyon' && (
        <RevisionsPanel
          revisions={revisions}
          positions={positions}
          onOpenNewRevision={() => {
            setRevisionDefaultPosId(selectedPozId || positions[0]?.id);
            setRevisionModalOpen(true);
          }}
          onDecide={handleDecideRevision}
        />
      )}

      {activeTab === 'tahmin' && (
        <ForecastEacPanel metrics={metrics} summary={summary} onSelectPoz={openSelectPoz} />
      )}

      {activeTab === 'karlilik' && (
        <ProfitabilityPanel metrics={metrics} summary={summary} onSelectPoz={openSelectPoz} />
      )}

      {activeTab === 'raporlar' && (
        <ReportsAndAuditPanel
          auditLogs={auditLogs}
          onExportExcel={() => exportBudgetToExcel(project.name, metrics, entries)}
          onPrintPdf={() => window.print()}
        />
      )}

      {/* Ortada Açılan Animasyonlu Modallar */}
      <PositionModal
        open={posModalOpen}
        onClose={() => setPosModalOpen(false)}
        editing={editingPos}
        defaultOverhead={defaultOverhead}
        onSave={handleSavePosition}
      />
      <CostEntryModal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        positions={positions}
        contracts={erpContracts}
        defaultPositionId={entryDefaultPosId}
        defaultSourceModule={entryDefaultModule}
        defaultStage={entryDefaultStage}
        onSave={handleSaveEntry}
      />
      <VersionModal
        open={versionModalOpen}
        onClose={() => setVersionModalOpen(false)}
        nextVersionNo={versions.length + 1}
        defaultContractAmount={Number(project.approved_budget ?? 0) || contractsTotal}
        onSave={handleCreateVersion}
      />
      <RevisionModal
        open={revisionModalOpen}
        onClose={() => setRevisionModalOpen(false)}
        positions={positions}
        defaultPositionId={revisionDefaultPosId}
        onSave={handleCreateRevision}
      />
      <LibraryImportModal
        open={libModalOpen}
        onClose={() => setLibModalOpen(false)}
        items={libItems}
        existingCodes={existingPozCodes}
        onImport={handleImportLibItem}
      />
    </div>
  );
}
