import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ERP_MODULES, ERP_MODULE_MAP, type ErpModuleKey } from '@/lib/erpModules';
import { ErpModuleView } from '@/components/erp/ErpModuleView';

export function generateStaticParams() {
  return ERP_MODULES.map((m) => ({ slug: m.key }));
}

async function ModuleDynamicContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const config = ERP_MODULE_MAP[slug as ErpModuleKey];
  if (!config) notFound();
  return <ErpModuleView config={config} />;
}

export default function ModuleDynamicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-xs text-zinc-500">
          Modül yükleniyor...
        </div>
      }
    >
      <ModuleDynamicContent params={params} />
    </Suspense>
  );
}
