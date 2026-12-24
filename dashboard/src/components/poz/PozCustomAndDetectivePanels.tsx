'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Save, Search, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FieldError, useUnsavedChangesGuard } from '@/components/ui/interactive-form';
import {
  computePositionAnalysis,
  validateCustomPozInput,
  type AnalysisLineInput,
  type CustomPozInput,
  type CustomPriceMethod,
  type DetectiveMatch,
  type ResourceCategory,
} from '@/lib/pozCustomAndAnalysis';
import { fmtCurrencyTR } from '@/lib/sozlesmePozCalc';
import { supabase } from '@/lib/supabase';

export function CustomPozWizardPanel({ onCreated }: { onCreated?: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [form, setForm] = useState<CustomPozInput>({
    poz_no: 'OZL-BET-001',
    name: '',
    main_group: 'Kaba İnşaat',
    unit: 'm³',
    technical_spec: '',
    price_method: 'detayli_analiz',
    unit_price: 0,
    price_date: new Date().toISOString().slice(0, 10),
    source_note: '',
    is_vat_included: false,
  });

  const [analysisItems, setAnalysisItems] = useState<AnalysisLineInput[]>([
    { resource_type: 'malzeme', resource_code: 'MLZ-C30', resource_name: 'C30 Hazır Beton', unit: 'm³', quantity: 1.03, waste_rate: 2, unit_price: 2600 },
    { resource_type: 'iscilik', resource_code: 'ISC-01', resource_name: 'Beton Döküm İşçiliği', unit: 'saat', quantity: 1.5, waste_rate: 0, unit_price: 350 },
  ]);
  const [overheadRate, setOverheadRate] = useState(10);
  const [profitRate, setProfitRate] = useState(15);

  useUnsavedChangesGuard(dirty);

  const analysisSummary = useMemo(
    () => computePositionAnalysis(analysisItems, overheadRate, profitRate),
    [analysisItems, overheadRate, profitRate]
  );

  const effectiveUnitPrice =
    form.price_method === 'detayli_analiz' ? analysisSummary.calculatedUnitPrice : Number(form.unit_price || 0);

  const errors = useMemo(
    () => validateCustomPozInput({ ...form, unit_price: effectiveUnitPrice }),
    [form, effectiveUnitPrice]
  );
  const hasErrors = Object.keys(errors).length > 0;

  const handleSave = async () => {
    if (hasErrors) return;
    setSaving(true);
    setMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch('/api/poz/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          ...form,
          unit_price: effectiveUnitPrice,
          analysis_items: form.price_method === 'detayli_analiz' ? analysisItems : [],
          overhead_rate: overheadRate,
          profit_rate: profitRate,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMsg(`Hata: ${json.error || 'Kaydedilemedi.'}`);
      } else {
        setDirty(false);
        setMsg('Özel poz başarıyla oluşturuldu ve kütüphaneye eklendi.');
        onCreated?.();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        {[
          { n: 1 as const, label: '1. Poz Bilgileri' },
          { n: 2 as const, label: '2. Teknik Tarif' },
          { n: 3 as const, label: '3. Birim Fiyat Analizi' },
          { n: 4 as const, label: '4. Kaynak & Tarih' },
          { n: 5 as const, label: '5. Kontrol & Kayıt' },
        ].map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => setStep(s.n)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
              step === s.n ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {step === 1 && (
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Şirket Poz Kodu *</label>
            <input value={form.poz_no} onChange={(e) => { setForm((f) => ({ ...f, poz_no: e.target.value })); setDirty(true); }} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
            <FieldError error={errors.poz_no?.error} hint={errors.poz_no?.hint} />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Birim *</label>
            <input value={form.unit} onChange={(e) => { setForm((f) => ({ ...f, unit: e.target.value })); setDirty(true); }} placeholder="m³, m², ton, adet" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
            <FieldError error={errors.unit?.error} hint={errors.unit?.hint} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-zinc-500 mb-1">Poz Açıklaması *</label>
            <input value={form.name} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setDirty(true); }} placeholder="Örn: C30/37 hazır beton dökülmesi (pompa dahil)" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
            <FieldError error={errors.name?.error} />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="text-xs space-y-2">
          <label className="block text-[11px] text-zinc-500">Teknik Tarif *</label>
          <textarea rows={4} value={form.technical_spec} onChange={(e) => { setForm((f) => ({ ...f, technical_spec: e.target.value })); setDirty(true); }} placeholder="İmalat kapsamı, malzeme standardı, dahil/hariç işler..." className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent p-3" />
          <FieldError error={errors.technical_spec?.error} />
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select value={form.price_method} onChange={(e) => setForm((f) => ({ ...f, price_method: e.target.value as CustomPriceMethod }))} className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5">
              <option value="detayli_analiz">A) Detaylı Birim Fiyat Analizi</option>
              <option value="manuel">B) Manuel Birim Fiyat</option>
              <option value="tedarikci_teklifi">C) Tedarikçi Teklifinden</option>
              <option value="mevcut_pozdan_kopya">D) Mevcut Pozdan Kopyalama</option>
            </select>
            <div className="font-bold text-amber-500">Hesaplanan Birim Fiyat: {fmtCurrencyTR(effectiveUnitPrice)}</div>
          </div>

          {form.price_method === 'detayli_analiz' ? (
            <div className="space-y-2">
              {analysisItems.map((it, idx) => (
                <div key={idx} className="grid gap-1.5 sm:grid-cols-6 items-center">
                  <select value={it.resource_type} onChange={(e) => { const n = [...analysisItems]; n[idx] = { ...it, resource_type: e.target.value as ResourceCategory }; setAnalysisItems(n); }} className="rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1">
                    <option value="malzeme">Malzeme</option>
                    <option value="iscilik">İşçilik</option>
                    <option value="makine">Makine</option>
                    <option value="nakliye">Nakliye</option>
                    <option value="taseron">Taşeron</option>
                    <option value="diger">Diğer</option>
                  </select>
                  <input value={it.resource_name} onChange={(e) => { const n = [...analysisItems]; n[idx] = { ...it, resource_name: e.target.value }; setAnalysisItems(n); }} className="sm:col-span-2 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1" />
                  <input type="number" step="0.01" value={it.quantity} onChange={(e) => { const n = [...analysisItems]; n[idx] = { ...it, quantity: Number(e.target.value) }; setAnalysisItems(n); }} placeholder="Sarfiyat" className="rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                  <input type="number" step="0.01" value={it.unit_price} onChange={(e) => { const n = [...analysisItems]; n[idx] = { ...it, unit_price: Number(e.target.value) }; setAnalysisItems(n); }} placeholder="Rayiç" className="rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                  <button type="button" onClick={() => setAnalysisItems(analysisItems.filter((_, i) => i !== idx))} className="text-rose-500 justify-self-end cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button size="sm" variant="outline" onClick={() => setAnalysisItems([...analysisItems, { resource_type: 'malzeme', resource_code: '', resource_name: '', unit: 'adet', quantity: 1, waste_rate: 0, unit_price: 0 }])} className="gap-1 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Analiz Satırı Ekle
                </Button>
                <span>Genel Gider %: <input type="number" value={overheadRate} onChange={(e) => setOverheadRate(Number(e.target.value))} className="w-14 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 py-0.5 font-mono" /></span>
                <span>Kâr %: <input type="number" value={profitRate} onChange={(e) => setProfitRate(Number(e.target.value))} className="w-14 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-1.5 py-0.5 font-mono" /></span>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Birim Fiyat (TRY) *</label>
              <input type="number" step="0.01" value={form.unit_price} onChange={(e) => setForm((f) => ({ ...f, unit_price: Number(e.target.value) }))} className="w-48 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
              <FieldError error={errors.unit_price?.error} />
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Fiyat Tarihi *</label>
            <input type="date" value={form.price_date} onChange={(e) => setForm((f) => ({ ...f, price_date: e.target.value }))} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Kaynak / Teklif Referansı</label>
            <input value={form.source_note} onChange={(e) => setForm((f) => ({ ...f, source_note: e.target.value }))} placeholder="Örn: Akçansa 2026-Q4 Teklifi" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-3 text-xs">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-1">
            <div><strong>Poz:</strong> {form.poz_no} — {form.name || '(boş)'} ({form.unit})</div>
            <div><strong>Birim Fiyat:</strong> {fmtCurrencyTR(effectiveUnitPrice)} ({form.price_method})</div>
          </div>
          <Button size="sm" disabled={saving || hasErrors} onClick={handleSave} className="gap-1.5">
            <Save className="h-3.5 w-3.5" /> {saving ? 'Kaydediliyor...' : 'Özel Pozu Kaydet'}
          </Button>
          {msg && <p className="text-amber-500 font-medium">{msg}</p>}
        </div>
      )}
    </Card>
  );
}

export function PozDetectiveSearchPanel() {
  const [query, setQuery] = useState('');
  const [unit, setUnit] = useState('');
  const [matches, setMatches] = useState<DetectiveMatch[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = async () => {
    if (query.trim().length < 2) return;
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch('/api/poz/detective', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ query, unit: unit || undefined }),
      });
      const json = (await res.json()) as { matches?: DetectiveMatch[] };
      setMatches(json.matches ?? []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 text-xs">
      <div className="font-bold">Poz Dedektifi (Açıklamadan Akıllı Arama — Otomatik Kesin Eşleşme Kabul Edilmez)</div>
      <div className="flex flex-wrap gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Örn: "C30 hazır beton dökülmesi nakliye dahil"' className="flex-1 min-w-[220px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
        <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Birim (opsiyonel)" className="w-32 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
        <Button size="sm" disabled={loading} onClick={runSearch} className="gap-1"><Search className="h-3.5 w-3.5" /> Ara</Button>
      </div>
      {matches.length > 0 && (
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {matches.map((m) => (
            <div key={m.candidate.id} className="py-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div><span className="font-mono font-bold">{m.candidate.poz_no}</span> — {m.candidate.name} ({m.candidate.unit})</div>
                <Badge variant="secondary">Benzerlik: %{m.score}</Badge>
              </div>
              {m.mismatches.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px] text-amber-500">
                  {m.mismatches.map((mm, i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5">
                      <AlertTriangle className="h-3 w-3" /> {mm}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
