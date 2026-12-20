'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Copy, Download, FileDown, Plus, Save, Trash2 } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import {
  RESOURCE_TYPE_LABELS,
  type PositionAnalysis,
  type PositionAnalysisResource,
  type PositionLibraryItem,
} from '@/lib/sozlesmePozTypes';
import { calcAnalysisTotals, fmtCurrencyTR, roundQty } from '@/lib/sozlesmePozCalc';
import { downloadPdfReport } from '@/lib/pdfExport';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface PositionAnalysisModuleProps {
  profile: Profile;
  initialPositionId?: string;
}

export function PositionAnalysisModule({ profile, initialPositionId }: PositionAnalysisModuleProps) {
  const [positions, setPositions] = useState<PositionLibraryItem[]>([]);
  const [selectedPosId, setSelectedPosId] = useState<string>(initialPositionId || '');
  const [analysis, setAnalysis] = useState<PositionAnalysis | null>(null);
  const [resources, setResources] = useState<Array<Partial<PositionAnalysisResource>>>([]);
  const [overheadRate, setOverheadRate] = useState(10);
  const [profitRate, setProfitRate] = useState(15);
  const [profitBasis, setProfitBasis] = useState<'direct' | 'direct_plus_overhead'>('direct_plus_overhead');
  const [notes, setNotes] = useState('');
  const [copySourceId, setCopySourceId] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('position_library')
      .select('*')
      .eq('is_archived', false)
      .order('poz_no')
      .then(({ data }) => {
        const list = (data ?? []) as PositionLibraryItem[];
        setPositions(list);
        if (!selectedPosId && list.length > 0) {
          setSelectedPosId(initialPositionId || list[0].id);
        }
      });
  }, [initialPositionId, selectedPosId]);

  const loadAnalysis = useCallback(async (posId: string) => {
    if (!posId) return;
    const { data: aData } = await supabase
      .from('position_analyses')
      .select('*')
      .eq('position_id', posId)
      .eq('is_current', true)
      .order('version_no', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (aData) {
      setAnalysis(aData as PositionAnalysis);
      setOverheadRate(Number(aData.overhead_rate || 0));
      setProfitRate(Number(aData.profit_rate || 0));
      setProfitBasis((aData.profit_basis as 'direct' | 'direct_plus_overhead') || 'direct_plus_overhead');
      setNotes(aData.notes || '');
      const { data: rData } = await supabase
        .from('position_analysis_resources')
        .select('*')
        .eq('analysis_id', aData.id)
        .order('sort_order');
      setResources((rData ?? []) as PositionAnalysisResource[]);
    } else {
      setAnalysis(null);
      setResources([
        { resource_type: 'malzeme', resource_name: 'Örnek Malzeme (Güncelleyiniz)', unit: 'm³', quantity: 1.02, waste_rate: 0, unit_price: 0 },
        { resource_type: 'iscilik', resource_name: 'İşçilik', unit: 'saat', quantity: 0.2, waste_rate: 0, unit_price: 0 },
      ]);
      setNotes('');
    }
  }, []);

  useEffect(() => {
    loadAnalysis(selectedPosId);
  }, [selectedPosId, loadAnalysis]);

  const totals = useMemo(
    () =>
      calcAnalysisTotals(
        resources.map((r) => ({
          quantity: Number(r.quantity || 0),
          waste_rate: Number(r.waste_rate || 0),
          unit_price: Number(r.unit_price || 0),
        })),
        overheadRate,
        profitRate,
        profitBasis
      ),
    [resources, overheadRate, profitRate, profitBasis]
  );

  const selectedPos = positions.find((p) => p.id === selectedPosId);

  const handleAddRow = () => {
    setResources((prev) => [
      ...prev,
      { resource_type: 'malzeme', resource_code: '', resource_name: '', unit: 'adet', quantity: 1, waste_rate: 0, unit_price: 0 },
    ]);
  };

  const handleCopyFromPosition = async () => {
    if (!copySourceId || copySourceId === selectedPosId) return;
    const { data: srcAnalysis } = await supabase
      .from('position_analyses')
      .select('*')
      .eq('position_id', copySourceId)
      .eq('is_current', true)
      .order('version_no', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!srcAnalysis) {
      setMsg('Seçilen kaynak pozda kayıtlı analiz bulunamadı.');
      return;
    }

    const { data: srcRes } = await supabase
      .from('position_analysis_resources')
      .select('*')
      .eq('analysis_id', srcAnalysis.id)
      .order('sort_order');

    setOverheadRate(Number(srcAnalysis.overhead_rate || 0));
    setProfitRate(Number(srcAnalysis.profit_rate || 0));
    setProfitBasis((srcAnalysis.profit_basis as 'direct' | 'direct_plus_overhead') || 'direct_plus_overhead');
    setResources(
      (srcRes ?? []).map((r: PositionAnalysisResource) => ({
        resource_type: r.resource_type,
        resource_code: r.resource_code,
        resource_name: r.resource_name,
        sub_position_id: r.sub_position_id,
        unit: r.unit,
        quantity: r.quantity,
        waste_rate: r.waste_rate,
        unit_price: r.unit_price,
      }))
    );
    const srcPos = positions.find((p) => p.id === copySourceId);
    setMsg(`Analiz "${srcPos?.poz_no || ''}" pozundan kopyalandı. Kaydetmek için "Analiz Kaydet"e basın.`);
  };

  const handleExportPdf = () => {
    if (!selectedPos) return;
    downloadPdfReport({
      filename: `Analiz_${selectedPos.poz_no}.pdf`,
      title: `Birim Fiyat Analizi - ${selectedPos.poz_no}`,
      subtitle: selectedPos.name,
      meta: [
        { label: 'Poz No', value: selectedPos.poz_no },
        { label: 'Birim', value: selectedPos.unit },
        { label: 'Genel Gider', value: `%${overheadRate}` },
        { label: 'Kar Orani', value: `%${profitRate}` },
      ],
      columns: [
        { header: 'Tur', widthRatio: 0.14 },
        { header: 'Kod', widthRatio: 0.12 },
        { header: 'Kaynak Adi', widthRatio: 0.34 },
        { header: 'Birim', widthRatio: 0.08 },
        { header: 'Miktar', widthRatio: 0.1, align: 'right' },
        { header: 'Fire %', widthRatio: 0.08, align: 'right' },
        { header: 'Tutar', widthRatio: 0.14, align: 'right' },
      ],
      rows: resources.map((r, i) => [
        RESOURCE_TYPE_LABELS[r.resource_type || 'malzeme'],
        r.resource_code || '',
        r.resource_name || '',
        r.unit || '',
        String(r.quantity ?? 0),
        String(r.waste_rate ?? 0),
        fmtCurrencyTR(totals.rowTotals[i] || 0),
      ]),
      summary: [
        { label: 'Dogrudan Maliyet', value: fmtCurrencyTR(totals.directCost) },
        { label: `Genel Gider (%${overheadRate})`, value: fmtCurrencyTR(totals.overheadAmount) },
        { label: `Yuklenici Kari (%${profitRate})`, value: fmtCurrencyTR(totals.profitAmount) },
        { label: 'Hesaplanan Birim Fiyat', value: fmtCurrencyTR(totals.calculatedUnitPrice), bold: true },
      ],
    });
  };

  const handleSaveAnalysis = async (updateLibraryPrice = false) => {
    if (!selectedPosId) return;
    setSaving(true);
    setMsg(null);
    try {
      const nextVersion = (analysis?.version_no || 0) + 1;
      if (analysis) {
        await supabase.from('position_analyses').update({ is_current: false }).eq('id', analysis.id);
      }
      const { data: created, error } = await supabase
        .from('position_analyses')
        .insert({
          position_id: selectedPosId,
          version_no: nextVersion,
          title: `Analiz v${nextVersion}`,
          direct_cost: totals.directCost,
          overhead_rate: overheadRate,
          overhead_amount: totals.overheadAmount,
          profit_rate: profitRate,
          profit_basis: profitBasis,
          profit_amount: totals.profitAmount,
          calculated_unit_price: totals.calculatedUnitPrice,
          notes,
          is_current: true,
          created_by: profile.full_name || profile.email,
        })
        .select()
        .single();
      if (error) throw error;

      const validRows = resources.filter((r) => r.resource_name?.trim());
      if (validRows.length > 0) {
        await supabase.from('position_analysis_resources').insert(
          validRows.map((r, i) => ({
            analysis_id: created.id,
            resource_type: r.resource_type || 'malzeme',
            resource_code: r.resource_code || '',
            resource_name: r.resource_name || '',
            sub_position_id: r.sub_position_id || null,
            unit: r.unit || 'adet',
            quantity: roundQty(Number(r.quantity || 0)),
            waste_rate: Number(r.waste_rate || 0),
            unit_price: Number(r.unit_price || 0),
            total_amount: totals.rowTotals[i] ?? 0,
            sort_order: i + 1,
          }))
        );
      }

      if (updateLibraryPrice) {
        await supabase
          .from('position_library')
          .update({
            unit_cost: totals.directCost,
            unit_price: totals.calculatedUnitPrice,
            overhead_rate: overheadRate,
            profit_rate: profitRate,
          })
          .eq('id', selectedPosId);
      }

      setMsg(
        updateLibraryPrice
          ? `Analiz v${nextVersion} kaydedildi ve poz kütüphanesi fiyatı güncellendi (imzalı sözleşme fiyatları etkilenmez).`
          : `Analiz v${nextVersion} kaydedildi.`
      );
      loadAnalysis(selectedPosId);
    } catch (e: unknown) {
      setMsg(`Hata: ${e instanceof Error ? e.message : 'Kayıt başarısız'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    const rows = resources.map((r, i) => ({
      'Kaynak Türü': RESOURCE_TYPE_LABELS[r.resource_type || 'malzeme'],
      'Kaynak Adı': r.resource_name,
      'Birim': r.unit,
      'Miktar': r.quantity,
      'Fire %': r.waste_rate,
      'Birim Fiyat': r.unit_price,
      'Tutar': totals.rowTotals[i] || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Birim Fiyat Analizi');
    XLSX.writeFile(wb, `Analiz_${selectedPos?.poz_no || 'poz'}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-500">Poz Seçimi:</span>
          <select
            value={selectedPosId}
            onChange={(e) => setSelectedPosId(e.target.value)}
            className="h-8 max-w-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs"
          >
            {positions.length === 0 && <option value="">Önce Poz Kütüphanesine poz ekleyin</option>}
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.poz_no} — {p.name} ({p.unit})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-1.5 py-0.5">
            <select
              value={copySourceId}
              onChange={(e) => setCopySourceId(e.target.value)}
              className="h-7 max-w-[160px] bg-transparent text-[11px] outline-none"
            >
              <option value="">Kopyalanacak poz...</option>
              {positions
                .filter((p) => p.id !== selectedPosId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.poz_no} — {p.name}
                  </option>
                ))}
            </select>
            <Button variant="ghost" size="sm" disabled={!copySourceId} onClick={handleCopyFromPosition} className="h-6 px-2 text-[11px] gap-1">
              <Copy className="h-3 w-3" /> Kopyala
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={!selectedPos} className="h-8 text-xs gap-1.5">
            <FileDown className="h-3.5 w-3.5" /> PDF
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-8 text-xs gap-1.5">
            <Download className="h-3.5 w-3.5" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={handleAddRow} className="h-8 text-xs gap-1.5">
            <Plus className="h-3.5 w-3.5" /> Kaynak Ekle
          </Button>
          <Button size="sm" disabled={saving || !selectedPosId} onClick={() => handleSaveAnalysis(false)} className="h-8 text-xs gap-1.5">
            <Save className="h-3.5 w-3.5" /> Analiz Kaydet
          </Button>
          <Button size="sm" disabled={saving || !selectedPosId} onClick={() => handleSaveAnalysis(true)} className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold">
            Kaydet & Poz Fiyatını Güncelle
          </Button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {msg}
        </div>
      )}

      {/* Kaynak Tablosu */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2">Tür</th>
              <th className="px-3 py-2">Kaynak Adı</th>
              <th className="px-3 py-2">Birim</th>
              <th className="px-3 py-2">Miktar</th>
              <th className="px-3 py-2">Fire (%)</th>
              <th className="px-3 py-2">Birim Fiyat</th>
              <th className="px-3 py-2 text-right">Kaynak Tutarı</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {resources.map((r, i) => (
              <tr key={i}>
                <td className="p-2">
                  <select
                    value={r.resource_type || 'malzeme'}
                    onChange={(e) => {
                      const next = [...resources];
                      next[i] = { ...r, resource_type: e.target.value as PositionAnalysisResource['resource_type'] };
                      setResources(next);
                    }}
                    className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                  >
                    {Object.entries(RESOURCE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
                <td className="p-2">
                  {r.resource_type === 'alt_analiz' ? (
                    <select
                      value={r.sub_position_id || ''}
                      onChange={(e) => {
                        const sub = positions.find((p) => p.id === e.target.value);
                        const next = [...resources];
                        next[i] = {
                          ...r,
                          sub_position_id: sub?.id || null,
                          resource_code: sub?.poz_no || '',
                          resource_name: sub?.name || '',
                          unit: sub?.unit || r.unit || 'adet',
                          unit_price: Number(sub?.unit_price || 0),
                        };
                        setResources(next);
                      }}
                      className="w-full rounded border border-amber-500/40 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                    >
                      <option value="">Alt analiz pozu seçin...</option>
                      {positions
                        .filter((p) => p.id !== selectedPosId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.poz_no} — {p.name} ({fmtCurrencyTR(p.unit_price, p.currency)})
                          </option>
                        ))}
                    </select>
                  ) : (
                    <input
                      value={r.resource_name || ''}
                      onChange={(e) => {
                        const next = [...resources];
                        next[i] = { ...r, resource_name: e.target.value };
                        setResources(next);
                      }}
                      placeholder="Örn: C30 Hazır Beton"
                      className="w-full rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs"
                    />
                  )}
                </td>
                <td className="p-2">
                  <input
                    value={r.unit || ''}
                    onChange={(e) => {
                      const next = [...resources];
                      next[i] = { ...r, unit: e.target.value };
                      setResources(next);
                    }}
                    className="w-16 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    step="0.001"
                    value={r.quantity ?? 0}
                    onChange={(e) => {
                      const next = [...resources];
                      next[i] = { ...r, quantity: Number(e.target.value) };
                      setResources(next);
                    }}
                    className="w-20 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs font-mono"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    step="0.1"
                    value={r.waste_rate ?? 0}
                    onChange={(e) => {
                      const next = [...resources];
                      next[i] = { ...r, waste_rate: Number(e.target.value) };
                      setResources(next);
                    }}
                    className="w-16 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs font-mono"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    step="0.01"
                    value={r.unit_price ?? 0}
                    onChange={(e) => {
                      const next = [...resources];
                      next[i] = { ...r, unit_price: Number(e.target.value) };
                      setResources(next);
                    }}
                    className="w-24 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs font-mono"
                  />
                </td>
                <td className="p-2 text-right font-mono font-semibold">{fmtCurrencyTR(totals.rowTotals[i] || 0)}</td>
                <td className="p-2 text-right">
                  <button onClick={() => setResources(resources.filter((_, idx) => idx !== i))} className="text-rose-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Özet Hesaplama Kartı */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs space-y-3">
          <div className="font-semibold">Genel Gider ve Kâr Parametreleri</div>
          <div className="grid grid-cols-3 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-zinc-500">Genel Gider (%)</span>
              <input type="number" step="0.1" value={overheadRate} onChange={(e) => setOverheadRate(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-zinc-500">Kâr Oranı (%)</span>
              <input type="number" step="0.1" value={profitRate} onChange={(e) => setProfitRate(Number(e.target.value))} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-zinc-500">Kâr Matrahı</span>
              <select value={profitBasis} onChange={(e) => setProfitBasis(e.target.value as 'direct' | 'direct_plus_overhead')} className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1">
                <option value="direct_plus_overhead">Doğrudan + G.Gider</option>
                <option value="direct">Doğrudan Maliyet</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-zinc-500">Analiz Notu</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Örn: Şantiye teslim pompa dahil..." className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" />
          </label>
        </Card>

        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-xs space-y-2">
          <div className="flex justify-between"><span>Doğrudan Maliyet:</span><span className="font-mono font-semibold">{fmtCurrencyTR(totals.directCost)}</span></div>
          <div className="flex justify-between"><span>Genel Gider (%{overheadRate}):</span><span className="font-mono">{fmtCurrencyTR(totals.overheadAmount)}</span></div>
          <div className="flex justify-between"><span>Yüklenici Kârı (%{profitRate}):</span><span className="font-mono">{fmtCurrencyTR(totals.profitAmount)}</span></div>
          <div className="flex justify-between border-t border-zinc-300 dark:border-zinc-700 pt-2 text-sm font-bold text-amber-600 dark:text-amber-400">
            <span>Hesaplanan Birim Fiyat:</span>
            <span className="font-mono">{fmtCurrencyTR(totals.calculatedUnitPrice)}</span>
          </div>
          <p className="text-[10px] text-zinc-500 pt-1">
            Analiz fiyatının güncellenmesi daha önce imzalanmış sözleşme birim fiyatlarını geriye dönük değiştirmez.
          </p>
        </Card>
      </div>
    </div>
  );
}
