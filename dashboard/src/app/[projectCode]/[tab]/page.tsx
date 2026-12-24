import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { DashboardView } from '@/components/dashboard/DashboardView';
import type { DashboardTab } from '@/components/layout/Sidebar';

const SLUG_TO_TAB: Record<string, DashboardTab> = {
  overview: 'overview',
  panel: 'panel',
  gorevler: 'tasks',
  tasks: 'tasks',
  destek: 'support',
  support: 'support',
  matris: 'matrix',
  matrix: 'matrix',
  modelleme: 'modeling',
  modeling: 'modeling',
  haftalik: 'weekly',
  weekly: 'weekly',
  sozlesmeler: 'contracts',
  contracts: 'contracts',
  maliyet: 'cost',
  cost: 'cost',
  'satin-alma': 'procurement',
  procurement: 'procurement',
  ajanda: 'agenda',
  agenda: 'agenda',
  ajans: 'agency',
  agency: 'agency',
};

async function ProjectTabContent({
  params,
}: {
  params: Promise<{ projectCode: string; tab: string }>;
}) {
  const { projectCode, tab } = await params;
  const activeTab = SLUG_TO_TAB[tab];
  if (!activeTab || !/^\d{6,}$/.test(projectCode)) {
    notFound();
  }
  return <DashboardView activeTab={activeTab} projectCode={projectCode} />;
}

export default function ProjectTabPage({
  params,
}: {
  params: Promise<{ projectCode: string; tab: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 text-xs text-zinc-500">
          Proje yükleniyor...
        </div>
      }
    >
      <ProjectTabContent params={params} />
    </Suspense>
  );
}
