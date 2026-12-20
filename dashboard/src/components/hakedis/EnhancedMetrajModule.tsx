'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  CheckmarkBadge01Icon,
  Delete01Icon,
  Layers01Icon,
  Link01Icon,
  RulerIcon,
} from '@hugeicons/core-free-icons';
import { supabase, type Block, type Profile, type WorkItem } from '@/lib/supabase';
import type { RolePermissions } from '@/lib/sozlesmePozTypes';
import { roundQty } from '@/lib/sozlesmePozCalc';
import { calcEnhancedMetrajQty, MEASUREMENT_TYPE_LABELS } from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Widget, WidgetHeader } from '@/components/ui/widget';

interface EnhancedMetrajModuleProps {
  projectId: string;
  profile: Profile;
  permissions: RolePermissions;
}

interface EnhancedMetrajRow {
  id: string;
  project_id: string;
  sheet_no: string;
  period_index: number;
  row_no: number;
  description: string;
  measurement_type: keyof typeof MEASUREMENT_TYPE_LABELS;
  block_id: string | null;
  block_name: string;
  floor_name: string;
  mahal_name: string;
  poz_no: string;
  work_item_id: string | null;
  adet: number;
  benzer: number;
  width: number;
  length: number;
  height: number;
  deduction_qty: number;
  is_deduction: boolean;
  manual_qty: number | null;
  unit: string;
  photo_url: string;
  document_url: string;
  prepared_by: string;
  checked_by: string;
  approved_by: string;
  approval_status: 'taslak' | 'kontrol_edildi' | 'onaylandi' | 'reddedildi';
  lock_key: string | null;
  is_billed: boolean;
}

