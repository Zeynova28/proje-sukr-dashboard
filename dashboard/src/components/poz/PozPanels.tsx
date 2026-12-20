'use client';

import { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Plus,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import {
  SOURCE_STATUS_LABELS,
  type AdapterType,
  type ImportJobRecord,
  type NormalizedImportRow,
  type PositionSource,
  type SmartPosition,
  type SourceConnectionStatus,
} from '@/lib/smartPozTypes';
import {
  classifyImportDiff,
  computeContentHash,
  normalizeUnit,
  OFFICIAL_SOURCE_ADAPTERS,
  parsePriceTR,
  parseTextPositions,
  parseXmlPositions,
} from '@/lib/smartPozEngine';
import { fmtCurrencyTR, fmtDateTR, generateCustomPozNo } from '@/lib/sozlesmePozCalc';
import { POSITION_GROUPS, POSITION_UNITS } from '@/lib/sozlesmePozTypes';

function statusBadgeVariant(status: SourceConnectionStatus): 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' {
  if (status === 'bagli' || status === 'son_kontrol_basarili') return 'success';
  if (status === 'yeni_yayin_bulundu' || status === 'ice_aktarma_bekliyor') return 'warning';
  if (status === 'lisans_gerekiyor' || status === 'baglanti_hatasi' || status === 'veri_formati_degismis') return 'destructive';
  return 'outline';
}

/* =========================================================================
   1. OTOMATİK POZ ÇEKME MOTORU PANELİ
   ========================================================================= */
