'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { Sidebar, type DashboardTab } from './Sidebar';
import { Header } from './Header';
import { findCategoryForTab } from '@/lib/navCategories';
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

  const activeCategory = findCategoryForTab(activeTab);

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
        {/* monday.com tarzı sayfa içi yatay sekme çubuğu */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 pb-0">
          {activeCategory.tabs.map((tab) => {
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isTabActive
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
                {isTabActive && (
                  <span
                    className="absolute inset-x-1 bottom-0 h-[2.5px] rounded-t-full"
                    style={{ backgroundColor: activeCategory.dotColor }}
                  />
                )}
              </button>
            );
          })}
        </div>
        {children}
      </main>
    </div>
  );
}
