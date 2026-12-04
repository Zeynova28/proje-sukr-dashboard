'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import { ShieldUserIcon, UserMultiple02Icon, CheckmarkBadge01Icon } from '@hugeicons/core-free-icons';
import { supabase, type Profile, type Project } from '@/lib/supabase';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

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
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [uRes, pRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('projects').select('*').order('created_at', { ascending: true }),
    ]);
    if (uRes.error) setMsg(`Hata: ${uRes.error.message}`);
    setUsers((uRes.data ?? []) as Profile[]);
    setProjects((pRes.data ?? []) as Project[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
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
    <AppShell
      title="Admin Paneli"
      subtitle="Kullanıcılar, planlar ve erişim yetkileri"
      activeTab="admin"
      onSelectTab={(t) =>
        router.push(
          t === 'overview'
            ? '/panel'
            : t === 'matrix'
            ? '/matris'
            : t === 'weekly'
            ? '/haftalik'
            : t === 'admin'
            ? '/admin'
            : '/sozlesmeler'
        )
      }
      projects={projects}
      projectId={projects[0]?.id ?? null}
      onSelectProject={() => router.push('/panel')}
      onCreateProject={() => router.push('/panel')}
      onDeleteProject={() => {}}
      profile={currentProfile}
      onSignOut={async () => {
        await supabase.auth.signOut();
        router.replace('/giris');
      }}
    >
      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="text-zinc-400 hover:text-zinc-900">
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
    </AppShell>
  );
}
