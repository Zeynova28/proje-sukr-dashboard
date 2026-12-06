'use client';

import { Suspense, use, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, type Warehouse, type WarehouseLocation } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function WarehouseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense>
      <WarehouseDetailInner params={params} />
    </Suspense>
  );
}

function WarehouseDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [warehouse, setWarehouse] = useState<Warehouse | null>(null);
  const [locations, setLocations] = useState<WarehouseLocation[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from('warehouses').select('*').eq('id', id).single(),
      supabase.from('warehouse_locations').select('*').eq('warehouse_id', id).order('code'),
    ]).then(([wRes, lRes]) => {
      if (wRes.data) setWarehouse(wRes.data as Warehouse);
      setLocations((lRes.data ?? []) as WarehouseLocation[]);
    });
  }, [id]);

  return (
    <MaterialsShell
      title={warehouse?.name ?? 'Depo Detayı'}
      subtitle={warehouse ? `Kod: ${warehouse.code} · Sorumlu: ${warehouse.manager_name || '—'}` : undefined}
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Depolar', href: '/warehouses' },
        { label: warehouse?.code ?? 'Detay' },
      ]}
      headerAction={
        <Link href={`/warehouses/${id}/locations`}>
          <Button variant="default" size="sm">
            Lokasyonları Yönet ({locations.length})
          </Button>
        </Link>
      }
    >
      {() => (
        <Card className="p-5 text-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Depo Lokasyonları</h2>
            <Badge variant={warehouse?.is_active ? 'success' : 'secondary'}>
              {warehouse?.is_active ? 'Aktif' : 'Pasif'}
            </Badge>
          </div>
          {locations.length === 0 ? (
            <p className="text-zinc-500">
              Bu depoda henüz raf/bölme lokasyonu yok. Sağ üstteki{' '}
              <strong>Lokasyonları Yönet</strong> butonundan ekleyebilirsiniz.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex items-center justify-between"
                >
                  <div>
                    <div className="font-mono text-[11px] text-zinc-500">{loc.code}</div>
                    <div className="font-medium">{loc.name}</div>
                  </div>
                  <Badge variant="outline">{loc.storage_type || 'raf'}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </MaterialsShell>
  );
}
