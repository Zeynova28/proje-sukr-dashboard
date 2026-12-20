'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import { fmtCurrencyTR } from '@/lib/sozlesmePozCalc';
import type { PositionSource } from '@/lib/smartPozTypes';

type TargetField =
  | 'poz_no'
  | 'name'
  | 'unit'
  | 'unit_price'
  | 'currency'
  | 'work_group'
  | 'sub_group'
  | 'technical_spec';

type MappingChoice = TargetField | 'ignore';

const REQUIRED_FIELDS: TargetField[] = ['poz_no', 'name', 'unit', 'unit_price'];

const FIELD_OPTIONS: Array<{ value: MappingChoice; label: string; required?: boolean }> = [
  { value: 'ignore', label: 'Yoksay (İçe aktarma)' },
  { value: 'poz_no', label: 'Poz Kodu *', required: true },
  { value: 'name', label: 'Poz Açıklaması *', required: true },
  { value: 'unit', label: 'Birim *', required: true },
  { value: 'unit_price', label: 'Birim Fiyat *', required: true },
  { value: 'currency', label: 'Para Birimi' },
  { value: 'work_group', label: 'İş Grubu' },
  { value: 'sub_group', label: 'Alt İş Grubu' },
  { value: 'technical_spec', label: 'Teknik Tarif' },
];

const FIELD_LABELS: Record<string, string> = {
  poz_no: 'Poz Kodu',
  name: 'Poz Açıklaması',
  unit: 'Birim',
  unit_price: 'Birim Fiyat',
  currency: 'Para Birimi',
  work_group: 'İş Grubu',
  sub_group: 'Alt İş Grubu',
  technical_spec: 'Teknik Tarif',
};

const CHANGE_LABELS: Record<string, string> = {
  yeni: 'Yeni',
  fiyat_degisti: 'Fiyat Değişti',
  aciklama_degisti: 'Açıklama Değişti',
  birim_degisti: 'Birim Değişti',
  kod_degisti_olasi: 'Kod Değişti (Olası)',
  silindi: 'Kaldırıldı',
  degismedi: 'Değişmedi',
  mukerrer: 'Mükerrer',
};

interface PreviewData {
  state: string;
  total_rows: number;
  valid_rows: number;
  error_count: number;
  error_ratio: number;
  error_threshold: number;
  can_publish: boolean;
  block_reason: string | null;
  counts: Record<string, number>;
  errors: Array<{
    row_number: number;
    poz_no: string;
    field: string;
    error_code: string;
    error_message: string;
    raw_value: unknown;
    severity: 'error' | 'warning';
  }>;
  diff_rows: Array<{
    row_number: number;
    poz_no: string;
    old_name: string;
    new_name: string;
    old_unit: string;
    new_unit: string;
    old_price: number | null;
    new_price: number | null;
    price_diff: number | null;
    price_diff_pct: number | null;
    change_type: string;
    requires_manual_decision: boolean;
  }>;
}

