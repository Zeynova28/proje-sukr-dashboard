'use client';

import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { MaterialForm } from '@/components/materials/MaterialForm';

export default function NewMaterialPage() {
  return (
    <MaterialsShell
      title="Yeni Malzeme Kartı"
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Malzeme Listesi', href: '/materials' },
        { label: 'Yeni Malzeme' },
      ]}
    >
      {({ projectId }) => <MaterialForm projectId={projectId} />}
    </MaterialsShell>
  );
}
