'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, Plus, Search, Trash2, X } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import type {
  ContractPosition,
  ContractPursantajItem,
  ErpContract,
  PositionLibraryItem,
  RolePermissions,
} from '@/lib/sozlesmePozTypes';
import {
  calcContractPositionMetrics,
  calcPursantajSummary,
  fmtCurrencyTR,
  fmtNumberTR,
  roundMoney,
} from '@/lib/sozlesmePozCalc';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface ContractPositionsModuleProps {
  projectId: string;
  contract: ErpContract | null;
  profile: Profile;
  permissions: RolePermissions;
}

const DEFAULT_PURSANTAJ_GROUPS = [
  { work_group: 'Kaba İnşaat', pursantaj_rate: 35 },
  { work_group: 'İnce İşler', pursantaj_rate: 30 },
  { work_group: 'Mekanik', pursantaj_rate: 15 },
  { work_group: 'Elektrik', pursantaj_rate: 10 },
  { work_group: 'Peyzaj', pursantaj_rate: 5 },
  { work_group: 'Altyapı', pursantaj_rate: 5 },
];

export function ContractPositionsModule({
  projectId,
  contract,
  permissions,
}: ContractPositionsModuleProps) {
  const [positions, setPositions] = useState<ContractPosition[]>([]);
  const [pursantaj, setPursantaj] = useState<ContractPursantajItem[]>([]);
  const [library, setLibrary] = useState<PositionLibraryItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailPos, setDetailPos] = useState<ContractPosition | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!contract) {
      setPositions([]);
      setPursantaj([]);
      return;
    }
    const [{ data: posData }, { data: purData }] = await Promise.all([
      supabase.from('contract_positions').select('*').eq('contract_id', contract.id).order('row_no'),
      supabase.from('contract_pursantaj_items').select('*').eq('contract_id', contract.id).order('sort_order'),
    ]);
    setPositions((posData ?? []) as ContractPosition[]);
    setPursantaj((purData ?? []) as ContractPursantajItem[]);
  }, [contract]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openPicker = async () => {
    const { data } = await supabase.from('position_library').select('*').eq('is_archived', false).order('poz_no');
    setLibrary((data ?? []) as PositionLibraryItem[]);
    setSelectedIds([]);
    setPickerOpen(true);
  };

  const handleImportSelected = async () => {
    if (!contract || selectedIds.length === 0) return;
    const toAdd = library.filter((p) => selectedIds.includes(p.id));
    let rowNo = positions.length;
    const inserts = toAdd.map((p) => ({
      contract_id: contract.id,
      project_id: projectId,
      position_id: p.id,
      row_no: ++rowNo,
      poz_no: p.poz_no,
      name: p.name,
      work_group: p.main_group,
      unit: p.unit,
      contract_qty: 1,
      unit_price: p.unit_price,
      total_amount: p.unit_price,
      technical_spec: p.technical_spec,
    }));
    const { error } = await supabase.from('contract_positions').insert(inserts);
    if (!error) {
      setPickerOpen(false);
      setMsg(`${inserts.length} poz sözleşme keşfine eklendi.`);
      loadData();
    }
  };

  const handleUpdatePosition = async (pos: ContractPosition, patch: Partial<ContractPosition>) => {
    const merged = { ...pos, ...patch };
    const metrics = calcContractPositionMetrics(merged);
    if (metrics.isOverLimit && !permissions.canOverrideQtyLimit) {
      setMsg(`Uyarı: ${pos.poz_no} için kümülatif miktar sözleşme miktarını aşıyor! Yetkili onayı gerekir.`);
      return;
    }
    const total = roundMoney(Number(merged.contract_qty || 0) * Number(merged.unit_price || 0));
    await supabase
      .from('contract_positions')
      .update({ ...patch, total_amount: total, updated_at: new Date().toISOString() })
      .eq('id', pos.id);
    setPositions((prev) => prev.map((p) => (p.id === pos.id ? { ...merged, total_amount: total } : p)));
  };

  const handleDeletePosition = async (id: string) => {
    await supabase.from('contract_positions').delete().eq('id', id);
    loadData();
  };

  const handleInitPursantaj = async () => {
    if (!contract) return;
    const inserts = DEFAULT_PURSANTAJ_GROUPS.map((g, idx) => ({
      contract_id: contract.id,
      work_group: g.work_group,
      pursantaj_rate: g.pursantaj_rate,
      prev_progress_rate: 0,
      curr_progress_rate: 0,
      sort_order: idx + 1,
    }));
    await supabase.from('contract_pursantaj_items').insert(inserts);
    loadData();
  };

  const handleUpdatePursantaj = async (item: ContractPursantajItem, patch: Partial<ContractPursantajItem>) => {
    const merged = { ...item, ...patch };
    await supabase.from('contract_pursantaj_items').update(patch).eq('id', item.id);
    setPursantaj((prev) => prev.map((i) => (i.id === item.id ? merged : i)));
  };

  const totals = useMemo(() => {
    let contractSum = 0;
    let currSum = 0;
    let cumSum = 0;
    let overCount = 0;
    positions.forEach((p) => {
      const m = calcContractPositionMetrics(p);
      contractSum += m.totalAmount;
      currSum += m.currPeriodAmount;
      cumSum += m.cumulativeAmount;
      if (m.isOverLimit) overCount++;
    });
    return { contractSum: roundMoney(contractSum), currSum: roundMoney(currSum), cumSum: roundMoney(cumSum), overCount };
  }, [positions]);

  const purSummary = useMemo(
    () => calcPursantajSummary(contract?.current_amount || 0, pursantaj),
    [contract?.current_amount, pursantaj]
  );

  if (!contract) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500">
        Lütfen üst menüden bir sözleşme seçin veya önce &quot;Sözleşmeler&quot; sekmesinden sözleşme oluşturun.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Özet */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Keşif Poz Toplamı</div>
          <div className="mt-1 text-lg font-bold">{fmtCurrencyTR(totals.contractSum, contract.currency)}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Bu Dönem Onaylı Tutar</div>
          <div className="mt-1 text-lg font-bold text-emerald-600">{fmtCurrencyTR(totals.currSum, contract.currency)}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Kümülatif Gerçekleşme</div>
          <div className="mt-1 text-lg font-bold text-sky-600">{fmtCurrencyTR(totals.cumSum, contract.currency)}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Miktar Aşımı Uyarısı</div>
          <div className={`mt-1 text-lg font-bold ${totals.overCount > 0 ? 'text-rose-500' : 'text-zinc-500'}`}>
            {totals.overCount} poz
          </div>
        </Card>
      </div>

      {/* Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="text-xs font-semibold">
          Keşif Cetveli — <span className="font-mono text-amber-500">{contract.contract_no}</span> ({contract.name})
        </div>
        <Button size="sm" onClick={openPicker} className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold">
          <Plus className="h-3.5 w-3.5" /> Kütüphaneden Poz Ekle
        </Button>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Sözleşme Poz Tablosu */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="px-2.5 py-2">#</th>
              <th className="px-2.5 py-2">Poz No</th>
              <th className="px-2.5 py-2">Poz Adı / Mahal</th>
              <th className="px-2.5 py-2">Birim</th>
              <th className="px-2.5 py-2 text-right">Söz. Miktarı</th>
              <th className="px-2.5 py-2 text-right">Birim Fiyat</th>
              <th className="px-2.5 py-2 text-right">Toplam</th>
              <th className="px-2.5 py-2 text-right">Önceki</th>
              <th className="px-2.5 py-2 text-right">Bu Dönem Onaylı</th>
              <th className="px-2.5 py-2 text-right">Gerç. %</th>
              <th className="px-2.5 py-2 text-right">Kalan</th>
              <th className="px-2.5 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {positions.length === 0 ? (
              <tr><td colSpan={12} className="px-4 py-8 text-center text-zinc-500">Bu sözleşmeye henüz poz eklenmedi.</td></tr>
            ) : (
              positions.map((p) => {
                const m = calcContractPositionMetrics(p);
                return (
                  <tr key={p.id} className={m.isOverLimit ? 'bg-rose-500/5' : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'}>
                    <td className="px-2.5 py-2 font-mono text-zinc-500">{p.row_no}</td>
                    <td className="px-2.5 py-2 font-mono font-semibold text-amber-600 dark:text-amber-400">
                      <button onClick={() => setDetailPos(p)} className="hover:underline">{p.poz_no}</button>
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="font-medium">{p.name}</div>
                      {p.block_name && <div className="text-[10px] text-zinc-500">Mahal: {p.block_name} {p.floor_name} {p.mahal_name}</div>}
                    </td>
                    <td className="px-2.5 py-2">{p.unit}</td>
                    <td className="px-2.5 py-2 text-right">
                      <input type="number" step="0.01" defaultValue={p.contract_qty} onBlur={(e) => handleUpdatePosition(p, { contract_qty: Number(e.target.value) })} className="w-20 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 py-0.5 text-right font-mono text-xs" />
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono">{fmtNumberTR(p.unit_price)}</td>
                    <td className="px-2.5 py-2 text-right font-mono font-semibold">{fmtNumberTR(m.totalAmount)}</td>
                    <td className="px-2.5 py-2 text-right font-mono text-zinc-500">{fmtNumberTR(p.prev_approved_qty)}</td>
                    <td className="px-2.5 py-2 text-right">
                      <input type="number" step="0.01" defaultValue={p.curr_approved_qty} onBlur={(e) => handleUpdatePosition(p, { curr_approved_qty: Number(e.target.value) })} className="w-20 rounded border border-emerald-500/40 bg-transparent px-1.5 py-0.5 text-right font-mono text-xs" />
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono">
                      <span className={m.isOverLimit ? 'text-rose-500 font-bold' : ''}>
                        %{fmtNumberTR(m.realizationPct, 1)}
                      </span>
                      {m.isOverLimit && <AlertTriangle className="inline h-3 w-3 ml-1 text-rose-500" />}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono">{fmtNumberTR(m.remainingQty)}</td>
                    <td className="px-2.5 py-2 text-right">
                      <button onClick={() => handleDeletePosition(p.id)} className="text-rose-500"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Götürü Bedel / Karma Pursantaj Bölümü */}
      {(contract.contract_type === 'goturu_bedel' || contract.contract_type === 'karma') && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold">Götürü Bedel İş Grupları & Pursantaj</h3>
              <p className="text-[11px] text-zinc-500">
                Toplam Pursantaj: <strong className={purSummary.isPursantajValid ? 'text-emerald-600' : 'text-rose-500'}>%{fmtNumberTR(purSummary.totalPursantajRate, 2)}</strong>
                {!purSummary.isPursantajValid && ' (Toplam %100 olmalıdır)'}
              </p>
            </div>
            {pursantaj.length === 0 && (
              <Button size="sm" variant="outline" onClick={handleInitPursantaj} className="h-7 text-xs">
                Örnek İş Gruplarını Yükle
              </Button>
            )}
          </div>
          {pursantaj.length > 0 && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                <tr>
                  <th className="py-1.5">İş Grubu</th>
                  <th className="py-1.5 text-right">Pursantaj %</th>
                  <th className="py-1.5 text-right">Grup Bedeli</th>
                  <th className="py-1.5 text-right">Önceki İlerleme %</th>
                  <th className="py-1.5 text-right">Bu Dönem %</th>
                  <th className="py-1.5 text-right">Bu Dönem Tutar</th>
                  <th className="py-1.5 text-right">Kümülatif %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {pursantaj.map((item, idx) => {
                  const r = purSummary.rows[idx];
                  return (
                    <tr key={item.id}>
                      <td className="py-1.5 font-medium">{item.work_group}</td>
                      <td className="py-1.5 text-right">
                        <input type="number" step="0.1" defaultValue={item.pursantaj_rate} onBlur={(e) => handleUpdatePursantaj(item, { pursantaj_rate: Number(e.target.value) })} className="w-16 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-1 py-0.5 text-right font-mono text-xs" />
                      </td>
                      <td className="py-1.5 text-right font-mono">{fmtCurrencyTR(r.groupAmount, contract.currency)}</td>
                      <td className="py-1.5 text-right">
                        <input type="number" step="0.1" defaultValue={item.prev_progress_rate} onBlur={(e) => handleUpdatePursantaj(item, { prev_progress_rate: Number(e.target.value) })} className="w-16 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-1 py-0.5 text-right font-mono text-xs" />
                      </td>
                      <td className="py-1.5 text-right">
                        <input type="number" step="0.1" defaultValue={item.curr_progress_rate} onBlur={(e) => handleUpdatePursantaj(item, { curr_progress_rate: Number(e.target.value) })} className="w-16 rounded border border-emerald-500/40 bg-transparent px-1 py-0.5 text-right font-mono text-xs" />
                      </td>
                      <td className="py-1.5 text-right font-mono font-semibold text-emerald-600">{fmtCurrencyTR(r.currAmount, contract.currency)}</td>
                      <td className={`py-1.5 text-right font-mono font-semibold ${r.isOver100 ? 'text-rose-500' : ''}`}>%{fmtNumberTR(r.cumProgressRate, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Çoklu Poz Seçim Modalı */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h3 className="text-sm font-bold">Poz Kütüphanesinden Çoklu Seçim</h3>
              <button onClick={() => setPickerOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="relative my-3">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input value={pickerSearch} onChange={(e) => setPickerSearch(e.target.value)} placeholder="Poz no veya ad ara..." className="h-8 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent pl-8 pr-3 text-xs" />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              {library
                .filter((p) => !pickerSearch || p.poz_no.toLowerCase().includes(pickerSearch.toLowerCase()) || p.name.toLowerCase().includes(pickerSearch.toLowerCase()))
                .map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <label key={p.id} className="flex cursor-pointer items-center justify-between gap-2 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 px-2 rounded">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelectedIds((prev) => (checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]))}
                        />
                        <div>
                          <div className="font-mono font-semibold text-amber-600">{p.poz_no}</div>
                          <div>{p.name}</div>
                        </div>
                      </div>
                      <div className="text-right font-mono">{fmtCurrencyTR(p.unit_price, p.currency)} / {p.unit}</div>
                    </label>
                  );
                })}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 pt-3">
              <span className="text-xs text-zinc-500">{selectedIds.length} poz seçildi</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setPickerOpen(false)}>Vazgeç</Button>
                <Button size="sm" disabled={selectedIds.length === 0} onClick={handleImportSelected} className="bg-amber-500 text-zinc-950 font-semibold gap-1">
                  <CheckSquare className="h-3.5 w-3.5" /> Seçilenleri Aktar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Poz Detay & Mahal Modalı */}
      {detailPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-sm font-bold">{detailPos.poz_no} — Poz & Mahal Detayı</h3>
              <button onClick={() => setDetailPos(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="font-medium">{detailPos.name}</div>
            {detailPos.technical_spec && (
              <div className="rounded bg-zinc-50 dark:bg-zinc-950 p-2 text-zinc-500">{detailPos.technical_spec}</div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1"><span>Blok</span><input value={detailPos.block_name || ''} onChange={(e) => setDetailPos({ ...detailPos, block_name: e.target.value })} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" /></label>
              <label className="flex flex-col gap-1"><span>Kat</span><input value={detailPos.floor_name || ''} onChange={(e) => setDetailPos({ ...detailPos, floor_name: e.target.value })} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" /></label>
              <label className="flex flex-col gap-1"><span>Mahal</span><input value={detailPos.mahal_name || ''} onChange={(e) => setDetailPos({ ...detailPos, mahal_name: e.target.value })} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" /></label>
              <label className="flex flex-col gap-1"><span>İş Programı Kalemi</span><input value={detailPos.schedule_item || ''} onChange={(e) => setDetailPos({ ...detailPos, schedule_item: e.target.value })} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" /></label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setDetailPos(null)}>Kapat</Button>
              <Button size="sm" onClick={async () => { await handleUpdatePosition(detailPos, { block_name: detailPos.block_name, floor_name: detailPos.floor_name, mahal_name: detailPos.mahal_name, schedule_item: detailPos.schedule_item }); setDetailPos(null); }} className="bg-amber-500 text-zinc-950 font-semibold">Kaydet</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
