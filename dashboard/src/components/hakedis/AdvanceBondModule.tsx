'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import type { ContractFinancialMovement, ErpContract } from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, fmtDateTR, roundMoney } from '@/lib/sozlesmePozCalc';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

export function AdvanceBondModule({
  projectId,
  contract,
  profile,
}: {
  projectId: string;
  contract: ErpContract | null;
  profile: Profile;
}) {
  const [movements, setMovements] = useState<ContractFinancialMovement[]>([]);
  const [category, setCategory] = useState<'avans' | 'teminat'>('avans');
  const [type, setType] = useState<'odeme' | 'mahsup' | 'kesinti' | 'iade'>('mahsup');
  const [amount, setAmount] = useState(0);
  const [hakedisNo, setHakedisNo] = useState('Hak.01');
  const [description, setDescription] = useState('');

  const loadMovements = useCallback(async () => {
    if (!contract) return;
    const { data } = await supabase
      .from('contract_financial_movements')
      .select('*')
      .eq('contract_id', contract.id)
      .order('movement_date', { ascending: false });
    setMovements((data ?? []) as ContractFinancialMovement[]);
  }, [contract]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const summary = useMemo(() => {
    let advGiven = Number(contract?.advance_amount || 0);
    let advDeducted = 0;
    let bondCollected = Number(contract?.bond_amount || 0);
    let bondReturned = 0;

    movements.forEach((m) => {
      if (m.movement_category === 'avans') {
        if (m.movement_type === 'odeme') advGiven += Number(m.amount);
        if (m.movement_type === 'mahsup') advDeducted += Number(m.amount);
      } else {
        if (m.movement_type === 'kesinti') bondCollected += Number(m.amount);
        if (m.movement_type === 'iade') bondReturned += Number(m.amount);
      }
    });

    return {
      advGiven: roundMoney(advGiven),
      advDeducted: roundMoney(advDeducted),
      advRemaining: roundMoney(Math.max(0, advGiven - advDeducted)),
      bondCollected: roundMoney(bondCollected),
      bondReturned: roundMoney(bondReturned),
      bondRemaining: roundMoney(Math.max(0, bondCollected - bondReturned)),
    };
  }, [contract, movements]);

  const handleAdd = async () => {
    if (!contract || amount <= 0) return;
    await supabase.from('contract_financial_movements').insert({
      contract_id: contract.id,
      project_id: projectId,
      movement_category: category,
      movement_type: type,
      movement_date: new Date().toISOString().slice(0, 10),
      amount: roundMoney(amount),
      hakedis_no: hakedisNo,
      description,
      created_by: profile.full_name || profile.email,
    });
    setAmount(0);
    setDescription('');
    loadMovements();
  };

  if (!contract) {
    return <Card className="p-8 text-center text-xs text-zinc-500">Lütfen önce bir sözleşme seçin.</Card>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Toplam Verilen Avans</div>
          <div className="mt-1 text-lg font-bold">{fmtCurrencyTR(summary.advGiven, contract.currency)}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Kalan Avans Bakiyesi</div>
          <div className="mt-1 text-lg font-bold text-amber-600">{fmtCurrencyTR(summary.advRemaining, contract.currency)}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Birikmiş Teminat</div>
          <div className="mt-1 text-lg font-bold text-sky-600">{fmtCurrencyTR(summary.bondCollected, contract.currency)}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] text-zinc-500">Kalan Teminat</div>
          <div className="mt-1 text-lg font-bold text-emerald-600">{fmtCurrencyTR(summary.bondRemaining, contract.currency)}</div>
        </Card>
      </div>

      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs">
        <div className="font-semibold mb-2">Yeni Avans / Teminat Hareketi Ekle</div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-6 items-end">
          <select value={category} onChange={(e) => setCategory(e.target.value as 'avans' | 'teminat')} className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5">
            <option value="avans">Avans</option>
            <option value="teminat">Teminat</option>
          </select>
          <select value={type} onChange={(e) => setType(e.target.value as 'odeme' | 'mahsup' | 'kesinti' | 'iade')} className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5">
            <option value="odeme">Ödeme</option>
            <option value="mahsup">Mahsup</option>
            <option value="kesinti">Kesinti</option>
            <option value="iade">İade</option>
          </select>
          <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} placeholder="Tutar" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" />
          <input value={hakedisNo} onChange={(e) => setHakedisNo(e.target.value)} placeholder="Hakediş No" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Açıklama" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5" />
          <Button size="sm" onClick={handleAdd} className="h-8 bg-amber-500 text-zinc-950 font-semibold gap-1">
            <Plus className="h-3.5 w-3.5" /> Ekle
          </Button>
        </div>
      </Card>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
            <tr>
              <th className="px-3 py-2">Tarih</th>
              <th className="px-3 py-2">Kategori</th>
              <th className="px-3 py-2">İşlem</th>
              <th className="px-3 py-2">Hakediş</th>
              <th className="px-3 py-2">Açıklama</th>
              <th className="px-3 py-2 text-right">Tutar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {movements.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-zinc-500">Hareket kaydı yok.</td></tr>
            ) : (
              movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2">{fmtDateTR(m.movement_date)}</td>
                  <td className="px-3 py-2"><Badge variant="outline">{m.movement_category}</Badge></td>
                  <td className="px-3 py-2 capitalize">{m.movement_type}</td>
                  <td className="px-3 py-2 font-mono">{m.hakedis_no}</td>
                  <td className="px-3 py-2 text-zinc-500">{m.description}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">{fmtCurrencyTR(m.amount, contract.currency)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
