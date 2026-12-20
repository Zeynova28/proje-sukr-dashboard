'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, Save } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import type { ContractPriceAdjustment, ErpContract } from '@/lib/sozlesmePozTypes';
import { calcPriceAdjustment, fmtCurrencyTR } from '@/lib/sozlesmePozCalc';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function PriceAdjustmentModule({
  projectId,
  contract,
  profile,
}: {
  projectId: string;
  contract: ErpContract | null;
  profile: Profile;
}) {
  const [rows, setRows] = useState<ContractPriceAdjustment[]>([]);
  const [periodLabel, setPeriodLabel] = useState('2026-12');
  const [indexSource, setIndexSource] = useState('TÜİK Yİ-ÜFE');
  const [baseIndex, setBaseIndex] = useState(100);
  const [currentIndex, setCurrentIndex] = useState(112.5);
  const [weightMaterial, setWeightMaterial] = useState(0.5);
  const [weightLabor, setWeightLabor] = useState(0.3);
  const [weightMachinery, setWeightMachinery] = useState(0.15);
  const [weightOther, setWeightOther] = useState(0.05);
  const [periodWorkAmount, setPeriodWorkAmount] = useState(0);
  const [formulaType, setFormulaType] = useState<'kamu_pn' | 'ozel_oran'>('kamu_pn');
  const [msg, setMsg] = useState<string | null>(null);

  const loadRows = useCallback(async () => {
    if (!contract) return;
    const { data } = await supabase
      .from('contract_price_adjustments')
      .select('*')
      .eq('contract_id', contract.id)
      .order('created_at', { ascending: false });
    setRows((data ?? []) as ContractPriceAdjustment[]);
  }, [contract]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const calc = useMemo(
    () =>
      calcPriceAdjustment({
        periodWorkAmount,
        baseIndex,
        currentIndex,
        weightMaterial,
        weightLabor,
        weightMachinery,
        weightOther,
        formulaType,
      }),
    [periodWorkAmount, baseIndex, currentIndex, weightMaterial, weightLabor, weightMachinery, weightOther, formulaType]
  );

  const handleSave = async () => {
    if (!contract) return;
    const { error } = await supabase.from('contract_price_adjustments').insert({
      contract_id: contract.id,
      project_id: projectId,
      period_label: periodLabel,
      index_source: indexSource,
      base_index: baseIndex,
      current_index: currentIndex,
      weight_material: weightMaterial,
      weight_labor: weightLabor,
      weight_machinery: weightMachinery,
      weight_other: weightOther,
      period_work_amount: periodWorkAmount,
      formula_type: formulaType,
      pn_coefficient: calc.pn,
      adjustment_amount: calc.adjustmentAmount,
      created_by: profile.full_name || profile.email,
    });
    if (!error) {
      setMsg('Fiyat farkı hesaplaması kaydedildi.');
      loadRows();
    }
  };

  if (!contract) {
    return <Card className="p-8 text-center text-xs text-zinc-500">Lütfen önce bir sözleşme seçin.</Card>;
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold">
            <Calculator className="h-4 w-4 text-amber-500" /> Dönemsel Fiyat Farkı Hesaplayıcı
          </div>
          <span className={`text-[11px] font-medium ${calc.isWeightValid ? 'text-emerald-600' : 'text-rose-500'}`}>
            Ağırlık Katsayıları Toplamı: {calc.weightsSum.toFixed(3)} {calc.isWeightValid ? '(Uygun)' : '(1.000 olmalı)'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Dönem</span><input value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Endeks Kaynağı</span><input value={indexSource} onChange={(e) => setIndexSource(e.target.value)} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Baz Endeks</span><input type="number" step="0.01" value={baseIndex} onChange={(e) => setBaseIndex(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Güncel Endeks</span><input type="number" step="0.01" value={currentIndex} onChange={(e) => setCurrentIndex(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Malzeme (b1)</span><input type="number" step="0.01" value={weightMaterial} onChange={(e) => setWeightMaterial(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">İşçilik (a)</span><input type="number" step="0.01" value={weightLabor} onChange={(e) => setWeightLabor(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Makine (c)</span><input type="number" step="0.01" value={weightMachinery} onChange={(e) => setWeightMachinery(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Diğer</span><input type="number" step="0.01" value={weightOther} onChange={(e) => setWeightOther(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1"><span className="text-zinc-500">Dönem Hakediş Tutarı</span><input type="number" step="0.01" value={periodWorkAmount} onChange={(e) => setPeriodWorkAmount(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" /></label>
          <label className="flex flex-col gap-1">
            <span className="text-zinc-500">Formül Kuralı</span>
            <select value={formulaType} onChange={(e) => setFormulaType(e.target.value as 'kamu_pn' | 'ozel_oran')} className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1">
              <option value="kamu_pn">Kamu (Pn = 0,90×Endeks + 0,10)</option>
              <option value="ozel_oran">Özel Sektör (Doğrudan Oran)</option>
            </select>
          </label>
          <div className="flex flex-col justify-center rounded-lg bg-zinc-50 dark:bg-zinc-950 p-2">
            <span className="text-[10px] text-zinc-500">Pn Katsayısı</span>
            <span className="font-mono text-sm font-bold text-sky-600">{calc.pn}</span>
          </div>
          <div className="flex flex-col justify-center rounded-lg bg-amber-500/10 p-2">
            <span className="text-[10px] text-amber-700 dark:text-amber-300">Hesaplanan Fiyat Farkı</span>
            <span className="font-mono text-sm font-bold text-amber-600">{fmtCurrencyTR(calc.adjustmentAmount, contract.currency)}</span>
          </div>
        </div>
        <div className="flex justify-end">
          <Button size="sm" onClick={handleSave} className="h-8 text-xs gap-1.5 bg-amber-500 text-zinc-950 font-semibold">
            <Save className="h-3.5 w-3.5" /> Hesabı Kaydet
          </Button>
        </div>
      </Card>

      {msg && <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">{msg}</div>}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
            <tr>
              <th className="px-3 py-2">Dönem</th>
              <th className="px-3 py-2">Kaynak</th>
              <th className="px-3 py-2 text-right">Baz / Güncel</th>
              <th className="px-3 py-2 text-right">Pn</th>
              <th className="px-3 py-2 text-right">Hakediş Tutarı</th>
              <th className="px-3 py-2 text-right">Fiyat Farkı</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-mono">{r.period_label}</td>
                <td className="px-3 py-2">{r.index_source}</td>
                <td className="px-3 py-2 text-right font-mono">{r.base_index} / {r.current_index}</td>
                <td className="px-3 py-2 text-right font-mono">{r.pn_coefficient}</td>
                <td className="px-3 py-2 text-right font-mono">{fmtCurrencyTR(r.period_work_amount, contract.currency)}</td>
                <td className="px-3 py-2 text-right font-mono font-semibold text-amber-600">{fmtCurrencyTR(r.adjustment_amount, contract.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
