'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, X } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import {
  AMENDMENT_TYPES,
  type ContractAmendment,
  type ErpContract,
  type RolePermissions,
} from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, fmtDateTR, roundMoney } from '@/lib/sozlesmePozCalc';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface AmendmentsModuleProps {
  projectId: string;
  contract: ErpContract | null;
  profile: Profile;
  permissions: RolePermissions;
  onContractUpdated?: () => void;
}

export function AmendmentsModule({
  projectId,
  contract,
  profile,
  permissions,
  onContractUpdated,
}: AmendmentsModuleProps) {
  const [amendments, setAmendments] = useState<ContractAmendment[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [amendmentType, setAmendmentType] = useState('bedel_artis');
  const [description, setDescription] = useState('');
  const [amountDiff, setAmountDiff] = useState(0);
  const [extraDays, setExtraDays] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAmendments = useCallback(async () => {
    if (!contract) return;
    const { data } = await supabase
      .from('contract_amendments')
      .select('*')
      .eq('contract_id', contract.id)
      .order('created_at', { ascending: false });
    setAmendments((data ?? []) as ContractAmendment[]);
  }, [contract]);

  useEffect(() => {
    loadAmendments();
  }, [loadAmendments]);

  const handleCreate = async () => {
    if (!contract) return;
    const diff = roundMoney(Number(amountDiff || 0));
    const oldAmt = Number(contract.current_amount || 0);
    const no = `ZEY-${contract.contract_no}-${String(amendments.length + 1).padStart(2, '0')}`;
    const { error } = await supabase.from('contract_amendments').insert({
      contract_id: contract.id,
      project_id: projectId,
      amendment_no: no,
      amendment_date: new Date().toISOString().slice(0, 10),
      amendment_type: amendmentType,
      description,
      old_contract_amount: oldAmt,
      amount_diff: diff,
      new_contract_amount: roundMoney(oldAmt + diff),
      extra_days: Number(extraDays || 0),
      status: 'taslak',
      prepared_by: profile.full_name || profile.email,
    });
    if (!error) {
      setModalOpen(false);
      setDescription('');
      setAmountDiff(0);
      setExtraDays(0);
      setMsg(`Zeyilname ${no} taslak olarak oluşturuldu. Onaylanmadan sözleşme bedelini değiştirmez.`);
      loadAmendments();
    }
  };

  const handleApprove = async (a: ContractAmendment) => {
    if (!contract || !permissions.canApprove) {
      setMsg('Zeyilname onaylama yetkiniz bulunmamaktadır.');
      return;
    }
    const approver = profile.full_name || profile.email;
    // Önce atomik RPC (PostgreSQL transaction) dene
    const { data: rpcData, error: rpcError } = await supabase.rpc('approve_contract_amendment', {
      p_amendment_id: a.id,
      p_approver: approver,
    });
    if (!rpcError && rpcData) {
      const res = rpcData as { new_version: number; new_amount: number };
      setMsg(`${a.amendment_no} atomik RPC ile onaylandı. Sözleşme v${res.new_version} olarak güncellendi.`);
      loadAmendments();
      onContractUpdated?.();
      return;
    }
    setMsg(`RPC hatası (009_sozlesme_poz_rpc.sql uygulanmamış olabilir): ${rpcError?.message}`);
  };

  if (!contract) {
    return <Card className="p-8 text-center text-xs text-zinc-500">Lütfen önce bir sözleşme seçin.</Card>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="text-xs">
          <div className="font-semibold">{contract.contract_no} — Zeyilname ve Revizyonlar</div>
          <div className="text-[11px] text-zinc-500">
            İlk Bedel: {fmtCurrencyTR(contract.initial_amount, contract.currency)} • Güncel Bedel: <strong className="text-emerald-600">{fmtCurrencyTR(contract.current_amount, contract.currency)}</strong> • Versiyon: v{contract.current_version}
          </div>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)} className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold">
          <Plus className="h-3.5 w-3.5" /> Yeni Zeyilname
        </Button>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2.5">Zeyilname No</th>
              <th className="px-3 py-2.5">Tarih</th>
              <th className="px-3 py-2.5">Tür / Açıklama</th>
              <th className="px-3 py-2.5 text-right">Eski Bedel</th>
              <th className="px-3 py-2.5 text-right">Tutar Farkı</th>
              <th className="px-3 py-2.5 text-right">Yeni Bedel</th>
              <th className="px-3 py-2.5">Durum</th>
              <th className="px-3 py-2.5 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {amendments.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-500">Henüz zeyilname kaydı yok.</td></tr>
            ) : (
              amendments.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold text-amber-600">{a.amendment_no}</td>
                  <td className="px-3 py-2.5">{fmtDateTR(a.amendment_date)}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{AMENDMENT_TYPES[a.amendment_type] || a.amendment_type}</div>
                    <div className="text-[11px] text-zinc-500">{a.description}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtCurrencyTR(a.old_contract_amount, contract.currency)}</td>
                  <td className={`px-3 py-2.5 text-right font-mono font-semibold ${a.amount_diff >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {a.amount_diff >= 0 ? '+' : ''}{fmtCurrencyTR(a.amount_diff, contract.currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold">{fmtCurrencyTR(a.new_contract_amount, contract.currency)}</td>
                  <td className="px-3 py-2.5">
                    <Badge variant={a.status === 'onaylandi' ? 'success' : 'secondary'}>
                      {a.status === 'onaylandi' ? `Onaylandı (v${a.created_version_no})` : 'Taslak'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {a.status !== 'onaylandi' && permissions.canApprove && (
                      <Button size="sm" onClick={() => handleApprove(a)} className="h-7 text-[11px] gap-1 bg-emerald-600 hover:bg-emerald-700 text-white">
                        <CheckCircle2 className="h-3 w-3" /> Onayla
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-sm font-bold">Yeni Zeyilname Oluştur</h3>
              <button onClick={() => setModalOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <label className="flex flex-col gap-1">
              <span>Değişiklik Türü</span>
              <select value={amendmentType} onChange={(e) => setAmendmentType(e.target.value)} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                {Object.entries(AMENDMENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>Tutar Farkı (+ artış / - azalış)</span>
              <input type="number" step="0.01" value={amountDiff} onChange={(e) => setAmountDiff(Number(e.target.value))} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" />
            </label>
            <label className="flex flex-col gap-1">
              <span>Ek Süre (Gün)</span>
              <input type="number" value={extraDays} onChange={(e) => setExtraDays(Number(e.target.value))} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" />
            </label>
            <label className="flex flex-col gap-1">
              <span>Açıklama</span>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Vazgeç</Button>
              <Button size="sm" onClick={handleCreate} className="bg-amber-500 text-zinc-950 font-semibold">Taslak Oluştur</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
