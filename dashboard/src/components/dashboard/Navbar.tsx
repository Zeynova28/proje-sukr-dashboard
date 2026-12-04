'use client';

import { HardHat, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Project } from '@/lib/supabase';

interface NavbarProps {
  projects: Project[];
  projectId: string | null;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onDeleteProject: () => void;
}

export function Navbar({
  projects,
  projectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-900 text-white">
            <HardHat className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="text-sm font-semibold tracking-tight text-zinc-950">Şantiye Paneli</span>
            <span className="hidden text-xs text-zinc-500 sm:block">Proje & İmalat Takibi</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={projectId ?? ''}
            onChange={(e) => onSelectProject(e.target.value)}
            className="h-8 max-w-[240px] rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
          >
            {projects.length === 0 && <option value="">Henüz proje yok</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {projectId && (
            <Button variant="outline" size="icon" onClick={onDeleteProject} title="Projeyi sil">
              <Trash2 className="h-3.5 w-3.5 text-zinc-500 hover:text-red-600" />
            </Button>
          )}

          <Button variant="default" size="sm" onClick={onCreateProject}>
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Yeni Proje</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
