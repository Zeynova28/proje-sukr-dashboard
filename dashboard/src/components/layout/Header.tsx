'use client';

import { type ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Calendar, LogOut, Menu, Moon, Search, Shield, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProfileSettingsModal } from '@/components/auth/ProfileSettingsModal';
import { AuditNotificationsDrawer } from '@/components/layout/RecordSecondaryTabsDrawer';
import type { Profile, Project } from '@/lib/supabase';
import {
  PROJECT_CONTEXT_CHANGED_EVENT,
  type ProjectContextSyncPayload,
} from '@/lib/projectModelingWizard';
import {
  ACTIVE_PERIOD_STORAGE_KEY,
  getNavRoleLabel,
  isNavTreeV2Enabled,
  logNavTelemetry,
  NAV_TREE_V2_CHANGED_EVENT,
  resolveNavRole,
  searchNavTreeV2,
  setNavTreeV2Enabled,
} from '@/lib/navTreeV2';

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
  onSignOut?: () => void;
  headerAction?: ReactNode;
}

export function Header({
  title,
  subtitle,
  dark,
  onToggleDark,
  onOpenSidebar,
  projects,
  projectId,
  onSelectProject,
  profile,
  onSignOut,
  headerAction,
}: HeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activePeriodNo, setActivePeriodNo] = useState<number>(1);
  const [navV2, setNavV2] = useState<boolean>(true);
  const [localProfile, setLocalProfile] = useState<Profile | null | undefined>(profile);
  const activeProfile = localProfile ?? profile;
  const unifiedRole = resolveNavRole(activeProfile?.role);
  const unifiedRoleLabel = getNavRoleLabel(unifiedRole);
  const activeProject = projects.find((p) => p.id === projectId);
  const searchResults = searchQuery.trim() ? searchNavTreeV2(searchQuery, activeProfile?.role) : [];

  useEffect(() => {
    setNavV2(isNavTreeV2Enabled());
    const savedPeriod = window.localStorage.getItem(ACTIVE_PERIOD_STORAGE_KEY);
    if (savedPeriod && Number(savedPeriod) >= 1) {
      setActivePeriodNo(Number(savedPeriod));
    }
    const onFlag = (e: Event) => {
      const custom = e as CustomEvent<{ enabled: boolean }>;
      setNavV2(custom.detail?.enabled ?? isNavTreeV2Enabled());
    };
    const onProjectContext = (e: Event) => {
      const custom = e as CustomEvent<ProjectContextSyncPayload>;
      if (custom.detail?.project_id) {
        onSelectProject(custom.detail.project_id);
      }
      if (custom.detail?.period_no && custom.detail.period_no >= 1) {
        setActivePeriodNo(custom.detail.period_no);
        window.localStorage.setItem(ACTIVE_PERIOD_STORAGE_KEY, String(custom.detail.period_no));
      }
    };
    window.addEventListener(NAV_TREE_V2_CHANGED_EVENT, onFlag);
    window.addEventListener(PROJECT_CONTEXT_CHANGED_EVENT, onProjectContext);
    return () => {
      window.removeEventListener(NAV_TREE_V2_CHANGED_EVENT, onFlag);
      window.removeEventListener(PROJECT_CONTEXT_CHANGED_EVENT, onProjectContext);
    };
  }, [onSelectProject]);

  const handlePeriodChange = (nextPeriod: number) => {
    setActivePeriodNo(nextPeriod);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_PERIOD_STORAGE_KEY, String(nextPeriod));
    }
  };

  const initials = (activeProfile?.full_name || activeProfile?.email || 'K')
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 px-4 backdrop-blur sm:px-6">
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

          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-sm font-bold text-zinc-950 dark:text-white">{title}</h1>
            {subtitle && (
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{subtitle}</p>
            )}
          </div>
        </div>

        {/* ÜST BAĞLAM ÇUBUĞU (SABİT): Proje Seçici, Dönem Seçici, Global Arama, Rol Görünümü */}
        <div className="flex shrink-0 items-center gap-2">
          {projects.length > 0 && (
            <select
              value={projectId ?? ''}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label="Üst Proje Seçici"
              className="hidden xl:block h-8 max-w-[170px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 text-xs font-semibold text-zinc-800 dark:text-zinc-100 cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <div className="hidden md:flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 h-8">
            <Calendar className="h-3.5 w-3.5 text-zinc-500" />
            <select
              value={activePeriodNo}
              onChange={(e) => handlePeriodChange(Number(e.target.value))}
              aria-label="Dönem Seçici"
              className="bg-transparent text-xs font-semibold text-zinc-800 dark:text-zinc-100 focus:outline-none cursor-pointer"
            >
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((n) => (
                <option key={n} value={n}>
                  Dönem {n}
                </option>
              ))}
            </select>
          </div>

          {headerAction}

          {/* Global Arama (Yeşil Defter / Ataçman / Kesinti hızlı bulma) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Global Ara"
              title="Global Arama (Yeşil Defter, Ataçman, Kesinti...)"
              className="hidden sm:flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs text-zinc-500 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Ara...</span>
            </button>

            {searchOpen && (
              <div className="absolute right-0 top-10 z-40 w-80 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2.5 shadow-xl">
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchQuery(val);
                    if (val.trim().length >= 3) {
                      logNavTelemetry({
                        event_type: 'findability_search',
                        source_path: window.location.pathname,
                        query: val.trim(),
                        role: unifiedRole,
                        nav_tree_v2: navV2,
                      });
                    }
                  }}
                  placeholder="Yeşil Defter, Ataçman, Kesinti, Hakediş..."
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
                <div className="mt-2 max-h-60 space-y-1 overflow-y-auto">
                  {searchQuery.trim() === '' ? (
                    <p className="px-2 py-2 text-[11px] text-zinc-400">
                      6&apos;lı menü veya kayıt içi sekme arayın (ör. Yeşil Defter, Ataçman, Kesinti).
                    </p>
                  ) : searchResults.length === 0 ? (
                    <p className="px-2 py-2 text-[11px] text-zinc-400">
                      Rolünüz için eşleşen ekran bulunamadı.
                    </p>
                  ) : (
                    searchResults.slice(0, 8).map((item) => (
                      <Link
                        key={item.legacy_key}
                        href={item.route}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="flex flex-col rounded-lg px-2.5 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.new_label}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {item.new_group_label} · {item.kind === 'primary' ? 'Ana Ekran' : item.kind === 'secondary_drawer' ? 'Kayıt İçi Çekmece' : 'Kayıt İçi Sekme'}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Rol Görünümü + Tek Tıkla nav_tree_v2 Rollback Anahtarı */}
          <button
            type="button"
            onClick={() => setNavTreeV2Enabled(!navV2)}
            title={
              navV2
                ? 'Menü Ağacı v2 aktif — Eski etiketlere tek tıkla dönmek için tıklayın'
                : 'Eski menü aktif — 6’lı Yeni Menü Ağacı (v2) için tıklayın'
            }
            className="hidden lg:inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <span className={`h-2 w-2 rounded-full ${navV2 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{unifiedRoleLabel}</span>
          </button>

          {/* Bildirim & Denetim İzi (Sağ Çekmece — Sol Menüde Ayrı Sayfa Açmaz) */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            title="Bildirim & Denetim İzi Çekmecesi"
            aria-label="Bildirim ve Denetim İzi"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-zinc-900" />
          </button>

          <button
            type="button"
            onClick={onToggleDark}
            title={dark ? 'Açık tema' : 'Koyu tema'}
            aria-label="Tema değiştir"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
          >
            {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          {activeProfile?.role === 'admin' && (
            <Link
              href="/admin"
              title="Admin Paneli"
              aria-label="Admin Paneli"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
            >
              <Shield className="h-4 w-4" />
            </Link>
          )}

          {activeProfile && (
            <Link
              href="/settings"
              title={activeProfile.full_name || activeProfile.email || 'Profil ve Ayarlar'}
              className="flex h-8 items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-1 pr-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer transition-colors"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                {initials}
              </span>
              <span className="hidden md:inline max-w-[110px] truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {activeProfile.full_name || activeProfile.email}
              </span>
            </Link>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="Çıkış Yap"
              aria-label="Çıkış Yap"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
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
      </header>

      <AuditNotificationsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        role={unifiedRoleLabel}
        activeProjectName={activeProject?.name}
        activePeriodNo={activePeriodNo}
      />
    </>
  );
}
