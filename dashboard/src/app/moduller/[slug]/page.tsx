import { notFound } from 'next/navigation';
import { ERP_MODULES, ERP_MODULE_MAP, type ErpModuleKey } from '@/lib/erpModules';
import { ErpModuleView } from '@/components/erp/ErpModuleView';

export function generateStaticParams() {
  return ERP_MODULES.map((m) => ({ slug: m.key }));
}

export default async function ModuleDynamicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const config = ERP_MODULE_MAP[slug as ErpModuleKey];
  if (!config) notFound();
  return <ErpModuleView config={config} />;
}
