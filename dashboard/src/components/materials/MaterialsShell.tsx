'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase, type Profile, type Project } from '@/lib/supabase';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { type DashboardTab } from '@/components/layout/Sidebar';

const STORAGE_PROJECT_KEY = 'proje_sukr_project_id';

export interface MaterialsContextValue {
  profile: Profile;
  projects: Project[];
  projectId: string | null;
  activeProject: Project | undefined;
}

export function MaterialsShell({
  title,
  subtitle,
  breadcrumbs,
  activeTab = 'depo',
  headerAction,
  children,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: { label: string; href?: string }[];
  activeTab?: DashboardTab;
  headerAction?: ReactNode;
  children: (ctx: MaterialsContextValue) => ReactNode;
}) {
  return (
    <PlanGuard>
      {(profile) => (
        <MaterialsShellInner
          profile={profile}
          title={title}
          subtitle={subtitle}
          breadcrumbs={breadcrumbs}
          activeTab={activeTab}
          headerAction={headerAction}
        >
          {children}
        </MaterialsShellInner>
      )}
    </PlanGuard>
  );
}

function MaterialsShellInner({
  profile,
  title,
  subtitle,
  breadcrumbs,
  activeTab,
  headerAction,
  children,
}: {
  profile: Profile;
  title: string;
  subtitle?: string;
  breadcrumbs?: { label: string; href?: string }[];
  activeTab: DashboardTab;
  headerAction?: ReactNode;
  children: (ctx: MaterialsContextValue) => ReactNode;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const selectProject = useCallback((id: string | null) => {
    setProjectId(id);
    if (typeof window !== 'undefined') {
      if (id) window.sessionStorage.setItem(STORAGE_PROJECT_KEY, id);
      else window.sessionStorage.removeItem(STORAGE_PROJECT_KEY);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: true });
      const list = (data ?? []) as Project[];
      setProjects(list);
      const saved =
        typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_PROJECT_KEY) : null;
      const chosen = list.find((p) => p.id === saved)?.id ?? list[0]?.id ?? null;
      setProjectId(chosen);
      setReady(true);
    };
    load();
  }, []);

  const navigateTab = (t: DashboardTab) => {
    if (t === 'overview') router.push('/panel');
    else if (t === 'matrix') router.push('/matris');
    else if (t === 'weekly') router.push('/haftalik');
    else if (t === 'contracts') router.push('/sozlesmeler');
    else if (t === 'admin') router.push('/admin');
    else if (t === 'depo') router.push('/materials/overview');
    else router.push(`/moduller/${t}`);
  };

  const activeProject = projects.find((p) => p.id === projectId);

  return (
    <AppShell
      title={title}
      subtitle={subtitle ?? activeProject?.name ?? 'Malzeme ve Stok Yönetimi'}
      activeTab={activeTab}
      onSelectTab={navigateTab}
      projects={projects}
      projectId={projectId}
      onSelectProject={selectProject}
      onCreateProject={() => router.push('/panel')}
      onDeleteProject={() => {}}
      profile={profile}
      headerAction={headerAction}
      onSignOut={async () => {
        await supabase.auth.signOut();
        router.replace('/giris');
      }}
    >
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="inline-flex items-center gap-1.5">
              {i > 0 && <span>/</span>}
              {b.href ? (
                <Link href={b.href} className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  {b.label}
                </Link>
              ) : (
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      {!ready ? (
        <div className="py-12 text-center text-xs text-zinc-500">Proje verileri yükleniyor...</div>
      ) : (
        children({ profile, projects, projectId, activeProject })
      )}
    </AppShell>
  );
}
