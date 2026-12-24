'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Plus, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function FieldError({ error, hint }: { error?: string | null; hint?: string }) {
  if (!error) return null;
  return (
    <div role="alert" className="mt-1 flex items-start gap-1.5 text-[11px] text-rose-500">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        <strong>{error}</strong>
        {hint ? <span className="ml-1 text-zinc-500 dark:text-zinc-400">({hint})</span> : null}
      </span>
    </div>
  );
}

export type DraftState = 'idle' | 'saving' | 'saved' | 'dirty';

export function DraftStatusBadge({ state, lastSavedAt }: { state: DraftState; lastSavedAt?: string | null }) {
  if (state === 'saving') {
    return <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-500">Taslak kaydediliyor…</span>;
  }
  if (state === 'saved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-500">
        <CheckCircle2 className="h-3 w-3" />
        Taslak kaydedildi{lastSavedAt ? ` (${lastSavedAt})` : ''}
      </span>
    );
  }
  if (state === 'dirty') {
    return <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-500">Kaydedilmemiş değişiklik</span>;
  }
  return null;
}

export function useUnsavedChangesGuard(hasUnsavedChanges: boolean) {
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);
}

export function ReadOnlyBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-600 dark:text-amber-400">
      <Lock className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function StateGate({
  loading,
  unauthorized,
  error,
  empty,
  emptyMessage = 'Henüz kayıt bulunmuyor.',
  onRetry,
  children,
}: {
  loading?: boolean;
  unauthorized?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        Veriler yükleniyor...
      </Card>
    );
  }
  if (unauthorized) {
    return (
      <Card className="p-8 text-center space-y-2 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <Lock className="mx-auto h-6 w-6 text-rose-500" />
        <p className="text-sm font-semibold">Bu ekran için yetkiniz bulunmuyor.</p>
        <p className="text-xs text-zinc-500">Erişim için sistem yöneticinizle iletişime geçin.</p>
      </Card>
    );
  }
  if (error) {
    return (
      <Card className="p-6 text-center space-y-2 border-rose-500/30 bg-rose-500/5">
        <p className="text-xs font-medium text-rose-500">{error}</p>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry}>
            Tekrar Dene
          </Button>
        )}
      </Card>
    );
  }
  if (empty) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        {emptyMessage}
      </Card>
    );
  }
  return <>{children}</>;
}

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Ara veya seç...',
  onQuickAdd,
  quickAddLabel = '+ Yeni Ekle',
  disabled = false,
}: {
  options: SelectOption[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  onQuickAdd?: (query: string) => void;
  quickAddLabel?: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.sublabel || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
        <input
          type="text"
          value={query}
          disabled={disabled}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-8 pr-3 py-1.5 text-xs outline-none focus:border-amber-400 disabled:opacity-50"
        />
      </div>
      <div className="flex items-center gap-2">
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs disabled:opacity-50"
        >
          {filtered.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
              {o.sublabel ? ` — ${o.sublabel}` : ''}
            </option>
          ))}
        </select>
        {onQuickAdd && !disabled && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onQuickAdd(query)}
            className="shrink-0 text-[11px] h-8 gap-1"
          >
            <Plus className="h-3.5 w-3.5" />
            {quickAddLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
