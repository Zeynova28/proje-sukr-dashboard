'use client';

import { useEffect, useState } from 'react';
import { supabase, type MaterialUnit, type MaterialUnitConversion } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function MaterialUnitsPage() {
  const [units, setUnits] = useState<MaterialUnit[]>([]);
  const [conversions, setConversions] = useState<MaterialUnitConversion[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from('material_units').select('*').order('code'),
      supabase.from('material_unit_conversions').select('*'),
    ]).then(([uRes, cRes]) => {
      setUnits((uRes.data ?? []) as MaterialUnit[]);
      setConversions((cRes.data ?? []) as MaterialUnitConversion[]);
    });
  }, []);

  const unitMap = new Map(units.map((u) => [u.id, `${u.name} (${u.symbol})`]));

  return (
    <MaterialsShell
      title="Birimler ve Dönüşümler"
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Birimler' },
      ]}
    >
      {() => (
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
              Tanımlı Ölçüm Birimleri ({units.length})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Kod</th>
                  <th className="px-4 py-2.5">Birim Adı</th>
                  <th className="px-4 py-2.5">Sembol</th>
                  <th className="px-4 py-2.5">Tür</th>
                  <th className="px-4 py-2.5">Hassasiyet</th>
                  <th className="px-4 py-2.5">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-mono text-zinc-500">{u.code}</td>
                    <td className="px-4 py-2.5 font-medium">{u.name}</td>
                    <td className="px-4 py-2.5 font-mono">{u.symbol}</td>
                    <td className="px-4 py-2.5 text-zinc-500">{u.unit_type}</td>
                    <td className="px-4 py-2.5 font-mono">{u.precision}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={u.is_active ? 'success' : 'secondary'}>
                        {u.is_active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
              Birim Dönüşümleri ({conversions.length})
            </div>
            <div className="p-4 text-xs text-zinc-500">
              {conversions.length === 0
                ? 'Özel dönüşüm kuralı henüz eklenmedi (Malzeme kartı üzerinde alternatif birim dönüşümü tanımlanabilir).'
                : conversions.map((c) => (
                    <div key={c.id} className="py-1">
                      1 {unitMap.get(c.from_unit_id)} = {Number(c.factor)} {unitMap.get(c.to_unit_id)}
                    </div>
                  ))}
            </div>
          </Card>
        </div>
      )}
    </MaterialsShell>
  );
}
