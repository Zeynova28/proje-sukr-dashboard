'use client';

import { useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Analytics01Icon,
  Delete01Icon,
  FileEditIcon,
  Layers01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  fetchCrossModulePozRecords,
  type CrossModuleErpRecord,
} from '@/lib/budgetPozApi';
import {
  COMPONENT_TYPE_LABELS,
  FINANCIAL_STAGE_LABELS,
  SOURCE_MODULE_LABELS,
  type AnalysisComponentType,
  type BudgetCostEntry,
  type BudgetPosition,
  type BudgetPositionAnalysis,
  type BudgetRevision,
  type ComputedPozMetrics,
  type FinancialStage,
  type SourceModule,
} from '@/lib/budgetPozTypes';
import { formatPct, formatQty, formatTRY } from '@/lib/budgetPozCalc';

type PozDetailTab =
  | 'genel'
  | 'butce'
  | 'malzeme'
  | 'iscilik'
  | 'taseron'
  | 'makine'
  | 'metraj'
  | 'fiyat-analizi'
  | 'revizyonlar'
  | 'belgeler';

const DETAIL_TABS: { id: PozDetailTab; label: string }[] = [
  { id: 'genel', label: 'Genel Bakış' },
  { id: 'butce', label: 'Bütçe' },
  { id: 'malzeme', label: 'Malzeme' },
  { id: 'iscilik', label: 'İşçilik' },
  { id: 'taseron', label: 'Taşeron' },
  { id: 'makine', label: 'Makine' },
  { id: 'metraj', label: 'Metraj' },
  { id: 'fiyat-analizi', label: 'Fiyat Analizi' },
  { id: 'revizyonlar', label: 'Revizyonlar' },
  { id: 'belgeler', label: 'Belgeler' },
];

