'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { isRecordLocked, type ApprovalStatus } from '@/lib/approvalEngine';
import { FieldError, ReadOnlyBanner, StateGate } from '@/components/ui/interactive-form';
import { supabase } from '@/lib/supabase';

interface ApprovalItemRow {
  id: string;
  title: string;
  entity_type: string;
  status: ApprovalStatus;
  assigned_role: string;
  next_action: string;
  decision_reason: string;
  created_at: string;
  approval_events?: Array<{
    id: string;
    from_status: string;
    to_status: string;
    actor_name: string;
    reason: string;
    created_at: string;
  }>;
}

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  severity: string;
  is_read: boolean;
  created_at: string;
}

export function PendingTasksPanel() {
  const [items, setItems] = useState<ApprovalItemRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [reasonErrById, setReasonErrById] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setItems([]);
        setNotifications([]);
        setLoading(false);
        return;
      }
      const headers = { Authorization: `Bearer ${token}` };
      const [appRes, notRes] = await Promise.all([
        fetch('/api/approvals', { headers }),
        fetch('/api/notifications', { headers }),
      ]);
      const appJson = (await appRes.json()) as { ok?: boolean; items?: ApprovalItemRow[] };
      const notJson = (await notRes.json()) as { ok?: boolean; items?: NotificationRow[] };
      setItems(appJson.items ?? []);
      setNotifications(notJson.items ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const act = async (id: string, toStatus: ApprovalStatus) => {
    const reason = (reasonById[id] || '').trim();
    if ((toStatus === 'iade' || toStatus === 'iptal') && reason.length < 3) {
      setReasonErrById((prev) => ({
        ...prev,
        [id]: 'İade ve iptal işlemlerinde en az 3 karakterli gerekçe zorunludur.',
      }));
      return;
    }
    setReasonErrById((prev) => ({ ...prev, [id]: '' }));
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const res = await fetch('/api/approvals', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ request_id: id, to_status: toStatus, reason }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      setReasonErrById((prev) => ({ ...prev, [id]: json.error || 'İşlem başarısız.' }));
      return;
    }
    await loadAll();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-amber-500" />
          <div>
            <h3 className="text-sm font-bold">Bekleyen İşlerim & Onay Akışı</h3>
            <p className="text-[11px] text-zinc-500">Durum, sorumlu rol, sıradaki işlem ve zaman çizgisi</p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={loadAll} className="text-xs">
          Yenile
        </Button>
      </div>

      <StateGate
        loading={loading}
        error={error}
        empty={items.length === 0}
        emptyMessage="Şu anda bekleyen onay kaydınız bulunmuyor."
        onRetry={loadAll}
      >
        <div className="space-y-3">
          {items.map((item) => {
            const locked = isRecordLocked(item.status);
            return (
              <Card key={item.id} className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold">{item.title}</div>
                    <div className="text-[11px] text-zinc-500">
                      Sorumlu: <strong>{item.assigned_role || 'Yetkili'}</strong> · Sıradaki işlem: {item.next_action || 'İncele'}
                    </div>
                  </div>
                  <Badge variant={item.status === 'onayli' ? 'success' : item.status === 'iade' ? 'warning' : 'secondary'}>
                    {item.status.toUpperCase()}
                  </Badge>
                </div>

                {locked ? (
                  <ReadOnlyBanner message="Bu kayıt onaylanmış veya iptal edilmiştir; salt okunur olarak görüntülenmektedir." />
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={reasonById[item.id] || ''}
                      onChange={(e) => setReasonById((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      placeholder="Onay notu / İade veya iptal gerekçesi (iade/iptalde zorunlu)"
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                    />
                    <FieldError error={reasonErrById[item.id]} hint="En az 3 karakter yazın." />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => act(item.id, 'onayli')} className="gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Onayla
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => act(item.id, 'iade')} className="gap-1 text-xs">
                        <RotateCcw className="h-3.5 w-3.5" /> İade Et
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => act(item.id, 'iptal')} className="gap-1 text-xs text-rose-500">
                        <XCircle className="h-3.5 w-3.5" /> İptal Et
                      </Button>
                    </div>
                  </div>
                )}

                {item.approval_events && item.approval_events.length > 0 && (
                  <div className="border-t border-zinc-100 dark:border-zinc-800 pt-2 space-y-1">
                    <div className="text-[10px] font-semibold uppercase text-zinc-400">Zaman Çizgisi</div>
                    {item.approval_events.map((ev) => (
                      <div key={ev.id} className="text-[11px] text-zinc-500">
                        {new Date(ev.created_at).toLocaleString('tr-TR')} · <strong>{ev.actor_name}</strong>: {ev.from_status} → {ev.to_status}
                        {ev.reason ? ` (${ev.reason})` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </StateGate>

      {/* Uygulama İçi Bildirimler */}
      <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Bell className="h-4 w-4 text-amber-500" />
          Uygulama İçi Bildirimler ({notifications.filter((n) => !n.is_read).length} okunmamış)
        </div>
        {notifications.length === 0 ? (
          <p className="text-xs text-zinc-500">Henüz bildirim yok.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {notifications.map((n) => (
              <div key={n.id} className="py-2 text-xs">
                <div className="font-semibold">{n.title}</div>
                <div className="text-[11px] text-zinc-500">{n.body}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
