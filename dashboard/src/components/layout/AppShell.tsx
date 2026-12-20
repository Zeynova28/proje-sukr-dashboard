'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { Sidebar, type DashboardTab } from './Sidebar';
import { Header } from './Header';
import type { Profile, Project } from '@/lib/supabase';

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
  profile?: Profile | null;
  onSignOut?: () => void;
  headerAction?: ReactNode;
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
  profile,
  onSignOut,
  headerAction,
  children,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    const isDark = saved === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const id = setTimeout(() => setDark(isDark), 0);
    return () => clearTimeout(id);
  }, []);

  const toggleDark = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  };

  return (
    <div
      className={`min-h-screen bg-[#f4f6fa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 transition-[padding] duration-300 ${
        collapsed ? 'lg:pl-[76px]' : 'lg:pl-[296px]'
      }`}
    >
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        dark={dark}
        onToggleDark={toggleDark}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        projects={projects}
        projectId={projectId}
        onSelectProject={onSelectProject}
        onCreateProject={onCreateProject}
        onDeleteProject={onDeleteProject}
        profile={profile}
        onSignOut={onSignOut}
      />
      <Header
        title={title}
        subtitle={subtitle}
        dark={dark}
        onToggleDark={toggleDark}
        onOpenSidebar={() => setSidebarOpen(true)}
        projects={projects}
        projectId={projectId}
        onSelectProject={onSelectProject}
        profile={profile}
        onSignOut={onSignOut}
        headerAction={headerAction}
      />
      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-4 sm:px-6">
        {children}
      </main>
    </div>
  );
}
