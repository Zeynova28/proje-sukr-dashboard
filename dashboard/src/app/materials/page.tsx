'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, Package01Icon, Search01Icon } from '@hugeicons/core-free-icons';
import {
  supabase,
  type Material,
  type MaterialCategory,
  type MaterialUnit,
} from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function MaterialsListPage() {
  return (
    <MaterialsShell
      title="Malzeme Listesi"
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Malzeme Listesi' },
      ]}
      headerAction={
        <Link href="/materials/new">
          <Button variant="default" size="sm">
            <HugeiconsIcon icon={Add01Icon} size={14} />
            Yeni Malzeme
          </Button>
        </Link>
      }
    >
      {({ projectId }) => <MaterialsListContent projectId={projectId} />}
    </MaterialsShell>
  );
}

function MaterialsListContent({ projectId }: { projectId: string | null }) {
  const router = useRouter();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [units, setUnits] = useState<MaterialUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'passive'>('active');

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    Promise.all([
      supabase.from('materials').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
      supabase.from('material_categories').select('*'),
      supabase.from('material_units').select('*'),
    ]).then(([mRes, cRes, uRes]) => {
      setMaterials((mRes.data ?? []) as Material[]);
      setCategories((cRes.data ?? []) as MaterialCategory[]);
      setUnits((uRes.data ?? []) as MaterialUnit[]);
      setLoading(false);
    });
  }, [projectId]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u.symbol])), [units]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return materials.filter((m) => {
      if (statusFilter === 'active' && !m.is_active) return false;
      if (statusFilter === 'passive' && m.is_active) return false;
      if (catFilter !== 'all' && m.category_id !== catFilter) return false;
      if (!q) return true;
      return (
        m.code.toLocaleLowerCase('tr-TR').includes(q) ||
        m.name.toLocaleLowerCase('tr-TR').includes(q) ||
        (m.barcode ?? '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [materials, search, catFilter, statusFilter]);

  const activeCount = materials.filter((m) => m.is_active).length;
  const passiveCount = materials.filter((m) => !m.is_active).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Widget index={0} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Package01Icon} size={15} />}
            title="Aktif Malzeme"
            subtitle="Kullanımdaki kartlar"
            tint="green"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={activeCount} />
              </span>
            }
          />
        </Widget>
        <Widget index={1} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Package01Icon} size={15} />}
            title="Kritik Eşik Tanımlı"
            subtitle="Minimum stok takibi"
            tint="amber"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={materials.filter((m) => Number(m.critical_level) > 0).length} />
              </span>
            }
          />
        </Widget>
        <Widget index={2} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Package01Icon} size={15} />}
            title="Pasif Malzeme"
            subtitle="Arşivlenen kartlar"
            tint="zinc"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={passiveCount} />
              </span>
            }
          />
        </Widget>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <HugeiconsIcon
                icon={Search01Icon}
                size={14}
                className="pointer-events-none absolute left-2.5 top-2.5 text-zinc-400"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Kod, ad veya barkod..."
                className="h-8 w-52 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs"
            >
              <option value="all">Tüm Kategoriler</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="flex gap-1">
              {(['active', 'passive', 'all'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    statusFilter === st
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                  }`}
                >
                  {st === 'active' ? 'Aktif' : st === 'passive' ? 'Pasif' : 'Tümü'}
                </button>
              ))}
            </div>
          </div>

          <Link href="/materials/new">
            <Button variant="default" size="sm">
              <HugeiconsIcon icon={Add01Icon} size={14} />
              Yeni Malzeme
            </Button>
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] font-medium uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Kod</th>
                <th className="px-4 py-2.5">Malzeme Adı</th>
                <th className="px-4 py-2.5">Kategori</th>
                <th className="px-4 py-2.5">Birim</th>
                <th className="px-4 py-2.5 text-right">Min / Kritik</th>
                <th className="px-4 py-2.5">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                    Malzemeler yükleniyor...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                    Henüz malzeme kartı yok. <strong>+ Yeni Malzeme</strong> ile ilk kartı
                    oluşturabilirsiniz.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => router.push(`/materials/${m.id}`)}
                    className="cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-2.5 font-mono text-zinc-500">{m.code}</td>
                    <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                      {m.name}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                      {m.category_id ? catMap.get(m.category_id) ?? '—' : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-zinc-600 dark:text-zinc-400">
                      {m.base_unit_id ? unitMap.get(m.base_unit_id) ?? '—' : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-600 dark:text-zinc-400">
                      {Number(m.min_stock)} / {Number(m.critical_level)}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={m.is_active ? 'success' : 'secondary'}>
                        {m.is_active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
