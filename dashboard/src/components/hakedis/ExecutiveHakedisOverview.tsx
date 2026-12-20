'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  Analytics01Icon,
  ArrowLeftRightIcon,
  ArrowRight01Icon,
  Clock01Icon,
  Coins01Icon,
  Edit02Icon,
  EyeIcon,
  File01Icon,
  FileAddIcon,
  Layers01Icon,
  MoneyReceiveSquareIcon,
  MoneySendSquareIcon,
  RulerIcon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { supabase } from '@/lib/supabase';
import type { ErpContract, HakedisSubModule } from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, roundMoney } from '@/lib/sozlesmePozCalc';

interface ExecutiveHakedisOverviewProps {
  projectId: string;
  contracts: ErpContract[];
  onNavigate: (sub: HakedisSubModule, contractId?: string) => void;
}

interface ReportAggRow {
  id: string;
  report_no: string;
  hakedis_direction: 'gelir' | 'gider';
  employer_name: string;
  contractor_name: string;
  manufacturing_period: string;
  issue_date: string | null;
  due_date: string | null;
  gross_amount: number;
  net_payable_amount: number;
  collected_or_paid_amount: number;
  approval_status: string;
}

interface PositionAggRow {
  id: string;
  poz_no: string;
  name: string;
  contract_qty: number;
  prev_approved_qty: number;
  curr_approved_qty: number;
}

interface WorkProgressRow {
  section: string;
  weight: number;
  progress: number;
}

const SECTION_LABELS: Record<string, string> = {
  hafriyat: 'Hafriyat',
  temel: 'Temel',
  kaba: 'Kaba İnşaat',
  duvar: 'Duvar',
  cati: 'Çatı',
  ince: 'İnce İşler',
  mekanik: 'Mekanik',
  elektrik: 'Elektrik',
  peyzaj: 'Peyzaj',
  cevre_duzenleme: 'Çevre Düzenleme',
  sosyal_tesis: 'Sosyal Tesis',
  otopark: 'Otopark',
};

