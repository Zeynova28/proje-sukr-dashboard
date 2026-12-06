'use client';

import { Suspense, use, useEffect, useState } from 'react';
import { supabase, type Warehouse, type WarehouseLocation } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon } from '@hugeicons/core-free-icons';

export default function WarehouseLocationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense>
      <WarehouseLocationsInner params={params} />
    </Suspense>
  );
}

function WarehouseLocationsInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [warehouse, setWarehouse] = useState<Warehouse | null>(null);
  const [locations, setLocations] = useState<WarehouseLocation[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [storageType, setStorageType] = useState('raf');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [wRes, lRes] = await Promise.all([
      supabase.from('warehouses').select('*').eq('id', id).single(),
      supabase.from('warehouse_locations').select('*').eq('warehouse_id', id).order('code'),
    ]);
    if (wRes.data) setWarehouse(wRes.data as Warehouse);
    setLocations((lRes.data ?? []) as WarehouseLocation[]);
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await supabase.from('warehouse_locations').insert({
        warehouse_id: id,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        storage_type: storageType,
      });
      setCode('');
      setName('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <MaterialsShell
      title={`${warehouse?.name ?? 'Depo'} — Lokasyonlar`}
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Depolar', href: '/warehouses' },
        { label: warehouse?.code ?? 'Depo', href: `/warehouses/${id}` },
        { label: 'Lokasyonlar' },
      ]}
    >
      {() => (
        <div className="space-y-5">
          <Card className="p-4">
            <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3 text-xs">
              <div className="w-32">
                <label className="mb-1 block font-medium">Lokasyon Kodu *</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="RAF-A1"
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                />
              </div>
              <div className="min-w-[200px] flex-1">
                <label className="mb-1 block font-medium">Lokasyon Adı *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="A Koridoru 1. Raf"
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div className="w-36">
                <label className="mb-1 block font-medium">Tip</label>
                <select
                  value={storageType}
                  onChange={(e) => setStorageType(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                >
                  <option value="raf">Raf</option>
                  <option value="alan">Açık Alan</option>
                  <option value="koridor">Koridor</option>
                  <option value="bolme">Bölme</option>
                </select>
              </div>
              <Button type="submit" variant="default" size="sm" disabled={saving} className="h-9">
                <HugeiconsIcon icon={Add01Icon} size={14} /> Lokasyon Ekle
              </Button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Kod</th>
                  <th className="px-4 py-2.5">Lokasyon Adı</th>
                  <th className="px-4 py-2.5">Tip</th>
                  <th className="px-4 py-2.5">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {locations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                      Henüz lokasyon eklenmedi.
                    </td>
                  </tr>
                ) : (
                  locations.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-mono text-zinc-500">{l.code}</td>
                      <td className="px-4 py-2.5 font-medium">{l.name}</td>
                      <td className="px-4 py-2.5">{l.storage_type}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={l.is_active ? 'success' : 'secondary'}>
                          {l.is_active ? 'Aktif' : 'Pasif'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </MaterialsShell>
  );
}
