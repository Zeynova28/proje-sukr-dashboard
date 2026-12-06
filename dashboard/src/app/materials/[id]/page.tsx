'use client';

import { Suspense, use, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, type Material } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { HugeiconsIcon } from '@hugeicons/react';
import { Package01Icon, PencilEdit01Icon } from '@hugeicons/core-free-icons';

export default function MaterialDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense>
      <MaterialDetailInner params={params} />
    </Suspense>
  );
}

function MaterialDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [material, setMaterial] = useState<Material | null>(null);
  const [tab, setTab] = useState<'overview' | 'stock' | 'movements' | 'history'>('overview');

  useEffect(() => {
    supabase
      .from('materials')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) setMaterial(data as Material);
      });
  }, [id]);

  return (
    <MaterialsShell
      title={material?.name ?? 'Malzeme Detayı'}
      subtitle={material ? `Kod: ${material.code}` : undefined}
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Malzeme Listesi', href: '/materials' },
        { label: material?.code ?? 'Detay' },
      ]}
      headerAction={
        material ? (
          <Link href={`/materials/${material.id}/edit`}>
            <Button variant="default" size="sm">
              <HugeiconsIcon icon={PencilEdit01Icon} size={14} />
              Düzenle
            </Button>
          </Link>
        ) : undefined
      }
    >
      {() =>
        !material ? (
          <Card className="p-8 text-center text-xs text-zinc-500">Malzeme yükleniyor...</Card>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Widget index={0} className="!p-4">
                <WidgetHeader
                  icon={<HugeiconsIcon icon={Package01Icon} size={15} />}
                  title="Durum"
                  tint={material.is_active ? 'green' : 'zinc'}
                  extra={
                    <Badge variant={material.is_active ? 'success' : 'secondary'}>
                      {material.is_active ? 'Aktif' : 'Pasif'}
                    </Badge>
                  }
                />
              </Widget>
              <Widget index={1} className="!p-4">
                <WidgetHeader
                  title="Minimum Stok"
                  subtitle="Politika"
                  extra={<span className="font-mono text-lg font-bold">{Number(material.min_stock)}</span>}
                />
              </Widget>
              <Widget index={2} className="!p-4">
                <WidgetHeader
                  title="Kritik Seviye"
                  subtitle="Uyarı eşiği"
                  extra={<span className="font-mono text-lg font-bold">{Number(material.critical_level)}</span>}
                />
              </Widget>
              <Widget index={3} className="!p-4">
                <WidgetHeader
                  title="Lot / Kalite"
                  subtitle={material.track_lot ? 'Lot zorunlu' : 'Standart'}
                  extra={
                    <Badge variant={material.require_qc ? 'warning' : 'secondary'}>
                      {material.require_qc ? 'KK Zorunlu' : 'Standart'}
                    </Badge>
                  }
                />
              </Widget>
            </div>

            <div className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
              {(
                [
                  { id: 'overview', label: 'Genel Bakış' },
                  { id: 'stock', label: 'Stok Durumu (Faz 2)' },
                  { id: 'movements', label: 'Stok Hareketleri (Faz 2)' },
                  { id: 'history', label: 'İşlem Geçmişi' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`border-b-2 px-3.5 py-2 text-xs font-medium cursor-pointer ${
                    tab === t.id
                      ? 'border-zinc-900 text-zinc-950 dark:border-zinc-100 dark:text-zinc-50'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'overview' && (
              <Card className="p-5 text-xs space-y-3">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <span className="text-zinc-500">Malzeme Kodu:</span>{' '}
                    <strong className="font-mono">{material.code}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">Marka:</span>{' '}
                    <strong>{material.brand || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">Barkod:</span>{' '}
                    <strong className="font-mono">{material.barcode || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">Varsayılan Tedarikçi:</span>{' '}
                    <strong>{material.default_supplier || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">Maliyet Kodu:</span>{' '}
                    <strong className="font-mono">{material.cost_code || '—'}</strong>
                  </div>
                </div>
              </Card>
            )}

            {tab !== 'overview' && (
              <Card className="p-8 text-center text-xs text-zinc-500">
                Bu sekme Faz 2 (Stok Hareketleri ve Bakiye) ile aktif olacaktır.
              </Card>
            )}
          </div>
        )
      }
    </MaterialsShell>
  );
}
