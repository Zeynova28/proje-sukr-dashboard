'use client';

import { useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  Analytics01Icon,
  ArrowUpRight01Icon,
  ChartHistogramIcon,
  CheckmarkCircle02Icon,
  Coins01Icon,
  FileEditIcon,
  Layers01Icon,
  MoneyReceiveSquareIcon,
  PercentCircleIcon,
  PieChartIcon,
  Target02Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { AnimatedNumber } from '@/components/ui/animated-number';
import {
  buildMonthlyCumulativeTrend,
  formatPct,
  formatTRY,
  groupBySubcontractor,
  groupByWorkGroup,
} from '@/lib/budgetPozCalc';
import type {
  BudgetCostEntry,
  BudgetPosition,
  BudgetSubTab,
  ComputedPozMetrics,
  ProjectBudgetSummary,
} from '@/lib/budgetPozTypes';

interface BudgetOverviewPanelProps {
  summary: ProjectBudgetSummary;
  metrics: ComputedPozMetrics[];
  positions: BudgetPosition[];
  entries: BudgetCostEntry[];
  onNavigateTab: (tab: BudgetSubTab) => void;
  onSelectPoz: (positionId: string) => void;
  onOpenNewVersion: () => void;
  onOpenNewEntry: () => void;
  onOpenNewRevision: () => void;
}

type BottomTab = 'grup' | 'poz' | 'taseron' | 'kirilim';

const DONUT_COLORS = [
  { key: 'material', label: 'Malzeme', color: '#3b82f6' },
  { key: 'subcontractor', label: 'Taşeron', color: '#10b981' },
  { key: 'labor', label: 'İşçilik', color: '#f59e0b' },
  { key: 'machine', label: 'Makine/Ekipman', color: '#8b5cf6' },
  { key: 'overhead', label: 'Genel Gider', color: '#ef4444' },
  { key: 'other', label: 'Diğer', color: '#71717a' },
] as const;

export function BudgetOverviewPanel({
  summary,
  metrics,
  positions,
  entries,
  onNavigateTab,
  onSelectPoz,
  onOpenNewVersion,
  onOpenNewEntry,
  onOpenNewRevision,
}: BudgetOverviewPanelProps) {
  const [bottomTab, setBottomTab] = useState<BottomTab>('grup');
  const [displayMode, setDisplayMode] = useState<'tutar' | 'yuzde'>('tutar');

  const workGroups = useMemo(() => groupByWorkGroup(metrics), [metrics]);
  const subcontractors = useMemo(() => groupBySubcontractor(entries, positions), [entries, positions]);
  const trend = useMemo(
    () => buildMonthlyCumulativeTrend(summary.totalBudget, entries),
    [summary.totalBudget, entries]
  );

  const alertPozs = useMemo(
    () =>
      [...metrics]
        .filter((m) => Math.abs(m.budgetVariancePct) > 0 || m.qtyOverrun || m.status !== 'altinda')
        .sort((a, b) => b.budgetVariancePct - a.budgetVariancePct)
        .slice(0, 6),
    [metrics]
  );

  // Donut verisi
  const donutSlices = useMemo(() => {
    const raw = [
      { ...DONUT_COLORS[0], value: summary.materialTotal },
      { ...DONUT_COLORS[1], value: summary.subcontractorTotal },
      { ...DONUT_COLORS[2], value: summary.laborTotal },
      { ...DONUT_COLORS[3], value: summary.machineTotal },
      { ...DONUT_COLORS[4], value: summary.overheadTotal },
      { ...DONUT_COLORS[5], value: summary.otherTotal },
    ];
    const total = raw.reduce((a, r) => a + r.value, 0);
    let acc = 0;
    return raw.map((r) => {
      const pct = total > 0 ? (r.value / total) * 100 : 0;
      const start = acc;
      acc += pct;
      return { ...r, pct, start, end: acc };
    });
  }, [summary]);

  const conicGradient = useMemo(() => {
    const total = donutSlices.reduce((a, s) => a + s.value, 0);
    if (total <= 0) return 'conic-gradient(#e4e4e7 0% 100%)';
    return `conic-gradient(${donutSlices.map((s) => `${s.color} ${s.start}% ${s.end}%`).join(', ')})`;
  }, [donutSlices]);

  const maxBarValue = Math.max(
    1,
    ...workGroups.flatMap((g) => [g.budget, g.actual])
  );

  const maxTrendValue = Math.max(
    1,
    ...trend.flatMap((t) => [t.planned, t.actual])
  );

  return (
    <div className="space-y-4">
      {/* Üst 6 Tıklanabilir KPI Kartı */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Widget index={0} pressable onPress={() => onNavigateTab('poz-butce')} className="!p-3.5">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Wallet01Icon} size={14} />}
            title="Toplam Bütçe"
            subtitle="Onaylı + revize"
            tint="blue"
          />
          <div className="mt-2.5 text-lg font-extrabold text-zinc-950 dark:text-zinc-50">
            <AnimatedNumber value={summary.totalBudget} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
          </div>
          <div className="mt-1 text-[10px] font-medium text-zinc-500">{positions.length} aktif poz →</div>
        </Widget>

        <Widget index={1} pressable onPress={() => onNavigateTab('malzeme')} className="!p-3.5">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Coins01Icon} size={14} />}
            title="Gerçekleşen Maliyet"
            subtitle="Çift sayım yok"
            tint="amber"
          />
          <div className="mt-2.5 text-lg font-extrabold text-zinc-950 dark:text-zinc-50">
            <AnimatedNumber value={summary.actualCost} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
            <span>{formatPct(summary.realizationPct)} gerçekleşme</span>
          </div>
        </Widget>

        <Widget index={2} pressable onPress={() => onNavigateTab('poz-butce')} className="!p-3.5">
          <WidgetHeader
            icon={<HugeiconsIcon icon={MoneyReceiveSquareIcon} size={14} />}
            title="Kalan Bütçe"
            subtitle="Bütçe − gerçekleşen"
            tint="green"
          />
          <div className={`mt-2.5 text-lg font-extrabold ${summary.remainingBudget < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            <AnimatedNumber value={summary.remainingBudget} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
          </div>
          <div className="mt-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            {summary.totalBudget > 0 ? formatPct((summary.remainingBudget / summary.totalBudget) * 100) : '—'} kalan
          </div>
        </Widget>

        <Widget index={3} pressable onPress={() => onNavigateTab('tahmin')} className="!p-3.5">
          <WidgetHeader
            icon={<HugeiconsIcon icon={ArrowUpRight01Icon} size={14} />}
            title="Tahmini Son (EAC)"
            subtitle="Gerçekleşen + kalan"
            tint="purple"
          />
          <div className="mt-2.5 text-lg font-extrabold text-zinc-950 dark:text-zinc-50">
            <AnimatedNumber value={summary.estimateAtCompletion} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
          </div>
          <div className="mt-1 text-[10px] font-medium text-zinc-500">Tamamlanma tahmini →</div>
        </Widget>

        <Widget index={4} pressable onPress={() => onNavigateTab('poz-analiz')} className="!p-3.5">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Target02Icon} size={14} />}
            title="Bütçe Sapması"
            subtitle="EAC − bütçe"
            tint={summary.budgetVariance > 0 ? 'red' : 'green'}
          />
          <div className={`mt-2.5 text-lg font-extrabold ${summary.budgetVariance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {summary.budgetVariance > 0 ? '+' : ''}
            {formatTRY(summary.budgetVariance)}
          </div>
          <div className="mt-1">
            <Badge variant={summary.budgetVariance > 0 ? 'destructive' : 'success'}>
              {formatPct(summary.budgetVariancePct, true)} {summary.budgetVariance > 0 ? 'Aşım' : 'Altında'}
            </Badge>
          </div>
        </Widget>

        <Widget index={5} pressable onPress={() => onNavigateTab('karlilik')} className="!p-3.5">
          <WidgetHeader
            icon={<HugeiconsIcon icon={PercentCircleIcon} size={14} />}
            title="Proje Kâr Marjı"
            subtitle="Tahmini kâr / gelir"
            tint="teal"
          />
          <div className={`mt-2.5 text-lg font-extrabold ${summary.profitMarginPct < 0 ? 'text-rose-600' : 'text-teal-700 dark:text-teal-400'}`}>
            {summary.expectedRevenue > 0 ? formatPct(summary.profitMarginPct) : '—'}
          </div>
          <div className="mt-1 text-[10px] font-medium text-zinc-500">
            Kâr: {formatTRY(summary.estimatedProfit, true)}
          </div>
        </Widget>
      </div>

      {/* Ana 2 Sütun: Sol (Grafikler + Tablo), Sağ (Özet, Uyarılar, Hızlı İşlemler) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-9">
          {/* 3 Grafik Satırı */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* İş Grubu Karşılaştırma Çubuk Grafiği */}
            <Widget index={6} className="!p-4">
              <WidgetHeader
                icon={<HugeiconsIcon icon={ChartHistogramIcon} size={14} />}
                title="Bütçe – Gerçekleşen"
                subtitle="İş gruplarına göre"
                tint="blue"
              />
              <div className="mt-3 flex items-center gap-3 text-[10px] font-semibold text-zinc-500">
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-blue-500" /> Bütçe</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber-400" /> Gerçekleşen</span>
              </div>
              <div className="mt-3 flex h-40 items-end justify-between gap-2 overflow-x-auto pb-1">
                {workGroups.length === 0 ? (
                  <div className="flex h-full w-full items-center justify-center text-xs text-zinc-400">
                    Poz eklendiğinde grafik oluşur
                  </div>
                ) : (
                  workGroups.slice(0, 7).map((g) => (
                    <div key={g.workGroup} className="flex min-w-[38px] flex-1 flex-col items-center gap-1">
                      <div className="flex h-32 w-full items-end justify-center gap-1">
                        <div
                          title={`Bütçe: ${formatTRY(g.budget)}`}
                          style={{ height: `${Math.max(4, (g.budget / maxBarValue) * 100)}%` }}
                          className="w-3 rounded-t bg-blue-500 transition-all"
                        />
                        <div
                          title={`Gerçekleşen: ${formatTRY(g.actual)}`}
                          style={{ height: `${Math.max(2, (g.actual / maxBarValue) * 100)}%` }}
                          className="w-3 rounded-t bg-amber-400 transition-all"
                        />
                      </div>
                      <span className="max-w-[44px] truncate text-[9px] font-medium text-zinc-500" title={g.workGroup}>
                        {g.workGroup.split(' ')[0]}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Widget>

            {/* Maliyet Dağılımı Donut */}
            <Widget index={7} className="!p-4">
              <WidgetHeader
                icon={<HugeiconsIcon icon={PieChartIcon} size={14} />}
                title="Maliyet Dağılımı"
                subtitle="Gerçekleşen kaynaklar"
                tint="green"
              />
              <div className="mt-4 flex items-center gap-4">
                <div
                  className="relative grid size-32 shrink-0 place-items-center rounded-full"
                  style={{ background: conicGradient }}
                >
                  <div className="grid size-20 place-items-center rounded-full bg-white text-center dark:bg-zinc-900">
                    <div>
                      <div className="text-[11px] font-extrabold text-zinc-900 dark:text-zinc-50">
                        {formatTRY(summary.actualCost, true)}
                      </div>
                      <div className="text-[9px] text-zinc-500">Toplam</div>
                    </div>
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {donutSlices.map((s) => (
                    <div key={s.key} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 truncate text-zinc-600 dark:text-zinc-300">
                        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.label}
                      </span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        %{s.pct.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Widget>

            {/* Kümülatif Maliyet Trendi (S-Eğrisi SVG) */}
            <Widget index={8} className="!p-4">
              <WidgetHeader
                icon={<HugeiconsIcon icon={Analytics01Icon} size={14} />}
                title="Kümülatif Maliyet Trendi"
                subtitle="Planlanan vs gerçekleşen"
                tint="purple"
              />
              <div className="mt-2 flex items-center gap-3 text-[10px] font-semibold text-zinc-500">
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-blue-500" /> Planlanan</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber-400" /> Gerçekleşen</span>
              </div>
              <div className="mt-2">
                <svg viewBox="0 0 260 120" className="h-36 w-full overflow-visible">
                  {[0, 0.25, 0.5, 0.75, 1].map((r) => (
                    <line
                      key={r}
                      x1="0"
                      x2="260"
                      y1={105 - r * 95}
                      y2={105 - r * 95}
                      stroke="currentColor"
                      className="text-zinc-200 dark:text-zinc-800"
                      strokeWidth="1"
                    />
                  ))}
                  <polyline
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2.5"
                    points={trend
                      .map((t, i) => `${(i / 11) * 252 + 4},${105 - (t.planned / maxTrendValue) * 95}`)
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    points={trend
                      .map((t, i) => `${(i / 11) * 252 + 4},${105 - (t.actual / maxTrendValue) * 95}`)
                      .join(' ')}
                  />
                  {trend.map((t, i) => (
                    <text
                      key={t.label}
                      x={(i / 11) * 252 + 4}
                      y="118"
                      fontSize="8"
                      textAnchor="middle"
                      className="fill-zinc-400"
                    >
                      {t.label}
                    </text>
                  ))}
                </svg>
              </div>
            </Widget>
          </div>

          {/* Alt Sekmeli Tablo */}
          <Widget index={9} className="!p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {([
                  ['grup', 'İş Grubu Bazlı'],
                  ['poz', 'Poz Bazlı Maliyet'],
                  ['taseron', 'Taşeron Bazlı'],
                  ['kirilim', 'Finansal Durum (Ayrı)'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setBottomTab(key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      bottomTab === key
                        ? 'bg-amber-400 text-zinc-950 shadow-sm'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center rounded-xl bg-zinc-100 p-0.5 dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => setDisplayMode('tutar')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${displayMode === 'tutar' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-500'}`}
                >
                  Tutar
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('yuzde')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${displayMode === 'yuzde' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-500'}`}
                >
                  Yüzde
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              {bottomTab === 'grup' && (
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">İş Grubu</th>
                      <th className="py-2 px-2 text-right font-semibold">Bütçe Tutarı</th>
                      <th className="py-2 px-2 text-right font-semibold">Gerçekleşen</th>
                      <th className="py-2 px-2 text-right font-semibold">Kalan</th>
                      <th className="py-2 px-2 text-center font-semibold">Gerçekleşme</th>
                      <th className="py-2 px-2 text-right font-semibold">Sapma</th>
                      <th className="py-2 px-2 text-right font-semibold">Tahmini Son</th>
                      <th className="py-2 pl-2 text-right font-semibold">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {workGroups.map((g) => (
                      <tr key={g.workGroup} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="py-2.5 pr-3 font-semibold text-zinc-900 dark:text-zinc-100">
                          {g.workGroup} <span className="text-[10px] font-normal text-zinc-400">({g.pozCount})</span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium">
                          {displayMode === 'tutar' ? formatTRY(g.budget) : formatPct(summary.totalBudget > 0 ? (g.budget / summary.totalBudget) * 100 : 0)}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {displayMode === 'tutar' ? formatTRY(g.actual) : formatPct(g.realizationPct)}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {displayMode === 'tutar' ? formatTRY(g.remaining) : formatPct(g.budget > 0 ? (g.remaining / g.budget) * 100 : 0)}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                              <div
                                className={`h-full rounded-full ${g.realizationPct > 100 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                                style={{ width: `${Math.min(100, Math.max(0, g.realizationPct))}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-bold">{formatPct(g.realizationPct)}</span>
                          </div>
                        </td>
                        <td className={`py-2.5 px-2 text-right font-bold ${g.variance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {g.variance > 0 ? '+' : ''}{formatTRY(g.variance)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold">{formatTRY(g.eac)}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <Badge variant={g.status === 'ustunde' ? 'destructive' : 'success'}>
                            {g.status === 'ustunde' ? 'Bütçe Üstünde' : 'Bütçe Altında'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {workGroups.length === 0 && (
                      <tr><td colSpan={8} className="py-8 text-center text-zinc-400">Henüz poz kaydı bulunmuyor.</td></tr>
                    )}
                  </tbody>
                  {workGroups.length > 0 && (
                    <tfoot className="border-t-2 border-zinc-200 font-bold dark:border-zinc-700">
                      <tr>
                        <td className="py-2.5 pr-3">Genel Toplam</td>
                        <td className="py-2.5 px-2 text-right">{formatTRY(summary.totalBudget)}</td>
                        <td className="py-2.5 px-2 text-right">{formatTRY(summary.actualCost)}</td>
                        <td className="py-2.5 px-2 text-right">{formatTRY(summary.remainingBudget)}</td>
                        <td className="py-2.5 px-2 text-center">{formatPct(summary.realizationPct)}</td>
                        <td className={`py-2.5 px-2 text-right ${summary.budgetVariance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {summary.budgetVariance > 0 ? '+' : ''}{formatTRY(summary.budgetVariance)}
                        </td>
                        <td className="py-2.5 px-2 text-right text-amber-600">{formatTRY(summary.estimateAtCompletion)}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <Badge variant={summary.budgetVariance > 0 ? 'destructive' : 'success'}>
                            {summary.budgetVariance > 0 ? 'Aşım Riski' : 'Bütçe Altında'}
                          </Badge>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}

              {bottomTab === 'poz' && (
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-2 font-semibold">Poz</th>
                      <th className="py-2 px-2 text-right font-semibold">Revize Bütçe</th>
                      <th className="py-2 px-2 text-right font-semibold">Gerçekleşen</th>
                      <th className="py-2 px-2 text-right font-semibold">Taahhüt</th>
                      <th className="py-2 px-2 text-right font-semibold">EAC</th>
                      <th className="py-2 px-2 text-right font-semibold">Sapma</th>
                      <th className="py-2 pl-2 text-right font-semibold">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {metrics.map((m) => (
                      <tr
                        key={m.position.id}
                        onClick={() => onSelectPoz(m.position.id)}
                        className="cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/20"
                      >
                        <td className="py-2.5 pr-2">
                          <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{m.position.poz_code}</span>{' '}
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">{m.position.poz_name}</span>
                        </td>
                        <td className="py-2.5 px-2 text-right">{formatTRY(m.revisedBudget)}</td>
                        <td className="py-2.5 px-2 text-right font-semibold">{formatTRY(m.actualCost)}</td>
                        <td className="py-2.5 px-2 text-right text-zinc-500">{formatTRY(m.committedAmount)}</td>
                        <td className="py-2.5 px-2 text-right">{formatTRY(m.estimateAtCompletion)}</td>
                        <td className={`py-2.5 px-2 text-right font-bold ${m.budgetVariance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {m.budgetVariance > 0 ? '+' : ''}{formatTRY(m.budgetVariance)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <Badge variant={m.status === 'ustunde' ? 'destructive' : m.status === 'risk' ? 'warning' : 'success'}>
                            {m.status === 'ustunde' ? 'Aşım' : m.status === 'risk' ? 'Risk' : 'Normal'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {bottomTab === 'taseron' && (
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Taşeron Firma</th>
                      <th className="py-2 px-2 text-center font-semibold">Poz Sayısı</th>
                      <th className="py-2 px-2 text-right font-semibold">Taahhüt</th>
                      <th className="py-2 px-2 text-right font-semibold">Gerçekleşen Hakediş</th>
                      <th className="py-2 px-2 text-right font-semibold">Fatura</th>
                      <th className="py-2 pl-2 text-right font-semibold">Ödenen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {subcontractors.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-zinc-400">Taşeron hakediş kaydı henüz yok.</td></tr>
                    ) : (
                      subcontractors.map((s) => (
                        <tr key={s.partyName}>
                          <td className="py-2.5 pr-3 font-semibold">{s.partyName}</td>
                          <td className="py-2.5 px-2 text-center">{s.pozCount}</td>
                          <td className="py-2.5 px-2 text-right">{formatTRY(s.contracted)}</td>
                          <td className="py-2.5 px-2 text-right font-bold">{formatTRY(s.actualHakedis)}</td>
                          <td className="py-2.5 px-2 text-right">{formatTRY(s.invoiced)}</td>
                          <td className="py-2.5 pl-2 text-right text-emerald-600">{formatTRY(s.paid)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {bottomTab === 'kirilim' && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { label: 'Taahhüt (Açık Sipariş)', value: summary.committedTotal, note: 'Gerçekleşene eklenmez' },
                    { label: 'Stokta Bekleyen', value: summary.stockTotal, note: 'Tüketilmedi' },
                    { label: 'Gerçekleşen Maliyet', value: summary.actualCost, note: 'Tüketim + Hakediş' },
                    { label: 'Faturalanan', value: summary.invoicedTotal, note: 'Tedarikçi borcu' },
                    { label: 'Ödenen (Nakit Çıkışı)', value: summary.paidTotal, note: 'Finans ödemesi' },
                    { label: 'Tahsilat (Gelir)', value: summary.collectedTotal, note: 'İşveren ödemesi' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200/80 dark:bg-zinc-800/40 dark:ring-zinc-800">
                      <div className="text-[10px] font-semibold text-zinc-500">{item.label}</div>
                      <div className="mt-1 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">{formatTRY(item.value)}</div>
                      <div className="mt-0.5 text-[9px] text-zinc-400">{item.note}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Widget>
        </div>

        {/* Sağ Özet Sütunu */}
        <div className="space-y-4 xl:col-span-3">
          {/* Bütçe Özeti (Proje) */}
          <Widget index={10} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Wallet01Icon} size={14} />}
              title="Bütçe Özeti (Proje)"
              subtitle="Tüm kalemlerin icmali"
              tint="amber"
            />
            <div className="mt-3 space-y-2 text-xs">
              {[
                { label: 'Sözleşme Bedeli', val: formatTRY(summary.contractAmount) },
                { label: 'Toplam Bütçe', val: formatTRY(summary.totalBudget) },
                { label: 'Gerçekleşen Maliyet', val: formatTRY(summary.actualCost) },
                { label: 'Kalan Bütçe', val: formatTRY(summary.remainingBudget) },
                { label: 'Tahmini Son Maliyet', val: formatTRY(summary.estimateAtCompletion) },
                { label: 'Bütçe Sapması', val: `${summary.budgetVariance > 0 ? '+' : ''}${formatTRY(summary.budgetVariance)}`, cls: summary.budgetVariance > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600 font-bold' },
                { label: 'Kâr (Öngörü)', val: formatTRY(summary.estimatedProfit), cls: summary.estimatedProfit >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold' },
                { label: 'Kâr Marjı', val: formatPct(summary.profitMarginPct), cls: 'text-teal-600 font-bold' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between border-b border-zinc-100 pb-1.5 last:border-none last:pb-0 dark:border-zinc-800">
                  <span className="text-zinc-500">{row.label}</span>
                  <span className={row.cls || 'font-semibold text-zinc-900 dark:text-zinc-100'}>{row.val}</span>
                </div>
              ))}
            </div>
          </Widget>

          {/* Poz Bazında Maliyet Uyarıları */}
          <Widget index={11} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Alert02Icon} size={14} />}
              title="Uyarılar & Kritik Pozlar"
              subtitle="Detay için poza tıklayın"
              tint="red"
            />
            <div className="mt-3 space-y-2">
              {alertPozs.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} />
                  Kritik sapmalı poz bulunmuyor.
                </div>
              ) : (
                alertPozs.map((m) => (
                  <button
                    key={m.position.id}
                    type="button"
                    onClick={() => onSelectPoz(m.position.id)}
                    className="flex w-full items-center justify-between rounded-xl bg-zinc-50 px-3 py-2 text-left text-xs transition hover:bg-amber-50 dark:bg-zinc-800/60 dark:hover:bg-zinc-800"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-bold text-zinc-900 dark:text-zinc-100">
                        {m.position.poz_code} · {m.position.poz_name}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {m.qtyOverrun ? 'Miktar aşımı riski · ' : ''}EAC: {formatTRY(m.estimateAtCompletion, true)}
                      </div>
                    </div>
                    <Badge variant={m.budgetVariancePct > 0 ? 'destructive' : m.budgetVariancePct < 0 ? 'success' : 'warning'}>
                      {formatPct(m.budgetVariancePct, true)}
                    </Badge>
                  </button>
                ))
              )}
            </div>
          </Widget>

          {/* Hızlı İşlemler */}
          <Widget index={12} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Layers01Icon} size={14} />}
              title="Hızlı İşlemler"
              tint="blue"
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: 'Yeni Bütçe', icon: Add01Icon, action: onOpenNewVersion },
                { label: 'Maliyet Kaydı', icon: Coins01Icon, action: onOpenNewEntry },
                { label: 'Bütçe Revizyonu', icon: FileEditIcon, action: onOpenNewRevision },
                { label: 'Poz Analizi', icon: Analytics01Icon, action: () => onNavigateTab('poz-analiz') },
                { label: 'Kârlılık Raporu', icon: PercentCircleIcon, action: () => onNavigateTab('karlilik') },
                { label: 'Poz Maliyetleri', icon: Layers01Icon, action: () => onNavigateTab('poz-butce') },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.action}
                  className="flex flex-col items-center gap-1.5 rounded-xl bg-zinc-50 p-3 text-[11px] font-semibold text-zinc-700 ring-1 ring-zinc-200/80 transition hover:bg-blue-50 hover:text-blue-700 hover:ring-blue-200 dark:bg-zinc-800/60 dark:text-zinc-200 dark:ring-zinc-700 dark:hover:bg-blue-950/30"
                >
                  <HugeiconsIcon icon={btn.icon} size={18} />
                  <span className="text-center leading-tight">{btn.label}</span>
                </button>
              ))}
            </div>
          </Widget>
        </div>
      </div>
    </div>
  );
}
