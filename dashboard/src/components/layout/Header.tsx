'use client';

import { type ReactNode } from 'react';
import { Bell, Building2, ChevronDown, Menu, Moon, Search, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Profile, Project } from '@/lib/supabase';

interface HeaderProps {
  title: string;
  subtitle?: string;
  dark: boolean;
  onToggleDark: () => void;
  onOpenSidebar: () => void;
  projects: Project[];
  projectId: string | null;
  onSelectProject: (id: string) => void;
  profile?: Profile | null;
  headerAction?: ReactNode;
}

export function Header({
  dark,
  onToggleDark,
  onOpenSidebar,
  projects,
  projectId,
  onSelectProject,
  headerAction,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          onClick={onOpenSidebar}
          className="lg:hidden shrink-0 h-9 w-9"
          aria-label="Menüyü aç"
        >
          <Menu className="h-4 w-4" />
        </Button>

        {/* Proje Seçici Dropdown (Görseldeki Üst Sol Seçici) */}
        <div className="relative flex items-center">
          <Building2 className="pointer-events-none absolute left-2.5 h-4 w-4 text-blue-600 dark:text-blue-400" />
          <select
            value={projectId ?? ''}
            onChange={(e) => onSelectProject(e.target.value)}
            aria-label="Aktif Proje"
            className="h-9 min-w-[200px] max-w-[300px] appearance-none rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-800 pl-8 pr-8 text-xs font-semibold text-slate-800 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 cursor-pointer"
          >
            {projects.length === 0 && <option value="">Henüz proje yok</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {headerAction}

        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleDark}
          className="lg:hidden h-8 w-8"
          aria-label="Tema değiştir"
        >
          {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </Button>

        <button
          type="button"
          aria-label="Ara"
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/60 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer"
        >
          <Search className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label="Bildirimler"
          className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/60 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-zinc-900" />
        </button>
      </div>
    </header>
  );
}