export function PozAutoPullPanel({
  sources,
  jobs,
  onRefresh,
  onNotify,
  onOpenImport,
}: {
  sources: PositionSource[];
  jobs: ImportJobRecord[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
  onOpenImport: (sourceId?: string) => void;
}) {
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [discoveredBySource, setDiscoveredBySource] = useState<Record<string, string[]>>({});

  const checkSource = async (src: PositionSource) => {
    setCheckingId(src.id);
    try {
      const res = await fetch('/api/poz/sources/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: src.feed_url || src.official_url,
          requiresLicense: src.requires_license,
          previousHash: src.last_content_hash,
        }),
      });
      const data = await res.json();
      const nextStatus: SourceConnectionStatus = data.connection_status || 'baglanti_hatasi';

      await supabase
        .from('position_sources')
        .update({
          connection_status: nextStatus,
          last_checked_at: new Date().toISOString(),
          last_success_at: data.ok ? new Date().toISOString() : src.last_success_at,
          last_content_hash: data.content_hash || src.last_content_hash,
          last_error: data.ok ? '' : data.message || '',
          updated_at: new Date().toISOString(),
        })
        .eq('id', src.id);

      await supabase.from('source_import_jobs').insert({
        source_id: src.id,
        job_type: 'auto_check',
        status: data.ok ? 'tamamlandi' : 'hatali',
        summary_note: data.message || '',
        completed_at: new Date().toISOString(),
      });

      if (Array.isArray(data.discovered_files)) {
        setDiscoveredBySource((prev) => ({ ...prev, [src.id]: data.discovered_files }));
      }
      onNotify(`${src.short_name || src.name}: ${data.message}`);
      onRefresh();
    } catch (e) {
      onNotify(`Kontrol hatası: ${(e as Error).message}`);
    } finally {
      setCheckingId(null);
    }
  };

  const checkAll = async () => {
    for (const s of sources.filter((x) => x.is_active)) {
      await checkSource(s);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div>
          <div className="text-xs font-bold">Adaptör Tabanlı Otomatik Yayın Kontrolü</div>
          <div className="text-[11px] text-zinc-500">
            Yetkisiz oturum/lisans aşımı yapılmaz; hash değiştiğinde yeni yayın bildirilir ve önizleme onayı beklenir.
          </div>
        </div>
        <Button size="sm" onClick={checkAll} disabled={checkingId !== null} className="h-8 text-xs gap-1.5 bg-amber-500 text-zinc-950 font-semibold">
          <RefreshCw className={`h-3.5 w-3.5 ${checkingId ? 'animate-spin' : ''}`} /> Tüm Kaynakları Kontrol Et
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {sources.map((src) => {
          const adapter = OFFICIAL_SOURCE_ADAPTERS[src.code];
          const files = discoveredBySource[src.id] || [];
          return (
            <Card key={src.id} className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-amber-500" />
                    {src.name}
                  </div>
                  <a href={src.official_url} target="_blank" rel="noreferrer" className="text-[10px] text-sky-500 hover:underline inline-flex items-center gap-1 mt-0.5">
                    {src.official_url} <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
                <Badge variant={statusBadgeVariant(src.connection_status)}>
                  {SOURCE_STATUS_LABELS[src.connection_status]}
                </Badge>
              </div>
              <div className="text-[11px] text-zinc-500">
                Adaptör: <span className="font-mono text-zinc-300">{src.adapter_type}</span> • {adapter?.method || src.license_note}
              </div>
              {src.requires_license && (
                <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Lisans/abonelik gerekir. Yalnızca yetkili dosya aktarımı kullanın.</span>
                </div>
              )}
              {src.last_error && (
                <div className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-400">
                  {src.last_error}
                </div>
              )}
              {files.length > 0 && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-2 space-y-1">
                  <div className="text-[10px] font-semibold text-amber-400">Bulunan Yayın Dosyaları ({files.length}):</div>
                  {files.slice(0, 4).map((f) => (
                    <a key={f} href={f} target="_blank" rel="noreferrer" className="block truncate text-[10px] text-sky-400 hover:underline">
                      {f}
                    </a>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] text-zinc-500">
                  Son kontrol: {src.last_checked_at ? new Date(src.last_checked_at).toLocaleString('tr-TR') : 'Henüz yapılmadı'}
                </span>
                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => onOpenImport(src.id)} className="h-7 text-[11px] gap-1">
                    <Upload className="h-3 w-3" /> Dosya Aktar
                  </Button>
                  <Button size="sm" disabled={checkingId === src.id} onClick={() => checkSource(src)} className="h-7 text-[11px] gap-1">
                    <RefreshCw className={`h-3 w-3 ${checkingId === src.id ? 'animate-spin' : ''}`} /> Kontrol Et
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Son Kontrol / Aktarım İşleri */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 text-xs font-bold">Son İşlem ve Kontrol Geçmişi</div>
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
            <tr>
              <th className="px-3 py-2">Tarih</th>
              <th className="px-3 py-2">Tür</th>
              <th className="px-3 py-2">Dosya / Not</th>
              <th className="px-3 py-2 text-right">Yeni / Değişen / Hata</th>
              <th className="px-3 py-2">Durum</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {jobs.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-zinc-500">Henüz kontrol veya aktarım kaydı yok.</td></tr>
            ) : (
              jobs.slice(0, 12).map((j) => (
                <tr key={j.id}>
                  <td className="px-3 py-2 text-[11px]">{new Date(j.started_at).toLocaleString('tr-TR')}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{j.job_type}</td>
                  <td className="px-3 py-2 max-w-md truncate">{j.file_name || j.summary_note || '-'}</td>
                  <td className="px-3 py-2 text-right font-mono">{j.new_count} / {j.price_changed_count + j.desc_changed_count + j.unit_changed_count} / {j.error_count}</td>
                  <td className="px-3 py-2"><Badge variant="outline">{j.status}</Badge></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================================
   2. KAYNAK KURUM YÖNETİMİ PANELİ
   ========================================================================= */
export function PozSourceManagerPanel({
  sources,
  onRefresh,
  onNotify,
}: {
  sources: PositionSource[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    code: '',
    name: '',
    short_name: '',
    source_type: 'resmi' as PositionSource['source_type'],
    official_url: '',
    feed_url: '',
    adapter_type: 'file_upload' as AdapterType,
    requires_license: false,
    license_note: '',
  });

  const handleAddSource = async () => {
    if (!form.code.trim() || !form.name.trim()) {
      onNotify('Kaynak kodu ve adı zorunludur.');
      return;
    }
    const { error } = await supabase.from('position_sources').insert({
      ...form,
      code: form.code.trim().toUpperCase().replace(/\s+/g, '_'),
      connection_status: form.requires_license ? 'lisans_gerekiyor' : 'bagli_degil',
    });
    if (error) {
      onNotify(`Hata: ${error.message}`);
      return;
    }
    setForm({ code: '', name: '', short_name: '', source_type: 'resmi', official_url: '', feed_url: '', adapter_type: 'file_upload', requires_license: false, license_note: '' });
    onNotify('Yeni poz kaynağı eklendi.');
    onRefresh();
  };

  const toggleActive = async (src: PositionSource) => {
    await supabase.from('position_sources').update({ is_active: !src.is_active }).eq('id', src.id);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 space-y-3 text-xs">
        <div className="font-bold">Yeni Kurum / Veri Kaynağı Ekle</div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Kaynak Kodu (Örn: IBB_BIRIM)" className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" />
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Kurum / Kaynak Adı" className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 md:col-span-2" />
          <select value={form.adapter_type} onChange={(e) => setForm({ ...form, adapter_type: e.target.value as AdapterType })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
            <option value="web_check">Yayın Kontrolü (web_check)</option>
            <option value="api">Yetkili API</option>
            <option value="excel">Excel</option>
            <option value="csv">CSV</option>
            <option value="xml">XML</option>
            <option value="pdf">PDF</option>
            <option value="file_upload">Dosya Yükleme</option>
          </select>
          <input value={form.official_url} onChange={(e) => setForm({ ...form, official_url: e.target.value })} placeholder="Resmî URL (https://...)" className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 md:col-span-2" />
          <input value={form.license_note} onChange={(e) => setForm({ ...form, license_note: e.target.value })} placeholder="Lisans / Kullanım notu" className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={form.requires_license} onChange={(e) => setForm({ ...form, requires_license: e.target.checked })} />
              <span>Lisans Gerekli</span>
            </label>
            <Button size="sm" onClick={handleAddSource} className="h-8 text-xs gap-1 bg-amber-500 text-zinc-950 font-semibold">
              <Plus className="h-3.5 w-3.5" /> Ekle
            </Button>
          </div>
        </div>
      </Card>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
            <tr>
              <th className="px-3 py-2.5">Kod</th>
              <th className="px-3 py-2.5">Kurum / Kaynak Adı</th>
              <th className="px-3 py-2.5">Adaptör</th>
              <th className="px-3 py-2.5">Lisans</th>
              <th className="px-3 py-2.5">Durum</th>
              <th className="px-3 py-2.5 text-right">Aktif</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sources.map((s) => (
              <tr key={s.id}>
                <td className="px-3 py-2.5 font-mono font-semibold text-amber-500">{s.code}</td>
                <td className="px-3 py-2.5">
                  <div className="font-medium">{s.name}</div>
                  {s.official_url && (
                    <a href={s.official_url} target="_blank" rel="noreferrer" className="text-[10px] text-sky-500 hover:underline">{s.official_url}</a>
                  )}
                </td>
                <td className="px-3 py-2.5 font-mono">{s.adapter_type}</td>
                <td className="px-3 py-2.5">{s.requires_license ? <Badge variant="destructive">Gerekli</Badge> : <Badge variant="outline">Açık</Badge>}</td>
                <td className="px-3 py-2.5"><Badge variant={statusBadgeVariant(s.connection_status)}>{SOURCE_STATUS_LABELS[s.connection_status]}</Badge></td>
                <td className="px-3 py-2.5 text-right">
                  <Button variant="outline" size="sm" onClick={() => toggleActive(s)} className="h-7 text-[11px]">
                    {s.is_active ? 'Aktif' : 'Pasif'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================================
   3. 5 AŞAMALI MANUEL POZ EKLEME SİHİRBAZI
   ========================================================================= */
export function PozManualWizardPanel({
  existingCount,
  sources,
  userName,
  onCreated,
  onNotify,
}: {
  existingCount: number;
  sources: PositionSource[];
  userName: string;
  onCreated: () => void;
  onNotify: (msg: string) => void;
}) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    poz_no: generateCustomPozNo('İnşaat', existingCount),
    name: '',
    main_group: 'İnşaat',
    sub_group: '',
    unit: 'm³',
    classification: 'ozel' as 'resmi' | 'ozel' | 'sirket_ortak',
    price_method: 'manuel' as 'analiz' | 'manuel' | 'teklif' | 'kopya',
    unit_price: 0,
    source_year: new Date().getFullYear(),
    source_id: '',
    source_institution: 'Şirket Özel Pozu',
    price_date: new Date().toISOString().slice(0, 10),
    is_vat_included: false,
    kdv_rate: 20,
    technical_spec: '',
    materials_info: '',
    labor_info: '',
    machinery_info: '',
    transport_info: '',
    source_document: '',
    is_shared_company: false,
  });
  const [analysisRows, setAnalysisRows] = useState<Array<{ type: string; name: string; unit: string; qty: number; price: number }>>([
    { type: 'malzeme', name: '', unit: 'm³', qty: 1, price: 0 },
  ]);

  const analysisTotal = analysisRows.reduce((s, r) => s + Number(r.qty || 0) * Number(r.price || 0), 0);

  const handleSave = async () => {
    if (!form.poz_no.trim() || !form.name.trim()) {
      onNotify('Poz kodu ve poz açıklaması zorunludur.');
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      const finalPrice = form.price_method === 'analiz' && analysisTotal > 0 ? analysisTotal : Number(form.unit_price || 0);
      const { data: created, error } = await supabase
        .from('position_library')
        .insert({
          poz_no: form.poz_no.trim().toUpperCase(),
          name: form.name.trim(),
          main_group: form.main_group,
          sub_group: form.sub_group,
          unit: form.unit,
          poz_type: form.classification === 'resmi' ? 'standart' : 'ozel',
          classification: form.classification,
          status: 'aktif',
          price_method: form.price_method,
          unit_price: finalPrice,
          unit_cost: finalPrice,
          source_year: form.source_year,
          source_id: form.source_id || null,
          source_institution: form.source_institution,
          source_document: form.source_document,
          price_date: form.price_date || null,
          is_vat_included: form.is_vat_included,
          kdv_rate: form.kdv_rate,
          is_shared_company: form.is_shared_company,
          technical_spec: form.technical_spec,
          materials_info: form.materials_info,
          labor_info: form.labor_info,
          machinery_info: form.machinery_info,
          transport_info: form.transport_info,
          created_by: userName,
        })
        .select()
        .single();
      if (error) throw error;

      if (form.classification !== 'resmi') {
        await supabase.from('custom_positions').insert({
          position_library_id: created.id,
          company_poz_code: form.poz_no.trim().toUpperCase(),
          name: form.name.trim(),
          work_group: form.main_group,
          sub_group: form.sub_group,
          unit: form.unit,
          technical_spec: form.technical_spec,
          price_method: form.price_method,
          unit_price: finalPrice,
          price_date: form.price_date || null,
          source_info: form.source_institution,
          is_vat_included: form.is_vat_included,
          kdv_rate: form.kdv_rate,
          is_published_to_company: form.is_shared_company,
          created_by: userName,
        });
      }

      await supabase.from('position_price_versions').insert({
        position_id: created.id,
        price_year: form.source_year,
        effective_date: form.price_date || new Date().toISOString().slice(0, 10),
        unit_price: finalPrice,
        currency: 'TRY',
        source_note: form.source_institution,
        change_type: 'ilk_kayit',
        created_by: userName,
      });

      await supabase.from('position_change_logs').insert({
        position_id: created.id,
        source_id: form.source_id || null,
        poz_no: form.poz_no.trim().toUpperCase(),
        action: 'poz_created',
        change_summary: `5 aşamalı sihirbaz ile oluşturuldu (${fmtCurrencyTR(finalPrice)})`,
        changed_by: userName,
      });

      onNotify(`"${form.poz_no}" poz kütüphanesine eklendi.`);
      setStep(1);
      setForm({ ...form, poz_no: generateCustomPozNo(form.main_group, existingCount + 1), name: '', technical_spec: '' });
      onCreated();
    } catch (e) {
      onNotify(`Kayıt hatası: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const steps = ['1. Poz Bilgileri', '2. Teknik Tarif', '3. Birim Fiyat Analizi', '4. Kaynak ve Belgeler', '5. Kontrol ve Kayıt'];

  return (
    <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 space-y-4 text-xs">
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        {steps.map((label, idx) => (
          <button
            key={label}
            onClick={() => setStep(idx + 1)}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              step === idx + 1 ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {step === 1 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1"><span>Poz Kodu *</span><input value={form.poz_no} onChange={(e) => setForm({ ...form, poz_no: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 font-mono" /></label>
          <label className="flex flex-col gap-1 md:col-span-2"><span>Poz Açıklaması *</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Örn: C30/37 hazır beton dökülmesi (pompalı)" className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
          <label className="flex flex-col gap-1"><span>İş Grubu</span><select value={form.main_group} onChange={(e) => setForm({ ...form, main_group: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">{POSITION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span>Birim</span><select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">{POSITION_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span>Sınıflandırma</span><select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value as 'resmi' | 'ozel' | 'sirket_ortak' })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2"><option value="ozel">Özel Poz</option><option value="sirket_ortak">Şirket Ortak Kütüphane</option><option value="resmi">Resmî Kurum Pozu</option></select></label>
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 md:col-span-2"><span>Teknik Tarif</span><textarea rows={3} value={form.technical_spec} onChange={(e) => setForm({ ...form, technical_spec: e.target.value })} className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent p-2" /></label>
          <label className="flex flex-col gap-1"><span>Malzeme Bileşenleri</span><input value={form.materials_info} onChange={(e) => setForm({ ...form, materials_info: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
          <label className="flex flex-col gap-1"><span>İşçilik Bileşenleri</span><input value={form.labor_info} onChange={(e) => setForm({ ...form, labor_info: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
          <label className="flex flex-col gap-1"><span>Makine Bileşenleri</span><input value={form.machinery_info} onChange={(e) => setForm({ ...form, machinery_info: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
          <label className="flex flex-col gap-1"><span>Nakliye Bileşenleri</span><input value={form.transport_info} onChange={(e) => setForm({ ...form, transport_info: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span>Fiyat Yöntemi</span>
              <select value={form.price_method} onChange={(e) => setForm({ ...form, price_method: e.target.value as typeof form.price_method })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
                <option value="manuel">Manuel Birim Fiyat</option>
                <option value="analiz">Detaylı Analiz</option>
                <option value="teklif">Tedarikçi Teklifinden</option>
                <option value="kopya">Mevcut Pozdan Kopya</option>
              </select>
            </label>
            <label className="flex flex-col gap-1"><span>Birim Fiyat (TRY)</span><input type="number" step="0.01" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: Number(e.target.value) })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 font-mono" /></label>
            <label className="flex items-center gap-2 pt-5"><input type="checkbox" checked={form.is_vat_included} onChange={(e) => setForm({ ...form, is_vat_included: e.target.checked })} /> <span>KDV Dahil (%{form.kdv_rate})</span></label>
          </div>
          {form.price_method === 'analiz' && (
            <div className="space-y-2 rounded-lg border border-zinc-800 p-3">
              {analysisRows.map((r, i) => (
                <div key={i} className="grid grid-cols-5 gap-2">
                  <select value={r.type} onChange={(e) => { const n = [...analysisRows]; n[i].type = e.target.value; setAnalysisRows(n); }} className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"><option value="malzeme">Malzeme</option><option value="iscilik">İşçilik</option><option value="makine">Makine</option><option value="nakliye">Nakliye</option><option value="taseron">Taşeron</option></select>
                  <input value={r.name} onChange={(e) => { const n = [...analysisRows]; n[i].name = e.target.value; setAnalysisRows(n); }} placeholder="Bileşen" className="rounded border border-zinc-700 bg-transparent px-2 py-1" />
                  <input value={r.unit} onChange={(e) => { const n = [...analysisRows]; n[i].unit = e.target.value; setAnalysisRows(n); }} className="rounded border border-zinc-700 bg-transparent px-2 py-1" />
                  <input type="number" step="0.01" value={r.qty} onChange={(e) => { const n = [...analysisRows]; n[i].qty = Number(e.target.value); setAnalysisRows(n); }} className="rounded border border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                  <input type="number" step="0.01" value={r.price} onChange={(e) => { const n = [...analysisRows]; n[i].price = Number(e.target.value); setAnalysisRows(n); }} className="rounded border border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                </div>
              ))}
              <div className="flex justify-between pt-2">
                <Button variant="outline" size="sm" onClick={() => setAnalysisRows([...analysisRows, { type: 'malzeme', name: '', unit: 'adet', qty: 1, price: 0 }])} className="h-7 text-[11px]">+ Satır Ekle</Button>
                <span className="font-mono font-bold text-amber-400">Analiz Toplamı: {fmtCurrencyTR(analysisTotal)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1"><span>Kaynak Kurum</span><select value={form.source_id} onChange={(e) => { const s = sources.find((x) => x.id === e.target.value); setForm({ ...form, source_id: e.target.value, source_institution: s?.name || form.source_institution }); }} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2"><option value="">Şirket İçi / Bağımsız</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span>Fiyat Tarihi</span><input type="date" value={form.price_date} onChange={(e) => setForm({ ...form, price_date: e.target.value })} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
          <label className="flex flex-col gap-1 md:col-span-2"><span>Kaynak Doküman / Referans</span><input value={form.source_document} onChange={(e) => setForm({ ...form, source_document: e.target.value })} placeholder="Örn: Teklif No 2026-041 / Şartname md. 4.2" className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2" /></label>
          <label className="flex items-center gap-2 md:col-span-2"><input type="checkbox" checked={form.is_shared_company} onChange={(e) => setForm({ ...form, is_shared_company: e.target.checked })} /> <span>Ortak şirket kütüphanesinde yayınla</span></label>
        </div>
      )}

      {step === 5 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-2">
          <div className="font-bold text-amber-400">Kontrol Özeti</div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>Poz Kodu: <strong className="font-mono">{form.poz_no}</strong></div>
            <div>Grup / Birim: <strong>{form.main_group} / {form.unit}</strong></div>
            <div className="col-span-2">Açıklama: <strong>{form.name || '(Girilmedi)'}</strong></div>
            <div>Fiyat: <strong className="font-mono text-emerald-400">{fmtCurrencyTR(form.price_method === 'analiz' && analysisTotal > 0 ? analysisTotal : form.unit_price)}</strong></div>
            <div>Tarih: <strong>{fmtDateTR(form.price_date)}</strong></div>
          </div>
        </div>
      )}

      <div className="flex justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
        <Button variant="outline" size="sm" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>← Geri</Button>
        {step < 5 ? (
          <Button size="sm" onClick={() => setStep((s) => Math.min(5, s + 1))} className="bg-amber-500 text-zinc-950 font-semibold">İleri →</Button>
        ) : (
          <Button size="sm" disabled={saving} onClick={handleSave} className="bg-emerald-600 text-white font-semibold gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> {saving ? 'Kaydediliyor...' : 'Pozu Kaydet'}
          </Button>
        )}
      </div>
    </Card>
  );
}

/* =========================================================================
   4. EXCEL / CSV / XML / PDF İÇE AKTARMA VE STAGING PANELİ
   ========================================================================= */
export function PozImportPanel({
  sources,
  positions,
  defaultSourceId,
  userName,
  onImported,
  onNotify,
}: {
  sources: PositionSource[];
  positions: SmartPosition[];
  defaultSourceId?: string;
  userName: string;
  onImported: () => void;
  onNotify: (msg: string) => void;
}) {
  const [sourceId, setSourceId] = useState(defaultSourceId || '');
  const [pubYear, setPubYear] = useState(new Date().getFullYear());
  const [pubPeriod, setPubPeriod] = useState('yillik');
  const [rawText, setRawText] = useState('');
  const [previewRows, setPreviewRows] = useState<NormalizedImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [fileFormat, setFileFormat] = useState('xlsx');
  const [fileHash, setFileHash] = useState('');
  const [sending, setSending] = useState(false);

  const downloadTemplate = () => {
    const sample = [
      { 'Poz No': '15.150.1005', 'Poz Açıklaması': 'C30/37 hazır beton dökülmesi (pompalı)', Birim: 'm³', 'Birim Fiyat': 3850.5, 'İş Grubu': 'Betonarme', 'Teknik Tarif': 'TS EN 206 standardında hazır beton' },
      { 'Poz No': '15.160.1001', 'Poz Açıklaması': 'B420C nervürlü betonarme çeliği işçiliği', Birim: 'ton', 'Birim Fiyat': 28500, 'İş Grubu': 'Demir', 'Teknik Tarif': 'TS 708' },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Poz Şablonu');
    XLSX.writeFile(wb, 'RaumOps_Poz_Aktarim_Sablonu.xlsx');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'xlsx';
    setFileFormat(ext);

    if (ext === 'xml') {
      const txt = await file.text();
      setFileHash(computeContentHash(txt));
      const parsed = parseXmlPositions(txt);
      setPreviewRows(parsed);
      onNotify(`XML okundu: ${parsed.length} poz önizlemeye alındı.`);
      return;
    }

    if (ext === 'pdf' || ext === 'txt') {
      const txt = await file.text();
      setFileHash(computeContentHash(txt));
      const parsed = parseTextPositions(txt);
      setPreviewRows(parsed);
      onNotify(
        parsed.length > 0
          ? `PDF/metin tarandı: ${parsed.length} poz çıkarıldı (düşük güven skorlu satırlar işaretlendi).`
          : 'Otomatik tablo bulunamadı. PDF metnini aşağıdaki alana yapıştırıp OCR/Metin Ayrıştır butonunu kullanabilirsiniz.'
      );
      return;
    }

    // Excel / CSV
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    setFileHash(computeContentHash(JSON.stringify(json.slice(0, 200))));

    const normalized: NormalizedImportRow[] = json.map((r) => {
      const find = (keys: string[]) => {
        for (const k of Object.keys(r)) {
          const lk = k.toLocaleLowerCase('tr-TR');
          if (keys.some((pat) => lk.includes(pat))) return r[k];
        }
        return '';
      };
      return {
        poz_no: String(find(['poz no', 'poz kodu', 'kod', 'code']) || ''),
        name: String(find(['açıklama', 'aciklama', 'tanım', 'tanim', 'ad', 'name']) || ''),
        unit: normalizeUnit(find(['birim', 'unit'])),
        unit_price: parsePriceTR(find(['fiyat', 'price', 'tutar'])),
        work_group: String(find(['grup', 'group']) || 'İnşaat'),
        technical_spec: String(find(['tarif', 'spec']) || ''),
        confidence_score: 100,
        raw: r,
      };
    });
    setPreviewRows(normalized.filter((x) => x.poz_no || x.name));
    onNotify(`${file.name} okundu: ${normalized.length} satır önizlemede.`);
  };

  const handleParseText = () => {
    const parsed = parseTextPositions(rawText);
    setFileHash(computeContentHash(rawText));
    setFileName('metin-aktarim.txt');
    setFileFormat('pdf');
    setPreviewRows(parsed);
    onNotify(`${parsed.length} poz satırı metinden çıkarıldı.`);
  };

  const handleSendToUpdateCenter = async () => {
    if (previewRows.length === 0) return;
    setSending(true);
    try {
      // Aynı hash daha önce işlendiyse mükerrer yüklemeyi durdur
      if (fileHash) {
        const { data: dupDoc } = await supabase
          .from('source_documents')
          .select('id, file_name, created_at')
          .eq('content_hash', fileHash)
          .limit(1)
          .maybeSingle();
        if (dupDoc) {
          onNotify(`Aynı içerik hash'ine (${fileHash}) sahip dosya daha önce yüklendi: "${dupDoc.file_name}". Tekrar işlenmedi.`);
          setSending(false);
          return;
        }
      }

      const diff = classifyImportDiff(previewRows, positions, sourceId || null);
      const { data: job, error: jobErr } = await supabase
        .from('source_import_jobs')
        .insert({
          source_id: sourceId || null,
          job_type: fileFormat === 'xml' ? 'xml_import' : fileFormat === 'pdf' ? 'pdf_import' : fileFormat === 'csv' ? 'csv_import' : 'excel_import',
          file_name: fileName || 'manuel-aktarim',
          file_format: fileFormat,
          content_hash: fileHash,
          status: 'onizleme_hazir',
          total_rows: diff.rows.length,
          new_count: diff.counts.yeni,
          price_changed_count: diff.counts.fiyat_degisti,
          desc_changed_count: diff.counts.aciklama_degisti,
          unit_changed_count: diff.counts.birim_degisti,
          removed_count: diff.counts.silindi,
          error_count: diff.errors.length,
          created_by: userName,
          summary_note: `${diff.counts.yeni} yeni, ${diff.counts.fiyat_degisti} fiyat değişimi, ${diff.counts.mukerrer} mükerrer, ${diff.errors.length} hata`,
        })
        .select()
        .single();
      if (jobErr) throw jobErr;

      if (fileHash) {
        await supabase.from('source_documents').insert({
          source_id: sourceId || null,
          import_job_id: job.id,
          file_name: fileName || 'manuel-aktarim',
          file_format: fileFormat,
          content_hash: fileHash,
          uploaded_by: userName,
        });
      }

      if (diff.rows.length > 0) {
        await supabase.from('position_import_staging').insert(
          diff.rows.map((r) => ({
            import_job_id: job.id,
            source_id: sourceId || null,
            publication_year: pubYear,
            publication_period: pubPeriod,
            ...r,
            review_status: 'bekliyor',
          }))
        );
      }

      if (diff.errors.length > 0) {
        await supabase.from('position_import_errors').insert(
          diff.errors.map((err) => ({
            import_job_id: job.id,
            source_id: sourceId || null,
            ...err,
          }))
        );
      }

      onNotify(`Önizleme hazırlandı ve Poz Güncelleme Merkezi'ne gönderildi (${diff.rows.length} satır, ${diff.errors.length} hata).`);
      setPreviewRows([]);
      onImported();
    } catch (e) {
      onNotify(`Aktarım hatası: ${(e as Error).message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold">Excel / CSV / XML / PDF Poz İçe Aktarma</div>
            <div className="text-[11px] text-zinc-500">Yüklenen dosyalar doğrudan yayımlanmaz; hash ve fark analizi yapılarak Güncelleme Merkezi onayına gönderilir.</div>
          </div>
          <Button variant="outline" size="sm" onClick={downloadTemplate} className="h-8 text-xs gap-1.5">
            <Download className="h-3.5 w-3.5" /> Excel Şablonu İndir
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
            <option value="">Kaynak Kurum Seçin (Opsiyonel)</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input type="number" value={pubYear} onChange={(e) => setPubYear(Number(e.target.value))} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 font-mono" />
          <select value={pubPeriod} onChange={(e) => setPubPeriod(e.target.value)} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
            <option value="yillik">Yıllık</option>
            <option value="aylik">Aylık</option>
            <option value="revizyon">Revizyon</option>
          </select>
          <label className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-600">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Dosya Seç (.xlsx/.csv/.xml/.pdf)
            <input type="file" accept=".xlsx,.xls,.csv,.xml,.pdf,.txt" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        <div className="space-y-1.5">
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Tarama PDF / OCR veya düz metin satırlarını buraya yapıştırabilirsiniz (Örn: 15.150.1005 C30 hazır beton dökülmesi m³ 3850,50)"
            className="w-full rounded border border-zinc-300 dark:border-zinc-700 bg-transparent p-2 font-mono text-[11px]"
          />
          <Button variant="outline" size="sm" onClick={handleParseText} disabled={!rawText.trim()} className="h-7 text-[11px]">
            Metin / PDF Satırlarını Ayrıştır
          </Button>
        </div>
      </Card>

      {previewRows.length > 0 && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 p-3">
            <span className="font-bold">Önizleme ({previewRows.length} satır) {fileHash && <span className="font-mono text-[10px] text-zinc-500 ml-2">Hash: {fileHash}</span>}</span>
            <Button size="sm" disabled={sending} onClick={handleSendToUpdateCenter} className="h-8 text-xs bg-emerald-600 text-white font-semibold">
              {sending ? 'İşleniyor...' : 'Güncelleme Merkezine Gönder'}
            </Button>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500 sticky top-0">
                <tr>
                  <th className="px-3 py-2">Poz No</th>
                  <th className="px-3 py-2">Açıklama</th>
                  <th className="px-3 py-2">Birim</th>
                  <th className="px-3 py-2 text-right">Birim Fiyat</th>
                  <th className="px-3 py-2 text-right">Güven</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {previewRows.slice(0, 100).map((r, i) => (
                  <tr key={i} className={(r.confidence_score ?? 100) < 80 ? 'bg-amber-500/5' : ''}>
                    <td className="px-3 py-1.5 font-mono text-amber-500">{r.poz_no}</td>
                    <td className="px-3 py-1.5">{r.name}</td>
                    <td className="px-3 py-1.5">{r.unit}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmtCurrencyTR(r.unit_price)}</td>
                    <td className="px-3 py-1.5 text-right font-mono">
                      {(r.confidence_score ?? 100) < 80 && <AlertTriangle className="inline h-3 w-3 text-amber-500 mr-1" />}
                      %{r.confidence_score ?? 100}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