export function PozExcelImportView({
  sources,
  canApproveImport,
  onPublished,
}: {
  sources: PositionSource[];
  canApproveImport: boolean;
  onPublished: () => void;
}) {
  const [formatTab, setFormatTab] = useState<'excel' | 'pdf'>('excel');
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [sourceId, setSourceId] = useState('');
  const [pubYear, setPubYear] = useState(new Date().getFullYear());
  const [pubPeriod, setPubPeriod] = useState('yillik');
  const [templateName, setTemplateName] = useState('');

  // Dosya inceleme & manuel sütun eşleme durumu
  const [inspecting, setInspecting] = useState(false);
  const [headers, setHeaders] = useState<string[]>([]);
  const [byHeader, setByHeader] = useState<Record<string, MappingChoice>>({});
  const [confidenceByHeader, setConfidenceByHeader] = useState<Record<string, number>>({});
  const [matchedTemplateName, setMatchedTemplateName] = useState<string | null>(null);
  const [sha256, setSha256] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<string>('');

  // Önizleme & yayım durumu
  const [previewing, setPreviewing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewTab, setPreviewTab] = useState<'fark' | 'hata'>('fark');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  // Eşleme doğrulaması (canlı istemci kontrolü; backend ayrıca doğrular)
  const mappingCheck = useMemo(() => {
    const inverse: Partial<Record<TargetField, string>> = {};
    const duplicates = new Set<TargetField>();

    for (const [header, target] of Object.entries(byHeader)) {
      if (target === 'ignore') continue;
      if (inverse[target]) duplicates.add(target);
      else inverse[target] = header;
    }

    const missing = REQUIRED_FIELDS.filter((f) => !inverse[f]);
    const valid = missing.length === 0 && duplicates.size === 0 && headers.length > 0;
    let reason: string | null = null;
    if (duplicates.size > 0) {
      reason = `Çift eşleme: ${Array.from(duplicates).map((d) => FIELD_LABELS[d]).join(', ')} alanına birden fazla sütun atanmış.`;
    } else if (missing.length > 0) {
      reason = `Eksik zorunlu alanlar: ${missing.map((m) => FIELD_LABELS[m]).join(', ')}`;
    }
    return { inverse, duplicates: Array.from(duplicates), missing, valid, reason };
  }, [byHeader, headers]);

  // Eşleşmeyen veya düşük güvenli sütunları en üstte göster
  const sortedHeaders = useMemo(() => {
    return [...headers].sort((a, b) => {
      const aScore = byHeader[a] === 'ignore' ? -1 : (confidenceByHeader[a] ?? 0);
      const bScore = byHeader[b] === 'ignore' ? -1 : (confidenceByHeader[b] ?? 0);
      return aScore - bScore;
    });
  }, [headers, byHeader, confidenceByHeader]);

  const handleInspectFile = async (targetFile: File) => {
    setFile(targetFile);
    setInspecting(true);
    setPreview(null);
    setJobId(null);
    setHeaders([]);
    setByHeader({});
    setConfidenceByHeader({});
    setMatchedTemplateName(null);
    setStatusMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const fd = new FormData();
      fd.append('file', targetFile);
      fd.append('inspectOnly', '1');
      if (sourceId) fd.append('sourceId', sourceId);

      const res = await fetch('/api/poz/import/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: json.error || `Dosya incelenemedi (HTTP ${res.status})` });
        return;
      }
      if (json.duplicate) {
        setStatusMsg({ type: 'warn', text: json.message || 'Aynı dosya daha önce işlendi.' });
        return;
      }

      const fileHeaders = (json.headers ?? []) as string[];
      const suggestedMap = (json.column_mapping?.mapping ?? {}) as Record<string, string>;
      const suggestedConf = (json.column_mapping?.confidence ?? {}) as Record<string, number>;

      const nextByHeader: Record<string, MappingChoice> = {};
      const nextConf: Record<string, number> = {};
      for (const h of fileHeaders) {
        nextByHeader[h] = 'ignore';
        nextConf[h] = 0;
      }
      for (const [field, h] of Object.entries(suggestedMap)) {
        if (h && fileHeaders.includes(h)) {
          nextByHeader[h] = field as TargetField;
          nextConf[h] = suggestedConf[field] ?? 0;
        }
      }

      setHeaders(fileHeaders);
      setByHeader(nextByHeader);
      setConfidenceByHeader(nextConf);
      setMatchedTemplateName(json.matched_template_name ?? null);
      setSha256(json.sha256 ?? null);
      setFileMeta(
        `${json.file_format?.toUpperCase() || ''}${json.selected_sheet ? ` • Sayfa: ${json.selected_sheet}` : ''}${json.encoding ? ` • ${json.encoding}` : ''}${json.delimiter ? ` • Ayırıcı: "${json.delimiter}"` : ''}`
      );
      if (json.matched_template_name) {
        setStatusMsg({ type: 'ok', text: `Kayıtlı şablon otomatik önerildi: "${json.matched_template_name}". Kontrol edip Önizle'ye basın.` });
      }
    } catch (e) {
      setStatusMsg({ type: 'err', text: (e as Error).message });
    } finally {
      setInspecting(false);
    }
  };

  // Kullanıcı eşlemeyi değiştirdiğinde eski önizleme sonucunu ANINDA temizle
  const handleChangeMapping = (header: string, value: MappingChoice) => {
    setByHeader((prev) => ({ ...prev, [header]: value }));
    setConfidenceByHeader((prev) => ({ ...prev, [header]: value === 'ignore' ? 0 : 100 }));
    setPreview(null);
    setJobId(null);
    setStatusMsg(null);
  };

  const handleRunPreview = async () => {
    if (!file || !mappingCheck.valid) return;
    setPreviewing(true);
    setPreview(null);
    setJobId(null);
    setStatusMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const fd = new FormData();
      fd.append('file', file);
      if (sourceId) fd.append('sourceId', sourceId);
      fd.append('publicationYear', String(pubYear));
      fd.append('publicationPeriod', pubPeriod);
      fd.append('manualMapping', JSON.stringify(mappingCheck.inverse));
      if (templateName.trim()) fd.append('saveTemplateName', templateName.trim());

      const res = await fetch('/api/poz/import/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = Array.isArray(json.details) ? ` (${json.details.join(' | ')})` : '';
        setStatusMsg({ type: 'err', text: `${json.error || 'Önizleme oluşturulamadı'}${detail}` });
        return;
      }
      if (json.duplicate) {
        setStatusMsg({ type: 'warn', text: json.message || 'Aynı dosya daha önce işlendi.' });
        return;
      }
      setJobId(json.job_id);
      setPreview(json.preview);
      if (json.preview?.can_publish) {
        setStatusMsg({
          type: 'ok',
          text: `Önizleme hazır: ${json.preview.total_rows} satır incelendi, ${json.preview.error_count} hata.`,
        });
      } else if (json.preview?.block_reason) {
        setStatusMsg({ type: 'err', text: json.preview.block_reason });
      }
    } catch (e) {
      setStatusMsg({ type: 'err', text: (e as Error).message });
    } finally {
      setPreviewing(false);
    }
  };

  const handlePublish = async () => {
    if (!jobId || !canApproveImport) return;
    setPublishing(true);
    setStatusMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch('/api/poz/import/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ jobId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: json.error || `Yayım hatası (HTTP ${res.status})` });
        return;
      }
      setStatusMsg({
        type: 'ok',
        text: `Başarıyla yayımlandı (${json.result?.applied ?? 0} poz işlendi). Eski fiyatlar korundu.`,
      });
      setPreview(null);
      setJobId(null);
      setHeaders([]);
      setFile(null);
      onPublished();
    } catch (e) {
      setStatusMsg({ type: 'err', text: (e as Error).message });
    } finally {
      setPublishing(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void handleInspectFile(f);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Format Sekmeleri */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFormatTab('excel')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
              formatTab === 'excel' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel / CSV Aktarımı
          </button>
          <button
            type="button"
            disabled
            title="PDF tablo çıkarımı ve OCR henüz aktif değildir"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-zinc-400 opacity-60 cursor-not-allowed"
          >
            <FileText className="h-3.5 w-3.5" /> PDF Aktarımı
            <Badge variant="outline" className="text-[10px]">Yakında</Badge>
          </button>
        </div>

        <a
          href="/api/poz/import/template"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download className="h-3.5 w-3.5" /> Excel Şablonu İndir
        </a>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 ${
            statusMsg.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
              : statusMsg.type === 'warn'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Ayarlar & Sürükle-Bırak */}
      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5">
            <option value="">Kaynak Kurum (Opsiyonel)</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input type="number" value={pubYear} onChange={(e) => setPubYear(Number(e.target.value))} className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 font-mono" />
          <select value={pubPeriod} onChange={(e) => setPubPeriod(e.target.value)} className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5">
            <option value="yillik">Yıllık</option>
            <option value="aylik">Aylık</option>
            <option value="revizyon">Revizyon</option>
          </select>
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
            dragActive ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-950/40'
          }`}
        >
          {inspecting ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
              <div className="font-semibold">Dosya sütunları analiz ediliyor...</div>
            </>
          ) : (
            <>
              <Upload className="h-6 w-6 text-zinc-400" />
              <div className="font-semibold">{file ? file.name : '.xlsx veya .csv dosyasını buraya sürükleyin'}</div>
              {fileMeta && <div className="text-[10px] font-mono text-zinc-500">{fileMeta}{sha256 ? ` • SHA-256: ${sha256.slice(0, 12)}...` : ''}</div>}
              <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 font-semibold text-zinc-950 hover:bg-amber-600">
                Dosya Seç
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleInspectFile(f);
                  }}
                />
              </label>
            </>
          )}
        </div>
      </Card>

      {/* MANUEL SÜTUN EŞLEME ADIMI */}
      {headers.length > 0 && (
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold">Sütun Eşleme (Eşleşmeyen / düşük güvenliler en üstte)</div>
              <div className="text-[11px] text-zinc-500">
                Zorunlu alanlar: Poz Kodu, Poz Açıklaması, Birim, Birim Fiyat.
                {matchedTemplateName && <span className="ml-1 text-emerald-500">Şablon: {matchedTemplateName}</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Şablon adı (kaydet / güncelle)"
                className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 text-xs"
              />
              <Button
                size="sm"
                disabled={!mappingCheck.valid || previewing}
                onClick={() => void handleRunPreview()}
                title={mappingCheck.reason || 'Önizleme oluştur'}
                className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold disabled:opacity-50"
              >
                {previewing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Önizle
              </Button>
            </div>
          </div>

          {mappingCheck.reason && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-500 font-medium">
              <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
              {mappingCheck.reason}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {sortedHeaders.map((h) => {
              const selected = byHeader[h] ?? 'ignore';
              const conf = confidenceByHeader[h] ?? 0;
              const isDup = selected !== 'ignore' && mappingCheck.duplicates.includes(selected);
              const isUnmatchedOrLow = selected === 'ignore' || conf < 90;
              return (
                <div
                  key={h}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                    isDup
                      ? 'border-rose-500 bg-rose-500/10'
                      : isUnmatchedOrLow
                        ? 'border-amber-500/50 bg-amber-500/5'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{h}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {selected === 'ignore' ? (
                        <Badge variant="outline" className="text-[9px]">Eşleşmedi / Yoksay</Badge>
                      ) : (
                        <Badge variant={conf >= 90 ? 'success' : 'warning'} className="text-[9px]">Güven %{conf}</Badge>
                      )}
                      {isDup && <Badge variant="destructive" className="text-[9px]">Çift Eşleme!</Badge>}
                    </div>
                  </div>
                  <select
                    value={selected}
                    onChange={(e) => handleChangeMapping(h, e.target.value as MappingChoice)}
                    className="h-8 w-44 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 text-xs"
                  >
                    {FIELD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* ÖNİZLEME TABLOSU */}
      {preview && (
        <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Toplam: {preview.total_rows.toLocaleString('tr-TR')}</Badge>
              <Badge variant="success">Yeni: {(preview.counts.yeni ?? 0).toLocaleString('tr-TR')}</Badge>
              <Badge variant="warning">Fiyat Değişti: {(preview.counts.fiyat_degisti ?? 0).toLocaleString('tr-TR')}</Badge>
              <Badge variant="destructive">Hata: {preview.error_count.toLocaleString('tr-TR')}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPreviewTab('fark')} className={`h-8 text-xs ${previewTab === 'fark' ? 'border-amber-500 text-amber-500' : ''}`}>
                Fark Tablosu ({preview.diff_rows.length})
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPreviewTab('hata')} className={`h-8 text-xs ${previewTab === 'hata' ? 'border-rose-500 text-rose-500' : ''}`}>
                Hatalar ({preview.errors.length})
              </Button>
              {canApproveImport ? (
                <Button
                  size="sm"
                  disabled={!preview.can_publish || publishing}
                  onClick={() => void handlePublish()}
                  className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Onayla ve Yayımla
                </Button>
              ) : (
                <Badge variant="outline">Onay Yetkisi Gerekli</Badge>
              )}
            </div>
          </div>

          {previewTab === 'fark' ? (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500 sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Poz Kodu</th>
                    <th className="px-3 py-2">Eski → Yeni Açıklama</th>
                    <th className="px-3 py-2">Birim</th>
                    <th className="px-3 py-2 text-right">Eski Fiyat</th>
                    <th className="px-3 py-2 text-right">Yeni Fiyat</th>
                    <th className="px-3 py-2">Tür</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {preview.diff_rows.slice(0, 150).map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-mono text-amber-500">{r.poz_no}</td>
                      <td className="px-3 py-2 max-w-md truncate">{r.old_name ? `${r.old_name} → ` : ''}{r.new_name}</td>
                      <td className="px-3 py-2">{r.old_unit && r.old_unit !== r.new_unit ? `${r.old_unit} → ${r.new_unit}` : r.new_unit}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.old_price !== null ? fmtCurrencyTR(r.old_price) : '-'}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">{r.new_price !== null ? fmtCurrencyTR(r.new_price) : '-'}</td>
                      <td className="px-3 py-2">
                        <Badge variant={r.requires_manual_decision ? 'warning' : 'outline'}>
                          {CHANGE_LABELS[r.change_type] || r.change_type}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500 sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Satır</th>
                    <th className="px-3 py-2">Poz No</th>
                    <th className="px-3 py-2">Alan</th>
                    <th className="px-3 py-2">Hata Kodu</th>
                    <th className="px-3 py-2">Mesaj</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {preview.errors.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">Hata veya uyarı bulunmadı.</td></tr>
                  ) : (
                    preview.errors.map((err, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-mono">{err.row_number}</td>
                        <td className="px-3 py-2 font-mono text-amber-500">{err.poz_no || '-'}</td>
                        <td className="px-3 py-2">{err.field}</td>
                        <td className="px-3 py-2 font-mono text-rose-500">{err.error_code}</td>
                        <td className="px-3 py-2">{err.error_message}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
