'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Add01Icon,
  Building01Icon,
  Calendar01Icon,
  Calendar03Icon,
  Cancel01Icon,
  Delete01Icon,
  File01Icon,
  HardHatIcon,
  Layers01Icon,
  Logout01Icon,
  Moon01Icon,
  ShieldUserIcon,
  ShoppingBag01Icon,
  SidebarLeft01Icon,
  Sun01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { Profile, Project } from '@/lib/supabase';

export type DashboardTab = 'overview' | 'matrix' | 'weekly' | 'contracts' | 'cost' | 'procurement' | 'agenda';

export const NAV_ITEMS: {
  id: DashboardTab;
  label: string;
  icon: IconSvgElement;
}[] = [
  { id: 'overview', label: 'Blok Bazlı İlerleme', icon: Building01Icon },
  { id: 'matrix', label: 'Blok × Kat Matrisi', icon: Layers01Icon },
  { id: 'weekly', label: 'Haftalık Karşılaştırma', icon: Calendar01Icon },
  { id: 'contracts', label: 'Sözleşmeler & Taşeron', icon: File01Icon },
  { id: 'cost', label: 'Maliyet ve Bütçe', icon: Wallet01Icon },
  { id: 'procurement', label: 'Satın Alma Talepleri', icon: ShoppingBag01Icon },
  { id: 'agenda', label: 'Ajanda', icon: Calendar03Icon },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  dark: boolean;
  onToggleDark: () => void;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  projects: Project[];
  projectId: string | null;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onDeleteProject: () => void;
  profile?: Profile | null;
  onSignOut?: () => void;
}

function SidebarContent({
  collapsed,
  onToggleCollapse,
  dark,
  onToggleDark,
  activeTab,
  onSelectTab,
  projects,
  projectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  profile,
  onSignOut,
  isMobile,
  onClose,
}: Omit<SidebarProps, 'open'> & { isMobile?: boolean }) {
  const compact = !isMobile && collapsed;

  return (
    <div className="flex h-full flex-col bg-white dark:bg-zinc-900">
      {/* Üst Logo Alanı + Daraltma & Tema Switcher */}
      <div
        className={`flex h-16 items-center border-b border-zinc-200 dark:border-zinc-800 ${
          compact ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs">
            <HugeiconsIcon icon={HardHatIcon} size={16} />
          </div>
          {!compact && (
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                Şantiye Paneli
              </div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                İmalat & Takip
              </div>
            </div>
          )}
        </div>

        <div className={`flex items-center gap-1 ${compact ? 'hidden' : ''}`}>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleDark}
            title={dark ? 'Açık tema' : 'Koyu tema'}
            aria-label="Tema değiştir"
          >
            {dark ? (
              <HugeiconsIcon icon={Sun01Icon} size={16} className="text-amber-400" />
            ) : (
              <HugeiconsIcon icon={Moon01Icon} size={16} />
            )}
          </Button>
          {!isMobile ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              title="Menüyü daralt"
              aria-label="Menüyü daralt"
            >
              <HugeiconsIcon icon={SidebarLeft01Icon} size={16} />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Menüyü kapat">
              <HugeiconsIcon icon={Cancel01Icon} size={16} />
            </Button>
          )}
        </div>
      </div>

      {/* Daraltılmış modda üstte genişletme + tema butonları */}
      {compact && (
        <div className="flex flex-col items-center gap-1 border-b border-zinc-100 dark:border-zinc-800 py-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            title="Menüyü genişlet"
            aria-label="Menüyü genişlet"
          >
            <HugeiconsIcon icon={SidebarLeft01Icon} size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleDark}
            title={dark ? 'Açık tema' : 'Koyu tema'}
            aria-label="Tema değiştir"
          >
            {dark ? (
              <HugeiconsIcon icon={Sun01Icon} size={16} className="text-amber-400" />
            ) : (
              <HugeiconsIcon icon={Moon01Icon} size={16} />
            )}
          </Button>
        </div>
      )}

      {/* Proje Seçici */}
      {!compact ? (
        <div className="border-b border-zinc-100 dark:border-zinc-800 p-4 space-y-2">
          <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Aktif Proje
          </label>
          <select
            value={projectId ?? ''}
            onChange={(e) => onSelectProject(e.target.value)}
            className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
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
              <HugeiconsIcon icon={Add01Icon} size={14} />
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
                <HugeiconsIcon icon={Delete01Icon} size={14} className="text-zinc-500 hover:text-rose-600" />
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 border-b border-zinc-100 dark:border-zinc-800 py-2">
          <Button variant="default" size="icon" onClick={onCreateProject} title="Yeni Proje">
            <HugeiconsIcon icon={Add01Icon} size={16} />
          </Button>
        </div>
      )}

      {/* Navigasyon Menüsü */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {!compact && (
          <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Görünümler
          </div>
        )}
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              title={compact ? item.label : undefined}
              onClick={() => {
                onSelectTab(item.id);
                if (isMobile) onClose();
              }}
              className={`flex w-full items-center rounded-xl py-2.5 text-xs font-medium transition-all cursor-pointer ${
                compact ? 'justify-center px-2' : 'gap-2.5 px-3 text-left'
              } ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
              }`}
            >
              <HugeiconsIcon
                icon={item.icon}
                size={16}
                className={`shrink-0 ${
                  active ? 'text-white dark:text-zinc-900' : 'text-zinc-400'
                }`}
              />
              {!compact && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Alt Kısım: Admin Paneli, Kullanıcı Bilgisi & Çıkış */}
      <div className="border-t border-zinc-100 dark:border-zinc-800 p-3 space-y-2">
        {profile?.role === 'admin' && (
          <Link
            href="/admin"
            title={compact ? 'Admin Paneli' : undefined}
            onClick={() => {
              if (isMobile) onClose();
            }}
            className={`flex w-full items-center rounded-xl py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all ${
              compact ? 'justify-center px-2' : 'gap-2.5 px-3 text-left'
            }`}
          >
            <HugeiconsIcon icon={ShieldUserIcon} size={16} className="shrink-0" />
            {!compact && <span>Admin Paneli</span>}
          </Link>
        )}

        {!compact && profile && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2 text-[11px]">
            <div className="min-w-0">
              <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                {profile.full_name || profile.email}
              </div>
              <div className="truncate text-zinc-500 dark:text-zinc-400">{profile.email}</div>
            </div>
            <Badge variant={profile.role === 'admin' ? 'default' : 'success'}>
              {profile.role === 'admin' ? 'Admin' : profile.plan.toUpperCase()}
            </Badge>
          </div>
        )}

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            title="Çıkış Yap"
            className={`flex w-full items-center rounded-xl py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer ${
              compact ? 'justify-center px-2' : 'gap-2.5 px-3'
            }`}
          >
            <HugeiconsIcon icon={Logout01Icon} size={16} className="shrink-0" />
            {!compact && <span>Çıkış Yap</span>}
          </button>
        )}
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      {/* Masaüstü Sabit Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-zinc-200 dark:border-zinc-800 transition-[width] duration-300 lg:block ${
          props.collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <SidebarContent {...props} />
      </aside>

      {/* Mobil Animasyonlu Yan Sheet / Drawer */}
      <AnimatePresence>
        {props.open && (
          <>
            <motion.div
              key="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={props.onClose}
              className="fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-[2px] lg:hidden"
            />
            <motion.aside
              key="drawer-panel"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-zinc-200 dark:border-zinc-800 shadow-2xl lg:hidden"
            >
              <SidebarContent {...props} isMobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
