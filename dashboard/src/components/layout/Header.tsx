'use client';

import { Menu, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onOpenSidebar: () => void;
  onCreateProject: () => void;
}

export function Header({ title, subtitle, onOpenSidebar, onCreateProject }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 backdrop-blur sm:px-6">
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
          <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-950 sm:text-base">
            {title}
          </h1>
          {subtitle && <p className="truncate text-[11px] text-zinc-500">{subtitle}</p>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button variant="default" size="sm" onClick={onCreateProject} className="hidden sm:inline-flex">
          <Plus className="h-3.5 w-3.5" />
          Yeni Proje
        </Button>
      </div>
    </header>
  );
}
