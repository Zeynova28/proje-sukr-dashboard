'use client';

import { useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import {
  buildProjectFromTemplateWizard,
  type RichProjectTemplate,
  type TemplateWorkItemSpec,
} from '@/lib/projectTemplatesEngine';
import type { BlockGeneratorInput, MahalTemplateItem } from '@/lib/projectModelingEngine';

interface Props {
  template: RichProjectTemplate;
  open: boolean;
  onClose: () => void;
  onCreated?: (project: { id: string; code: string; name: string }) => void;
}

const DEPTH_OPTIONS = [
  { code: 'proje', label: 'Proje' },
  { code: 'etap', label: 'Etap' },
  { code: 'blok', label: 'Blok' },
  { code: 'kat', label: 'Kat' },
  { code: 'daire', label: 'Bağımsız Bölüm' },
  { code: 'mahal', label: 'Mahal' },
  { code: 'ozel_alan', label: 'Özel / Alt Alan' },
];

export function UseTemplateWizard({ template, open, onClose, onCreated }: Props) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `tpl-${template.slug}-${Date.now().toString(36)}`);

  // ADIM 1: Proje bilgileri
  const [projectName, setProjectName] = useState(`${template.name} Projesi`);
  const [projectCode, setProjectCode] = useState(`${Math.floor(100000 + Math.random() * 899999)}`);
  const [location, setLocation] = useState('İstanbul');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');

  // ADIM 2: Blok & Kat özelleştirme
  const [blocks, setBlocks] = useState<BlockGeneratorInput[]>(
    template.defaultBlocks.length > 0
      ? template.defaultBlocks.map((b) => ({ ...b }))
      : [{ blockName: 'A Blok', blockCode: 'A', basementCount: 1, hasGroundFloor: true, normalFloorCount: 4, hasMezzanine: false, hasTechnicalFloor: false, hasRoofFloor: true, unitsPerFloor: 2 }]
  );

  // ADIM 3: Mahal şablonları
  const [rooms, setRooms] = useState<MahalTemplateItem[]>(
    template.roomTypes.length > 0
      ? template.roomTypes.map((r) => ({ ...r }))
      : [{ code: 'MHL1', name: 'Ana Mahal', mahal_type: 'genel', area_m2: 30 }]
  );
  const [newRoomName, setNewRoomName] = useState('');

  // ADIM 4: İmalat kapsamı
  const [selectedCodes, setSelectedCodes] = useState<string[]>(template.workItems.map((w) => w.code));
  const [customItems, setCustomItems] = useState<TemplateWorkItemSpec[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [excludedFloors, setExcludedFloors] = useState('');

  // ADIM 5: Takip derinliği
  const [depthLevels, setDepthLevels] = useState<string[]>(['mahal', 'kat']);

  const preview = useMemo(
    () =>
      buildProjectFromTemplateWizard({
        companyId: 'preview',
        projectId: 'preview',
        template,
        wizard: {
          projectName,
          projectCode,
          location,
          startDate,
          endDate,
          blocks,
          selectedWorkItemCodes: selectedCodes,
          customWorkItems: customItems,
          customRoomTypes: rooms,
          trackingDepthLevels: depthLevels,
          excludedFloorCodes: excludedFloors
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        },
      }),
    [template, projectName, projectCode, location, startDate, endDate, blocks, selectedCodes, customItems, rooms, depthLevels, excludedFloors]
  );

  const handleCreate = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const res = await fetch(`/api/templates/${encodeURIComponent(template.slug)}/use`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          projectName,
          projectCode,
          location,
          startDate,
          endDate,
          blocks,
          selectedWorkItemCodes: selectedCodes,
          customWorkItems: customItems,
          customRoomTypes: rooms,
          trackingDepthLevels: depthLevels,
          excludedFloorCodes: excludedFloors
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
          idempotencyKey,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error || 'Proje oluşturulamadı.');
        return;
      }
      onCreated?.(json.project);
      onClose();
    } catch {
      setError('Sunucu bağlantısında hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      panelClassName="max-w-2xl w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Şablonu Kullan — {template.name} (Adım {step}/7)</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white text-base"
          >
            ×
          </button>
        </div>
        {/* Adım Göstergesi */}
        <div className="flex flex-wrap gap-1">
          {['1. Bilgiler', '2. Blok/Kat', '3. Mahaller', '4. İmalat', '5. Derinlik', '6. Önizleme', '7. Oluştur'].map((lbl, idx) => (
            <button
              key={lbl}
              type="button"
              onClick={() => setStep(idx + 1)}
              className={`rounded px-2 py-1 text-[11px] font-medium ${step === idx + 1 ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400'}`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {error && <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2 text-rose-300">{error}</div>}

        {step === 1 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1"><span>Proje Adı *</span><input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5" value={projectName} onChange={(e) => setProjectName(e.target.value)} /></label>
            <label className="space-y-1"><span>Proje Kodu *</span><input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5" value={projectCode} onChange={(e) => setProjectCode(e.target.value)} /></label>
            <label className="space-y-1 sm:col-span-2"><span>Lokasyon</span><input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5" value={location} onChange={(e) => setLocation(e.target.value)} /></label>
            <label className="space-y-1"><span>Başlangıç Tarihi</span><input type="date" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
            <label className="space-y-1"><span>Planlanan Bitiş</span><input type="date" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2 max-h-80 overflow-auto">
            <div className="flex justify-between items-center">
              <span className="text-zinc-400">Her bloğun kat ve bodrum yapısını bağımsız belirleyin:</span>
              <Button size="sm" variant="outline" onClick={() => setBlocks([...blocks, { blockName: `${String.fromCharCode(65 + blocks.length)} Blok`, blockCode: String.fromCharCode(65 + blocks.length), basementCount: 1, hasGroundFloor: true, normalFloorCount: 5, hasRoofFloor: false, unitsPerFloor: 2 }])}>+ Blok Ekle</Button>
            </div>
            {blocks.map((b, i) => (
              <div key={i} className="rounded-lg border border-zinc-800 p-2.5 space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  <input className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={b.blockName} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, blockName: e.target.value } : x))} />
                  <input className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={b.blockCode} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, blockCode: e.target.value } : x))} />
                  <label className="flex items-center gap-1">Bodrum:<input type="number" min={0} className="w-12 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" value={b.basementCount} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, basementCount: Number(e.target.value) } : x))} /></label>
                  <label className="flex items-center gap-1">Normal:<input type="number" min={0} className="w-12 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" value={b.normalFloorCount} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, normalFloorCount: Number(e.target.value) } : x))} /></label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap gap-3">
                    <label className="flex items-center gap-1"><input type="checkbox" checked={b.hasGroundFloor} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, hasGroundFloor: e.target.checked } : x))} /> Zemin</label>
                    <label className="flex items-center gap-1"><input type="checkbox" checked={Boolean(b.hasMezzanine)} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, hasMezzanine: e.target.checked } : x))} /> Asma</label>
                    <label className="flex items-center gap-1"><input type="checkbox" checked={Boolean(b.hasTechnicalFloor)} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, hasTechnicalFloor: e.target.checked } : x))} /> Teknik</label>
                    <label className="flex items-center gap-1"><input type="checkbox" checked={Boolean(b.hasRoofFloor)} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, hasRoofFloor: e.target.checked } : x))} /> Çatı</label>
                  </div>
                  {blocks.length > 1 && <Button size="sm" variant="outline" onClick={() => setBlocks(blocks.filter((_, idx) => idx !== i))}>Kaldır</Button>}
                </div>
              </div>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {blocks.map((b, i) => (
                <label key={i} className="flex items-center justify-between rounded border border-zinc-800 px-2.5 py-1.5">
                  <span>{b.blockName} — Kat Başına Bölüm</span>
                  <input type="number" min={0} className="w-16 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5" value={b.unitsPerFloor ?? 2} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, unitsPerFloor: Number(e.target.value) } : x))} />
                </label>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="font-medium">Mahal Şablonları ({rooms.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {rooms.map((r, i) => (
                  <span key={r.code + i} className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1">
                    {r.name} ({r.area_m2 ?? 0} m²)
                    <button type="button" className="text-rose-400 ml-1" onClick={() => setRooms(rooms.filter((_, idx) => idx !== i))}>×</button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <input placeholder="Yeni mahal adı (örn. Giyinme Odası)" className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} />
                <Button size="sm" variant="outline" onClick={() => {
                  if (!newRoomName.trim()) return;
                  setRooms([...rooms, { code: `M${rooms.length + 1}`, name: newRoomName.trim(), mahal_type: 'ozel', area_m2: 12 }]);
                  setNewRoomName('');
                }}>+ Mahal Ekle</Button>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div className="space-y-1 max-h-48 overflow-auto">
              {[...template.workItems, ...customItems].map((it) => (
                <label key={it.code} className="flex items-center justify-between rounded border border-zinc-800 px-2.5 py-1.5">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedCodes.includes(it.code)}
                      onChange={(e) => setSelectedCodes(e.target.checked ? [...selectedCodes, it.code] : selectedCodes.filter((c) => c !== it.code))}
                    />
                    <span className="font-mono text-zinc-400">{it.code}</span>
                    <span>{it.name}</span>
                  </span>
                  <Badge variant="outline">{it.unit} • {it.trackingMethod}</Badge>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <input placeholder="Yeni imalat kalemi ekle..." className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={newItemName} onChange={(e) => setNewItemName(e.target.value)} />
              <Button size="sm" variant="outline" onClick={() => {
                if (!newItemName.trim()) return;
                const code = `OZL-${customItems.length + 1}`;
                setCustomItems([...customItems, { code, name: newItemName.trim(), categoryCode: 'ozel', unit: 'm²', trackingMethod: 'quantity' }]);
                setSelectedCodes([...selectedCodes, code]);
                setNewItemName('');
              }}>+ Ekle</Button>
            </div>
            <label className="block space-y-1">
              <span>Hariç Tutulacak Kat Kodları (virgülle, örn. B2, B1)</span>
              <input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={excludedFloors} onChange={(e) => setExcludedFloors(e.target.value)} />
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-2">
            <div className="text-zinc-400">İmalatların eşleştirileceği takip derinliğini seçin:</div>
            <div className="grid grid-cols-2 gap-2">
              {DEPTH_OPTIONS.map((d) => (
                <label key={d.code} className="flex items-center gap-2 rounded border border-zinc-800 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={depthLevels.includes(d.code)}
                    onChange={(e) => setDepthLevels(e.target.checked ? [...depthLevels, d.code] : depthLevels.filter((x) => x !== d.code))}
                  />
                  <span>{d.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded border border-zinc-800 p-2.5"><div className="text-zinc-500">Blok / Bina</div><div className="text-lg font-semibold">{preview.summary.blockCount}</div></div>
              <div className="rounded border border-zinc-800 p-2.5"><div className="text-zinc-500">Kat</div><div className="text-lg font-semibold">{preview.summary.floorCount}</div></div>
              <div className="rounded border border-zinc-800 p-2.5"><div className="text-zinc-500">Bağımsız Bölüm</div><div className="text-lg font-semibold">{preview.summary.unitCount}</div></div>
              <div className="rounded border border-zinc-800 p-2.5"><div className="text-zinc-500">Mahal</div><div className="text-lg font-semibold">{preview.summary.mahalCount}</div></div>
              <div className="rounded border border-zinc-800 p-2.5"><div className="text-zinc-500">İş Paketi</div><div className="text-lg font-semibold">{preview.summary.workPackageCount}</div></div>
              <div className="rounded border border-zinc-800 p-2.5"><div className="text-zinc-500">İmalat Eşleşmesi</div><div className="text-lg font-semibold text-emerald-400">{preview.summary.mappingCount}</div></div>
            </div>
            <p className="text-zinc-400">Orijinal şablon değişmeden korunur; yeni proje bağımsız bir kopya olarak veritabanına kaydedilir.</p>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="font-semibold text-emerald-300">Projeyi Oluşturmaya Hazırsınız</div>
            <div><strong>{projectName}</strong> ({projectCode}) — {preview.summary.blockCount} blok, {preview.summary.floorCount} kat, {preview.summary.mahalCount} mahal, {preview.summary.workPackageCount} iş paketi ve {preview.summary.mappingCount} imalat-konum eşleştirmesi oluşturulacak.</div>
            <Button disabled={submitting} onClick={handleCreate}>
              {submitting ? 'Proje Oluşturuluyor…' : 'Onayla ve Gerçek Projeyi Oluştur'}
            </Button>
          </div>
        )}

        <div className="flex justify-between border-t border-zinc-800 pt-3">
          <Button size="sm" variant="outline" disabled={step === 1} onClick={() => setStep(step - 1)}>Geri</Button>
          {step < 7 && <Button size="sm" onClick={() => setStep(step + 1)}>İleri</Button>}
        </div>
      </div>
    </Modal>
  );
}
