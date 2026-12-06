'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  CheckmarkBadge01Icon,
  Delete01Icon,
  File01Icon,
  Invoice01Icon,
  Layers01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { supabase, type Profile, type Project } from '@/lib/supabase';
import {
  calcDeductionTotals,
  calcKapakSummary,
  calcMetrajRowQty,
  calcSheetPeriodQty,
  DEFAULT_DEDUCTIONS,
  isProtocolMetraj,
  METRAJ_SHEETS,
  type HakedisDeduction,
  type HakedisIcmalItem,
  type HakedisMetrajRow,
  type HakedisReport,
} from '@/lib/hakedisCalc';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import type { DashboardTab } from '@/components/layout/Sidebar';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const STORAGE_PROJECT_KEY = 'proje_sukr_project_id';

type HakedisTab = 'kapak' | 'icmal' | 'yesil' | 'metraj' | 'kesinti';

const fmtTL = (n: number) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 2,
  }).format(n || 0);

const emptyReport = (projectId: string, periodIndex: number): HakedisReport => ({
  project_id: projectId,
  report_no: `Hak.${String(periodIndex).padStart(2, '0')}`,
  period_index: periodIndex,
  employer_name: '',
  contractor_name: '',
  site_location: '',
  work_name: '',
  start_date: '',
  end_date: '',
  contract_amount: 0,
  prepared_by: '',
  issue_date: '2026-12-06',
  contract_no: '',
  manufacturing_period: '',
  kdv_rate: 20,
  tevkifat_rate: 40,
  advance_given: 0,
  advance_rate: 0,
  collateral_rate: 0,
  barter_given: 0,
  barter_rate: 0,
  stopaj_rate: 0,
  cash_rate: 50,
  check_rate: 50,
  check_maturity: '90 Gün',
  approvals: {},
});

export function HakedisView() {
  return (
    <PlanGuard>
      {(profile) => <HakedisContent profile={profile} />}
    </PlanGuard>
  );
}

