'use client';

import {
  Building2,
  CalendarDays,
  FileSpreadsheet,
  HardHat,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Project } from '@/lib/supabase';

export type DashboardTab = 'overview' | 'matrix' | 'weekly' | 'contracts';

export const NAV_ITEMS: { id: DashboardTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Blok Bazlı İlerleme', icon: Building2 },
  { id: 'matrix', label: 'Blok × Kat Matrisi', icon: Layers },
  { id: 'weekly', label: 'Haftalık Karşılaştırma', icon: CalendarDays },
  { id: 'contracts', label: 'Sözleşmeler & Taşeron', icon: FileSpreadsheet },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  projects: Project[];
  projectId: string | null;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onDeleteProject: () => void;
}

export function Sidebar({
  open,
  onClose,
  activeTab,
  onSelectTab,
  projects,
  projectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
}: SidebarProps) {
  return (
    <>
      {/* Mobil Drawer Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-[1px] transition-opacity duration-300 lg:hidden ${
          open ? 'visible opacity-100' : 'pointer-events-none invisible opacity-0'
        }`}
      />

      {/* Sabit Masaüstü Sidebar / Mobil Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-zinc-200 bg-white transition-transform duration-300 lg:z-30 lg:w-64 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Logo & Mobil Kapatma */}
        <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-xs">
              <HardHat className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-zinc-950">Şantiye Paneli</div>
              <div className="text-[11px] text-zinc-500">Proje & İmalat Takibi</div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="lg:hidden"
            aria-label="Menüyü kapat"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Proje Seçici (Masaüstü & Mobil aynı) */}
        <div className="border-b border-zinc-100 p-4 space-y-2">
          <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Aktif Proje
          </label>
          <select
            value={projectId ?? ''}
            onChange={(e) => onSelectProject(e.target.value)}
            className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-400"
          >
            {projects.length === 0 && <option value="">Henüz proje yok</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5 pt-1">
            <Button variant="default" size="sm" onClick={onCreateProject} className="flex-1">
              <Plus className="h-3.5 w-3.5" />
              Yeni Proje
            </Button>
            {projectId && (
              <Button
                variant="outline"
                size="icon"
                onClick={onDeleteProject}
                title="Projeyi sil"
                className="shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5 text-zinc-500 hover:text-rose-600" />
              </Button>
            )}
          </div>
        </div>

        {/* Navigasyon Menüsü */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Görünümler
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  onClose();
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white shadow-xs'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-zinc-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-zinc-100 px-4 py-3 text-[11px] text-zinc-400">
          Standart İnşaat Yönetim Sistemi
        </div>
      </aside>
    </>
  );
}
