'use client';

import { Suspense, use, useEffect, useState } from 'react';
import { supabase, type Material } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { MaterialForm } from '@/components/materials/MaterialForm';
import { Card } from '@/components/ui/card';

export default function EditMaterialPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense>
      <EditMaterialInner params={params} />
    </Suspense>
  );
}

function EditMaterialInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [material, setMaterial] = useState<Material | null>(null);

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
      title="Malzeme Kartını Düzenle"
      subtitle={material?.name}
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Malzeme Listesi', href: '/materials' },
        { label: material?.code ?? 'Düzenle' },
      ]}
    >
      {({ projectId }) =>
        !material ? (
          <Card className="p-8 text-center text-xs text-zinc-500">Yükleniyor...</Card>
        ) : (
          <MaterialForm projectId={projectId} existing={material} />
        )
      }
    </MaterialsShell>
  );
}