function HakedisContent({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [periodIndex, setPeriodIndex] = useState<number>(1);
  const [tab, setTab] = useState<HakedisTab>('kapak');
  const [activeSheet, setActiveSheet] = useState<string>('01');

  const [report, setReport] = useState<HakedisReport | null>(null);
  const [icmalItems, setIcmalItems] = useState<HakedisIcmalItem[]>([]);
  const [metrajRows, setMetrajRows] = useState<HakedisMetrajRow[]>([]);
  const [deductions, setDeductions] = useState<HakedisDeduction[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const selectProject = useCallback((id: string | null) => {
    setProjectId(id);
    if (typeof window !== 'undefined') {
      if (id) window.sessionStorage.setItem(STORAGE_PROJECT_KEY, id);
      else window.sessionStorage.removeItem(STORAGE_PROJECT_KEY);
    }
  }, []);

  useEffect(() => {
    supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        const list = (data ?? []) as Project[];
        setProjects(list);
        const saved =
          typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_PROJECT_KEY) : null;
        setProjectId(list.find((p) => p.id === saved)?.id ?? list[0]?.id ?? null);
      });
  }, []);

  const loadHakedisData = useCallback(async (pid: string, pIdx: number) => {
    const reportNo = `Hak.${String(pIdx).padStart(2, '0')}`;
    const [rRes, iRes, mRes, dRes] = await Promise.all([
      supabase
        .from('hakedis_reports')
        .select('*')
        .eq('project_id', pid)
        .eq('report_no', reportNo)
        .maybeSingle(),
      supabase.from('hakedis_icmal_items').select('*').eq('project_id', pid).order('row_no'),
      supabase.from('hakedis_metraj_rows').select('*').eq('project_id', pid).order('row_no'),
      supabase.from('hakedis_deductions').select('*').eq('project_id', pid).order('row_no'),
    ]);

    setReport(rRes.data ? (rRes.data as HakedisReport) : emptyReport(pid, pIdx));
    setIcmalItems((iRes.data ?? []) as HakedisIcmalItem[]);
    setMetrajRows((mRes.data ?? []) as HakedisMetrajRow[]);

    let dList = (dRes.data ?? []) as HakedisDeduction[];
    if (dList.length === 0) {
      const { data: inserted } = await supabase
        .from('hakedis_deductions')
        .insert(
          DEFAULT_DEDUCTIONS.map((d) => ({
            project_id: pid,
            row_no: d.row_no,
            group_name: d.group_name,
            description: d.description,
            period_amounts: {},
          }))
        )
        .select();
      dList = (inserted ?? []) as HakedisDeduction[];
    }
    setDeductions(dList);
  }, []);

  useEffect(() => {
    if (projectId) loadHakedisData(projectId, periodIndex);
  }, [projectId, periodIndex, loadHakedisData]);

  const summary = useMemo(() => {
    if (!report) return null;
    return calcKapakSummary(report, icmalItems, metrajRows, deductions);
  }, [report, icmalItems, metrajRows, deductions]);

  const saveReport = async () => {
    if (!report || !projectId) return;
    setSaving(true);
    try {
      const payload = {
        ...report,
        project_id: projectId,
        start_date: report.start_date || null,
        end_date: report.end_date || null,
        issue_date: report.issue_date || null,
      };
      const { data, error } = await supabase
        .from('hakedis_reports')
        .upsert(payload, { onConflict: 'project_id,report_no' })
        .select()
        .single();
      if (error) throw error;
      if (data) setReport(data as HakedisReport);
      setMsg(`${report.report_no} kapak bilgileri kaydedildi.`);
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const addIcmalItem = async () => {
    if (!projectId) return;
    const nextNo = icmalItems.length + 1;
    const { data, error } = await supabase
      .from('hakedis_icmal_items')
      .insert({
        project_id: projectId,
        row_no: nextNo,
        section: 'Sözleşme İşleri',
        contract_code: `POZ-${String(nextNo).padStart(2, '0')}`,
        description: 'Yeni İmalat Kalemi',
        discovery_qty: 0,
        unit: 'm²',
        unit_price: 0,
        metraj_sheet: '01',
      })
      .select()
      .single();
    if (!error && data) setIcmalItems((prev) => [...prev, data as HakedisIcmalItem]);
  };

  const updateIcmalItem = async (id: string, patch: Partial<HakedisIcmalItem>) => {
    setIcmalItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    await supabase.from('hakedis_icmal_items').update(patch).eq('id', id);
  };

  const deleteIcmalItem = async (id: string) => {
    setIcmalItems((prev) => prev.filter((x) => x.id !== id));
    await supabase.from('hakedis_icmal_items').delete().eq('id', id);
  };

  const sheetRows = useMemo(
    () =>
      metrajRows.filter(
        (r) => r.sheet_no === activeSheet && r.period_index === periodIndex
      ),
    [metrajRows, activeSheet, periodIndex]
  );

  const addMetrajRow = async () => {
    if (!projectId) return;
    const nextNo = sheetRows.length + 1;
    const { data, error } = await supabase
      .from('hakedis_metraj_rows')
      .insert({
        project_id: projectId,
        sheet_no: activeSheet,
        period_index: periodIndex,
        row_no: nextNo,
        description: '',
        adet: 1,
        benzer: 1,
        width: 1,
        length: 1,
        height: 1,
        unit: 'm²',
        manual_qty: isProtocolMetraj(activeSheet) ? 0 : null,
      })
      .select()
      .single();
    if (!error && data) setMetrajRows((prev) => [...prev, data as HakedisMetrajRow]);
  };

  const updateMetrajRow = async (id: string, patch: Partial<HakedisMetrajRow>) => {
    setMetrajRows((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    await supabase.from('hakedis_metraj_rows').update(patch).eq('id', id);
  };

  const deleteMetrajRow = async (id: string) => {
    setMetrajRows((prev) => prev.filter((x) => x.id !== id));
    await supabase.from('hakedis_metraj_rows').delete().eq('id', id);
  };

  const updateDeductionPeriod = async (ded: HakedisDeduction, pIdx: number, val: number) => {
    const nextMap = { ...(ded.period_amounts ?? {}), [String(pIdx)]: val };
    setDeductions((prev) =>
      prev.map((d) => (d.id === ded.id ? { ...d, period_amounts: nextMap } : d))
    );
    await supabase
      .from('hakedis_deductions')
      .update({ period_amounts: nextMap })
      .eq('id', ded.id);
  };

  const navigateTab = (t: DashboardTab) => {
    if (t === 'overview') router.push('/panel');
    else if (t === 'matrix') router.push('/matris');
    else if (t === 'weekly') router.push('/haftalik');
    else if (t === 'contracts') router.push('/sozlesmeler');
    else if (t === 'admin') router.push('/admin');
    else if (t === 'depo') router.push('/materials/overview');
    else router.push(`/moduller/${t}`);
  };

  const activeProject = projects.find((p) => p.id === projectId);

  return (
    <AppShell
      title="Hakediş Yönetimi"
      subtitle={`${activeProject?.name ?? 'Proje'} · ${report?.report_no ?? 'Hak.01'} (16 Sayfa Entegre)`}
      activeTab="hakedis"
      onSelectTab={navigateTab}
      projects={projects}
      projectId={projectId}
      onSelectProject={selectProject}
      onCreateProject={() => router.push('/panel')}
      onDeleteProject={() => {}}
      profile={profile}
      onSignOut={async () => {
        await supabase.auth.signOut();
        router.replace('/giris');
      }}
      headerAction={
        <div className="flex items-center gap-2">
          <select
            value={periodIndex}
            onChange={(e) => setPeriodIndex(Number(e.target.value))}
            className="h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs font-semibold"
          >
            {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Hak.{String(n).padStart(2, '0')}
              </option>
            ))}
          </select>
          <Button variant="default" size="sm" onClick={saveReport} disabled={saving}>
            {saving ? 'Kaydediliyor...' : 'Kapağı Kaydet'}
          </Button>
        </div>
      }
    >
      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="text-zinc-400 hover:text-zinc-900">
            Kapat
          </button>
        </div>
      )}

      {/* 4'lü Kompakt KPI Özeti */}
      {summary && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Widget index={0} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Invoice01Icon} size={15} />}
              title="Toplam Hakediş"
              subtitle={`İlerleme: %${summary.contractProgress.toFixed(1)}`}
              tint="blue"
              extra={
                <span className="text-lg font-bold">
                  <AnimatedNumber value={summary.totalAmount} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
                </span>
              }
            />
          </Widget>
          <Widget index={1} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Layers01Icon} size={15} />}
              title="Bu Hakediş (KDV Dahil)"
              subtitle={`KDV %${report?.kdv_rate ?? 20} · Tevkifat %${report?.tevkifat_rate ?? 40}`}
              tint="green"
              extra={
                <span className="text-lg font-bold">
                  <AnimatedNumber value={summary.currGrandTotal} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
                </span>
              }
            />
          </Widget>
          <Widget index={2} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={File01Icon} size={15} />}
              title="Bu Hakediş Kesintileri"
              subtitle="Avans, teminat, barter, diğer"
              tint="amber"
              extra={
                <span className="text-lg font-bold">
                  <AnimatedNumber value={summary.currDeductionsTotal} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
                </span>
              }
            />
          </Widget>
          <Widget index={3} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Wallet01Icon} size={15} />}
              title="Net Ödenecek Tutar"
              subtitle={`Nakit %${report?.cash_rate ?? 50} / Çek %${report?.check_rate ?? 50}`}
              tint="purple"
              extra={
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  <AnimatedNumber value={summary.netPayable} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
                </span>
              }
            />
          </Widget>
        </div>
      )}

      {/* 5 Ana Hakediş Sekmesi */}
      <div className="flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
        {(
          [
            { id: 'kapak', label: '1. Kapak' },
            { id: 'icmal', label: '2. İcmal – Hakediş Raporu' },
            { id: 'yesil', label: '3. Yeşil Defter' },
            { id: 'metraj', label: '4. Metraj Cetvelleri (01–11)' },
            { id: 'kesinti', label: '5. Diğer Kesintiler & Ödeme Takip' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap border-b-2 px-3.5 py-2 text-xs font-medium cursor-pointer ${
              tab === t.id
                ? 'border-zinc-900 text-zinc-950 dark:border-zinc-100 dark:text-zinc-50'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. KAPAK */}
      {tab === 'kapak' && report && summary && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 text-xs">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Proje & Sözleşme Bilgileri</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-zinc-500">İşveren</label>
                <input
                  value={report.employer_name}
                  onChange={(e) => setReport({ ...report, employer_name: e.target.value })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Yüklenici</label>
                <input
                  value={report.contractor_name}
                  onChange={(e) => setReport({ ...report, contractor_name: e.target.value })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">İşin Adı</label>
                <input
                  value={report.work_name}
                  onChange={(e) => setReport({ ...report, work_name: e.target.value })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Sözleşme No</label>
                <input
                  value={report.contract_no}
                  onChange={(e) => setReport({ ...report, contract_no: e.target.value })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Sözleşme Bedeli (₺)</label>
                <input
                  type="number"
                  value={report.contract_amount}
                  onChange={(e) => setReport({ ...report, contract_amount: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">İmalat Dönemi</label>
                <input
                  value={report.manufacturing_period}
                  onChange={(e) => setReport({ ...report, manufacturing_period: e.target.value })}
                  placeholder="Aralık 2026"
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">KDV Oranı (%)</label>
                <input
                  type="number"
                  value={report.kdv_rate}
                  onChange={(e) => setReport({ ...report, kdv_rate: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Tevkifat Oranı (%)</label>
                <input
                  type="number"
                  value={report.tevkifat_rate}
                  onChange={(e) => setReport({ ...report, tevkifat_rate: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Kesinti Oranları & Ödeme Dağılımı</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-zinc-500">Verilen Avans (₺)</label>
                <input
                  type="number"
                  value={report.advance_given}
                  onChange={(e) => setReport({ ...report, advance_given: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Avans Kesinti (%)</label>
                <input
                  type="number"
                  value={report.advance_rate}
                  onChange={(e) => setReport({ ...report, advance_rate: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Teminat Kesinti (%)</label>
                <input
                  type="number"
                  value={report.collateral_rate}
                  onChange={(e) => setReport({ ...report, collateral_rate: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Stopaj Kesinti (%)</label>
                <input
                  type="number"
                  value={report.stopaj_rate}
                  onChange={(e) => setReport({ ...report, stopaj_rate: Number(e.target.value) })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Nakit / Çek (%)</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={report.cash_rate}
                    onChange={(e) => setReport({ ...report, cash_rate: Number(e.target.value) })}
                    className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 font-mono"
                  />
                  <input
                    type="number"
                    value={report.check_rate}
                    onChange={(e) => setReport({ ...report, check_rate: Number(e.target.value) })}
                    className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-zinc-500">Çek Vadesi</label>
                <input
                  value={report.check_maturity}
                  onChange={(e) => setReport({ ...report, check_maturity: e.target.value })}
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 p-3 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between">
                <span>Önceki Hakediş:</span>
                <span>{fmtTL(summary.prevAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Bu Hakediş:</span>
                <span>{fmtTL(summary.currAmount)}</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                <span>Net Ödenecek (Nakit {fmtTL(summary.cashPayable)} / Çek {fmtTL(summary.checkPayable)}):</span>
                <span>{fmtTL(summary.netPayable)}</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 2. İCMAL */}
      {tab === 'icmal' && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
            <span>İcmal – Hakediş Raporu (Metraj Cetvellerinden Otomatik Hesaplanır)</span>
            <Button variant="default" size="sm" onClick={addIcmalItem}>
              <HugeiconsIcon icon={Add01Icon} size={14} /> İmalat Satırı Ekle
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-3 py-2.5">Sıra</th>
                  <th className="px-3 py-2.5">Bölüm</th>
                  <th className="px-3 py-2.5">Poz / YBF</th>
                  <th className="px-3 py-2.5">İmalatın Cinsi</th>
                  <th className="px-3 py-2.5">Metraj</th>
                  <th className="px-3 py-2.5 text-right">Birim Fiyat</th>
                  <th className="px-3 py-2.5 text-right">Bu Hak. Miktar</th>
                  <th className="px-3 py-2.5 text-right">Bu Hak. Tutar</th>
                  <th className="px-3 py-2.5 text-right">Toplam Tutar</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {icmalItems.map((it) => {
                  const q = calcSheetPeriodQty(metrajRows, it.metraj_sheet, periodIndex);
                  const currAmt = q.curr * Number(it.unit_price || 0);
                  const totAmt = q.total * Number(it.unit_price || 0);
                  return (
                    <tr key={it.id}>
                      <td className="px-3 py-2 font-mono">{it.row_no}</td>
                      <td className="px-3 py-2">
                        <select
                          value={it.section}
                          onChange={(e) => updateIcmalItem(it.id, { section: e.target.value })}
                          className="h-7 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 text-[11px]"
                        >
                          <option value="Sözleşme İşleri">Sözleşme İşleri</option>
                          <option value="Sözleşme Dışı İşler">Sözleşme Dışı İşler</option>
                          <option value="Sözleşme Dışı Tutanaklar">Sözleşme Dışı Tutanaklar</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          value={it.contract_code}
                          onChange={(e) => updateIcmalItem(it.id, { contract_code: e.target.value })}
                          className="h-7 w-24 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 font-mono"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          value={it.description}
                          onChange={(e) => updateIcmalItem(it.id, { description: e.target.value })}
                          className="h-7 w-48 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={it.metraj_sheet}
                          onChange={(e) => updateIcmalItem(it.id, { metraj_sheet: e.target.value })}
                          className="h-7 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 font-mono"
                        >
                          {METRAJ_SHEETS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          value={it.unit_price}
                          onChange={(e) =>
                            updateIcmalItem(it.id, { unit_price: Number(e.target.value) })
                          }
                          className="h-7 w-24 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 text-right font-mono"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {q.curr.toFixed(2)} {it.unit}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {fmtTL(currAmt)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-600 dark:text-emerald-400">
                        {fmtTL(totAmt)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => deleteIcmalItem(it.id)}
                          className="text-zinc-400 hover:text-rose-600 cursor-pointer"
                        >
                          <HugeiconsIcon icon={Delete01Icon} size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 3. YEŞİL DEFTER */}
      {tab === 'yesil' && (
        <Card className="overflow-hidden">
          <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
            Yeşil Defter (Metraj Cetvelleri 01–11 Toplamlarından Otomatik Beslenir)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Sıra</th>
                  <th className="px-4 py-2.5">İmalatın Cinsi</th>
                  <th className="px-4 py-2.5">Metraj</th>
                  <th className="px-4 py-2.5">Birim</th>
                  <th className="px-4 py-2.5 text-right">Önceki Miktar</th>
                  <th className="px-4 py-2.5 text-right">Bu Hakediş</th>
                  <th className="px-4 py-2.5 text-right">Toplam Miktar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {icmalItems.map((it) => {
                  const q = calcSheetPeriodQty(metrajRows, it.metraj_sheet, periodIndex);
                  return (
                    <tr key={it.id}>
                      <td className="px-4 py-2.5 font-mono">{it.row_no}</td>
                      <td className="px-4 py-2.5 font-medium">{it.description}</td>
                      <td className="px-4 py-2.5 font-mono">Sayfa {it.metraj_sheet}</td>
                      <td className="px-4 py-2.5">{it.unit}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{q.prev.toFixed(2)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {q.curr.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">
                        {q.total.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 4. METRAJ CETVELLERİ (01–11) */}
      {tab === 'metraj' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3">
            <div className="flex flex-wrap gap-1">
              {METRAJ_SHEETS.map((s) => (
                <button
                  key={s}
                  onClick={() => setActiveSheet(s)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-xs font-medium cursor-pointer ${
                    activeSheet === s
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <Button variant="default" size="sm" onClick={addMetrajRow}>
              <HugeiconsIcon icon={Add01Icon} size={14} /> Metraj Satırı Ekle
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-3 py-2.5">Sıra</th>
                  {isProtocolMetraj(activeSheet) && <th className="px-3 py-2.5">Tutanak No</th>}
                  <th className="px-3 py-2.5">Açıklama</th>
                  {!isProtocolMetraj(activeSheet) && (
                    <>
                      <th className="px-2 py-2.5 text-right">Adet</th>
                      <th className="px-2 py-2.5 text-right">Benzer</th>
                      <th className="px-2 py-2.5 text-right">En</th>
                      <th className="px-2 py-2.5 text-right">Boy</th>
                      <th className="px-2 py-2.5 text-right">Yükseklik</th>
                    </>
                  )}
                  <th className="px-3 py-2.5 text-right">Toplam Miktar</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {sheetRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono">{r.row_no}</td>
                    {isProtocolMetraj(activeSheet) && (
                      <td className="px-3 py-2">
                        <input
                          value={r.protocol_no}
                          onChange={(e) => updateMetrajRow(r.id, { protocol_no: e.target.value })}
                          className="h-7 w-24 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 font-mono"
                        />
                      </td>
                    )}
                    <td className="px-3 py-2">
                      <input
                        value={r.description}
                        onChange={(e) => updateMetrajRow(r.id, { description: e.target.value })}
                        placeholder="Mahal / ölçüm açıklaması"
                        className="h-7 w-48 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2"
                      />
                    </td>
                    {!isProtocolMetraj(activeSheet) ? (
                      <>
                        {(['adet', 'benzer', 'width', 'length', 'height'] as const).map((field) => (
                          <td key={field} className="px-2 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              value={r[field]}
                              onChange={(e) =>
                                updateMetrajRow(r.id, { [field]: Number(e.target.value) })
                              }
                              className="h-7 w-16 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 text-right font-mono"
                            />
                          </td>
                        ))}
                        <td className="px-3 py-2 text-right font-mono font-semibold">
                          {calcMetrajRowQty(r).toFixed(2)}
                        </td>
                      </>
                    ) : (
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={r.manual_qty ?? 0}
                          onChange={(e) =>
                            updateMetrajRow(r.id, { manual_qty: Number(e.target.value) })
                          }
                          className="h-7 w-24 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 text-right font-mono font-semibold"
                        />
                      </td>
                    )}
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => deleteMetrajRow(r.id)}
                        className="text-zinc-400 hover:text-rose-600 cursor-pointer"
                      >
                        <HugeiconsIcon icon={Delete01Icon} size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 5. DİĞER KESİNTİLER & ÖDEME TAKİP */}
      {tab === 'kesinti' && (
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
              Diğer Kesintiler (16 Standart Kalem — Hak.{String(periodIndex).padStart(2, '0')})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Grup</th>
                    <th className="px-4 py-2.5">Kesinti Açıklaması</th>
                    <th className="px-4 py-2.5 text-right">Bu Hakediş (₺)</th>
                    <th className="px-4 py-2.5 text-right">Genel Toplam (₺)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {deductions.map((d) => {
                    const currVal = Number(d.period_amounts?.[String(periodIndex)] ?? 0);
                    const totalVal = Object.values(d.period_amounts ?? {}).reduce(
                      (s, v) => s + Number(v || 0),
                      0
                    );
                    return (
                      <tr key={d.id}>
                        <td className="px-4 py-2 text-zinc-500">{d.group_name}</td>
                        <td className="px-4 py-2 font-medium">{d.description}</td>
                        <td className="px-4 py-2 text-right">
                          <input
                            type="number"
                            value={currVal}
                            onChange={(e) =>
                              updateDeductionPeriod(d, periodIndex, Number(e.target.value))
                            }
                            className="h-7 w-28 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 text-right font-mono"
                          />
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-semibold">
                          {fmtTL(totalVal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
              Ödeme Takip Tablosu (Hak.01 – Hak.15)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Hakediş No</th>
                    <th className="px-4 py-2.5 text-right">Diğer Kesintiler</th>
                    <th className="px-4 py-2.5 text-right">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => {
                    const dedSum = deductions.reduce(
                      (s, d) => s + Number(d.period_amounts?.[String(n)] ?? 0),
                      0
                    );
                    const isCurr = n === periodIndex;
                    return (
                      <tr key={n} className={isCurr ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''}>
                        <td className="px-4 py-2 font-mono font-medium">
                          Hak.{String(n).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-2 text-right font-mono">{fmtTL(dedSum)}</td>
                        <td className="px-4 py-2 text-right">
                          <Badge variant={isCurr ? 'success' : 'secondary'}>
                            {isCurr ? 'Aktif Dönem' : 'Dönem'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
