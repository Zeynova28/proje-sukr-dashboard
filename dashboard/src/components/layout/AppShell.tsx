'use client';

import { type ReactNode, useState } from 'react';
import { Sidebar, type DashboardTab } from './Sidebar';
import { Header } from './Header';
import type { Project } from '@/lib/supabase';

interface AppShellProps {
  title: string;
  subtitle?: string;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  projects: Project[];
  projectId: string | null;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onDeleteProject: () => void;
  children: ReactNode;
}

export function AppShell({
  title,
  subtitle,
  activeTab,
  onSelectTab,
  projects,
  projectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  children,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-950 lg:pl-64">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        projects={projects}
        projectId={projectId}
        onSelectProject={onSelectProject}
        onCreateProject={onCreateProject}
        onDeleteProject={onDeleteProject}
      />
      <Header
        title={title}
        subtitle={subtitle}
        onOpenSidebar={() => setSidebarOpen(true)}
        onCreateProject={onCreateProject}
      />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
