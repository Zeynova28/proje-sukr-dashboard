'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  loadSiteConfig,
  SITE_CONFIG_UPDATED_EVENT,
  type SiteConfig,
} from '@/lib/siteConfig';
import {
  BarChart3,
  Building2,
  Compass,
  FileText,
  Home,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react';
import { ProfileSettingsModal } from '@/components/auth/ProfileSettingsModal';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  Logout01Icon,
  Moon01Icon,
  ShieldUserIcon,
  SidebarLeft01Icon,
  Sun01Icon,
} from '@hugeicons/core-free-icons';
import { Button } from '@/components/ui/button';
import type { Profile, Project } from '@/lib/supabase';
import type { ErpModuleKey } from '@/lib/erpModules';
import { findCategoryForTab, NAV_CATEGORIES } from '@/lib/navCategories';

export type DashboardTab =
  | 'overview'
  | 'panel'
  | 'tasks'
  | 'support'
  | 'planner'
  | 'matrix'
  | 'weekly'
  | 'contracts'
  | 'cost'
  | 'procurement'
  | 'agenda'
  | 'agency'
  | 'admin'
  | ErpModuleKey;

export const NAV_ITEMS: {
  id: DashboardTab;
  label: string;
}[] = [
  { id: 'panel', label: 'Yönetim Paneli' },
  { id: 'overview', label: 'Şantiye Günlüğü' },
  { id: 'agenda', label: 'Ajanda' },
  { id: 'tasks', label: 'Görevler' },
  { id: 'planner', label: 'Proje Takibi' },
  { id: 'matrix', label: 'İmalat Takibi' },
  { id: 'procurement', label: 'Satın Alma Talepleri' },
  { id: 'contracts', label: 'Sözleşmeler & Taşeron' },
  { id: 'cost', label: 'Bütçe ve Maliyet' },
  { id: 'weekly', label: 'Haftalık Karşılaştırma' },
  { id: 'support', label: 'Destek Talepleri' },
  { id: 'agency', label: 'Ajans & Ekip Yönetimi' },
];

