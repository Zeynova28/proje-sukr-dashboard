'use client';

import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { CheckCircle2, Download, Printer } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  type ErpContract,
  type HakedisSubModule,
  type RolePermissions,
} from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, fmtDateTR } from '@/lib/sozlesmePozCalc';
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

export function ReportsAndOverviewModule({
  mode,
  projectId,
  contracts,
  profile,
  permissions,
  onNavigate,
}: ReportsModuleProps) {
  const [reports, setReports] = useState<HakedisSummaryRow[]>([]);
  const [pozCount, setPozCount] = useState(0);
  const [amendmentCount, setAmendmentCount] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [selectedReportKey, setSelectedReportKey] = useState('sozlesme_genel');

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
  ];

  useEffect(() => {
    Promise.all([
      supabase.from('hakedis_reports').select('id,report_no,period_index,contract_no,contractor_name,contract_amount,issue_date,approval_status').eq('project_id', projectId).order('period_index', { ascending: false }),
      supabase.from('position_library').select('id', { count: 'exact', head: true }).eq('is_archived', false),
      supabase.from('contract_amendments').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
    ]).then(([rRes, pRes, aRes]) => {
      setReports((rRes.data ?? []) as HakedisSummaryRow[]);
      setPozCount(pRes.count ?? 0);
      setAmendmentCount(aRes.count ?? 0);
    });
  }, [projectId]);

  const totalContractInitial = contracts.reduce((s, c) => s + Number(c.initial_amount || 0), 0);
  const totalContractCurrent = contracts.reduce((s, c) => s + Number(c.current_amount || 0), 0);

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

  const exportContractReport = () => {
    const rows = contracts.map((c) => ({
      'Sözleşme No': c.contract_no,
      'Sözleşme Adı': c.name,
      'Yüklenici': c.contractor_name,
      'Tür': CONTRACT_TYPE_LABELS[c.contract_type],
      'İlk Bedel': c.initial_amount,
      'Güncel Bedel': c.current_amount,
      'Fark': Number(c.current_amount) - Number(c.initial_amount),
      'Versiyon': `v${c.current_version}`,
      'Durum': CONTRACT_STATUS_LABELS[c.status],
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sözleşme Raporu');
    XLSX.writeFile(wb, `Hakedis_Sozlesme_Raporu_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
            <div className="mt-1 text-2xl font-bold text-sky-600">{pozCount}</div>
            <button onClick={() => onNavigate('poz-kutuphanesi')} className="mt-1 text-[11px] text-sky-600 hover:underline">Poz Kütüphanesi →</button>
          </Card>
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-[11px] text-zinc-500">Güncel Sözleşme Toplamı</div>
            <div className="mt-1 text-lg font-bold text-emerald-600">{fmtCurrencyTR(totalContractCurrent)}</div>
            <div className="text-[10px] text-zinc-500">İlk: {fmtCurrencyTR(totalContractInitial)}</div>
          </Card>
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-[11px] text-zinc-500">Zeyilname / Hakediş</div>
            <div className="mt-1 text-2xl font-bold text-amber-500">{amendmentCount} / {reports.length}</div>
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

  // hakedis-raporlari
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold">Rapor Türü:</span>
          <select
            value={selectedReportKey}
            onChange={(e) => setSelectedReportKey(e.target.value)}
            className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs"
          >
            {REPORT_LIST.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()} className="h-8 text-xs gap-1.5">
            <Printer className="h-3.5 w-3.5" /> Yazdır / PDF
          </Button>
          <Button size="sm" onClick={exportContractReport} className="h-8 text-xs gap-1.5 bg-amber-500 text-zinc-950 font-semibold">
            <Download className="h-3.5 w-3.5" /> Excel Raporu İndir
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { title: 'İlk vs Güncel Sözleşme Bedeli', desc: `İlk: ${fmtCurrencyTR(totalContractInitial)} / Güncel: ${fmtCurrencyTR(totalContractCurrent)}` },
          { title: 'Poz Kütüphanesi Özeti', desc: `Toplam ${pozCount} aktif poz kaydı` },
          { title: 'Zeyilname & Hakediş Durumu', desc: `${amendmentCount} zeyilname, ${reports.length} hakediş raporu` },
        ].map((card, i) => (
          <Card key={i} className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <div className="text-xs font-bold">{card.title}</div>
            <div className="mt-1 text-[11px] text-zinc-500">{card.desc}</div>
          </Card>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
            <tr>
              <th className="px-3 py-2">Sözleşme No</th>
              <th className="px-3 py-2">Ad</th>
              <th className="px-3 py-2 text-right">İlk Bedel</th>
              <th className="px-3 py-2 text-right">Güncel Bedel</th>
              <th className="px-3 py-2 text-right">Değişim</th>
              <th className="px-3 py-2">Durum</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {contracts.map((c) => {
              const diff = Number(c.current_amount || 0) - Number(c.initial_amount || 0);
              return (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-mono font-semibold text-amber-600">{c.contract_no}</td>
                  <td className="px-3 py-2">{c.name}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmtCurrencyTR(c.initial_amount, c.currency)}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{fmtCurrencyTR(c.current_amount, c.currency)}</td>
                  <td className={`px-3 py-2 text-right font-mono ${diff >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {diff >= 0 ? '+' : ''}{fmtCurrencyTR(diff, c.currency)}
                  </td>
                  <td className="px-3 py-2"><Badge variant="outline">{CONTRACT_STATUS_LABELS[c.status]}</Badge></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