export function BudgetPozDetailPanel({
  metricsList,
  selectedPozId,
  onSelectPoz,
  analyses,
  entries,
  revisions,
  onOpenNewEntry,
  onOpenEditPosition,
  onOpenRevision,
  onSaveAnalysisComponent,
  onDeleteAnalysisComponent,
  onDeleteEntry,
}: {
  metricsList: ComputedPozMetrics[];
  selectedPozId: string | null;
  onSelectPoz: (id: string) => void;
  analyses: BudgetPositionAnalysis[];
  entries: BudgetCostEntry[];
  revisions: BudgetRevision[];
  onOpenNewEntry: (posId: string, mod: SourceModule, stage: FinancialStage) => void;
  onOpenEditPosition: (pos: BudgetPosition) => void;
  onOpenRevision: (posId: string) => void;
  onSaveAnalysisComponent: (
    posId: string,
    payload: {
      component_type: AnalysisComponentType;
      component_name: string;
      unit: string;
      budget_unit_cost: number;
      actual_unit_cost: number;
      supplier_name?: string;
    }
  ) => Promise<void>;
  onDeleteAnalysisComponent: (id: string) => Promise<void>;
  onDeleteEntry: (entry: BudgetCostEntry) => Promise<void>;
}) {
  const [tab, setTab] = useState<PozDetailTab>('genel');
  const [compType, setCompType] = useState<AnalysisComponentType>('malzeme');
  const [compName, setCompName] = useState('');
  const [compBudget, setCompBudget] = useState('');
  const [compActual, setCompActual] = useState('');
  const [compSupplier, setCompSupplier] = useState('');
  const [savingComp, setSavingComp] = useState(false);
  const [crossRecords, setCrossRecords] = useState<CrossModuleErpRecord[]>([]);
  const [feedFilter, setFeedFilter] = useState<string>('tumu');

  const selected = useMemo(
    () => metricsList.find((m) => m.position.id === selectedPozId) ?? metricsList[0] ?? null,
    [metricsList, selectedPozId]
  );

  useEffect(() => {
    if (!selected) {
      setCrossRecords([]);
      return;
    }
    let active = true;
    void fetchCrossModulePozRecords(
      selected.position.project_id,
      selected.position.poz_code,
      selected.position.poz_name
    ).then((rows) => {
      if (active) setCrossRecords(rows);
    });
    return () => {
      active = false;
    };
  }, [selected]);

  const posEntries = useMemo(
    () => (selected ? entries.filter((e) => e.budget_position_id === selected.position.id) : []),
    [entries, selected]
  );

  const posAnalyses = useMemo(
    () => (selected ? analyses.filter((a) => a.budget_position_id === selected.position.id) : []),
    [analyses, selected]
  );

  const posRevisions = useMemo(
    () => (selected ? revisions.filter((r) => r.budget_position_id === selected.position.id) : []),
    [revisions, selected]
  );

  if (!selected) {
    return (
      <Widget className="py-12 text-center">
        <HugeiconsIcon icon={Layers01Icon} size={32} className="mx-auto mb-3 text-zinc-400" />
        <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Henüz Poz Bulunmuyor</h3>
        <p className="mt-1 text-xs text-zinc-500">
          Poz Bazlı Maliyet Analizi ekranını kullanmak için önce Proje Bütçesine en az bir poz ekleyin veya Poz Kütüphanesinden içe aktarın.
        </p>
      </Widget>
    );
  }

  const pos = selected.position;
  const totalAnalysisBudget = posAnalyses.reduce((a, c) => a + Number(c.budget_unit_cost || 0), 0);
  const totalAnalysisActual = posAnalyses.reduce((a, c) => a + Number(c.actual_unit_cost || 0), 0);

  const handleAddComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) return;
    setSavingComp(true);
    try {
      await onSaveAnalysisComponent(pos.id, {
        component_type: compType,
        component_name: compName,
        unit: pos.unit,
        budget_unit_cost: Number(compBudget) || 0,
        actual_unit_cost: Number(compActual) || 0,
        supplier_name: compSupplier,
      });
      setCompName('');
      setCompBudget('');
      setCompActual('');
      setCompSupplier('');
    } finally {
      setSavingComp(false);
    }
  };

  const renderEntryTable = (filtered: BudgetCostEntry[], emptyText: string) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-xs">
        <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-2 font-semibold">Tarih</th>
            <th className="py-2 px-2 font-semibold">Kaynak</th>
            <th className="py-2 px-2 font-semibold">Finansal Durum</th>
            <th className="py-2 px-2 font-semibold">Belge / Cari</th>
            <th className="py-2 px-2 font-semibold">Açıklama</th>
            <th className="py-2 px-2 text-right font-semibold">Miktar</th>
            <th className="py-2 px-2 text-right font-semibold">Tutar</th>
            <th className="py-2 pl-2 text-right font-semibold">İşlem</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {filtered.length === 0 ? (
            <tr><td colSpan={8} className="py-8 text-center text-zinc-400">{emptyText}</td></tr>
          ) : (
            filtered.map((e) => (
              <tr key={e.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                <td className="py-2 pr-2 whitespace-nowrap text-zinc-500">{e.entry_date}</td>
                <td className="py-2 px-2 font-semibold">{SOURCE_MODULE_LABELS[e.source_module]}</td>
                <td className="py-2 px-2">
                  <Badge variant={e.is_cost_recognized ? 'success' : 'secondary'}>
                    {FINANCIAL_STAGE_LABELS[e.financial_stage]}
                  </Badge>
                </td>
                <td className="py-2 px-2 text-zinc-600 dark:text-zinc-300">
                  <div>{e.document_no || '—'}</div>
                  <div className="text-[10px] text-zinc-400">{e.party_name}</div>
                </td>
                <td className="py-2 px-2">
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">{e.description}</div>
                  {e.over_budget_rate > 0 && (
                    <span className="text-[10px] font-bold text-rose-600">Bütçe üstü %{e.over_budget_rate}</span>
                  )}
                </td>
                <td className="py-2 px-2 text-right whitespace-nowrap">{formatQty(e.quantity)} {e.unit}</td>
                <td className="py-2 px-2 text-right font-bold whitespace-nowrap">{formatTRY(e.amount)}</td>
                <td className="py-2 pl-2 text-right">
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(e)}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                    title="Kaydı Sil"
                  >
                    <HugeiconsIcon icon={Delete01Icon} size={14} />
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Poz Seçici & Başlık Kartı */}
      <Widget className="!p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[260px]">
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Aktif Poz Seçimi
              </label>
              <select
                value={pos.id}
                onChange={(e) => onSelectPoz(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                {metricsList.map((m) => (
                  <option key={m.position.id} value={m.position.id}>
                    {m.position.poz_code} – {m.position.poz_name} ({m.position.unit})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-3 lg:pt-4">
              <Badge variant={pos.is_overhead ? 'warning' : 'default'}>
                {pos.is_overhead ? 'Genel Gider Merkezi' : pos.work_group}
              </Badge>
              <Badge variant={selected.status === 'ustunde' ? 'destructive' : selected.status === 'risk' ? 'warning' : 'success'}>
                {selected.status === 'ustunde' ? 'Bütçe Aşımı' : selected.status === 'risk' ? 'Riskli' : 'Kontrol Altında'}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => onOpenEditPosition(pos)}>
              <HugeiconsIcon icon={FileEditIcon} size={14} className="mr-1.5" /> Poz Düzenle
            </Button>
            <Button size="sm" variant="outline" onClick={() => onOpenRevision(pos.id)}>
              Revizyon Talebi
            </Button>
            <Button size="sm" onClick={() => onOpenNewEntry(pos.id, 'depo', 'tuketim')}>
              <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" /> Maliyet / Hareket Gir
            </Button>
          </div>
        </div>

        {/* Üst Poz KPI'ları */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-4 lg:grid-cols-6 dark:border-zinc-800">
          <div>
            <div className="text-[10px] font-semibold text-zinc-500">Bütçe Miktarı</div>
            <div className="text-sm font-extrabold">{formatQty(pos.revised_qty || pos.initial_qty)} {pos.unit}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-zinc-500">Gerçekleşen Miktar</div>
            <div className={`text-sm font-extrabold ${selected.qtyOverrun ? 'text-rose-600' : ''}`}>
              {formatQty(selected.completedQty)} {pos.unit}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-zinc-500">Kalan Miktar</div>
            <div className="text-sm font-extrabold">{formatQty(selected.remainingQty)} {pos.unit}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-zinc-500">Bütçe Birim Maliyet</div>
            <div className="text-sm font-extrabold">{formatTRY(selected.budgetUnitCost)}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-zinc-500">Gerçek Birim Maliyet</div>
            <div className={`text-sm font-extrabold ${selected.unitCostDiff > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {selected.actualUnitCost > 0 ? formatTRY(selected.actualUnitCost) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-zinc-500">Birim Fark</div>
            <div className={`text-sm font-extrabold ${selected.unitCostDiff > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {selected.actualUnitCost > 0 ? `${selected.unitCostDiff > 0 ? '+' : ''}${formatTRY(selected.unitCostDiff)}` : '—'}
            </div>
          </div>
        </div>
      </Widget>

      {/* 10 Sekme Çubuğu */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {DETAIL_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-zinc-900 text-white shadow-sm dark:bg-amber-400 dark:text-zinc-950'
                : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sekme İçerikleri */}
      {tab === 'genel' && (
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Widget className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Wallet01Icon} size={14} />}
              title="Maliyet Karşılaştırması"
              subtitle="Bütçe vs Gerçekleşen vs EAC"
              tint="blue"
            />
            <div className="mt-3 space-y-2.5 text-xs">
              {[
                { label: 'İlk Bütçe', val: formatTRY(selected.initialBudget) },
                { label: 'Revize Toplam Bütçe', val: formatTRY(selected.revisedBudget) },
                { label: 'Gerçekleşen Maliyet', val: formatTRY(selected.actualCost), bold: true },
                { label: 'Taahhüt (Açık Sipariş — Ayrı İzlenir)', val: formatTRY(selected.committedAmount) },
                { label: 'Kalan İş Tahmini', val: formatTRY(selected.remainingWorkEstimate) },
                { label: 'Tahmini Bitiş Maliyeti (EAC)', val: formatTRY(selected.estimateAtCompletion), bold: true },
                {
                  label: selected.budgetVariance > 0 ? 'Tahmini Bütçe Aşımı' : 'Tahmini Tasarruf',
                  val: `${selected.budgetVariance > 0 ? '+' : ''}${formatTRY(selected.budgetVariance)}`,
                  cls: selected.budgetVariance > 0 ? 'text-rose-600 font-extrabold' : 'text-emerald-600 font-extrabold',
                },
                {
                  label: 'Poz Brüt Kâr / Zarar',
                  val: selected.estimatedProfit !== null ? `${formatTRY(selected.estimatedProfit)} (${formatPct(selected.profitMarginPct)})` : 'Maliyet merkezi (gelirsiz)',
                  cls: selected.estimatedProfit !== null ? (selected.estimatedProfit >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold') : 'text-zinc-400',
                },
              ].map((r) => (
                <div key={r.label} className="flex items-center justify-between border-b border-zinc-100 pb-2 last:border-none dark:border-zinc-800">
                  <span className="text-zinc-500">{r.label}</span>
                  <span className={r.cls || (r.bold ? 'font-extrabold text-zinc-950 dark:text-zinc-50' : 'font-semibold')}>{r.val}</span>
                </div>
              ))}
            </div>
          </Widget>

          <Widget className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Analytics01Icon} size={14} />}
              title="Poz Maliyet Kaynakları"
              subtitle="Tüm modüllerden gelen konsolidasyon"
              tint="amber"
            />
            <div className="mt-3 space-y-2.5 text-xs">
              {[
                { label: 'Malzeme (Depo Tüketimi / Satın Alma)', val: selected.materialCost, color: 'bg-blue-500', mod: 'depo' as SourceModule, st: 'tuketim' as FinancialStage },
                { label: 'İşçilik (İK ve Puantaj)', val: selected.laborCost, color: 'bg-amber-400', mod: 'ik_puantaj' as SourceModule, st: 'gerceklesen' as FinancialStage },
                { label: 'Taşeron (Gider Hakedişi)', val: selected.subcontractorCost, color: 'bg-emerald-500', mod: 'hakedis_taseron' as SourceModule, st: 'gerceklesen' as FinancialStage },
                { label: 'Makine ve Ekipman', val: selected.machineCost, color: 'bg-violet-500', mod: 'makine' as SourceModule, st: 'gerceklesen' as FinancialStage },
                { label: 'Doğrudan / Dağıtılan Genel Gider', val: selected.overheadCost + selected.allocatedOverheadCost, color: 'bg-rose-500', mod: 'genel_gider' as SourceModule, st: 'gerceklesen' as FinancialStage },
              ].map((s) => {
                const pct = selected.actualCost > 0 ? (s.val / selected.actualCost) * 100 : 0;
                return (
                  <div key={s.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onOpenNewEntry(pos.id, s.mod, s.st)}
                        className="text-left font-medium text-zinc-700 hover:text-blue-600 dark:text-zinc-300"
                      >
                        {s.label} <span className="text-[10px] text-blue-500">+ Ekle</span>
                      </button>
                      <span className="font-bold">{formatTRY(s.val)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div className={`h-full rounded-full ${s.color}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 p-3 text-center text-[11px] dark:bg-zinc-800/40">
              <div>
                <div className="text-zinc-500">Fatura</div>
                <div className="font-bold">{formatTRY(selected.invoicedAmount)}</div>
              </div>
              <div>
                <div className="text-zinc-500">Ödenen</div>
                <div className="font-bold text-emerald-600">{formatTRY(selected.paidAmount)}</div>
              </div>
              <div>
                <div className="text-zinc-500">İşveren Geliri</div>
                <div className="font-bold text-blue-600">{formatTRY(selected.actualRevenue)}</div>
              </div>
            </div>
          </Widget>
        </div>

        {/* Birleşik ERP Poz Zaman Tüneli (Veri Adası Yok) */}
        <Widget className="!p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Layers01Icon} size={14} />}
              title={`Birleşik ERP Poz Akışı — ${pos.poz_code}`}
              subtitle="Satın alma, depo, taşeron, puantaj, metraj, revizyon ve diğer ERP modüllerindeki tüm ilişkili kayıtlar"
              tint="teal"
            />
            <div className="flex flex-wrap gap-1">
              {[
                ['tumu', 'Tümü'],
                ['satinalma', 'Satın Alma'],
                ['depo', 'Depo'],
                ['hakedis_taseron', 'Taşeron'],
                ['ik_puantaj', 'Puantaj'],
                ['saha', 'Metraj'],
                ['finans', 'Finans'],
                ['revizyon', 'Revizyon'],
                ['erp', 'Diğer ERP'],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFeedFilter(k)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                    feedFilter === k
                      ? 'bg-teal-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                <tr>
                  <th className="py-2 pr-2 font-semibold">Tarih</th>
                  <th className="py-2 px-2 font-semibold">Modül</th>
                  <th className="py-2 px-2 font-semibold">Durum</th>
                  <th className="py-2 px-2 font-semibold">Belge / Kod</th>
                  <th className="py-2 px-2 font-semibold">Açıklama</th>
                  <th className="py-2 pl-2 text-right font-semibold">Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {[
                  ...posEntries.map((e) => ({
                    id: e.id,
                    group: e.source_module as string,
                    date: e.entry_date,
                    moduleLabel: SOURCE_MODULE_LABELS[e.source_module],
                    status: FINANCIAL_STAGE_LABELS[e.financial_stage],
                    badgeVariant: (e.is_cost_recognized ? 'success' : 'secondary') as 'success' | 'secondary' | 'warning' | 'default',
                    doc: e.document_no || '—',
                    desc: `${e.description}${e.party_name ? ` (${e.party_name})` : ''}`,
                    amount: e.amount,
                  })),
                  ...posRevisions.map((r) => ({
                    id: `rev-${r.id}`,
                    group: 'revizyon',
                    date: r.created_at.slice(0, 10),
                    moduleLabel: 'Bütçe Revizyonu',
                    status: `Rev.${r.revision_no} · ${r.status}`,
                    badgeVariant: 'warning' as const,
                    doc: `REV-${r.revision_no}`,
                    desc: r.reason,
                    amount: r.delta_amount,
                  })),
                  ...crossRecords.map((c) => ({
                    id: c.id,
                    group: 'erp',
                    date: c.date || '—',
                    moduleLabel: `ERP · ${c.source}`,
                    status: c.status || 'Bağlı Kayıt',
                    badgeVariant: 'default' as const,
                    doc: c.code || '—',
                    desc: `${c.title}${c.party ? ` (${c.party})` : ''}`,
                    amount: c.amount,
                  })),
                ]
                  .filter((row) => feedFilter === 'tumu' || row.group === feedFilter)
                  .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
                  .map((row) => (
                    <tr key={row.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-2 pr-2 whitespace-nowrap text-zinc-500">{row.date}</td>
                      <td className="py-2 px-2 font-semibold">{row.moduleLabel}</td>
                      <td className="py-2 px-2">
                        <Badge variant={row.badgeVariant}>{row.status}</Badge>
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] text-zinc-500">{row.doc}</td>
                      <td className="py-2 px-2 font-medium">{row.desc}</td>
                      <td className="py-2 pl-2 text-right font-bold whitespace-nowrap">{formatTRY(row.amount)}</td>
                    </tr>
                  ))}
                {posEntries.length === 0 && posRevisions.length === 0 && crossRecords.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-400">
                      Bu poza ait henüz ERP hareketi, revizyon veya dış modül kaydı bulunmuyor.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Widget>
        </div>
      )}

      {tab === 'butce' && (
        <Widget className="!p-4">
          <WidgetHeader title="İlk Bütçe ve Revize Bütçe Ayrımı" subtitle="Keşif, sözleşme, ilk bütçe ve revize miktarlar" tint="blue" />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Keşif Miktarı', val: `${formatQty(pos.discovery_qty)} ${pos.unit}` },
              { label: 'Sözleşme Miktarı', val: `${formatQty(pos.contract_qty)} ${pos.unit}` },
              { label: 'İlk Bütçe Miktarı', val: `${formatQty(pos.initial_qty)} ${pos.unit}` },
              { label: 'Revize Miktar', val: `${formatQty(pos.revised_qty)} ${pos.unit}` },
              { label: 'İlk Birim Maliyet', val: formatTRY(pos.initial_unit_cost) },
              { label: 'Revize Birim Maliyet', val: formatTRY(pos.revised_unit_cost) },
              { label: 'İlk Toplam Bütçe', val: formatTRY(selected.initialBudget) },
              { label: 'Revize Toplam Bütçe', val: formatTRY(selected.revisedBudget) },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200/70 dark:bg-zinc-800/40 dark:ring-zinc-800">
                <div className="text-[10px] font-semibold text-zinc-500">{item.label}</div>
                <div className="mt-1 text-sm font-extrabold">{item.val}</div>
              </div>
            ))}
          </div>
        </Widget>
      )}

      {tab === 'malzeme' && (
        <Widget className="!p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WidgetHeader title="Malzeme: Satın Alma & Depo Tüketimi" subtitle="Sipariş (taahhüt), stok ve tüketim ayrı izlenir" tint="amber" />
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => onOpenNewEntry(pos.id, 'satinalma', 'taahhut')}>+ Sipariş (Taahhüt)</Button>
              <Button size="sm" onClick={() => onOpenNewEntry(pos.id, 'depo', 'tuketim')}>+ Depo Çıkışı</Button>
            </div>
          </div>
          {renderEntryTable(
            posEntries.filter((e) => e.source_module === 'satinalma' || e.source_module === 'depo'),
            'Bu poza bağlı malzeme siparişi veya depo çıkışı yok.'
          )}
        </Widget>
      )}

      {tab === 'iscilik' && (
        <Widget className="!p-4 space-y-3">
          <div className="flex items-center justify-between">
            <WidgetHeader title="İşçilik ve Puantaj Maliyetleri" tint="blue" />
            <Button size="sm" onClick={() => onOpenNewEntry(pos.id, 'ik_puantaj', 'gerceklesen')}>+ Puantaj Kaydı</Button>
          </div>
          {renderEntryTable(posEntries.filter((e) => e.source_module === 'ik_puantaj'), 'Bu poza bağlı işçilik/puantaj kaydı yok.')}
        </Widget>
      )}

      {tab === 'taseron' && (
        <Widget className="!p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WidgetHeader title="Taşeron Gider & İşveren Gelir Hakedişleri" subtitle="Gider ve gelir kayıtları ayrı tutulur" tint="green" />
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => onOpenNewEntry(pos.id, 'hakedis_isveren', 'gelir')}>+ İşveren Geliri</Button>
              <Button size="sm" onClick={() => onOpenNewEntry(pos.id, 'hakedis_taseron', 'gerceklesen')}>+ Taşeron Gideri</Button>
            </div>
          </div>
          {renderEntryTable(
            posEntries.filter((e) => e.source_module === 'hakedis_taseron' || e.source_module === 'hakedis_isveren'),
            'Bu poza bağlı hakediş kaydı yok.'
          )}
        </Widget>
      )}

      {tab === 'makine' && (
        <Widget className="!p-4 space-y-3">
          <div className="flex items-center justify-between">
            <WidgetHeader title="Makine ve Ekipman Çalışma Maliyetleri" tint="purple" />
            <Button size="sm" onClick={() => onOpenNewEntry(pos.id, 'makine', 'gerceklesen')}>+ Makine Kaydı</Button>
          </div>
          {renderEntryTable(posEntries.filter((e) => e.source_module === 'makine'), 'Bu poza bağlı makine çalışma kaydı yok.')}
        </Widget>
      )}

      {tab === 'metraj' && (
        <Widget className="!p-4 space-y-3">
          <div className="flex items-center justify-between">
            <WidgetHeader title="Saha & Teknik Ofis Metraj Kayıtları" subtitle="Saha gerçekleşmesi tek başına maliyet oluşturmaz" tint="teal" />
            <Button size="sm" onClick={() => onOpenNewEntry(pos.id, 'saha', 'gerceklesen')}>+ Saha Metrajı Gir</Button>
          </div>
          {renderEntryTable(
            posEntries.filter((e) => e.source_module === 'saha' || e.source_module === 'teknik_ofis'),
            'Bu poza bağlı saha/metraj kaydı yok.'
          )}
        </Widget>
      )}

      {tab === 'fiyat-analizi' && (
        <Widget className="!p-4 space-y-4">
          <WidgetHeader
            title={`Birim Fiyat Analizi — ${pos.poz_code}`}
            subtitle={`1 ${pos.unit} için bütçe vs gerçek maliyet bileşenleri`}
            tint="blue"
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                <tr>
                  <th className="py-2 pr-2 font-semibold">Tür</th>
                  <th className="py-2 px-2 font-semibold">Maliyet Bileşeni</th>
                  <th className="py-2 px-2 font-semibold">Tedarikçi</th>
                  <th className="py-2 px-2 text-right font-semibold">Bütçe (₺/{pos.unit})</th>
                  <th className="py-2 px-2 text-right font-semibold">Gerçek (₺/{pos.unit})</th>
                  <th className="py-2 px-2 text-right font-semibold">Fark</th>
                  <th className="py-2 pl-2 text-right font-semibold">Sil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {posAnalyses.length === 0 ? (
                  <tr><td colSpan={7} className="py-6 text-center text-zinc-400">Aşağıdaki formdan beton, nakliye, pompa, işçilik, makine bileşenleri ekleyin.</td></tr>
                ) : (
                  posAnalyses.map((a) => {
                    const diff = Number(a.actual_unit_cost || 0) - Number(a.budget_unit_cost || 0);
                    return (
                      <tr key={a.id}>
                        <td className="py-2 pr-2"><Badge variant="secondary">{COMPONENT_TYPE_LABELS[a.component_type]}</Badge></td>
                        <td className="py-2 px-2 font-semibold">{a.component_name}</td>
                        <td className="py-2 px-2 text-zinc-500">{a.supplier_name || '—'}</td>
                        <td className="py-2 px-2 text-right">{formatTRY(a.budget_unit_cost)}</td>
                        <td className="py-2 px-2 text-right font-semibold">{formatTRY(a.actual_unit_cost)}</td>
                        <td className={`py-2 px-2 text-right font-bold ${diff > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {diff > 0 ? '+' : ''}{formatTRY(diff)}
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteAnalysisComponent(a.id)}
                            className="rounded-lg p-1 text-zinc-400 hover:text-rose-600"
                          >
                            <HugeiconsIcon icon={Delete01Icon} size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {posAnalyses.length > 0 && (
                <tfoot className="border-t-2 border-zinc-200 font-bold dark:border-zinc-700">
                  <tr>
                    <td colSpan={3} className="py-2.5">Toplam Birim Maliyet ({pos.unit})</td>
                    <td className="py-2.5 px-2 text-right">{formatTRY(totalAnalysisBudget)}</td>
                    <td className="py-2.5 px-2 text-right">{formatTRY(totalAnalysisActual)}</td>
                    <td className={`py-2.5 px-2 text-right ${totalAnalysisActual - totalAnalysisBudget > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {totalAnalysisActual - totalAnalysisBudget > 0 ? '+' : ''}{formatTRY(totalAnalysisActual - totalAnalysisBudget)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <form onSubmit={handleAddComponent} className="grid grid-cols-1 gap-2 rounded-xl bg-zinc-50 p-3 sm:grid-cols-6 dark:bg-zinc-800/40">
            <select
              value={compType}
              onChange={(e) => setCompType(e.target.value as AnalysisComponentType)}
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            >
              {Object.entries(COMPONENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              placeholder="Bileşen (Örn: Beton)"
              required
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="number"
              step="0.01"
              value={compBudget}
              onChange={(e) => setCompBudget(e.target.value)}
              placeholder="Bütçe ₺"
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="number"
              step="0.01"
              value={compActual}
              onChange={(e) => setCompActual(e.target.value)}
              placeholder="Gerçek ₺"
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <Button type="submit" size="sm" disabled={savingComp}>
              {savingComp ? '...' : '+ Bileşen'}
            </Button>
          </form>
        </Widget>
      )}

      {tab === 'revizyonlar' && (
        <Widget className="!p-4 space-y-3">
          <div className="flex items-center justify-between">
            <WidgetHeader title="Poz Revizyon Geçmişi" tint="purple" />
            <Button size="sm" onClick={() => onOpenRevision(pos.id)}>+ Yeni Revizyon Talebi</Button>
          </div>
          {posRevisions.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-400">Bu poz için henüz revizyon kaydı yok.</div>
          ) : (
            <div className="space-y-2">
              {posRevisions.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-800/40">
                  <div>
                    <div className="font-bold">Rev.{r.revision_no} · {r.reason}</div>
                    <div className="text-[11px] text-zinc-500">
                      {formatQty(r.old_qty)} → {formatQty(r.new_qty)} {pos.unit} · {formatTRY(r.old_unit_cost)} → {formatTRY(r.new_unit_cost)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-bold ${r.delta_amount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {r.delta_amount > 0 ? '+' : ''}{formatTRY(r.delta_amount)}
                    </span>
                    <Badge variant={r.status === 'onaylandi' ? 'success' : r.status === 'reddedildi' ? 'destructive' : 'warning'}>
                      {r.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Widget>
      )}

      {tab === 'belgeler' && (
        <Widget className="!p-4 space-y-3">
          <WidgetHeader title="Belgeler (Fatura, İrsaliye, Tutanak)" subtitle="Bu poza bağlı tüm belge numaralı hareketler" tint="zinc" />
          {renderEntryTable(
            posEntries.filter((e) => e.document_no?.trim().length > 0),
            'Henüz belge numarası girilmiş hareket bulunmuyor.'
          )}
        </Widget>
      )}
    </div>
  );
}
