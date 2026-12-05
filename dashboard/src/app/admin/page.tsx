'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  CheckmarkBadge01Icon,
  Logout01Icon,
  Moon01Icon,
  ShieldUserIcon,
  Sun01Icon,
  UserMultiple02Icon,
} from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function AdminPage() {
  return (
    <PlanGuard requireAdmin>
      {(profile) => <AdminContent currentProfile={profile} />}
    </PlanGuard>
  );
}

function AdminContent({ currentProfile }: { currentProfile: Profile }) {
  const router = useRouter();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    const isDark = saved === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const id = setTimeout(() => setDark(isDark), 0);
    return () => clearTimeout(id);
  }, []);

  const toggleDark = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    const uRes = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (uRes.error) setMsg(`Hata: ${uRes.error.message}`);
    setUsers((uRes.data ?? []) as Profile[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const updateUser = async (
    id: string,
    patch: Partial<Pick<Profile, 'role' | 'plan' | 'plan_status'>>
  ) => {
    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) {
      setMsg(`Hata: ${error.message}`);
      return;
    }
    if (data) {
      setUsers((prev) => prev.map((u) => (u.id === id ? (data as Profile) : u)));
    }
  };

  const paidCount = users.filter((u) => u.plan !== 'free' && u.plan_status === 'active').length;
  const adminCount = users.filter((u) => u.role === 'admin').length;

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs">
              <HugeiconsIcon icon={ShieldUserIcon} size={18} />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold tracking-tight">Admin Paneli</div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Kullanıcılar, planlar ve erişim yetkileri
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/overview">
              <Button variant="outline" size="sm">
                <HugeiconsIcon icon={ArrowLeft01Icon} size={14} />
                Şantiye Paneline Dön
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleDark}
              title={dark ? 'Açık tema' : 'Koyu tema'}
              aria-label="Tema değiştir"
            >
              {dark ? (
                <HugeiconsIcon icon={Sun01Icon} size={16} className="text-amber-400" />
              ) : (
                <HugeiconsIcon icon={Moon01Icon} size={16} />
              )}
            </Button>
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 text-[11px]">
              <span className="max-w-[160px] truncate font-medium">
                {currentProfile.full_name || currentProfile.email}
              </span>
              <Badge variant="default">Admin</Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await supabase.auth.signOut();
                router.replace('/giris');
              }}
              className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <HugeiconsIcon icon={Logout01Icon} size={15} />
              <span className="hidden sm:inline">Çıkış</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {msg && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs">
            <span>{msg}</span>
            <button onClick={() => setMsg(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100">
              Kapat
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Widget index={0} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={UserMultiple02Icon} size={15} />}
              title="Toplam Kullanıcı"
              subtitle="Kayıtlı hesaplar"
              tint="blue"
              extra={
                <span className="text-xl font-bold">
                  <AnimatedNumber value={users.length} />
                </span>
              }
            />
          </Widget>
          <Widget index={1} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={CheckmarkBadge01Icon} size={15} />}
              title="Aktif Ücretli Plan"
              subtitle="Pro / Kurumsal"
              tint="green"
              extra={
                <span className="text-xl font-bold">
                  <AnimatedNumber value={paidCount} />
                </span>
              }
            />
          </Widget>
          <Widget index={2} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={ShieldUserIcon} size={15} />}
              title="Yönetici (Admin)"
              subtitle="Tam yetkili"
              tint="purple"
              extra={
                <span className="text-xl font-bold">
                  <AnimatedNumber value={adminCount} />
                </span>
              }
            />
          </Widget>
        </div>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
            <span>Kullanıcı & Abonelik Yönetimi</span>
            <span className="text-[11px] text-zinc-500">
              Ücretli plana geçirmek için Plan ve Durum seçin
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Kullanıcı</th>
                  <th className="px-4 py-2.5">Rol</th>
                  <th className="px-4 py-2.5">Plan</th>
                  <th className="px-4 py-2.5">Plan Durumu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                      Kullanıcılar yükleniyor...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                      Kayıtlı kullanıcı bulunamadı.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {u.full_name || 'İsimsiz'}
                        </div>
                        <div className="text-[11px] text-zinc-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            updateUser(u.id, { role: e.target.value as Profile['role'] })
                          }
                          className="h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 text-xs"
                        >
                          <option value="user">Kullanıcı</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.plan}
                          onChange={(e) => {
                            const nextPlan = e.target.value as Profile['plan'];
                            updateUser(u.id, {
                              plan: nextPlan,
                              plan_status: nextPlan === 'free' ? 'inactive' : 'active',
                            });
                          }}
                          className="h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 text-xs"
                        >
                          <option value="free">Ücretsiz</option>
                          <option value="pro">Pro</option>
                          <option value="enterprise">Kurumsal</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            updateUser(u.id, {
                              plan_status: u.plan_status === 'active' ? 'inactive' : 'active',
                            })
                          }
                          className="cursor-pointer transition-transform hover:scale-105"
                        >
                          {u.plan_status === 'active' ? (
                            <Badge variant="success">Aktif</Badge>
                          ) : (
                            <Badge variant="warning">Pasif</Badge>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
