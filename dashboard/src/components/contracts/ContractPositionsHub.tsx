'use client';

import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Download,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldError, useUnsavedChangesGuard } from '@/components/ui/interactive-form';
import {
  computeContractPositionTotals,
  computePositionLedger,
  evaluateWorkChangeLimits,
  parseContractPositionsClipboard,
  validateDiscoveryBeforeApproval,
  type ContractPositionRow,
} from '@/lib/contractPositionsEngine';
import { fmtCurrencyTR } from '@/lib/sozlesmePozCalc';

interface ContractPositionsHubProps {
  contractId: string;
  contractAmount: number;
  contractType: 'birim_fiyat' | 'goturu_bedel' | 'karma';
  sector: 'kamu' | 'ozel';
}

export function ContractPositionsHub({
  contractId,
  contractAmount,
  contractType,
  sector,
}: ContractPositionsHubProps) {
  const [rows, setRows] = useState<ContractPositionRow[]>([
    {
      id: 'cp-1',
      contract_id: contractId,
      work_group: 'Kaba İnşaat',
      poz_no: '15.150.1005',
      name: 'C30/37 hazır beton dökülmesi',
      unit: 'm³',
      position_origin: 'sozlesme',
      initial_qty: 200,
      change_qty: 20,
      contract_qty: 220,
      realized_qty: 80,
      unit_price: 3000,
      library_unit_price: 2850,
      price_diff_reason: 'Pompa + kış betonu farkı',
      pursantaj_rate: 100,
    },
  ]);
  const [history, setHistory] = useState<ContractPositionRow[][]>([]);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [pasteText, setPasteText] = useState('');
  const [pasteErrors, setPasteErrors] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesGuard(dirty);

  const pushRows = (next: ContractPositionRow[]) => {
    setHistory((h) => [...h.slice(-19), rows]);
    setRows(next);
    setDirty(true);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    setRows(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };

  const summary = useMemo(() => computeContractPositionTotals(rows), [rows]);
  const limitStatus = useMemo(
    () =>
      evaluateWorkChangeLimits({
        sector,
        contractType,
        initialTotal: summary.originalTotal || contractAmount,
        currentTotal: summary.grandTotal,
      }),
    [sector, contractType, summary, contractAmount]
  );

  const approvalCheck = useMemo(
    () =>
      validateDiscoveryBeforeApproval({
        contractType,
        contractAmount,
        rows,
      }),
    [contractType, contractAmount, rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (groupFilter !== 'all' && (r.work_group || 'Genel') !== groupFilter) return false;
      if (!q) return true;
      return r.poz_no.toLowerCase().includes(q) || r.name.toLowerCase().includes(q);
    });
  }, [rows, search, groupFilter]);

  const groups = useMemo(
    () => Array.from(new Set(rows.map((r) => r.work_group || 'Genel'))),
    [rows]
  );

  const handlePaste = () => {
    const res = parseContractPositionsClipboard(pasteText, rows.map((r) => r.poz_no));
    setPasteErrors([
      ...res.errors,
      ...res.duplicates.map((d) => `Mükerrer poz atlandı: ${d}`),
    ]);
    if (res.rows.length > 0) {
      pushRows([
        ...rows,
        ...res.rows.map((r, i) => ({
          id: `cp-${Date.now()}-${i}`,
          contract_id: contractId,
          work_group: 'Genel',
          poz_no: r.poz_no,
          name: r.name,
          unit: r.unit,
          position_origin: 'sozlesme' as const,
          initial_qty: r.contract_qty,
          change_qty: 0,
          contract_qty: r.contract_qty,
          realized_qty: 0,
          unit_price: r.unit_price,
        })),
      ]);
      setPasteText('');
    }
  };

  const handleExportExcel = () => {
    const data = rows.map((r, idx) => {
      const l = computePositionLedger(r);
      return {
        Sıra: idx + 1,
        'İş Grubu': r.work_group || 'Genel',
        'Poz No': r.poz_no,
        Tanım: r.name,
        Birim: r.unit,
        İlk: l.initialQty,
        Değişiklik: l.changeQty,
        Güncel: l.currentQty,
        Gerçekleşen: l.realizedQty,
        Kalan: l.remainingQty,
        'Birim Fiyat': r.unit_price,
        'Güncel Tutar': l.currentAmount,
      };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Kesif_Cetveli');
    XLSX.writeFile(wb, `Kesif_Cetveli_${contractId}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Üst KPI Şeridi */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">İlk Bedel</div>
          <div className="mt-1 text-base font-bold">{fmtCurrencyTR(summary.originalTotal)}</div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Güncel Bedel</div>
          <div className="mt-1 text-base font-bold text-amber-500">{fmtCurrencyTR(summary.grandTotal)}</div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Artış Oranı</div>
          <div className={`mt-1 text-base font-bold ${limitStatus.blocked ? 'text-rose-500' : 'text-emerald-500'}`}>
            %{limitStatus.increasePct.toFixed(2)}
          </div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Kalan Sınır</div>
          <div className="mt-1 text-base font-bold">%{limitStatus.remainingLimitPct.toFixed(2)}</div>
          <div className="text-[10px] text-zinc-500 truncate" title={limitStatus.appliedRuleLabel}>
            {limitStatus.appliedRuleLabel}
          </div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Ek Kesin Teminat</div>
          <div className="mt-1 text-base font-bold">{fmtCurrencyTR(limitStatus.additionalPerformanceBond)}</div>
        </Card>
      </div>

      {/* Sınır / %80 Eksiliş / Onay Kapısı Uyarıları */}
      {limitStatus.blocked && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{limitStatus.blockReason}</span>
        </div>
      )}
      {limitStatus.below80DecreaseRule && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-500">
          İş eksilişi %80 eşiğinin altında: tahmini %5 tazminat tutarı {fmtCurrencyTR(limitStatus.decreaseCompensationEstimate)}.
        </div>
      )}

      {/* Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Poz no veya tanım ara..."
            className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
          />
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
          >
            <option value="all">Tüm İş Grupları</option>
            {groups.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              pushRows([
                ...rows,
                {
                  id: `cp-${Date.now()}`,
                  contract_id: contractId,
                  work_group: 'Genel',
                  poz_no: `YENI-${rows.length + 1}`,
                  name: '',
                  unit: 'm²',
                  position_origin: 'ilave_is',
                  initial_qty: 0,
                  change_qty: 0,
                  contract_qty: 0,
                  realized_qty: 0,
                  unit_price: 0,
                },
              ])
            }
            className="gap-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Poz Ekle
          </Button>
          <Button size="sm" variant="outline" disabled={history.length === 0} onClick={handleUndo} className="gap-1 text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> Geri Al ({history.length})
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportExcel} className="gap-1 text-xs">
            <Download className="h-3.5 w-3.5" /> Excel İndir
          </Button>
          <Button size="sm" disabled={!approvalCheck.ok || limitStatus.blocked} className="gap-1 text-xs">
            <ShieldCheck className="h-3.5 w-3.5" /> Onaya Gönder
          </Button>
        </div>
      </div>

      {!approvalCheck.ok && (
        <div className="text-[11px] text-amber-500">
          {approvalCheck.errors.map((e, i) => (
            <div key={i}>• {e}</div>
          ))}
        </div>
      )}

      {/* Excel Benzeri Sabit Başlıklı Tablo */}
      <Card className="overflow-x-auto max-h-[460px] border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px] text-zinc-500">
            <tr>
              <th className="px-3 py-2">Poz No</th>
              <th className="px-3 py-2">Tanım</th>
              <th className="px-2 py-2">Tür</th>
              <th className="px-2 py-2 text-right">İlk</th>
              <th className="px-2 py-2 text-right">Değişiklik</th>
              <th className="px-2 py-2 text-right">Güncel</th>
              <th className="px-2 py-2 text-right">Gerç.</th>
              <th className="px-2 py-2 text-right">Kalan</th>
              <th className="px-2 py-2 text-right">Birim Fiyat</th>
              <th className="px-3 py-2 text-right">Güncel Tutar</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {filtered.map((r) => {
              const l = computePositionLedger(r);
              return (
                <tr key={r.id}>
                  <td className="px-3 py-1.5 font-mono font-semibold">{r.poz_no}</td>
                  <td className="px-3 py-1.5">
                    <div>{r.name}</div>
                    {l.libraryDiff !== 0 && (
                      <div className="text-[10px] text-amber-500">
                        Kütüphane farkı: {fmtCurrencyTR(l.libraryDiff)} ({r.price_diff_reason || 'gerekçe eksik'})
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-1.5"><Badge variant="outline">{r.position_origin}</Badge></td>
                  <td className="px-2 py-1.5 text-right font-mono">{l.initialQty}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{l.changeQty}</td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold">{l.currentQty}</td>
                  <td className="px-2 py-1.5 text-right font-mono text-zinc-500">{l.realizedQty}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{l.remainingQty}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{fmtCurrencyTR(r.unit_price)}</td>
                  <td className="px-3 py-1.5 text-right font-mono font-bold">{fmtCurrencyTR(l.currentAmount)}</td>
                  <td className="px-2 py-1.5 text-right">
                    <button type="button" onClick={() => pushRows(rows.filter((x) => x.id !== r.id))} className="text-rose-500 cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {/* Excel TSV Yapıştırma */}
      <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2 text-xs">
        <div className="font-semibold">Excel&apos;den Toplu Poz Yapıştır (Poz No [TAB] Tanım [TAB] Birim [TAB] Miktar [TAB] Birim Fiyat)</div>
        <textarea
          rows={2}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder={'15.160.1001\tNervürlü İnşaat Demiri\tton\t25\t28500'}
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent p-2 font-mono text-xs"
        />
        {pasteErrors.map((e, i) => (
          <FieldError key={i} error={e} />
        ))}
        <Button size="sm" variant="outline" disabled={!pasteText.trim()} onClick={handlePaste} className="text-xs">
          Yapıştırılan Pozları Ekle
        </Button>
      </Card>
    </div>
  );
}
