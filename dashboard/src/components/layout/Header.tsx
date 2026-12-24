'use client';

import { type ReactNode, useState } from 'react';
import Link from 'next/link';
import { Bell, LogOut, Menu, Moon, Search, Shield, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProfileSettingsModal } from '@/components/auth/ProfileSettingsModal';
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
  onSignOut?: () => void;
  headerAction?: ReactNode;
}

export function Header({
  title,
  subtitle,
  dark,
  onToggleDark,
  onOpenSidebar,
  profile,
  onSignOut,
  headerAction,
}: HeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [localProfile, setLocalProfile] = useState<Profile | null | undefined>(profile);
  const activeProfile = localProfile ?? profile;

  const initials = (activeProfile?.full_name || activeProfile?.email || 'K')
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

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

        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-sm font-bold text-zinc-950 dark:text-white">{title}</h1>
          {subtitle && (
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {headerAction}

        <button
          type="button"
          aria-label="Ara"
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
        >
          <Search className="h-4 w-4" />
        </button>

        <Link
          href="/settings"
          title="Bekleyen İşlerim ve Bildirimler"
          aria-label="Bildirimler"
          className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-zinc-900" />
        </Link>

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
            <span className="hidden md:inline max-w-[120px] truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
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
  );
}
