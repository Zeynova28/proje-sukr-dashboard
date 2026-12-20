'use client';

import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { CheckCircle2, Download, FileDown } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  type ContractAmendment,
  type ContractFinancialMovement,
  type ContractPosition,
  type ContractPriceAdjustment,
  type ContractPursantajItem,
  type ErpContract,
  type HakedisSubModule,
  type PositionAnalysis,
  type PositionLibraryItem,
  type PositionPriceVersion,
  type RolePermissions,
} from '@/lib/sozlesmePozTypes';
import { calcContractPositionMetrics, fmtCurrencyTR, fmtDateTR, fmtNumberTR } from '@/lib/sozlesmePozCalc';
import { downloadPdfReport } from '@/lib/pdfExport';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface ReportsModuleProps {
  mode: 'genel-bakis' | 'hakedis-onay' | 'hakedis-gecmisi' | 'hakedis-raporlari';
  projectId: string;
  contracts: ErpContract[];
  profile: Profile;
  permissions: RolePermissions;
  onNavigate: (sub: HakedisSubModule, contractId?: string) => void;
}

interface HakedisSummaryRow {
  id: string;
  report_no: string;
  period_index: number;
  contract_no: string;
  contractor_name: string;
  contract_amount: number;
  issue_date: string;
  approval_status?: string;
}

const REPORT_LIST = [
  { key: 'sozlesme_genel', label: '1. Sözleşme Genel Raporu' },
  { key: 'proje_bazli', label: '2. Proje Bazlı Sözleşme Raporu' },
  { key: 'taseron_bazli', label: '3. Taşeron Bazlı Sözleşme Raporu' },
  { key: 'poz_kesif', label: '4. Poz Bazlı Keşif Raporu' },
  { key: 'bedel_degisim', label: '5. Sözleşme Bedeli Değişim Raporu' },
  { key: 'poz_fiyat_gecmisi', label: '6. Poz Fiyat Geçmişi Raporu' },
  { key: 'poz_analiz', label: '7. Poz Analiz Raporu' },
  { key: 'miktar_asim', label: '8. Miktar Aşım Raporu' },
  { key: 'gerceklesme', label: '9. Sözleşme Gerçekleşme Raporu' },
  { key: 'pursantaj', label: '10. Götürü Bedel Pursantaj Raporu' },
  { key: 'fiyat_farki', label: '11. Fiyat Farkı Raporu' },
  { key: 'avans_mahsup', label: '12. Avans Mahsup Raporu' },
  { key: 'teminat', label: '13. Teminat Raporu' },
  { key: 'sure_takip', label: '14. Sözleşme Süre Takip Raporu' },
  { key: 'ilk_guncel', label: '15. İlk vs Güncel Bedel Karşılaştırması' },
] as const;

type ReportKey = (typeof REPORT_LIST)[number]['key'];

interface ReportTableData {
  headers: string[];
  rows: string[][];
  alignRightCols: number[];
  summary?: Array<{ label: string; value: string; bold?: boolean }>;
}