export function EnhancedMetrajModule({ projectId, profile, permissions }: EnhancedMetrajModuleProps) {
  const [rows, setRows] = useState<EnhancedMetrajRow[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    sheet_no: '01',
    period_index: 1,
    measurement_type: 'alan' as keyof typeof MEASUREMENT_TYPE_LABELS,
    block_id: '',
    block_name: '',
    floor_name: '',
    mahal_name: '',
    poz_no: '',
    work_item_id: '',
    description: '',
    adet: 1,
    benzer: 1,
    width: 1,
    length: 1,
    height: 1,
    deduction_qty: 0,
    is_deduction: false,
    manual_qty: 0,
    unit: 'm²',
    photo_url: '',
    document_url: '',
    checked_by: '',
    approved_by: '',
  });

  const loadData = useCallback(async () => {
    const [mRes, bRes, wRes] = await Promise.all([
      supabase
        .from('hakedis_metraj_rows')
        .select('*')
        .eq('project_id', projectId)
        .order('period_index', { ascending: false })
        .order('row_no', { ascending: false }),
      supabase.from('blocks').select('*').eq('project_id', projectId).order('sort_order'),
      supabase.from('work_items').select('*').eq('project_id', projectId).order('sort_order'),
    ]);
    setRows((mRes.data ?? []) as EnhancedMetrajRow[]);
    setBlocks((bRes.data ?? []) as Block[]);
    setWorkItems((wRes.data ?? []) as WorkItem[]);
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedBlock = useMemo(() => blocks.find((b) => b.id === form.block_id) ?? null, [blocks, form.block_id]);
  const previewQty = useMemo(() => calcEnhancedMetrajQty(form), [form]);

  const saveRow = async () => {
    if (!form.description.trim()) return;
    // Çift giriş önleme anahtarı (Blok + Kat + Mahal + Poz + Dönem)
    const lockKey = form.poz_no
      ? `${form.block_name || 'GENEL'}|${form.floor_name || 'TUM'}|${form.mahal_name || 'MAHAL'}|${form.poz_no}|P${form.period_index}|${form.is_deduction ? 'EKS' : 'ART'}`
      : null;

    if (lockKey && rows.some((r) => r.lock_key === lockKey)) {
      setMsg(`Çift giriş engellendi: Bu imalat (${lockKey}) bu dönemde zaten metraj cetvelinde kayıtlı.`);
      return;
    }

    const { error } = await supabase.from('hakedis_metraj_rows').insert({
      project_id: projectId,
      sheet_no: form.sheet_no,
      period_index: form.period_index,
      row_no: rows.length + 1,
      measurement_type: form.measurement_type,
      block_id: form.block_id || null,
      block_name: form.block_name,
      floor_name: form.floor_name,
      mahal_name: form.mahal_name,
      poz_no: form.poz_no,
      work_item_id: form.work_item_id || null,
      description: form.description,
      adet: Number(form.adet || 0),
      benzer: Number(form.benzer || 1),
      width: Number(form.width || 0),
      length: Number(form.length || 0),
      height: Number(form.height || 0),
      deduction_qty: Number(form.deduction_qty || 0),
      is_deduction: form.is_deduction,
      manual_qty:
        form.measurement_type === 'tutanak' ||
        form.measurement_type === 'yuzde' ||
        form.measurement_type === 'iscilik' ||
        form.measurement_type === 'agirlik'
          ? Number(form.manual_qty || 0)
          : null,
      unit: form.unit,
      photo_url: form.photo_url,
      document_url: form.document_url,
      prepared_by: profile.full_name || profile.email,
      checked_by: form.checked_by,
      approved_by: form.approved_by,
      approval_status: 'taslak',
      lock_key: lockKey,
      is_billed: false,
    });

    if (error) {
      setMsg(`Kayıt hatası: ${error.message}`);
    } else {
      setOpen(false);
      setMsg(`Metraj satırı kaydedildi (Net Miktar: ${previewQty} ${form.unit}).`);
      setForm({ ...form, description: '', mahal_name: '', deduction_qty: 0, photo_url: '', document_url: '' });
      await loadData();
    }
  };

  // Raumops Blok × Kat imalat matrisinden tek veri kaynağı aktarımı
  const syncFromMatrix = async () => {
    const { data: entries, error } = await supabase
      .from('progress_entries')
      .select('id,block_id,work_item_id,floor_name,completion_rate')
      .eq('project_id', projectId)
      .gt('completion_rate', 0)
      .limit(100);

    if (error) {
      setMsg(`Matris okuma hatası: ${error.message}`);
      return;
    }

    const blockMap = new Map(blocks.map((b) => [b.id, b.name]));
    const workMap = new Map(workItems.map((w) => [w.id, w]));
    const existingKeys = new Set(rows.map((r) => r.lock_key).filter(Boolean));
    let added = 0;

    for (const e of entries ?? []) {
      const bName = blockMap.get(e.block_id) || 'Blok';
      const w = workMap.get(e.work_item_id);
      if (!w) continue;
      const lockKey = `MATRIX|${e.block_id}|${e.floor_name}|${e.work_item_id}`;
      if (existingKeys.has(lockKey)) continue;

      const { error: insErr } = await supabase.from('hakedis_metraj_rows').insert({
        project_id: projectId,
        sheet_no: '01',
        period_index: 1,
        row_no: rows.length + added + 1,
        measurement_type: 'yuzde',
        block_id: e.block_id,
        block_name: bName,
        floor_name: e.floor_name,
        mahal_name: 'Genel',
        poz_no: w.code || '',
        work_item_id: w.id,
        description: `${w.name} (Matris %${e.completion_rate})`,
        adet: 1,
        benzer: 1,
        width: 1,
        length: 1,
        height: 1,
        manual_qty: Number(e.completion_rate),
        unit: '%',
        prepared_by: 'Matris Senkron',
        approval_status: 'taslak',
        lock_key: lockKey,
      });
      if (!insErr) {
        existingKeys.add(lockKey);
        added += 1;
      }
    }

    setMsg(
      added > 0
        ? `Blok × Kat imalat matrisinden ${added} yeni satır aktarıldı (çift kayıtlar otomatik atlandı).`
        : 'Aktarılacak yeni matris ilerlemesi bulunamadı (mevcutlar çift giriş kilidiyle korundu).'
    );
    await loadData();
  };

  const approveRow = async (r: EnhancedMetrajRow) => {
    if (!permissions.canApprove) {
      setMsg('Onay yetkiniz bulunmuyor.');
      return;
    }
    await supabase
      .from('hakedis_metraj_rows')
      .update({
        approval_status: 'onaylandi',
        approved_by: profile.full_name || profile.email,
      })
      .eq('id', r.id);
    await loadData();
  };

  const deleteRow = async (id: string) => {
    if (!permissions.canDelete) return;
    await supabase.from('hakedis_metraj_rows').delete().eq('id', id);
    await loadData();
  };

  const totalNet = useMemo(
    () => roundQty(rows.reduce((s, r) => s + calcEnhancedMetrajQty(r), 0)),
    [rows]
  );

  return (
    <div className="space-y-4">
      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-semibold hover:underline">Kapat</button>
        </div>
      )}

      <Widget index={0} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={RulerIcon} size={15} />}
          tint="blue"
          title="Gelişmiş Metraj ve İmalat Cetveli"
          subtitle="Blok / Kat / Mahal / Poz, eksiltme satırları, çift giriş kilidi ve Blok × Kat Matris entegrasyonu"
          extra={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={syncFromMatrix}>
                <HugeiconsIcon icon={Link01Icon} size={14} className="mr-1.5" />
                Matristen Aktar
              </Button>
              <Button size="sm" onClick={() => setOpen(true)}>
                <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
                Yeni Metraj Satırı
              </Button>
            </div>
          }
        />

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-600">
          <span>Toplam Kayıt: <strong className="text-zinc-900">{rows.length}</strong></span>
          <span>Toplam Net Miktar: <strong className="text-zinc-900">{totalNet}</strong></span>
          <span>Onaylı: <strong className="text-emerald-700">{rows.filter((r) => r.approval_status === 'onaylandi').length}</strong></span>
          <span className="inline-flex items-center gap-1 text-blue-700">
            <HugeiconsIcon icon={Layers01Icon} size={13} />
            Çift giriş engeli aktif
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[1150px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                <th className="py-2 pr-2">Blok / Kat / Mahal</th>
                <th className="py-2 pr-2">Poz / İmalat</th>
                <th className="py-2 pr-2">Ölçü Tipi</th>
                <th className="py-2 pr-2 text-right">Adet×Bnz</th>
                <th className="py-2 pr-2 text-right">En / Boy / Yük.</th>
                <th className="py-2 pr-2 text-right">Eksiltme</th>
                <th className="py-2 pr-2 text-right">Net Miktar</th>
                <th className="py-2 pr-2">Ekler</th>
                <th className="py-2 pr-2">Hazırlayan / Onay</th>
                <th className="py-2 text-right">Durum / İşlem</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={10} className="py-6 text-center text-zinc-400">Metraj kaydı yok. Yeni satır ekleyin veya Matristen Aktar butonunu kullanın.</td></tr>
              ) : (
                rows.slice(0, 100).map((r) => {
                  const net = calcEnhancedMetrajQty(r);
                  return (
                    <tr key={r.id} className={`border-b border-zinc-100 ${r.is_deduction ? 'bg-red-50/40' : ''}`}>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-zinc-900">{r.block_name || '—'} / {r.floor_name || '—'}</div>
                        <div className="text-[10px] text-zinc-500">{r.mahal_name || '—'}</div>
                      </td>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-zinc-800">{r.description}</div>
                        <div className="text-[10px] text-zinc-500">{r.poz_no || 'Pozsuz'} • Hak.{String(r.period_index).padStart(2, '0')}</div>
                      </td>
                      <td className="py-2 pr-2">{MEASUREMENT_TYPE_LABELS[r.measurement_type] || r.measurement_type}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{r.adet} × {r.benzer}</td>
                      <td className="py-2 pr-2 text-right tabular-nums text-zinc-600">{r.width} / {r.length} / {r.height}</td>
                      <td className="py-2 pr-2 text-right tabular-nums text-red-600">{r.deduction_qty > 0 ? `-${r.deduction_qty}` : '—'}</td>
                      <td className={`py-2 pr-2 text-right tabular-nums font-bold ${net < 0 ? 'text-red-600' : 'text-zinc-900'}`}>
                        {net} {r.unit}
                      </td>
                      <td className="py-2 pr-2 text-[10px]">
                        {r.photo_url && <a href={r.photo_url} target="_blank" rel="noreferrer" className="mr-1.5 text-blue-600 underline">Foto</a>}
                        {r.document_url && <a href={r.document_url} target="_blank" rel="noreferrer" className="text-blue-600 underline">Belge</a>}
                        {!r.photo_url && !r.document_url && '—'}
                      </td>
                      <td className="py-2 pr-2 text-[10px] text-zinc-600">
                        <div>H: {r.prepared_by || '—'}</div>
                        <div>O: {r.approved_by || '—'}</div>
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {r.approval_status === 'onaylandi' ? (
                            <Badge className="bg-emerald-600 text-white">Onaylı</Badge>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => approveRow(r)}>
                              <HugeiconsIcon icon={CheckmarkBadge01Icon} size={12} className="mr-1" />
                              Onayla
                            </Button>
                          )}
                          {permissions.canDelete && (
                            <button onClick={() => deleteRow(r.id)} className="p-1 text-zinc-400 hover:text-red-600">
                              <HugeiconsIcon icon={Delete01Icon} size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Widget>

      <Modal open={open} onClose={() => setOpen(false)} panelClassName="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">Yeni Metraj Satırı</h3>
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-[11px] font-medium text-zinc-600">
              Blok
              <select
                value={form.block_id}
                onChange={(e) => {
                  const b = blocks.find((x) => x.id === e.target.value);
                  setForm({ ...form, block_id: e.target.value, block_name: b?.name || '' });
                }}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                <option value="">Seçiniz</option>
                {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Kat
              <select
                value={form.floor_name}
                onChange={(e) => setForm({ ...form, floor_name: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                <option value="">Seçiniz</option>
                {(selectedBlock?.floors ?? ['Bodrum', 'Zemin', '1. Kat', '2. Kat', 'Çatı']).map((fl) => (
                  <option key={fl} value={fl}>{fl}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Mahal
              <input value={form.mahal_name} onChange={(e) => setForm({ ...form, mahal_name: e.target.value })} placeholder="Salon, Daire 1..." className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Poz No
              <input value={form.poz_no} onChange={(e) => setForm({ ...form, poz_no: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Ölçü Tipi
              <select
                value={form.measurement_type}
                onChange={(e) => setForm({ ...form, measurement_type: e.target.value as keyof typeof MEASUREMENT_TYPE_LABELS })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                {Object.entries(MEASUREMENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Birim
              <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="col-span-2 sm:col-span-3 text-[11px] font-medium text-zinc-600">
              İmalat Açıklaması
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] text-zinc-600">Adet <input type="number" value={form.adet} onChange={(e) => setForm({ ...form, adet: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            <label className="text-[11px] text-zinc-600">Benzer <input type="number" value={form.benzer} onChange={(e) => setForm({ ...form, benzer: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            <label className="text-[11px] text-zinc-600">En <input type="number" step="0.01" value={form.width} onChange={(e) => setForm({ ...form, width: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            <label className="text-[11px] text-zinc-600">Boy <input type="number" step="0.01" value={form.length} onChange={(e) => setForm({ ...form, length: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            <label className="text-[11px] text-zinc-600">Yükseklik <input type="number" step="0.01" value={form.height} onChange={(e) => setForm({ ...form, height: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            <label className="text-[11px] text-zinc-600">Eksiltme (Minha) <input type="number" step="0.01" value={form.deduction_qty} onChange={(e) => setForm({ ...form, deduction_qty: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            {(form.measurement_type === 'tutanak' || form.measurement_type === 'yuzde' || form.measurement_type === 'iscilik' || form.measurement_type === 'agirlik') && (
              <label className="text-[11px] text-zinc-600">
                Doğrudan Miktar
                <input type="number" step="0.01" value={form.manual_qty} onChange={(e) => setForm({ ...form, manual_qty: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
            )}
            <label className="text-[11px] text-zinc-600">Fotoğraf URL <input value={form.photo_url} onChange={(e) => setForm({ ...form, photo_url: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
            <label className="text-[11px] text-zinc-600">Belge URL <input value={form.document_url} onChange={(e) => setForm({ ...form, document_url: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-red-700">
            <input type="checkbox" checked={form.is_deduction} onChange={(e) => setForm({ ...form, is_deduction: e.target.checked })} />
            Negatif metraj / eksiltme satırı olarak kaydet
          </label>
          <div className="flex items-center justify-between rounded-xl bg-zinc-900 px-4 py-2.5 text-xs text-white">
            <span>Hesaplanan Net Miktar</span>
            <strong className={`text-sm ${previewQty < 0 ? 'text-red-400' : 'text-amber-400'}`}>
              {previewQty} {form.unit}
            </strong>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
            <Button onClick={saveRow}>Kaydet</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
