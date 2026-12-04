'use client';

import { Menu, Moon, Plus, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface HeaderProps {
  title: string;
  subtitle?: string;
  dark: boolean;
  onToggleDark: () => void;
  onOpenSidebar: () => void;
  onCreateProject: () => void;
}

export function Header({
  title,
  subtitle,
  dark,
  onToggleDark,
  onOpenSidebar,
  onCreateProject,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          onClick={onOpenSidebar}
          className="lg:hidden shrink-0"
          aria-label="Menüyü aç"
        >
          <Menu className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-base">
            {title}
          </h1>
          {subtitle && (
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleDark}
          className="lg:hidden"
          aria-label="Tema değiştir"
        >
          {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </Button>
        <Button variant="default" size="sm" onClick={onCreateProject} className="hidden sm:inline-flex">
          <Plus className="h-3.5 w-3.5" />
          Yeni Proje
        </Button>
      </div>
    </header>
  );
}