export function ReportsAndOverviewModule({
  mode,
  projectId,
  contracts,
  profile,
  permissions,
  onNavigate,
}: ReportsModuleProps) {
  const [reports, setReports] = useState<HakedisSummaryRow[]>([]);
  const [pozList, setPozList] = useState<PositionLibraryItem[]>([]);
  const [priceVersions, setPriceVersions] = useState<PositionPriceVersion[]>([]);
  const [analyses, setAnalyses] = useState<PositionAnalysis[]>([]);
  const [contractPositions, setContractPositions] = useState<ContractPosition[]>([]);
  const [pursantajItems, setPursantajItems] = useState<ContractPursantajItem[]>([]);
  const [amendments, setAmendments] = useState<ContractAmendment[]>([]);
  const [priceAdjustments, setPriceAdjustments] = useState<ContractPriceAdjustment[]>([]);
  const [movements, setMovements] = useState<ContractFinancialMovement[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [selectedReportKey, setSelectedReportKey] = useState<ReportKey>('sozlesme_genel');
  const [searchFilter, setSearchFilter] = useState('');

  useEffect(() => {
    const contractIds = contracts.map((c) => c.id);
    Promise.all([
      supabase.from('hakedis_reports').select('id,report_no,period_index,contract_no,contractor_name,contract_amount,issue_date,approval_status').eq('project_id', projectId).order('period_index', { ascending: false }),
      supabase.from('position_library').select('*').eq('is_archived', false).order('poz_no').limit(300),
      supabase.from('position_price_versions').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('position_analyses').select('*').eq('is_current', true).order('updated_at', { ascending: false }).limit(200),
      supabase.from('contract_positions').select('*').eq('project_id', projectId).order('row_no').limit(500),
      supabase.from('contract_amendments').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(200),
      contractIds.length > 0
        ? supabase.from('contract_pursantaj_items').select('*').in('contract_id', contractIds).order('sort_order')
        : Promise.resolve({ data: [] }),
      contractIds.length > 0
        ? supabase.from('contract_price_adjustments').select('*').in('contract_id', contractIds).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      contractIds.length > 0
        ? supabase.from('contract_financial_movements').select('*').in('contract_id', contractIds).order('movement_date', { ascending: false })
        : Promise.resolve({ data: [] }),
    ]).then(([rRes, pRes, pvRes, anRes, cpRes, amRes, purRes, paRes, mvRes]) => {
      setReports((rRes.data ?? []) as HakedisSummaryRow[]);
      setPozList((pRes.data ?? []) as PositionLibraryItem[]);
      setPriceVersions((pvRes.data ?? []) as PositionPriceVersion[]);
      setAnalyses((anRes.data ?? []) as PositionAnalysis[]);
      setContractPositions((cpRes.data ?? []) as ContractPosition[]);
      setAmendments((amRes.data ?? []) as ContractAmendment[]);
      setPursantajItems((purRes.data ?? []) as ContractPursantajItem[]);
      setPriceAdjustments((paRes.data ?? []) as ContractPriceAdjustment[]);
      setMovements((mvRes.data ?? []) as ContractFinancialMovement[]);
    });
  }, [projectId, contracts]);

  const contractMap = useMemo(() => new Map(contracts.map((c) => [c.id, c])), [contracts]);
  const pozMap = useMemo(() => new Map(pozList.map((p) => [p.id, p])), [pozList]);

  const totalContractInitial = contracts.reduce((s, c) => s + Number(c.initial_amount || 0), 0);
  const totalContractCurrent = contracts.reduce((s, c) => s + Number(c.current_amount || 0), 0);

  const activeReportData: ReportTableData = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    const match = (...vals: Array<unknown>) =>
      !q || vals.some((v) => String(v ?? '').toLowerCase().includes(q));

    switch (selectedReportKey) {
      case 'proje_bazli': {
        const grouped = new Map<string, { count: number; initial: number; current: number }>();
        contracts.forEach((c) => {
          const key = c.site_name || 'Belirtilmemiş Şantiye';
          const cur = grouped.get(key) || { count: 0, initial: 0, current: 0 };
          grouped.set(key, {
            count: cur.count + 1,
            initial: cur.initial + Number(c.initial_amount || 0),
            current: cur.current + Number(c.current_amount || 0),
          });
        });
        const rows = Array.from(grouped.entries())
          .filter(([k]) => match(k))
          .map(([k, v]) => [k, String(v.count), fmtCurrencyTR(v.initial), fmtCurrencyTR(v.current), fmtCurrencyTR(v.current - v.initial)]);
        return {
          headers: ['Proje / Şantiye', 'Sözleşme Adedi', 'İlk Bedel', 'Güncel Bedel', 'Fark'],
          rows,
          alignRightCols: [1, 2, 3, 4],
          summary: [{ label: 'Toplam Güncel Bedel', value: fmtCurrencyTR(totalContractCurrent), bold: true }],
        };
      }
      case 'taseron_bazli': {
        const grouped = new Map<string, { count: number; current: number; advance: number }>();
        contracts.forEach((c) => {
          const key = c.subcontractor_name || c.contractor_name || 'Belirtilmemiş Firma';
          const cur = grouped.get(key) || { count: 0, current: 0, advance: 0 };
          grouped.set(key, {
            count: cur.count + 1,
            current: cur.current + Number(c.current_amount || 0),
            advance: cur.advance + Number(c.advance_amount || 0),
          });
        });
        const rows = Array.from(grouped.entries())
          .filter(([k]) => match(k))
          .map(([k, v]) => [k, String(v.count), fmtCurrencyTR(v.current), fmtCurrencyTR(v.advance)]);
        return {
          headers: ['Taşeron / Yüklenici', 'Sözleşme Adedi', 'Güncel Bedel', 'Tanımlı Avans'],
          rows,
          alignRightCols: [1, 2, 3],
        };
      }
      case 'poz_kesif': {
        const rows = contractPositions
          .filter((p) => match(p.poz_no, p.name, p.work_group))
          .map((p) => {
            const m = calcContractPositionMetrics(p);
            const c = contractMap.get(p.contract_id);
            return [c?.contract_no || '-', p.poz_no, p.name, p.unit, fmtNumberTR(p.contract_qty), fmtNumberTR(p.unit_price), fmtCurrencyTR(m.totalAmount)];
          });
        return {
          headers: ['Sözleşme', 'Poz No', 'Poz Adı', 'Birim', 'Miktar', 'Birim Fiyat', 'Toplam'],
          rows,
          alignRightCols: [4, 5, 6],
        };
      }
      case 'bedel_degisim': {
        const rows = amendments
          .filter((a) => match(a.amendment_no, a.description, a.status))
          .map((a) => [
            contractMap.get(a.contract_id)?.contract_no || '-',
            a.amendment_no,
            a.description || '-',
            fmtCurrencyTR(a.amount_diff),
            `${a.extra_days || 0} gün`,
            a.status,
          ]);
        return {
          headers: ['Sözleşme', 'Zeyilname No', 'Açıklama', 'Bedel Farkı', 'Süre Uzatımı', 'Durum'],
          rows,
          alignRightCols: [3, 4],
        };
      }
      case 'poz_fiyat_gecmisi': {
        const rows = priceVersions
          .filter((v) => {
            const p = pozMap.get(v.position_id);
            return match(p?.poz_no, p?.name, v.source_note);
          })
          .map((v) => {
            const p = pozMap.get(v.position_id);
            return [p?.poz_no || '-', p?.name || '-', String(v.price_year), fmtCurrencyTR(v.unit_price, v.currency), v.source_note || '-', fmtDateTR(v.effective_date)];
          });
        return {
          headers: ['Poz No', 'Poz Adı', 'Yıl', 'Birim Fiyat', 'Kaynak Notu', 'Geçerlilik'],
          rows,
          alignRightCols: [3],
        };
      }
      case 'poz_analiz': {
        const rows = analyses
          .filter((a) => {
            const p = pozMap.get(a.position_id);
            return match(p?.poz_no, p?.name, a.title);
          })
          .map((a) => {
            const p = pozMap.get(a.position_id);
            return [
              p?.poz_no || '-',
              p?.name || a.title,
              fmtCurrencyTR(a.direct_cost),
              `%${a.overhead_rate}`,
              `%${a.profit_rate}`,
              fmtCurrencyTR(a.calculated_unit_price),
            ];
          });
        return {
          headers: ['Poz No', 'Poz / Analiz', 'Doğrudan Maliyet', 'G.Gider', 'Kâr', 'Birim Fiyat'],
          rows,
          alignRightCols: [2, 3, 4, 5],
        };
      }
      case 'miktar_asim': {
        const rows = contractPositions
          .map((p) => ({ p, m: calcContractPositionMetrics(p) }))
          .filter(({ p, m }) => m.isOverLimit && match(p.poz_no, p.name))
          .map(({ p, m }) => [
            contractMap.get(p.contract_id)?.contract_no || '-',
            p.poz_no,
            p.name,
            fmtNumberTR(p.contract_qty),
            fmtNumberTR(m.cumulativeQty),
            `%${fmtNumberTR(m.realizationPct, 1)}`,
          ]);
        return {
          headers: ['Sözleşme', 'Poz No', 'Poz Adı', 'Söz. Mik.', 'Kümülatif', 'Gerç. %'],
          rows,
          alignRightCols: [3, 4, 5],
        };
      }
      case 'gerceklesme': {
        const rows = contracts
          .filter((c) => match(c.contract_no, c.name))
          .map((c) => {
            const cPos = contractPositions.filter((p) => p.contract_id === c.id);
            const cumAmt = cPos.reduce((s, p) => s + calcContractPositionMetrics(p).cumulativeAmount, 0);
            const pct = Number(c.current_amount || 0) > 0 ? (cumAmt / Number(c.current_amount)) * 100 : 0;
            return [c.contract_no, c.name, fmtCurrencyTR(c.current_amount, c.currency), fmtCurrencyTR(cumAmt, c.currency), `%${fmtNumberTR(pct, 1)}`];
          });
        return {
          headers: ['Sözleşme No', 'Sözleşme Adı', 'Güncel Bedel', 'Kümülatif İmalat', 'Gerç. %'],
          rows,
          alignRightCols: [2, 3, 4],
        };
      }
      case 'pursantaj': {
        const rows = pursantajItems
          .filter((i) => match(i.work_group))
          .map((i) => [
            contractMap.get(i.contract_id)?.contract_no || '-',
            i.work_group,
            `%${fmtNumberTR(i.pursantaj_rate, 2)}`,
            `%${fmtNumberTR(i.prev_progress_rate, 1)}`,
            `%${fmtNumberTR(i.curr_progress_rate, 1)}`,
            `%${fmtNumberTR(Number(i.prev_progress_rate || 0) + Number(i.curr_progress_rate || 0), 1)}`,
          ]);
        return {
          headers: ['Sözleşme', 'İş Grubu', 'Pursantaj', 'Önceki %', 'Bu Dönem %', 'Kümülatif %'],
          rows,
          alignRightCols: [2, 3, 4, 5],
        };
      }
      case 'fiyat_farki': {
        const rows = priceAdjustments
          .filter((pa) => match(pa.period_label))
          .map((pa) => [
            contractMap.get(pa.contract_id)?.contract_no || '-',
            pa.period_label,
            pa.formula_type,
            fmtNumberTR(pa.pn_coefficient, 4),
            fmtCurrencyTR(pa.period_work_amount),
            fmtCurrencyTR(pa.adjustment_amount),
          ]);
        return {
          headers: ['Sözleşme', 'Dönem', 'Formül', 'Pn', 'Dönem Tutarı', 'Fiyat Farkı'],
          rows,
          alignRightCols: [3, 4, 5],
        };
      }
      case 'avans_mahsup': {
        const rows = movements
          .filter((m) => m.movement_category === 'avans' && match(m.description, m.hakedis_no))
          .map((m) => [
            contractMap.get(m.contract_id)?.contract_no || '-',
            m.movement_type,
            fmtDateTR(m.movement_date),
            m.hakedis_no || '-',
            fmtCurrencyTR(m.amount),
            m.description || '-',
          ]);
        return {
          headers: ['Sözleşme', 'Hareket', 'Tarih', 'Hakediş No', 'Tutar', 'Açıklama'],
          rows,
          alignRightCols: [4],
        };
      }
      case 'teminat': {
        const rows = movements
          .filter((m) => m.movement_category === 'teminat' && match(m.description, m.hakedis_no))
          .map((m) => [
            contractMap.get(m.contract_id)?.contract_no || '-',
            m.movement_type,
            fmtDateTR(m.movement_date),
            m.hakedis_no || '-',
            fmtCurrencyTR(m.amount),
            m.description || '-',
          ]);
        return {
          headers: ['Sözleşme', 'Tür', 'Tarih', 'Hakediş No', 'Tutar', 'Açıklama'],
          rows,
          alignRightCols: [4],
        };
      }
      case 'sure_takip': {
        const today = Date.now();
        const rows = contracts
          .filter((c) => match(c.contract_no, c.name))
          .map((c) => {
            const endStr = c.planned_end_date || c.actual_end_date;
            const endMs = endStr ? new Date(endStr).getTime() : NaN;
            const daysLeft = Number.isFinite(endMs) ? Math.ceil((endMs - today) / 86400000) : null;
            return [
              c.contract_no,
              c.name,
              c.start_date ? fmtDateTR(c.start_date) : '-',
              endStr ? fmtDateTR(endStr) : '-',
              daysLeft === null ? '-' : `${daysLeft} gün`,
              CONTRACT_STATUS_LABELS[c.status],
            ];
          });
        return {
          headers: ['Sözleşme No', 'Ad', 'Başlangıç', 'Bitiş', 'Kalan Süre', 'Durum'],
          rows,
          alignRightCols: [4],
        };
      }
      case 'ilk_guncel':
      case 'sozlesme_genel':
      default: {
        const rows = contracts
          .filter((c) => match(c.contract_no, c.name, c.contractor_name))
          .map((c) => {
            const diff = Number(c.current_amount || 0) - Number(c.initial_amount || 0);
            return [
              c.contract_no,
              c.name,
              CONTRACT_TYPE_LABELS[c.contract_type],
              fmtCurrencyTR(c.initial_amount, c.currency),
              fmtCurrencyTR(c.current_amount, c.currency),
              `${diff >= 0 ? '+' : ''}${fmtCurrencyTR(diff, c.currency)}`,
              CONTRACT_STATUS_LABELS[c.status],
            ];
          });
        return {
          headers: ['Sözleşme No', 'Ad', 'Tür', 'İlk Bedel', 'Güncel Bedel', 'Değişim', 'Durum'],
          rows,
          alignRightCols: [3, 4, 5],
          summary: [
            { label: 'Toplam İlk Bedel', value: fmtCurrencyTR(totalContractInitial) },
            { label: 'Toplam Güncel Bedel', value: fmtCurrencyTR(totalContractCurrent), bold: true },
          ],
        };
      }
    }
  }, [
    selectedReportKey,
    searchFilter,
    contracts,
    contractPositions,
    amendments,
    priceVersions,
    analyses,
    pursantajItems,
    priceAdjustments,
    movements,
    contractMap,
    pozMap,
    totalContractInitial,
    totalContractCurrent,
  ]);

  const activeReportMeta = REPORT_LIST.find((r) => r.key === selectedReportKey) || REPORT_LIST[0];

  const handleApproveReport = async (r: HakedisSummaryRow) => {
    if (!permissions.canApprove) {
      setMsg('Onay yetkiniz bulunmamaktadır.');
      return;
    }
    await supabase
      .from('hakedis_reports')
      .update({ approval_status: 'onaylandi', finance_transferred: true })
      .eq('id', r.id);
    setReports((prev) => prev.map((x) => (x.id === r.id ? { ...x, approval_status: 'onaylandi' } : x)));
    setMsg(`${r.report_no} onaylandı ve finans/muhasebe aktarımına hazır işaretlendi.`);
  };

  const exportExcel = () => {
    const jsonRows = activeReportData.rows.map((r) => {
      const obj: Record<string, string> = {};
      activeReportData.headers.forEach((h, i) => {
        obj[h] = r[i] ?? '';
      });
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(jsonRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rapor');
    XLSX.writeFile(wb, `RaumOps_${selectedReportKey}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const exportPdf = () => {
    const colCount = activeReportData.headers.length || 1;
    downloadPdfReport({
      filename: `RaumOps_${selectedReportKey}_${new Date().toISOString().slice(0, 10)}.pdf`,
      title: activeReportMeta.label,
      subtitle: `Toplam ${activeReportData.rows.length} kayit`,
      orientation: 'landscape',
      columns: activeReportData.headers.map((h, i) => ({
        header: h,
        widthRatio: 1 / colCount,
        align: activeReportData.alignRightCols.includes(i) ? 'right' : 'left',
      })),
      rows: activeReportData.rows,
      summary: activeReportData.summary,
    });
  };

  if (mode === 'genel-bakis') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-[11px] text-zinc-500">Aktif Sözleşme Sayısı</div>
            <div className="mt-1 text-2xl font-bold">{contracts.length}</div>
            <button onClick={() => onNavigate('sozlesmeler')} className="mt-1 text-[11px] text-amber-600 hover:underline">Sözleşmelere git →</button>
          </Card>
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-[11px] text-zinc-500">Kütüphanedeki Poz</div>
            <div className="mt-1 text-2xl font-bold text-sky-600">{pozList.length}</div>
            <button onClick={() => onNavigate('poz-kutuphanesi')} className="mt-1 text-[11px] text-sky-600 hover:underline">Poz Kütüphanesi →</button>
          </Card>
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-[11px] text-zinc-500">Güncel Sözleşme Toplamı</div>
            <div className="mt-1 text-lg font-bold text-emerald-600">{fmtCurrencyTR(totalContractCurrent)}</div>
            <div className="text-[10px] text-zinc-500">İlk: {fmtCurrencyTR(totalContractInitial)}</div>
          </Card>
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-[11px] text-zinc-500">Zeyilname / Hakediş</div>
            <div className="mt-1 text-2xl font-bold text-amber-500">{amendments.length} / {reports.length}</div>
            <button onClick={() => onNavigate('hakedis-hesaplama')} className="mt-1 text-[11px] text-amber-600 hover:underline">Hakediş Hesapla →</button>
          </Card>
        </div>

        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs">
          <div className="font-bold mb-2">Hızlı İşlem Akışı</div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onNavigate('sozlesmeler')} className="bg-amber-500 text-zinc-950 font-semibold">1. Sözleşme Oluştur</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigate('poz-kutuphanesi')}>2. Poz Kütüphanesi</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigate('sozlesme-pozlari')}>3. Keşif & Poz Aktar</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigate('poz-analizleri')}>4. Birim Fiyat Analizi</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigate('zeyilname-revizyon')}>5. Zeyilname</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigate('hakedis-hesaplama')}>6. Hakediş Hesaplama</Button>
          </div>
          <p className="mt-3 text-[11px] text-zinc-500">
            Aktif Kullanıcı: {profile.full_name || profile.email} • Tüm veriler gerçek zamanlı olarak Supabase veritabanında saklanmaktadır.
          </p>
        </Card>
      </div>
    );
  }

  if (mode === 'hakedis-onay' || mode === 'hakedis-gecmisi') {
    return (
      <div className="space-y-4">
        {msg && <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{msg}</div>}
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
              <tr>
                <th className="px-3 py-2.5">Hakediş No</th>
                <th className="px-3 py-2.5">Dönem</th>
                <th className="px-3 py-2.5">Sözleşme / Yüklenici</th>
                <th className="px-3 py-2.5">Tarih</th>
                <th className="px-3 py-2.5 text-right">Sözleşme Bedeli</th>
                <th className="px-3 py-2.5">Onay Durumu</th>
                {mode === 'hakedis-onay' && <th className="px-3 py-2.5 text-right">İşlem</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {reports.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-zinc-500">Henüz kayıtlı hakediş raporu bulunmamaktadır.</td></tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5 font-mono font-semibold text-amber-600">{r.report_no}</td>
                    <td className="px-3 py-2.5">Dönem {r.period_index}</td>
                    <td className="px-3 py-2.5">
                      <div>{r.contract_no || '—'}</div>
                      <div className="text-[10px] text-zinc-500">{r.contractor_name || '—'}</div>
                    </td>
                    <td className="px-3 py-2.5">{fmtDateTR(r.issue_date)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtCurrencyTR(r.contract_amount)}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant={r.approval_status === 'onaylandi' ? 'success' : 'secondary'}>
                        {r.approval_status === 'onaylandi' ? 'Onaylandı' : 'Taslak / İncelemede'}
                      </Badge>
                    </td>
                    {mode === 'hakedis-onay' && (
                      <td className="px-3 py-2.5 text-right">
                        {r.approval_status !== 'onaylandi' && permissions.canApprove && (
                          <Button size="sm" onClick={() => handleApproveReport(r)} className="h-7 text-[11px] gap-1 bg-emerald-600 text-white">
                            <CheckCircle2 className="h-3 w-3" /> Onayla & Finansa Aktar
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // hakedis-raporlari (15 gerçek filtreli rapor)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold">Rapor Türü:</span>
          <select
            value={selectedReportKey}
            onChange={(e) => setSelectedReportKey(e.target.value as ReportKey)}
            className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs"
          >
            {REPORT_LIST.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
          <input
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Rapor içinde filtrele..."
            className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 text-xs"
          />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportPdf} className="h-8 text-xs gap-1.5">
            <FileDown className="h-3.5 w-3.5" /> PDF İndir
          </Button>
          <Button size="sm" onClick={exportExcel} className="h-8 text-xs gap-1.5 bg-amber-500 text-zinc-950 font-semibold">
            <Download className="h-3.5 w-3.5" /> Excel İndir
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-xs font-bold">{activeReportMeta.label}</div>
          <div className="mt-1 text-[11px] text-zinc-500">Gösterilen kayıt sayısı: {activeReportData.rows.length}</div>
        </Card>
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-xs font-bold">İlk vs Güncel Sözleşme Bedeli</div>
          <div className="mt-1 text-[11px] text-zinc-500">İlk: {fmtCurrencyTR(totalContractInitial)} / Güncel: {fmtCurrencyTR(totalContractCurrent)}</div>
        </Card>
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-xs font-bold">Poz / Zeyilname / Hakediş</div>
          <div className="mt-1 text-[11px] text-zinc-500">{pozList.length} poz • {amendments.length} zeyilname • {reports.length} hakediş</div>
        </Card>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
            <tr>
              {activeReportData.headers.map((h, i) => (
                <th key={h} className={`px-3 py-2 ${activeReportData.alignRightCols.includes(i) ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {activeReportData.rows.length === 0 ? (
              <tr>
                <td colSpan={activeReportData.headers.length} className="px-4 py-8 text-center text-zinc-500">
                  Seçili rapor ve filtre için kayıt bulunamadı.
                </td>
              </tr>
            ) : (
              activeReportData.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3 py-2 ${
                        activeReportData.alignRightCols.includes(cIdx) ? 'text-right font-mono' : ''
                      } ${cIdx === 0 ? 'font-mono font-semibold text-amber-600 dark:text-amber-400' : ''}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
