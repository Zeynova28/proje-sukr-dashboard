import Link from 'next/link';
import { ERP_MODULES, ERP_MODULE_MAP, type ErpModuleKey } from '@/lib/erpModules';
import { ErpModuleView } from '@/components/erp/ErpModuleView';
import { HakedisView } from '@/components/hakedis/HakedisView';
import { Widget } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

// Modül görünümü üst seviyede URL slug'ına bağlı olarak ayrıldığı için engellemeli rotaya izin verilir.
export const instant = false;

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

  if (!config) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 p-4">
        <Widget className="w-full max-w-md text-center">
          <Badge variant="warning">Geliştirme Aşamasında</Badge>
          <h1 className="mt-3 text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            Henüz Oluşturulmadı
          </h1>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-mono font-medium">/moduller/{slug}</span> modülü henüz
            oluşturulmadı. Çok yakında aktif olacaktır.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href="/panel">
              <Button variant="default" size="sm">
                Panele Dön
              </Button>
            </Link>
          </div>
        </Widget>
      </div>
    );
  }

  if (slug === 'hakedis') {
    return <HakedisView />;
  }

  return <ErpModuleView config={config} />;
}