const CATEGORY_ICONS: Record<string, typeof Home> = {
  genel: Home,
  saha: Compass,
  sozlesme: FileText,
  butce: Wallet,
  tedarik: ShoppingCart,
  ekip: Users,
  rapor: BarChart3,
};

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
  onCreateProject?: () => void;
  onDeleteProject?: () => void;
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
  profile,
  onSignOut,
  isMobile,
  onClose,
}: Omit<SidebarProps, 'open'> & { isMobile?: boolean }) {
  const compact = !isMobile && collapsed;
  const [profileOpen, setProfileOpen] = useState(false);
  const [localProfile, setLocalProfile] = useState<Profile | null | undefined>(profile);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const activeProfile = localProfile ?? profile;
  const activeProject = projects.find((p) => p.id === projectId);
  const activeCategory = findCategoryForTab(activeTab);

  useEffect(() => {
    setSiteConfig(loadSiteConfig());
    const onUpdate = (e: Event) => {
      const custom = e as CustomEvent<SiteConfig>;
      setSiteConfig(custom.detail ?? loadSiteConfig());
    };
    window.addEventListener(SITE_CONFIG_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(SITE_CONFIG_UPDATED_EVENT, onUpdate);
  }, []);

  const sidebarLogoUrl = siteConfig
    ? dark
      ? siteConfig.branding.workspaceLogoDark || siteConfig.branding.logoDark
      : siteConfig.branding.workspaceLogoLight || siteConfig.branding.logoLight
    : '';
  const sidebarLogoHeight = siteConfig?.branding.workspaceLogoHeight || 32;

  const initials = (activeProfile?.full_name || activeProfile?.email || 'K')
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleNav = (tab: DashboardTab) => {
    onSelectTab(tab);
    if (isMobile) onClose();
  };

  const roleBadgeLabel =
    activeProfile?.role === 'admin'
      ? 'Admin'
      : activeProfile?.customer_role === 'muteahhit'
        ? 'Müteahhit'
        : activeProfile?.customer_role === 'sef'
          ? 'Şef'
          : activeProfile?.customer_role === 'isci'
            ? 'İşçi'
            : activeProfile?.position || 'Müşteri';

  return (
    <div className="flex h-full flex-col bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 select-none">
      {/* Üst Logo Alanı */}
      <div
        className={`flex h-16 items-center border-b border-zinc-200 dark:border-zinc-800 ${
          compact ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        <Link
          href="/overview"
          title="Tüm Projelere Dön"
          className="flex items-center gap-2.5 min-w-0 group"
        >
          {sidebarLogoUrl ? (
            <img
              src={sidebarLogoUrl}
              alt={siteConfig?.site.siteName || 'Logo'}
              style={{ height: compact ? 24 : sidebarLogoHeight, width: 'auto' }}
              className="max-w-[160px] object-contain"
            />
          ) : (
            <>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 transition-colors">
                <Building2 className="h-5 w-5" />
              </div>
              {!compact && (
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-sm font-bold tracking-wide text-zinc-950 dark:text-zinc-50 uppercase">
                    {activeProject?.name ? activeProject.name.split(' ').slice(0, 2).join(' ') : 'RAUMOPS'}
                  </div>
                  <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                    Şantiye Çalışma Alanı
                  </div>
                </div>
              )}
            </>
          )}
        </Link>

        <div className={`flex items-center ${compact ? 'hidden' : ''}`}>
          {!isMobile ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              title="Menüyü daralt"
              aria-label="Menüyü daralt"
              className="text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 h-8 w-8"
            >
              <HugeiconsIcon icon={SidebarLeft01Icon} size={16} />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Menüyü kapat"
              className="text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 h-8 w-8"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={16} />
            </Button>
          )}
        </div>
      </div>

      {compact && (
        <div className="flex flex-col items-center border-b border-zinc-200 dark:border-zinc-800 py-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            title="Menüyü genişlet"
            aria-label="Menüyü genişlet"
            className="text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 h-8 w-8"
          >
            <HugeiconsIcon icon={SidebarLeft01Icon} size={16} />
          </Button>
        </div>
      )}

      {/* Sadeleştirilmiş 7 Ana Kategori (monday.com tarzı) */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
        {!compact && (
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Çalışma Alanları
          </div>
        )}
        {NAV_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id] || Home;
          const isActive = activeCategory.id === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              title={compact ? cat.label : undefined}
              onClick={() => handleNav(cat.defaultTab)}
              className={`group relative flex w-full items-center rounded-lg py-2.5 text-[13px] font-medium transition-all cursor-pointer ${
                compact ? 'justify-center px-2' : 'gap-2.5 px-3 text-left'
              } ${
                isActive
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 hover:text-zinc-950 dark:hover:text-zinc-100'
              }`}
            >
              {isActive && (
                <span
                  className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full"
                  style={{ backgroundColor: cat.dotColor }}
                />
              )}
              <Icon
                className="h-4 w-4 shrink-0 transition-colors"
                style={{ color: isActive ? cat.dotColor : undefined }}
              />
              {!compact && (
                <>
                  <span className="flex-1 truncate">{cat.label}</span>
                  <span
                    className="h-2 w-2 rounded-full shrink-0 opacity-70 group-hover:opacity-100 transition-opacity"
                    style={{ backgroundColor: cat.dotColor }}
                  />
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Alt Kısım: Tema, Admin, Ayarlar, Çıkış + Profil */}
      <div className="border-t border-zinc-200 dark:border-zinc-800 p-2.5">
        {compact ? (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDark}
              title={dark ? 'Açık tema' : 'Koyu tema'}
              aria-label="Tema değiştir"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
            >
              {dark ? (
                <HugeiconsIcon icon={Sun01Icon} size={16} className="text-amber-400" />
              ) : (
                <HugeiconsIcon icon={Moon01Icon} size={16} />
              )}
            </button>
            {activeProfile?.role === 'admin' && (
              <Link
                href="/admin"
                title="Admin Paneli"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100"
              >
                <HugeiconsIcon icon={ShieldUserIcon} size={16} />
              </Link>
            )}
            {activeProfile && (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                title="Profil & Tercihler"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title="Çıkış Yap"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              >
                <HugeiconsIcon icon={Logout01Icon} size={16} />
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1 px-1">
              <button
                type="button"
                onClick={onToggleDark}
                title={dark ? 'Açık tema' : 'Koyu tema'}
                aria-label="Tema değiştir"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
              >
                {dark ? (
                  <HugeiconsIcon icon={Sun01Icon} size={15} className="text-amber-400" />
                ) : (
                  <HugeiconsIcon icon={Moon01Icon} size={15} />
                )}
              </button>
              {activeProfile?.role === 'admin' && (
                <Link
                  href="/admin"
                  title="Admin Paneli"
                  onClick={() => isMobile && onClose()}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100"
                >
                  <HugeiconsIcon icon={ShieldUserIcon} size={15} />
                </Link>
              )}
              {activeProfile && (
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  title="Profil & Tercihler"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Çıkış Yap"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                >
                  <HugeiconsIcon icon={Logout01Icon} size={15} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => activeProfile && setProfileOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-2.5 py-2 text-left cursor-pointer transition-colors"
              title="Profil & Tercihler"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                  {activeProfile?.full_name || activeProfile?.email || 'Kullanıcı'}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
                    {roleBadgeLabel}
                  </span>
                </div>
              </div>
            </button>
          </div>
        )}
      </div>

      {activeProfile && (
        <ProfileSettingsModal
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          profile={activeProfile}
          dark={dark}
          onToggleDark={onToggleDark}
          onProfileUpdated={(next) => setLocalProfile(next)}
        />
      )}
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-zinc-200 dark:border-zinc-800 transition-[width] duration-300 lg:block ${
          props.collapsed ? 'w-[64px]' : 'w-56'
        }`}
      >
        <SidebarContent {...props} />
      </aside>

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
              className="fixed inset-y-0 left-0 z-50 w-56 border-r border-zinc-200 dark:border-zinc-800 shadow-2xl lg:hidden"
            >
              <SidebarContent {...props} isMobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
