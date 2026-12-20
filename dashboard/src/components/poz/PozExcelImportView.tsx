'use client';

import { useState } from 'react';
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

interface PreviewResponse {
  ok: boolean;
  duplicate?: boolean;
  message?: string;
  job_id?: string;
  sha256?: string;
  file_format?: string;
  sheet_names?: string[];
  selected_sheet?: string;
  encoding?: string;
  delimiter?: string;
  column_mapping?: {
    mapping: Record<string, string>;
    confidence: Record<string, number>;
    unmatchedHeaders: string[];
  };
  preview?: {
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
  };
}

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

const FIELD_LABELS: Record<string, string> = {
  poz_no: 'Poz No',
  name: 'Açıklama',
  unit: 'Birim',
  unit_price: 'Birim Fiyat',
  currency: 'Para Birimi',
  work_group: 'İş Grubu',
  sub_group: 'Alt Grup',
  technical_spec: 'Teknik Tarif',
};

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
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [previewTab, setPreviewTab] = useState<'fark' | 'hata'>('fark');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  const runUpload = async (targetFile?: File) => {
    const f = targetFile ?? file;
    if (!f) return;
    setUploading(true);
    setStatusMsg(null);
    setResult(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const fd = new FormData();
      fd.append('file', f);
      if (sourceId) fd.append('sourceId', sourceId);
      fd.append('publicationYear', String(pubYear));
      fd.append('publicationPeriod', pubPeriod);
      if (templateName.trim()) fd.append('saveTemplateName', templateName.trim());

      const res = await fetch('/api/poz/import/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd,
      });
      const json = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: json.error || `Yükleme hatası (HTTP ${res.status})` });
        return;
      }
      setResult(json);
      if (json.duplicate) {
        setStatusMsg({ type: 'warn', text: json.message || 'Aynı dosya daha önce işlendi.' });
      } else if (json.preview?.can_publish) {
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
      setUploading(false);
    }
  };

  const handlePublish = async () => {
    if (!result?.job_id || !canApproveImport) return;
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
        body: JSON.stringify({ jobId: result.job_id }),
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
      setResult(null);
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
    if (f) {
      setFile(f);
      void runUpload(f);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Format Sekmeleri: Excel/CSV Aktif | PDF Yakında (Pasif) */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFormatTab('excel')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
              formatTab === 'excel'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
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

      {/* Ayarlar & Sürükle-Bırak Alanı */}
      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5"
          >
            <option value="">Kaynak Kurum (Opsiyonel)</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            type="number"
            value={pubYear}
            onChange={(e) => setPubYear(Number(e.target.value))}
            className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 font-mono"
            placeholder="Yayın Yılı"
          />
          <select
            value={pubPeriod}
            onChange={(e) => setPubPeriod(e.target.value)}
            className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5"
          >
            <option value="yillik">Yıllık</option>
            <option value="aylik">Aylık</option>
            <option value="revizyon">Revizyon</option>
          </select>
          <input
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="Şablon olarak kaydet (ops.)"
            className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5"
          />
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragActive
              ? 'border-amber-500 bg-amber-500/10'
              : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-950/40'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="h-7 w-7 animate-spin text-amber-500" />
              <div className="font-semibold">Dosya ayrıştırılıyor, doğrulanıyor ve karşılaştırılıyor...</div>
            </>
          ) : (
            <>
              <Upload className="h-7 w-7 text-zinc-400" />
              <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                {file ? file.name : '.xlsx veya .csv dosyasını buraya sürükleyin'}
              </div>
              <div className="text-[11px] text-zinc-500">
                SHA-256 tekrar kontrolü ve %5 hata eşiği uygulanır. Canlı tablolara onaydan önce yazılmaz.
              </div>
              <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 font-semibold text-zinc-950 hover:bg-amber-600">
                Dosya Seç
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFile(f);
                      void runUpload(f);
                    }
                  }}
                />
              </label>
            </>
          )}
        </div>
      </Card>

      {/* Sütun Eşleme Güven Skorları */}
      {result?.column_mapping && (
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
          <div className="font-bold">Algılanan Sütun Eşlemesi</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(result.column_mapping.mapping).map(([field, col]) => (
              <div
                key={field}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1 text-[11px]"
              >
                <span className="text-zinc-500">{FIELD_LABELS[field] || field}:</span>
                <span className="font-semibold">{col}</span>
                <Badge variant={(result.column_mapping?.confidence[field] ?? 0) >= 90 ? 'success' : 'warning'} className="text-[10px]">
                  %{result.column_mapping?.confidence[field] ?? 0}
                </Badge>
              </div>
            ))}
          </div>
          {result.sha256 && (
            <div className="text-[10px] font-mono text-zinc-500">
              SHA-256: {result.sha256}
              {result.encoding ? ` • Kodlama: ${result.encoding}` : ''}
              {result.delimiter ? ` • Ayırıcı: "${result.delimiter}"` : ''}
            </div>
          )}
        </Card>
      )}

      {/* Önizleme: Sayaçlar, Fark Tablosu, Hatalar / Uyarılar, Onay & Yayım */}
      {result?.preview && (
        <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Toplam: {result.preview.total_rows.toLocaleString('tr-TR')}</Badge>
              <Badge variant="success">Yeni: {(result.preview.counts.yeni ?? 0).toLocaleString('tr-TR')}</Badge>
              <Badge variant="warning">Fiyat Değişti: {(result.preview.counts.fiyat_degisti ?? 0).toLocaleString('tr-TR')}</Badge>
              <Badge variant="outline">Birim Değişti: {(result.preview.counts.birim_degisti ?? 0).toLocaleString('tr-TR')}</Badge>
              <Badge variant="destructive">Hata: {result.preview.error_count.toLocaleString('tr-TR')}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewTab('fark')}
                className={`h-8 text-xs ${previewTab === 'fark' ? 'border-amber-500 text-amber-500' : ''}`}
              >
                Fark Tablosu ({result.preview.diff_rows.length})
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewTab('hata')}
                className={`h-8 text-xs ${previewTab === 'hata' ? 'border-rose-500 text-rose-500' : ''}`}
              >
                Hatalar ({result.preview.errors.length})
              </Button>
              {canApproveImport ? (
                <Button
                  size="sm"
                  disabled={!result.preview.can_publish || publishing}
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
                  {result.preview.diff_rows.slice(0, 150).map((r, i) => (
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
                  {result.preview.errors.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">Hata veya uyarı bulunmadı.</td></tr>
                  ) : (
                    result.preview.errors.map((err, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-mono">{err.row_number}</td>
                        <td className="px-3 py-2 font-mono text-amber-500">{err.poz_no || '-'}</td>
                        <td className="px-3 py-2">{err.field}</td>
                        <td className="px-3 py-2 font-mono text-rose-500">{err.error_code}</td>
                        <td className="px-3 py-2">
                          <AlertTriangle className="inline h-3 w-3 mr-1 text-rose-500" />
                          {err.error_message}
                        </td>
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
