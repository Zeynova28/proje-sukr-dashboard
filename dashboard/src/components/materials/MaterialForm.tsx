'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  supabase,
  type Material,
  type MaterialCategory,
  type MaterialUnit,
  type Warehouse,
} from '@/lib/supabase';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function MaterialForm({
  projectId,
  existing,
}: {
  projectId: string | null;
  existing?: Material | null;
}) {
  const router = useRouter();
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [units, setUnits] = useState<MaterialUnit[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState(existing?.code ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [categoryId, setCategoryId] = useState(existing?.category_id ?? '');
  const [materialType, setMaterialType] = useState<Material['material_type']>(
    existing?.material_type ?? 'sarfi'
  );
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [barcode, setBarcode] = useState(existing?.barcode ?? '');
  const [baseUnitId, setBaseUnitId] = useState(existing?.base_unit_id ?? '');
  const [altUnitId, setAltUnitId] = useState(existing?.alt_unit_id ?? '');
  const [conversionFactor, setConversionFactor] = useState(
    String(existing?.conversion_factor ?? 1)
  );
  const [minStock, setMinStock] = useState(String(existing?.min_stock ?? 0));
  const [criticalLevel, setCriticalLevel] = useState(String(existing?.critical_level ?? 0));
  const [defaultWarehouseId, setDefaultWarehouseId] = useState(
    existing?.default_warehouse_id ?? ''
  );
  const [trackLot, setTrackLot] = useState(existing?.track_lot ?? false);
  const [requireQc, setRequireQc] = useState(existing?.require_qc ?? false);
  const [defaultSupplier, setDefaultSupplier] = useState(existing?.default_supplier ?? '');
  const [costCode, setCostCode] = useState(existing?.cost_code ?? '');
  const [isActive, setIsActive] = useState(existing?.is_active ?? true);

  useEffect(() => {
    if (!projectId) return;
    Promise.all([
      supabase.from('material_categories').select('*').eq('is_active', true),
      supabase.from('material_units').select('*').eq('is_active', true),
      supabase.from('warehouses').select('*').eq('project_id', projectId).eq('is_active', true),
    ]).then(([cRes, uRes, wRes]) => {
      setCategories((cRes.data ?? []) as MaterialCategory[]);
      const uList = (uRes.data ?? []) as MaterialUnit[];
      setUnits(uList);
      if (!existing && uList.length > 0 && !baseUnitId) {
        setBaseUnitId(uList[0].id);
      }
      setWarehouses((wRes.data ?? []) as Warehouse[]);
    });
  }, [projectId, existing, baseUnitId]);

  const submit = async (e: React.FormEvent, createAnother = false) => {
    e.preventDefault();
    if (!projectId) return;
    setError(null);
    const factor = Number(conversionFactor.replace(',', '.'));
    if (!Number.isFinite(factor) || factor <= 0) {
      setError('Dönüşüm katsayısı 0 dan büyük olmalıdır.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        project_id: projectId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || null,
        category_id: categoryId || null,
        material_type: materialType,
        brand: brand.trim() || null,
        barcode: barcode.trim() || null,
        base_unit_id: baseUnitId || null,
        alt_unit_id: altUnitId || null,
        conversion_factor: factor,
        min_stock: Math.max(0, Number(minStock) || 0),
        critical_level: Math.max(0, Number(criticalLevel) || 0),
        default_warehouse_id: defaultWarehouseId || null,
        track_lot: trackLot,
        require_qc: requireQc,
        default_supplier: defaultSupplier.trim() || null,
        cost_code: costCode.trim() || null,
        is_active: isActive,
      };
      if (existing) {
        const { error: err } = await supabase.from('materials').update(payload).eq('id', existing.id);
        if (err) throw err;
        router.push(`/materials/${existing.id}`);
      } else {
        const { data, error: err } = await supabase
          .from('materials')
          .insert(payload)
          .select()
          .single();
        if (err) throw err;
        if (createAnother) {
          setCode('');
          setName('');
          setDescription('');
          setBarcode('');
        } else {
          router.push(`/materials/${(data as Material).id}`);
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => submit(e, false)} className="space-y-5 text-xs">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Temel Bilgiler */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">1. Temel Bilgiler</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-medium">Malzeme Kodu *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="MLZ-001"
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium">Malzeme Adı *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Ø12 Nervürlü İnşaat Demiri"
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block font-medium">Kategori</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            >
              <option value="">Seçiniz</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Malzeme Tipi</label>
            <select
              value={materialType}
              onChange={(e) => setMaterialType(e.target.value as Material['material_type'])}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            >
              <option value="sarfi">Sarf Malzemesi</option>
              <option value="demirbas">Demirbaş</option>
              <option value="yari_mamul">Yarı Mamul</option>
              <option value="hizmet">Hizmet</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Marka</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">Barkod / QR</label>
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
        </div>
      </Card>

      {/* Birim & Stok Politikası */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">2. Birim ve Stok Politikası</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-medium">Ana Birim</label>
            <select
              value={baseUnitId}
              onChange={(e) => setBaseUnitId(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Alternatif Birim</label>
            <select
              value={altUnitId}
              onChange={(e) => setAltUnitId(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            >
              <option value="">Yok</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Dönüşüm Katsayısı</label>
            <input
              type="text"
              value={conversionFactor}
              onChange={(e) => setConversionFactor(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-medium">Minimum Stok</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">Kritik Seviye</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={criticalLevel}
              onChange={(e) => setCriticalLevel(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">Varsayılan Depo</label>
            <select
              value={defaultWarehouseId}
              onChange={(e) => setDefaultWarehouseId(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            >
              <option value="">Seçiniz</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-5 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={trackLot} onChange={(e) => setTrackLot(e.target.checked)} />
            <span>Lot / Parti Takibi Zorunlu</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={requireQc} onChange={(e) => setRequireQc(e.target.checked)} />
            <span>Mal Kabulde Kalite Kontrol Zorunlu</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>Aktif Kart</span>
          </label>
        </div>
      </Card>

      {/* Satın Alma & Maliyet */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">3. Satın Alma ve Maliyet</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium">Varsayılan Tedarikçi</label>
            <input
              type="text"
              value={defaultSupplier}
              onChange={(e) => setDefaultSupplier(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">Maliyet Kodu / Masraf Merkezi</label>
            <input
              type="text"
              value={costCode}
              onChange={(e) => setCostCode(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => router.back()}>
          Vazgeç
        </Button>
        {!existing && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={(e) => submit(e, true)}
          >
            Kaydet ve Yeni
          </Button>
        )}
        <Button type="submit" variant="default" size="sm" disabled={saving}>
          {saving ? 'Kaydediliyor...' : 'Kaydet'}
        </Button>
      </div>
    </form>
  );
}
