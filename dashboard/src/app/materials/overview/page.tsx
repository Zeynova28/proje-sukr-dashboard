'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Building01Icon,
  Layers01Icon,
  Package01Icon,
  RulerIcon,
} from '@hugeicons/core-free-icons';
import { supabase, type Material, type MaterialCategory, type Warehouse } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function MaterialsOverviewPage() {
  return (
    <MaterialsShell
      title="Malzeme ve Stok Yönetimi"
      breadcrumbs={[{ label: 'Panel', href: '/panel' }, { label: 'Malzeme ve Stok Yönetimi' }]}
      headerAction={
        <div className="flex items-center gap-2">
          <Link href="/materials/new">
            <Button variant="default" size="sm">
              <HugeiconsIcon icon={Add01Icon} size={14} />
              Yeni Malzeme
            </Button>
          </Link>
        </div>
      }
    >
      {({ projectId }) => <OverviewContent projectId={projectId} />}
    </MaterialsShell>
  );
}

function OverviewContent({ projectId }: { projectId: string | null }) {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  useEffect(() => {
    if (!projectId) return;
    Promise.all([
      supabase.from('materials').select('*').eq('project_id', projectId),
      supabase.from('material_categories').select('*'),
      supabase.from('warehouses').select('*').eq('project_id', projectId),
    ]).then(([mRes, cRes, wRes]) => {
      setMaterials((mRes.data ?? []) as Material[]);
      setCategories((cRes.data ?? []) as MaterialCategory[]);
      setWarehouses((wRes.data ?? []) as Warehouse[]);
    });
  }, [projectId]);

  const activeMat = materials.filter((m) => m.is_active).length;
  const activeWh = warehouses.filter((w) => w.is_active).length;

  const quickLinks = [
    {
      href: '/materials',
      title: 'Malzeme Listesi',
      sub: `${materials.length} kayıtlı kart`,
      icon: Package01Icon,
      tint: 'orange' as const,
      desc: 'Malzeme kartları, teknik özellikler, stok politikaları ve birim tanımları.',
    },
    {
      href: '/warehouses',
      title: 'Depolar ve Lokasyonlar',
      sub: `${activeWh} aktif depo`,
      icon: Building01Icon,
      tint: 'blue' as const,
      desc: 'Ana depo, saha deposu, blok, karantina ve iade depoları ile raf/alan lokasyonları.',
    },
    {
      href: '/materials/categories',
      title: 'Kategoriler',
      sub: `${categories.length} kategori`,
      icon: Layers01Icon,
      tint: 'purple' as const,
      desc: 'Ana ve alt kategori ağacı ile kategori bazlı teknik alan şablonları.',
    },
    {
      href: '/materials/units',
      title: 'Birimler ve Dönüşümler',
      sub: 'Standart ölçüm birimleri',
      icon: RulerIcon,
      tint: 'green' as const,
      desc: 'Adet, kg, ton, m, m², m³ birimleri ve dönüşüm katsayıları (1 ton = 1.000 kg).',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Widget index={0} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Package01Icon} size={15} />}
            title="Aktif Malzeme Çeşidi"
            subtitle="Kayıtlı malzeme kartı"
            tint="orange"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={activeMat} />
              </span>
            }
          />
        </Widget>
        <Widget index={1} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
            title="Aktif Depo"
            subtitle="Proje depoları"
            tint="blue"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={activeWh} />
              </span>
            }
          />
        </Widget>
        <Widget index={2} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Layers01Icon} size={15} />}
            title="Kategori Sayısı"
            subtitle="Ana & alt kategoriler"
            tint="purple"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={categories.length} />
              </span>
            }
          />
        </Widget>
        <Widget index={3} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={RulerIcon} size={15} />}
            title="Faz Durumu"
            subtitle="Faz 1: Temel Tanımlar"
            tint="green"
            extra={<Badge variant="success">Aktif</Badge>}
          />
        </Widget>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {quickLinks.map((q, idx) => (
          <Link key={q.href} href={q.href} className="block">
            <Widget index={idx} pressable className="h-full">
              <WidgetHeader
                icon={<HugeiconsIcon icon={q.icon} size={15} />}
                title={q.title}
                subtitle={q.sub}
                tint={q.tint}
              />
              <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">{q.desc}</p>
            </Widget>
          </Link>
        ))}
      </div>
    </div>
  );
}