const fmtShortTL = (val: number) => {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace('.', ',')} Mn`;
  if (abs >= 1_000) return `${(val / 1_000).toFixed(0)} Bin`;
  return String(Math.round(val));
};

export function ExecutiveHakedisOverview({
  projectId,
  contracts,
  onNavigate,
}: ExecutiveHakedisOverviewProps) {
  const [reports, setReports] = useState<ReportAggRow[]>([]);
  const [positions, setPositions] = useState<PositionAggRow[]>([]);
  const [progressGroups, setProgressGroups] = useState<WorkProgressRow[]>([]);
  const [counts, setCounts] = useState({
    pozLibrary: 0,
    metraj: 0,
    amendments: 0,
  });
  const [manualCostTotal, setManualCostTotal] = useState(0);
  const [otherOverheadTotal, setOtherOverheadTotal] = useState(0);
  const [tableFilter, setTableFilter] = useState<'all' | 'gelir' | 'gider'>('all');

  const loadData = useCallback(async () => {
    const [rRes, posRes, cRes, libRes, mRes, aRes, wiRes, peRes] = await Promise.all([
      supabase
        .from('hakedis_reports')
        .select('id,report_no,hakedis_direction,employer_name,contractor_name,manufacturing_period,issue_date,due_date,gross_amount,net_payable_amount,collected_or_paid_amount,approval_status')
        .eq('project_id', projectId)
        .order('issue_date', { ascending: false }),
      supabase
        .from('contract_positions')
        .select('id,poz_no,name,contract_qty,prev_approved_qty,curr_approved_qty')
        .eq('project_id', projectId),
      supabase
        .from('project_cost_entries')
        .select('cost_category,amount_excl_vat')
        .eq('project_id', projectId),
      supabase.from('position_library').select('id', { count: 'exact', head: true }).eq('is_archived', false),
      supabase.from('hakedis_metraj_rows').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
      supabase.from('contract_amendments').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
      supabase.from('work_items').select('id,section,weight').eq('project_id', projectId),
      supabase.from('progress_entries').select('work_item_id,completion_rate').eq('project_id', projectId),
    ]);

    setReports((rRes.data ?? []) as ReportAggRow[]);
    setPositions((posRes.data ?? []) as PositionAggRow[]);
    setCounts({
      pozLibrary: libRes.count ?? 0,
      metraj: mRes.count ?? 0,
      amendments: aRes.count ?? 0,
    });

    let directCost = 0;
    let overhead = 0;
    for (const c of (cRes.data ?? []) as Array<{ cost_category: string; amount_excl_vat: number }>) {
      if (c.cost_category === 'santiye_genel' || c.cost_category === 'diger') {
        overhead = roundMoney(overhead + Number(c.amount_excl_vat || 0));
      } else {
        directCost = roundMoney(directCost + Number(c.amount_excl_vat || 0));
      }
    }
    setManualCostTotal(directCost);
    setOtherOverheadTotal(overhead);

    // Blok × Kat imalat matrisinden iş grubu ilerleme özeti
    const wiMap = new Map<string, { section: string; weight: number }>();
    for (const w of (wiRes.data ?? []) as Array<{ id: string; section: string; weight: number }>) {
      wiMap.set(w.id, { section: w.section || 'kaba', weight: Number(w.weight || 1) });
    }
    const secAcc = new Map<string, { weightSum: number; progSum: number; count: number }>();
    for (const pe of (peRes.data ?? []) as Array<{ work_item_id: string; completion_rate: number }>) {
      const info = wiMap.get(pe.work_item_id);
      if (!info) continue;
      const key =
        info.section === 'hafriyat' || info.section === 'temel' || info.section === 'kaba' || info.section === 'duvar'
          ? 'kaba'
          : info.section === 'mekanik'
            ? 'mekanik'
            : info.section === 'elektrik'
              ? 'elektrik'
              : 'ince';
      const cur = secAcc.get(key) ?? { weightSum: 0, progSum: 0, count: 0 };
      cur.weightSum += info.weight;
      cur.progSum += Number(pe.completion_rate || 0);
      cur.count += 1;
      secAcc.set(key, cur);
    }
    const defaultGroups = [
      { key: 'kaba', label: 'Kaba İnşaat', w: 30 },
      { key: 'ince', label: 'İnce İşler', w: 35 },
      { key: 'mekanik', label: 'Mekanik', w: 20 },
      { key: 'elektrik', label: 'Elektrik', w: 15 },
    ];
    setProgressGroups(
      defaultGroups.map((g) => {
        const s = secAcc.get(g.key);
        const avg = s && s.count > 0 ? Math.min(100, roundMoney(s.progSum / s.count)) : 0;
        return { section: SECTION_LABELS[g.key] || g.label, weight: g.w, progress: avg };
      })
    );
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in30 = today.getTime() + 30 * 24 * 60 * 60 * 1000;

    let totalIncome = 0;
    let totalExpense = 0;
    let pendingReceivables = 0;
    let pendingPayables = 0;
    let overdueSubCount = 0;
    let statusPending = 0;
    let statusReview = 0;
    let statusApproved = 0;
    let statusRejected = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    const monthlyMap = new Map<string, { label: string; gelir: number; gider: number }>();

    for (const r of reports) {
      const gross = Number(r.gross_amount || 0);
      const net = Number(r.net_payable_amount || 0);
      const paid = Number(r.collected_or_paid_amount || 0);
      const rem = roundMoney(Math.max(0, net - paid));

      if (r.hakedis_direction === 'gelir') {
        totalIncome = roundMoney(totalIncome + gross);
        pendingReceivables = roundMoney(pendingReceivables + rem);
        incomeCount += 1;
      } else {
        totalExpense = roundMoney(totalExpense + gross);
        pendingPayables = roundMoney(pendingPayables + rem);
        expenseCount += 1;
        if (r.due_date && new Date(r.due_date).getTime() < today.getTime() && rem > 0.01) {
          overdueSubCount += 1;
        }
      }

      if (r.approval_status === 'onaylandi') statusApproved += 1;
      else if (r.approval_status === 'reddedildi') statusRejected += 1;
      else if (r.approval_status === 'teknik_onay' || r.approval_status === 'pm_onay' || r.approval_status === 'finans_onay') statusReview += 1;
      else statusPending += 1;

      const mKey = (r.manufacturing_period || r.issue_date?.slice(0, 7) || '2026-12').slice(0, 7);
      const mCur = monthlyMap.get(mKey) ?? { label: mKey.slice(5, 7) + '/' + mKey.slice(2, 4), gelir: 0, gider: 0 };
      if (r.hakedis_direction === 'gelir') mCur.gelir = roundMoney(mCur.gelir + gross);
      else mCur.gider = roundMoney(mCur.gider + gross);
      monthlyMap.set(mKey, mCur);
    }

    const totalExpenseWithCost = roundMoney(totalExpense + manualCostTotal);
    const grossProfit = roundMoney(totalIncome - totalExpenseWithCost);
    const grossMargin = totalIncome > 0 ? roundMoney((grossProfit / totalIncome) * 100) : 0;
    const netProfit = roundMoney(grossProfit - otherOverheadTotal);
    const netMargin = totalIncome > 0 ? roundMoney((netProfit / totalIncome) * 100) : 0;

    const initialContract = roundMoney(contracts.reduce((s, c) => s + Number(c.initial_amount || 0), 0));
    const currentContract = roundMoney(contracts.reduce((s, c) => s + Number(c.current_amount || 0), 0));
    const amendmentDiff = roundMoney(currentContract - initialContract);
    const remainingContract = roundMoney(Math.max(0, currentContract - totalExpense));

    const overLimitCount = positions.filter(
      (p) => Number(p.contract_qty || 0) > 0 && Number(p.prev_approved_qty || 0) + Number(p.curr_approved_qty || 0) > Number(p.contract_qty || 0)
    ).length;

    const expiringBondsCount = contracts.filter((c) => {
      const dt = c.bond_end_date || c.retention_release_date;
      if (!dt) return false;
      const ms = new Date(dt).getTime();
      return ms >= today.getTime() && ms <= in30;
    }).length;

    const weightedProgress =
      progressGroups.length > 0
        ? roundMoney(progressGroups.reduce((s, g) => s + (g.progress * g.weight) / 100, 0))
        : 0;

    const monthlySeries = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, v]) => ({ ...v, kar: roundMoney(v.gelir - v.gider) }));

    return {
      totalIncome,
      totalExpense,
      totalExpenseWithCost,
      pendingReceivables,
      pendingPayables,
      grossProfit,
      grossMargin,
      netProfit,
      netMargin,
      initialContract,
      currentContract,
      amendmentDiff,
      remainingContract,
      overLimitCount,
      expiringBondsCount,
      overdueSubCount,
      statusPending,
      statusReview,
      statusApproved,
      statusRejected,
      incomeCount,
      expenseCount,
      weightedProgress,
      monthlySeries,
    };
  }, [reports, contracts, positions, manualCostTotal, otherOverheadTotal, progressGroups]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => tableFilter === 'all' || r.hakedis_direction === tableFilter).slice(0, 6);
  }, [reports, tableFilter]);

  const maxChartVal = useMemo(() => {
    const m = Math.max(
      1,
      ...metrics.monthlySeries.map((s) => Math.max(s.gelir, s.gider, Math.abs(s.kar)))
    );
    return m;
  }, [metrics.monthlySeries]);

  const quickCards: Array<{
    sub: HakedisSubModule;
    label: string;
    value: string;
    tint: string;
    icon: typeof File01Icon;
  }> = [
    { sub: 'sozlesmeler', label: 'Sözleşmeler', value: `${contracts.length} Aktif`, tint: 'text-sky-400', icon: File01Icon },
    { sub: 'poz-kutuphanesi', label: 'Poz Kütüphanesi', value: `${counts.pozLibrary} Poz`, tint: 'text-amber-400', icon: Layers01Icon },
    { sub: 'kesif-metraj', label: 'Metraj ve İmalat', value: `${counts.metraj} Kayıt`, tint: 'text-blue-400', icon: RulerIcon },
    { sub: 'gelir-hakedisi', label: 'Gelir Hakedişleri', value: `${metrics.incomeCount} Hakediş`, tint: 'text-emerald-400', icon: MoneyReceiveSquareIcon },
    { sub: 'gider-hakedisi', label: 'Gider Hakedişleri', value: `${metrics.expenseCount} Hakediş`, tint: 'text-rose-400', icon: MoneySendSquareIcon },
    { sub: 'avans-teminat', label: 'Avans / Teminat', value: `${contracts.length} Sözleşme`, tint: 'text-teal-400', icon: ArrowLeftRightIcon },
    { sub: 'zeyilname-revizyon', label: 'Zeyilname', value: `${counts.amendments} Adet`, tint: 'text-violet-400', icon: FileAddIcon },
    { sub: 'hakedis-raporlari', label: 'Raporlar', value: 'Tüm Raporlar', tint: 'text-cyan-400', icon: Analytics01Icon },
  ];

  return (
    <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-[1fr_300px]">
      {/* SOL ANA PANEL */}
      <div className="min-w-0 space-y-3.5">
        {/* 5'li Executive KPI Kartları */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => onNavigate('gelir-hakedisi')}
            className="group rounded-2xl border border-slate-700/70 bg-slate-900/95 p-3.5 text-left transition hover:border-emerald-500/60 hover:bg-slate-800/95 cursor-pointer"
          >
            <div className="flex items-start gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <HugeiconsIcon icon={Coins01Icon} size={18} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-medium text-slate-400">Toplam Gelir Hakedişi</p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-white">{fmtCurrencyTR(metrics.totalIncome)}</p>
                <p className="mt-0.5 text-[10px] font-medium text-emerald-400">{metrics.incomeCount} hakediş</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('gider-hakedisi')}
            className="group rounded-2xl border border-slate-700/70 bg-slate-900/95 p-3.5 text-left transition hover:border-rose-500/60 hover:bg-slate-800/95 cursor-pointer"
          >
            <div className="flex items-start gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-500/15 text-rose-400">
                <HugeiconsIcon icon={Coins01Icon} size={18} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-medium text-slate-400">Toplam Gider Hakedişi</p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-white">{fmtCurrencyTR(metrics.totalExpense)}</p>
                <p className="mt-0.5 text-[10px] font-medium text-rose-400">{metrics.expenseCount} hakediş</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('fatura-tahsilat')}
            className="group rounded-2xl border border-slate-700/70 bg-slate-900/95 p-3.5 text-left transition hover:border-violet-500/60 hover:bg-slate-800/95 cursor-pointer"
          >
            <div className="flex items-start gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-400">
                <HugeiconsIcon icon={Clock01Icon} size={18} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-medium text-slate-400">Tahsilat Bekleyen</p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-white">{fmtCurrencyTR(metrics.pendingReceivables)}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">İşveren açık bakiye</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('fatura-tahsilat')}
            className="group rounded-2xl border border-slate-700/70 bg-slate-900/95 p-3.5 text-left transition hover:border-amber-500/60 hover:bg-slate-800/95 cursor-pointer"
          >
            <div className="flex items-start gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-400">
                <HugeiconsIcon icon={Wallet01Icon} size={18} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-medium text-slate-400">Ödeme Bekleyen</p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-white">{fmtCurrencyTR(metrics.pendingPayables)}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">Taşeron açık borç</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('karlilik-analizi')}
            className="group rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-950/70 to-slate-900 p-3.5 text-left transition hover:border-emerald-400/70 cursor-pointer"
          >
            <div className="flex items-start gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <HugeiconsIcon icon={Analytics01Icon} size={18} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-medium text-emerald-200/80">Proje Brüt Kârı</p>
                <p className="mt-0.5 text-base font-bold tabular-nums text-white">{fmtCurrencyTR(metrics.grossProfit)}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-emerald-400">Kâr Marjı: %{metrics.grossMargin}</p>
              </div>
            </div>
          </button>
        </div>

        {/* Orta 2'li Analiz Satırı */}
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {/* Proje İlerleme (Blok × Kat İmalat Matrisi) */}
          <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-white">Proje İlerleme <span className="font-normal text-slate-400">(Blok × Kat İmalat Matrisi)</span></h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('kesif-metraj')}
                className="text-[11px] font-medium text-amber-400 hover:underline cursor-pointer"
              >
                Metraja Git →
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-[1.2fr_0.5fr_0.6fr_1fr_0.5fr] gap-2 border-b border-slate-800 pb-1.5 text-[10px] font-semibold text-slate-400">
                <span>İş Grubu</span>
                <span className="text-right">Ağırlık</span>
                <span className="text-right">Gerç.</span>
                <span className="text-center">İlerleme</span>
                <span className="text-right">Oran</span>
              </div>
              {progressGroups.map((g) => (
                <div key={g.section} className="grid grid-cols-[1.2fr_0.5fr_0.6fr_1fr_0.5fr] items-center gap-2">
                  <span className="truncate font-medium text-slate-200">{g.section}</span>
                  <span className="text-right tabular-nums text-slate-400">%{g.weight}</span>
                  <span className="text-right tabular-nums text-slate-200">%{g.progress}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, g.progress))}%` }}
                    />
                  </div>
                  <span className="text-right tabular-nums font-semibold text-white">%{g.progress}</span>
                </div>
              ))}
              <div className="grid grid-cols-[1.2fr_0.5fr_0.6fr_1fr_0.5fr] items-center gap-2 border-t border-slate-800 pt-2.5">
                <span className="font-bold text-amber-400">Ağırlıklı Genel İlerleme</span>
                <span className="text-right tabular-nums font-semibold text-white">%100</span>
                <span />
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, metrics.weightedProgress))}%` }}
                  />
                </div>
                <span className="text-right tabular-nums text-sm font-bold text-amber-400">%{metrics.weightedProgress}</span>
              </div>
            </div>
          </div>

          {/* Gelir - Gider - Kârlılık Trendi */}
          <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-white">Gelir – Gider – Kârlılık Trendi <span className="font-normal text-slate-400">(Aylık)</span></h3>
              <div className="flex items-center gap-3 text-[10px] text-slate-300">
                <span className="inline-flex items-center gap-1"><i className="size-2 rounded-xs bg-sky-500" /> Gelir</span>
                <span className="inline-flex items-center gap-1"><i className="size-2 rounded-xs bg-rose-500" /> Gider</span>
                <span className="inline-flex items-center gap-1"><i className="size-2 rounded-xs bg-emerald-400" /> Brüt Kâr</span>
              </div>
            </div>

            {metrics.monthlySeries.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 text-center">
                <p className="text-xs text-slate-400">Henüz aylık trend verisi oluşmadı.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('gelir-hakedisi')}
                  className="mt-2 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  + İlk Hakedişi Ekle
                </button>
              </div>
            ) : (
              <div className="flex h-44 items-end gap-3 px-1 pt-4">
                {metrics.monthlySeries.map((pt) => {
                  const hInc = Math.max(4, Math.round((pt.gelir / maxChartVal) * 100));
                  const hExp = Math.max(4, Math.round((pt.gider / maxChartVal) * 100));
                  return (
                    <div key={pt.label} className="flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex h-28 w-full items-end justify-center gap-1">
                        <div
                          title={`Gelir: ${fmtCurrencyTR(pt.gelir)}`}
                          className="w-3.5 rounded-t bg-sky-500 transition-all"
                          style={{ height: `${hInc}%` }}
                        />
                        <div
                          title={`Gider: ${fmtCurrencyTR(pt.gider)}`}
                          className="w-3.5 rounded-t bg-rose-500 transition-all"
                          style={{ height: `${hExp}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-medium text-emerald-400">{fmtShortTL(pt.kar)}</span>
                      <span className="text-[10px] text-slate-400">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 8'li İnteraktif Hızlı Erişim Kartları */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
          {quickCards.map((c) => (
            <button
              key={c.sub}
              type="button"
              onClick={() => onNavigate(c.sub)}
              className="group flex flex-col justify-between rounded-xl border border-slate-700/70 bg-slate-900/95 p-3 text-left transition hover:border-amber-400/60 hover:bg-slate-800/95 cursor-pointer"
            >
              <HugeiconsIcon icon={c.icon} size={20} className={c.tint} />
              <div className="mt-2.5">
                <p className="truncate text-[11px] font-semibold text-white">{c.label}</p>
                <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400 group-hover:text-amber-300">
                  <span className="truncate">{c.value}</span>
                  <HugeiconsIcon icon={ArrowRight01Icon} size={11} />
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Son Hakedişler Tablosu */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-white">Son Hakedişler</h3>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-800 p-0.5 text-[11px]">
                {[
                  { id: 'all', label: 'Tümü' },
                  { id: 'gelir', label: 'Gelir (İşveren)' },
                  { id: 'gider', label: 'Gider (Taşeron)' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTableFilter(f.id as typeof tableFilter)}
                    className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                      tableFilter === f.id ? 'bg-amber-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onNavigate(tableFilter === 'gelir' ? 'gelir-hakedisi' : 'gider-hakedisi')}
                className="text-[11px] font-medium text-amber-400 hover:underline cursor-pointer"
              >
                Detaylı Listeye Git →
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-semibold text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Hakediş No</th>
                  <th className="py-2 pr-2">Tür</th>
                  <th className="py-2 pr-2">Sözleşme / Firma</th>
                  <th className="py-2 pr-2">Dönem</th>
                  <th className="py-2 pr-2 text-right">Brüt Hakediş</th>
                  <th className="py-2 pr-2 text-right">Kesintiler</th>
                  <th className="py-2 pr-2 text-right">Net Tutar</th>
                  <th className="py-2 pr-2">Durum</th>
                  <th className="py-2 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-400">
                      Seçili filtrede hakediş kaydı bulunmuyor.
                      <div className="mt-2 flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('gelir-hakedisi')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          <HugeiconsIcon icon={Add01Icon} size={12} /> Yeni Gelir Hakedişi
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('gider-hakedisi')}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
                        >
                          <HugeiconsIcon icon={Add01Icon} size={12} /> Yeni Gider Hakedişi
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((r, idx) => {
                    const isInc = r.hakedis_direction === 'gelir';
                    const gross = Number(r.gross_amount || 0);
                    const net = Number(r.net_payable_amount || 0);
                    const ded = roundMoney(Math.max(0, gross - net));
                    const party = isInc ? `İşveren – ${r.employer_name || '—'}` : `Taşeron – ${r.contractor_name || '—'}`;
                    const closed = net > 0 && Number(r.collected_or_paid_amount || 0) >= net - 0.01;
                    return (
                      <tr key={r.id} className="border-b border-slate-800/80 hover:bg-slate-800/50">
                        <td className="py-2.5 pr-2 text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 pr-2 font-semibold text-white">{r.report_no}</td>
                        <td className="py-2.5 pr-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${isInc ? 'bg-emerald-600' : 'bg-sky-600'}`}>
                            {isInc ? 'Gelir' : 'Gider'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-2 text-slate-200">{party}</td>
                        <td className="py-2.5 pr-2 text-slate-400">{r.manufacturing_period || '—'}</td>
                        <td className="py-2.5 pr-2 text-right tabular-nums text-white">{fmtCurrencyTR(gross)}</td>
                        <td className="py-2.5 pr-2 text-right tabular-nums text-slate-300">{fmtCurrencyTR(ded)}</td>
                        <td className="py-2.5 pr-2 text-right tabular-nums font-bold text-white">{fmtCurrencyTR(net)}</td>
                        <td className="py-2.5 pr-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${
                              closed
                                ? 'bg-emerald-600'
                                : r.approval_status === 'onaylandi'
                                  ? 'bg-teal-600'
                                  : 'bg-amber-600'
                            }`}
                          >
                            {closed ? 'Ödendi' : r.approval_status === 'onaylandi' ? 'Onaylandı' : 'Onay Bekliyor'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onNavigate(isInc ? 'gelir-hakedisi' : 'gider-hakedisi')}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-700 hover:text-white cursor-pointer"
                              title="Görüntüle"
                            >
                              <HugeiconsIcon icon={EyeIcon} size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate(isInc ? 'gelir-hakedisi' : 'gider-hakedisi')}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-700 hover:text-amber-300 cursor-pointer"
                              title="Düzenle"
                            >
                              <HugeiconsIcon icon={Edit02Icon} size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* SAĞ ÖZET PANELİ */}
      <aside className="space-y-3.5">
        {/* Onay ve İşlem Durumu */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-white">
            <span className="size-2 rounded-full bg-amber-400" />
            Onay ve İşlem Durumu
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Onay Bekleyen Hakediş', count: metrics.statusPending, badge: 'bg-amber-500 text-slate-950', sub: 'hakedis-onay' as HakedisSubModule },
              { label: 'Kontrol Aşamasında', count: metrics.statusReview, badge: 'bg-slate-700 text-white', sub: 'hakedis-onay' as HakedisSubModule },
              { label: 'Onaylanan (Bu Dönem)', count: metrics.statusApproved, badge: 'bg-emerald-600 text-white', sub: 'hakedis-gecmisi' as HakedisSubModule },
              { label: 'Reddedilen', count: metrics.statusRejected, badge: 'bg-rose-600 text-white', sub: 'hakedis-onay' as HakedisSubModule },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.sub)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-slate-800 cursor-pointer"
              >
                <span className="text-slate-300">{item.label}</span>
                <span className={`min-w-6 rounded-full px-2 py-0.5 text-center text-[10px] font-bold ${item.badge}`}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Uyarılar ve Bildirimler */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold text-white">
            <HugeiconsIcon icon={Alert02Icon} size={14} className="text-amber-400" />
            Uyarılar ve Bildirimler
          </h3>
          <div className="space-y-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('sozlesme-pozlari')}
              className="flex w-full items-center justify-between rounded-lg bg-slate-800/70 px-2.5 py-2 text-left hover:bg-slate-800 cursor-pointer"
            >
              <span className="text-rose-300">{metrics.overLimitCount} pozda miktar aşımı</span>
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} className="text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('avans-teminat')}
              className="flex w-full items-center justify-between rounded-lg bg-slate-800/70 px-2.5 py-2 text-left hover:bg-slate-800 cursor-pointer"
            >
              <span className="text-amber-300">{metrics.expiringBondsCount} teminatın vadesi 30 günde doluyor</span>
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} className="text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('gider-hakedisi')}
              className="flex w-full items-center justify-between rounded-lg bg-slate-800/70 px-2.5 py-2 text-left hover:bg-slate-800 cursor-pointer"
            >
              <span className="text-sky-300">{metrics.overdueSubCount} taşeron hakedişinin vadesi geçti</span>
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} className="text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fiyat-farki')}
              className="flex w-full items-center justify-between rounded-lg bg-slate-800/70 px-2.5 py-2 text-left hover:bg-slate-800 cursor-pointer"
            >
              <span className="text-slate-300">Fiyat farkı endekslerini kontrol et</span>
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} className="text-slate-400" />
            </button>
          </div>
        </div>

        {/* Sözleşme Özeti */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
          <h3 className="mb-3 text-xs font-bold text-white">Sözleşme Özeti <span className="font-normal text-slate-400">(Proje)</span></h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-slate-400">İlk Sözleşme Bedeli</span><span className="tabular-nums font-medium">{fmtCurrencyTR(metrics.initialContract)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Güncel Sözleşme Bedeli</span><span className="tabular-nums font-semibold text-white">{fmtCurrencyTR(metrics.currentContract)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Zeyilname Toplamı</span><span className="tabular-nums text-amber-400">{metrics.amendmentDiff >= 0 ? '+' : ''}{fmtCurrencyTR(metrics.amendmentDiff)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Gerçekleşen İmalat</span><span className="tabular-nums text-emerald-400">{fmtCurrencyTR(metrics.totalExpense)}</span></div>
            <div className="flex justify-between border-t border-slate-800 pt-2"><span className="text-slate-300 font-medium">Kalan Sözleşme</span><span className="tabular-nums font-bold text-white">{fmtCurrencyTR(metrics.remainingContract)}</span></div>
          </div>
        </div>

        {/* Proje Kârlılık Özeti */}
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-4 text-slate-100">
          <h3 className="mb-3 text-xs font-bold text-white">Proje Kârlılık Özeti</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-slate-400">Gelir (İşveren)</span><span className="tabular-nums font-semibold text-emerald-400">{fmtCurrencyTR(metrics.totalIncome)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Gider (Taşeron + Maliyet)</span><span className="tabular-nums text-rose-400">{fmtCurrencyTR(metrics.totalExpenseWithCost)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Diğer Proje Giderleri</span><span className="tabular-nums text-slate-300">{fmtCurrencyTR(otherOverheadTotal)}</span></div>
            <div className="flex justify-between border-t border-slate-800 pt-2">
              <span className="font-bold text-white">Net Kâr</span>
              <span className={`tabular-nums text-sm font-bold ${metrics.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fmtCurrencyTR(metrics.netProfit)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Net Kâr Marjı</span>
              <span className="tabular-nums font-bold text-emerald-400">%{metrics.netMargin}</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
