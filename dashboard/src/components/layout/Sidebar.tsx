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
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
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

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  genel: 'Genel',
  saha: 'Saha',
  sozlesme: 'Sözleşme',
  butce: 'Bütçe',
  tedarik: 'Tedarik',
  ekip: 'Ekip',
  rapor: 'Raporlar',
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
  onSelectProject,
  profile,
  onSignOut,
  isMobile,
  onClose,
}: Omit<SidebarProps, 'open'> & { isMobile?: boolean }) {
  const showSubSidebar = isMobile || !collapsed;
  const [profileOpen, setProfileOpen] = useState(false);
  const [localProfile, setLocalProfile] = useState<Profile | null | undefined>(profile);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const activeProfile = localProfile ?? profile;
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
    <div className="flex h-full bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 select-none">
      {/* 1. EN SOL İKON RAYI (monday.com stili: ikon + kısa etiket) */}
      <div className="flex w-[76px] shrink-0 flex-col items-center border-r border-zinc-200 dark:border-zinc-800 bg-[#f6f7fb] dark:bg-zinc-950">
        {/* Üst Logo Alanı (Header ile birebir h-16 hizalı) */}
        <div className="flex h-16 w-full shrink-0 items-center justify-center border-b border-zinc-200 dark:border-zinc-800">
          <Link
            href="/overview"
            title="Tüm Projelere Dön"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs hover:scale-105 transition-transform"
          >
            {sidebarLogoUrl ? (
              <img
                src={sidebarLogoUrl}
                alt={siteConfig?.site.siteName || 'Logo'}
                className="h-6 w-6 object-contain"
              />
            ) : (
              <Building2 className="h-5 w-5" />
            )}
          </Link>
        </div>

        {/* Ana Kategoriler (Daraltma butonu Genel ikonunun hemen üstünde) */}
        <nav className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-1 pt-2.5 pb-2">
          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Menüyü aç' : 'Menüyü daralt'}
              aria-label={collapsed ? 'Menüyü aç' : 'Menüyü daralt'}
              className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer transition-colors"
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <ChevronsLeft className="h-4 w-4" />
              )}
            </button>
          )}
          {NAV_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id] || Home;
            const isActive = activeCategory.id === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                title={cat.label}
                onClick={() => onSelectTab(cat.defaultTab)}
                className="group flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 transition-colors cursor-pointer"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
                    isActive
                      ? 'shadow-xs ring-1 ring-black/5 dark:ring-white/10'
                      : 'text-zinc-500 dark:text-zinc-400 group-hover:bg-zinc-200/70 dark:group-hover:bg-zinc-800/70'
                  }`}
                  style={
                    isActive
                      ? { backgroundColor: `${cat.dotColor}1f`, color: cat.dotColor }
                      : undefined
                  }
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span
                  className={`max-w-[70px] truncate text-[10px] leading-tight ${
                    isActive
                      ? 'font-semibold text-zinc-950 dark:text-white'
                      : 'font-medium text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {CATEGORY_SHORT_LABELS[cat.id] || cat.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Alt Araç İkonları */}
        <div className="mt-2 flex w-full flex-col items-center gap-1.5 border-t border-zinc-200 dark:border-zinc-800 py-2.5">
          <button
            type="button"
            onClick={onToggleDark}
            title={dark ? 'Açık tema' : 'Koyu tema'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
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
              onClick={() => isMobile && onClose()}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            >
              <HugeiconsIcon icon={ShieldUserIcon} size={16} />
            </Link>
          )}
          {activeProfile && (
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title="Profil & Ayarlar"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white hover:opacity-90 cursor-pointer"
            >
              {initials}
            </button>
          )}
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="Çıkış Yap"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer"
            >
              <HugeiconsIcon icon={Logout01Icon} size={15} />
            </button>
          )}
        </div>
      </div>

      {/* 2. İKİNCİL SOL MENÜ (Seçili kategorinin alt menüleri - monday.com stili) */}
      {showSubSidebar && (
        <div className="flex w-[220px] flex-1 flex-col bg-white dark:bg-zinc-900">
          {/* Üst Başlık (Header ve ikon rayı ile birebir h-16 hizalı) */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-3.5">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold text-white"
                style={{ backgroundColor: activeCategory.dotColor }}
              >
                {activeCategory.label.charAt(0).toUpperCase()}
              </span>
              <span className="truncate text-sm font-bold text-zinc-950 dark:text-white">
                {activeCategory.label}
              </span>
            </div>
            {isMobile && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Menüyü kapat"
                className="h-7 w-7 text-zinc-500"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={15} />
              </Button>
            )}
          </div>

          {/* Proje Seçici (sol sidebar'a taşındı) */}
          <div className="px-3 pt-3 pb-2">
            <div className="mb-1 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Aktif Proje
            </div>
            <div className="relative flex items-center">
              <Building2 className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <select
                value={projectId ?? ''}
                onChange={(e) => onSelectProject(e.target.value)}
                aria-label="Aktif Proje"
                className="h-9 w-full appearance-none rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 pl-8 pr-7 text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 cursor-pointer"
              >
                {projects.length === 0 && <option value="">Henüz proje yok</option>}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-zinc-400" />
            </div>
          </div>

          {/* Alt Menü Öğeleri */}
          <div className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
            <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Menüler
            </div>
            {activeCategory.tabs.map((tab) => {
              const isTabActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNav(tab.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                    isTabActive
                      ? 'font-semibold text-zinc-950 dark:text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                  style={
                    isTabActive
                      ? { backgroundColor: `${activeCategory.dotColor}1a` }
                      : undefined
                  }
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: isTabActive ? activeCategory.dotColor : '#a1a1aa',
                    }}
                  />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Alt Profil Özeti */}
          <div className="border-t border-zinc-200 dark:border-zinc-800 p-2.5">
            <button
              type="button"
              onClick={() => activeProfile && setProfileOpen(true)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
            >
              <Settings className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeProfile?.full_name || activeProfile?.email || 'Kullanıcı'}
                </div>
                <div className="text-[10px] text-zinc-500">{roleBadgeLabel}</div>
              </div>
            </button>
          </div>
        </div>
      )}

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
      {/* Masaüstü Çift Raylı Sidebar (İkon Rayı 76px + Alt Menü 220px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-zinc-200 dark:border-zinc-800 transition-[width] duration-300 lg:block ${
          props.collapsed ? 'w-[76px]' : 'w-[296px]'
        }`}
      >
        <SidebarContent {...props} />
      </aside>

      {/* Mobil Drawer */}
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
              className="fixed inset-y-0 left-0 z-50 w-[288px] border-r border-zinc-200 dark:border-zinc-800 shadow-2xl lg:hidden"
            >
              <SidebarContent {...props} isMobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
