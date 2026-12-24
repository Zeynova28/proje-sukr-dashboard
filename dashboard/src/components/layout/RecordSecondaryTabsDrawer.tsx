'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, FileCheck2, Lock, Paperclip, ShieldAlert, X } from 'lucide-react';
import {
  getVisibleNavTreeForRole,
  type NavAliasMapping,
  type NavGroupId,
} from '@/lib/navTreeV2';

interface RecordSecondaryTabsProps {
  groupId: NavGroupId;
  activeTabParam?: string;
  role?: string | null;
  isRecordLocked?: boolean;
  contextQuery?: string;
  onSelectTab?: (item: NavAliasMapping) => void;
}

/**
 * Kayıt içi Ara İş sekmeleri (Zeyil/Revizyon, Ataçmanlar, İrsaliye Eşleşmesi,
 * Hakediş İcmali, Kesinti & Mahsup, Onay & Kilit Geçmişi, Vardiya/Zimmet).
 * Sol ana menüde ayrı sayfa açılmaz; yalnızca ana kaydın içinde render edilir.
 */
export function RecordSecondaryTabs({
  groupId,
  activeTabParam,
  role,
  isRecordLocked = false,
  contextQuery = '',
  onSelectTab,
}: RecordSecondaryTabsProps) {
  const groups = getVisibleNavTreeForRole(role);
  const group = groups.find((g) => g.id === groupId);
  if (!group || group.secondaryItems.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {group.secondaryItems.map((item) => {
          const isActive = Boolean(activeTabParam && (item.tab_param === activeTabParam || item.drawer_param === activeTabParam));
          const href = contextQuery
            ? `${item.route}${item.route.includes('?') ? '&' : '?'}${contextQuery}`
            : item.route;

          if (onSelectTab) {
            return (
              <button
                key={item.legacy_key}
                type="button"
                onClick={() => onSelectTab(item)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                }`}
              >
                {item.kind === 'secondary_drawer' ? (
                  <Paperclip className="h-3.5 w-3.5" />
                ) : (
                  <FileCheck2 className="h-3.5 w-3.5" />
                )}
                <span>{item.new_label}</span>
              </button>
            );
          }

          return (
            <Link
              key={item.legacy_key}
              href={href}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {item.kind === 'secondary_drawer' ? (
                <Paperclip className="h-3.5 w-3.5" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              <span>{item.new_label}</span>
            </Link>
          );
        })}
      </div>

      {isRecordLocked && (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
          <Lock className="h-3 w-3" />
          Kilitli Kayıt (Salt Okunur)
        </span>
      )}
    </div>
  );
}

interface AuditNotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  role?: string | null;
  activeProjectName?: string;
  activePeriodNo?: number;
}

/**
 * Kontrol Kulesi & Üst Çubuk sağ çekmecesi: Bildirim & Denetim İzi.
 * Ayrı sol menü sayfası açmadan, aktif sayfa bağlamını bozmadan açılır.
 */
export function AuditNotificationsDrawer({
  open,
  onClose,
  role,
  activeProjectName,
  activePeriodNo,
}: AuditNotificationsDrawerProps) {
  const [tab, setTab] = useState<'notifications' | 'audit'>('notifications');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl">
        <div className="flex h-16 items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Bildirim &amp; Denetim İzi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Çekmeceyi kapat"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 px-4 py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          Bağlam: <strong className="text-zinc-800 dark:text-zinc-200">{activeProjectName || 'Tüm Projeler'}</strong>
          {activePeriodNo ? ` · Dönem ${activePeriodNo}` : ''}
          {role ? ` · Rol: ${role}` : ''}
        </div>

        <div className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800 px-4 pt-2">
          <button
            type="button"
            onClick={() => setTab('notifications')}
            className={`border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer ${
              tab === 'notifications'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Bekleyen Bildirimler
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer ${
              tab === 'audit'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Denetim İzi (Audit)
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {tab === 'notifications' ? (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Bekleyen Onaylar &amp; SLA Kuyruğu
                  </span>
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                </div>
                <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                  Onay bekleyen hakediş, metraj ve yeşil defter kayıtlarınız Kontrol Kulesi üzerinden canlı izlenir.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <Link
                    href="/hakedis-yonetimi"
                    onClick={onClose}
                    className="rounded-md bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                  >
                    Hakediş Yönetimine Git
                  </Link>
                  <Link
                    href="/settings"
                    onClick={onClose}
                    className="rounded-md border border-zinc-200 dark:border-zinc-700 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Tüm Bildirimler
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Değiştirilemez İşlem Geçmişi (Append-Only)
                </div>
                <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                  Şantiye günlüğü, ataçman, yeşil defter ve hakediş durum geçişleri veritabanı trigger&apos;ları ile <code>audit_logs</code> tablosuna otomatik işlenir.
                </p>
                <div className="mt-2.5">
                  <Link
                    href="/settings"
                    onClick={onClose}
                    className="inline-block rounded-md border border-zinc-200 dark:border-zinc-700 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Detaylı Denetim Günlüğünü Aç
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
