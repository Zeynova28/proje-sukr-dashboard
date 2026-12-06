'use client';

import { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Globe,
  Headphones,
  Image as ImageIcon,
  Mail,
  Megaphone,
  Newspaper,
  Palette,
  Plus,
  Receipt,
  Save,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { AdminSiteLogoPanel } from '@/components/admin/AdminSiteLogoPanel';
import type { SiteConfig } from '@/lib/siteConfig';
import type { Profile, Project } from '@/lib/supabase';

const STORE_KEY = 'proje_sukr_admin_modules_v1';

interface OrderItem {
  id: string;
  orderNo: string;
  customer: string;
  plan: string;
  amount: string;
  status: 'paid' | 'pending' | 'refunded';
  date: string;
}

interface BlogPost {
  id: string;
  title: string;
  category: string;
  published: boolean;
  date: string;
}

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  status: 'new' | 'replied';
  date: string;
}

interface SupportTicket {
  id: string;
  ticketNo: string;
  user: string;
  subject: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  date: string;
}

interface UpdateNote {
  id: string;
  version: string;
  title: string;
  summary: string;
  date: string;
}

interface MediaAsset {
  id: string;
  name: string;
  dataUrl: string;
  addedAt: string;
}

interface AdminModulesStore {
  orders: OrderItem[];
  posts: BlogPost[];
  contacts: ContactMessage[];
  tickets: SupportTicket[];
  updates: UpdateNote[];
  media: MediaAsset[];
  stripe: {
    enabled: boolean;
    publishableKey: string;
    webhookStatus: string;
    currency: string;
  };
}

const DEFAULT_STORE: AdminModulesStore = {
  orders: [],
  posts: [],
  contacts: [],
  tickets: [],
  updates: [
    {
      id: 'v1',
      version: 'v1.4.0',
      title: 'Ajans Yönetimi & Takım Rolleri',
      summary: 'Müteahhit (Team Leader), Şef ve İşçi rolleri ile Satın Alma ve Ajanda modülleri eklendi.',
      date: new Date().toLocaleDateString('tr-TR'),
    },
  ],
  media: [],
  stripe: {
    enabled: false,
    publishableKey: '',
    webhookStatus: 'Yapılandırılmadı',
    currency: 'TRY',
  },
};

export function useAdminModulesStore() {
  const [store, setStore] = useState<AdminModulesStore>(DEFAULT_STORE);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AdminModulesStore>;
          setStore({
            ...DEFAULT_STORE,
            ...parsed,
            stripe: { ...DEFAULT_STORE.stripe, ...(parsed.stripe ?? {}) },
          });
        }
      } catch {
        setStore(DEFAULT_STORE);
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const updateStore = (updater: (prev: AdminModulesStore) => AdminModulesStore) => {
    setStore((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  };

  return { store, updateStore };
}

export function AdminOrdersPanel({
  store,
  updateStore,
}: {
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
}) {
  const [customer, setCustomer] = useState('');
  const [plan, setPlan] = useState('Takım');
  const [amount, setAmount] = useState('₺3.990');

  const addOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim()) return;
    const item: OrderItem = {
      id: crypto.randomUUID(),
      orderNo: `INV-${String(store.orders.length + 101)}`,
      customer: customer.trim(),
      plan,
      amount: amount.trim() || '₺0',
      status: 'paid',
      date: new Date().toLocaleDateString('tr-TR'),
    };
    updateStore((p) => ({ ...p, orders: [item, ...p.orders] }));
    setCustomer('');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 text-xs">
        <form onSubmit={addOrder} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block font-medium">Müşteri / Firma</label>
            <input
              type="text"
              required
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Örn: Yılmaz İnşaat A.Ş."
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="w-32">
            <label className="mb-1 block font-medium">Plan</label>
            <select
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2"
            >
              <option value="Bireysel">Bireysel</option>
              <option value="Takım">Takım</option>
            </select>
          </div>
          <div className="w-28">
            <label className="mb-1 block font-medium">Tutar</label>
            <input
              type="text"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <Button type="submit" size="sm" className="h-8">
            <Plus className="h-3.5 w-3.5" /> Fatura Ekle
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-semibold">
          <Receipt className="h-4 w-4 text-zinc-500" />
          Siparişler & Faturalar ({store.orders.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Fatura No</th>
                <th className="px-4 py-2.5">Müşteri</th>
                <th className="px-4 py-2.5">Plan</th>
                <th className="px-4 py-2.5">Tutar</th>
                <th className="px-4 py-2.5">Tarih</th>
                <th className="px-4 py-2.5">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {store.orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                    Henüz fatura/sipariş kaydı yok.
                  </td>
                </tr>
              ) : (
                store.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold">{o.orderNo}</td>
                    <td className="px-4 py-2.5 font-medium">{o.customer}</td>
                    <td className="px-4 py-2.5">{o.plan}</td>
                    <td className="px-4 py-2.5 font-mono">{o.amount}</td>
                    <td className="px-4 py-2.5 text-zinc-500">{o.date}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={o.status === 'paid' ? 'success' : 'warning'}>
                        {o.status === 'paid' ? 'Ödendi' : 'Bekliyor'}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function AdminBlogPanel({
  store,
  updateStore,
}: {
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Şantiye Yönetimi');

  const addPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: BlogPost = {
      id: crypto.randomUUID(),
      title: title.trim(),
      category,
      published: true,
      date: new Date().toLocaleDateString('tr-TR'),
    };
    updateStore((p) => ({ ...p, posts: [item, ...p.posts] }));
    setTitle('');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 text-xs">
        <form onSubmit={addPost} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block font-medium">Yazı Başlığı</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Şantiyede Hakediş ve Maliyet Kontrolü"
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="w-44">
            <label className="mb-1 block font-medium">Kategori</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <Button type="submit" size="sm" className="h-8">
            <Plus className="h-3.5 w-3.5" /> Yazı Ekle
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-semibold">
          <Newspaper className="h-4 w-4 text-zinc-500" />
          Blog Yazıları ({store.posts.length})
        </div>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
          {store.posts.length === 0 ? (
            <div className="px-4 py-8 text-center text-zinc-500">Henüz blog yazısı yok.</div>
          ) : (
            store.posts.map((post) => (
              <div key={post.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <div className="font-medium">{post.title}</div>
                  <div className="text-[11px] text-zinc-500">
                    {post.category} · {post.date}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateStore((p) => ({
                        ...p,
                        posts: p.posts.map((x) =>
                          x.id === post.id ? { ...x, published: !x.published } : x
                        ),
                      }))
                    }
                    className="cursor-pointer"
                  >
                    <Badge variant={post.published ? 'success' : 'secondary'}>
                      {post.published ? 'Yayında' : 'Taslak'}
                    </Badge>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      updateStore((p) => ({
                        ...p,
                        posts: p.posts.filter((x) => x.id !== post.id),
                      }))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

export function AdminContactPanel({
  store,
  updateStore,
}: {
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-semibold">
        <span className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-zinc-500" />
          İletişim Mesajları ({store.contacts.length})
        </span>
      </div>
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
        {store.contacts.length === 0 ? (
          <div className="px-4 py-10 text-center text-zinc-500">
            Henüz gelen iletişim mesajı bulunmuyor.
          </div>
        ) : (
          store.contacts.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <div className="font-medium">{c.subject}</div>
                <div className="text-[11px] text-zinc-500">
                  {c.name} ({c.email}) · {c.date}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateStore((p) => ({
                    ...p,
                    contacts: p.contacts.map((x) =>
                      x.id === c.id
                        ? { ...x, status: x.status === 'new' ? 'replied' : 'new' }
                        : x
                    ),
                  }))
                }
                className="cursor-pointer"
              >
                <Badge variant={c.status === 'replied' ? 'success' : 'warning'}>
                  {c.status === 'replied' ? 'Yanıtlandı' : 'Yeni'}
                </Badge>
              </button>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

export function AdminSupportPanel({
  store,
  updateStore,
}: {
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
}) {
  const [user, setUser] = useState('');
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const addTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    const t: SupportTicket = {
      id: crypto.randomUUID(),
      ticketNo: `SUP-${String(store.tickets.length + 10)}`,
      user: user.trim() || 'Müşteri',
      subject: subject.trim(),
      priority,
      status: 'open',
      date: new Date().toLocaleDateString('tr-TR'),
    };
    updateStore((p) => ({ ...p, tickets: [t, ...p.tickets] }));
    setSubject('');
    setUser('');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 text-xs">
        <form onSubmit={addTicket} className="flex flex-wrap items-end gap-2">
          <div className="w-44">
            <label className="mb-1 block font-medium">Kullanıcı / Firma</label>
            <input
              type="text"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              placeholder="Örn: Ahmet Yılmaz"
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block font-medium">Destek Konusu *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Talep açıklaması..."
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="w-32">
            <label className="mb-1 block font-medium">Öncelik</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2"
            >
              <option value="low">Düşük</option>
              <option value="medium">Orta</option>
              <option value="high">Yüksek</option>
            </select>
          </div>
          <Button type="submit" size="sm" className="h-8">
            <Plus className="h-3.5 w-3.5" /> Talep Aç
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-semibold">
          <Headphones className="h-4 w-4 text-zinc-500" />
          Destek Talepleri ({store.tickets.length})
        </div>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
          {store.tickets.length === 0 ? (
            <div className="px-4 py-8 text-center text-zinc-500">Açık destek talebi yok.</div>
          ) : (
            store.tickets.map((t) => (
              <div key={t.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <div className="font-medium">
                    <span className="mr-2 font-mono text-zinc-500">{t.ticketNo}</span>
                    {t.subject}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {t.user} · {t.date}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={t.priority === 'high' ? 'warning' : 'secondary'}>
                    {t.priority === 'high' ? 'Yüksek' : t.priority === 'medium' ? 'Orta' : 'Düşük'}
                  </Badge>
                  <button
                    type="button"
                    onClick={() =>
                      updateStore((p) => ({
                        ...p,
                        tickets: p.tickets.map((x) =>
                          x.id === t.id
                            ? {
                                ...x,
                                status: x.status === 'resolved' ? 'open' : 'resolved',
                              }
                            : x
                        ),
                      }))
                    }
                    className="cursor-pointer"
                  >
                    <Badge variant={t.status === 'resolved' ? 'success' : 'default'}>
                      {t.status === 'resolved' ? 'Çözüldü' : 'Açık'}
                    </Badge>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

export function AdminCompaniesPanel({ users }: { users: Profile[] }) {
  const companiesMap = new Map<string, { name: string; members: Profile[] }>();
  users.forEach((u) => {
    const key = (u.company ?? '').trim() || 'Belirtilmemiş Firma';
    const cur = companiesMap.get(key) ?? { name: key, members: [] };
    cur.members.push(u);
    companiesMap.set(key, cur);
  });
  const companies = Array.from(companiesMap.values());

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-semibold">
        <Building2 className="h-4 w-4 text-zinc-500" />
        Şirketler & Ajanslar ({companies.length})
      </div>
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
        {companies.map((c) => (
          <div key={c.name} className="flex items-center justify-between px-4 py-3">
            <div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100">{c.name}</div>
              <div className="text-[11px] text-zinc-500">
                {c.members.map((m) => m.full_name || m.email).join(', ')}
              </div>
            </div>
            <Badge variant="default">{c.members.length} Kullanıcı</Badge>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function AdminAnalyticsPanel({
  users,
  projects,
  contractCount,
}: {
  users: Profile[];
  projects: (Project & { blockCount: number; contractCount: number })[];
  contractCount: number;
}) {
  const activeUsers = users.filter((u) => u.plan_status === 'active').length;
  const teamPlanUsers = users.filter((u) => u.plan === 'team' || u.plan === 'enterprise').length;
  const totalBlocks = projects.reduce((s, p) => s + p.blockCount, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Widget index={0} className="!p-4">
          <WidgetHeader
            icon={<BarChart3 className="h-4 w-4" />}
            title="Aktif Hesap Oranı"
            subtitle={`${activeUsers} / ${users.length} kullanıcı`}
            tint="blue"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber
                  value={users.length ? Math.round((activeUsers / users.length) * 100) : 0}
                  suffix="%"
                />
              </span>
            }
          />
        </Widget>
        <Widget index={1} className="!p-4">
          <WidgetHeader
            icon={<ShieldCheck className="h-4 w-4" />}
            title="Takım Planı"
            subtitle="Müteahhit + Ekip"
            tint="purple"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={teamPlanUsers} />
              </span>
            }
          />
        </Widget>
        <Widget index={2} className="!p-4">
          <WidgetHeader
            icon={<Building2 className="h-4 w-4" />}
            title="Toplam Blok"
            subtitle={`${projects.length} proje`}
            tint="green"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={totalBlocks} />
              </span>
            }
          />
        </Widget>
        <Widget index={3} className="!p-4">
          <WidgetHeader
            icon={<Receipt className="h-4 w-4" />}
            title="Toplam Sözleşme"
            subtitle="Tüm projeler"
            tint="amber"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={contractCount} />
              </span>
            }
          />
        </Widget>
      </div>

      <Card className="p-5 text-xs space-y-3">
        <div className="font-semibold text-sm">Proje Yoğunluk Dağılımı</div>
        {projects.map((p) => (
          <div key={p.id} className="space-y-1">
            <div className="flex justify-between">
              <span className="font-medium">{p.name}</span>
              <span className="text-zinc-500">
                {p.blockCount} blok · {p.contractCount} sözleşme
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-zinc-900 dark:bg-zinc-100"
                style={{
                  width: `${Math.min(100, Math.max(8, totalBlocks ? (p.blockCount / totalBlocks) * 100 : 0))}%`,
                }}
              />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export function AdminSettingsHub({
  config,
  setConfig,
  store,
  updateStore,
  onSaveConfig,
  activeSubTab,
  onSubTabChange,
}: {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig>>;
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
  onSaveConfig: () => void;
  activeSubTab?: 'identity' | 'imprint' | 'mode' | 'stripe';
  onSubTabChange?: (next: 'identity' | 'imprint' | 'mode' | 'stripe') => void;
}) {
  const [localSubTab, setLocalSubTab] = useState<'identity' | 'imprint' | 'mode' | 'stripe'>('identity');
  const subTab = activeSubTab ?? localSubTab;
  const setSubTab = (next: 'identity' | 'imprint' | 'mode' | 'stripe') => {
    setLocalSubTab(next);
    onSubTabChange?.(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {(
            [
              { id: 'identity', label: 'Site Kimliği (Identity)', icon: Globe },
              { id: 'imprint', label: 'Şirket Künyesi', icon: Building2 },
              { id: 'mode', label: 'Bakım Modu (Mode)', icon: ShieldCheck },
              { id: 'stripe', label: 'Ödeme & Stripe', icon: CreditCard },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium cursor-pointer ${
                  subTab === t.id
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <Button size="sm" onClick={onSaveConfig}>
          <Save className="h-3.5 w-3.5" /> Kaydet
        </Button>
      </div>

      {subTab === 'identity' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Site Başlığı</label>
                <input
                  type="text"
                  value={config.site.siteName}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      site: { ...prev.site, siteName: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Destek E-posta</label>
                <input
                  type="email"
                  value={config.site.supportEmail}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      site: { ...prev.site, supportEmail: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Destek Telefon</label>
                <input
                  type="text"
                  value={config.site.supportPhone}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      site: { ...prev.site, supportPhone: e.target.value },
                    }))
                  }
                  placeholder="+90 5xx xxx xx xx"
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Site Alt Başlığı</label>
                <input
                  type="text"
                  value={config.site.siteSubtitle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      site: { ...prev.site, siteSubtitle: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
            </div>
          </Card>

          <AdminSiteLogoPanel config={config} setConfig={setConfig} />
        </div>
      )}

      {subTab === 'imprint' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <h3 className="text-sm font-semibold">Resmi Şirket Künyesi (Impressum)</h3>
            <p className="text-[11px] text-zinc-500">
              Bu bilgiler <code className="font-mono">/kunye</code> sayfasında, yasal politikalarda ve site altbilgisinde (footer) otomatik kullanılır.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(
              [
                ['brandName', 'Marka / Platform Adı'],
                ['companyName', 'Resmi Ticari Unvan'],
                ['legalForm', 'Hukuki Statü (A.Ş. / Ltd. Şti.)'],
                ['mersisNo', 'MERSİS Numarası'],
                ['tradeRegistryNo', 'Ticaret Sicil Kaydı'],
                ['taxOffice', 'Vergi Dairesi'],
                ['taxNumber', 'Vergi Kimlik No (VKN)'],
                ['email', 'Resmi E-posta'],
                ['kepAddress', 'KEP Adresi'],
                ['phone', 'Telefon'],
                ['website', 'Web Sitesi'],
                ['responsiblePerson', 'Yasal Temsilci / Sorumlu Birim'],
                ['address', 'Merkez Adres'],
                ['cityCountry', 'İlçe / Şehir / Ülke'],
                ['workingHours', 'Çalışma Saatleri'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="mb-1 block font-medium">{label}</label>
                <input
                  type="text"
                  value={config.imprint[key]}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      imprint: { ...prev.imprint, [key]: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {subTab === 'mode' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
            <div>
              <div className="font-medium">Bakım Modu</div>
              <div className="text-[11px] text-zinc-500">
                Aktif edildiğinde yalnızca Admin kullanıcılar panele erişebilir.
              </div>
            </div>
            <input
              type="checkbox"
              checked={config.site.maintenanceMode}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  site: { ...prev.site, maintenanceMode: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-amber-600 cursor-pointer"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">Bakım Mesajı</label>
            <textarea
              rows={2}
              value={config.site.maintenanceMessage}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  site: { ...prev.site, maintenanceMessage: e.target.value },
                }))
              }
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2.5"
            />
          </div>
        </Card>
      )}

      {subTab === 'stripe' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
            <div>
              <div className="font-medium">Stripe Ödeme Entegrasyonu</div>
              <div className="text-[11px] text-zinc-500">
                Bireysel ve Takım planları için otomatik ödeme tahsilatını etkinleştirir.
              </div>
            </div>
            <input
              type="checkbox"
              checked={store.stripe.enabled}
              onChange={(e) =>
                updateStore((p) => ({
                  ...p,
                  stripe: { ...p.stripe, enabled: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-emerald-600 cursor-pointer"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium">Publishable Key</label>
              <input
                type="text"
                value={store.stripe.publishableKey}
                onChange={(e) =>
                  updateStore((p) => ({
                    ...p,
                    stripe: { ...p.stripe, publishableKey: e.target.value },
                  }))
                }
                placeholder="pk_live_..."
                className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Para Birimi</label>
              <select
                value={store.stripe.currency}
                onChange={(e) =>
                  updateStore((p) => ({
                    ...p,
                    stripe: { ...p.stripe, currency: e.target.value },
                  }))
                }
                className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
              >
                <option value="TRY">TRY (₺)</option>
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

export function AdminUIKitPanel() {
  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4 text-xs">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Palette className="h-4 w-4 text-zinc-500" />
          Tasarım Sistemi & UI Kit Bileşenleri
        </div>

        <div className="space-y-2">
          <div className="font-medium text-zinc-500">Buton Varyantları</div>
          <div className="flex flex-wrap gap-2">
            <Button variant="default" size="sm">Primary</Button>
            <Button variant="outline" size="sm">Outline</Button>
            <Button variant="ghost" size="sm">Ghost</Button>
            <Button variant="destructive" size="sm">Destructive</Button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-medium text-zinc-500">Rozet (Badge) Varyantları</div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="default">Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="success">Success</Badge>
            <Badge variant="warning">Warning</Badge>
            <Badge variant="outline">Outline</Badge>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function AdminUpdatesPanel({
  store,
  updateStore,
}: {
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
}) {
  const [version, setVersion] = useState('v1.5.0');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');

  const addUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: UpdateNote = {
      id: crypto.randomUUID(),
      version: version.trim() || 'v1.0.0',
      title: title.trim(),
      summary: summary.trim(),
      date: new Date().toLocaleDateString('tr-TR'),
    };
    updateStore((p) => ({ ...p, updates: [item, ...p.updates] }));
    setTitle('');
    setSummary('');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 text-xs">
        <form onSubmit={addUpdate} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium">Sürüm</label>
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block font-medium">Başlık *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Yenilik başlığı"
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block font-medium">Özet</label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Kısa açıklama"
              className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" className="h-8 w-full">
              <Plus className="h-3.5 w-3.5" /> Yayınla
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-2.5">
        {store.updates.map((u) => (
          <Card key={u.id} className="p-4 text-xs flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Megaphone className="h-3.5 w-3.5 text-blue-600" />
                <Badge variant="default">{u.version}</Badge>
                <span className="font-semibold">{u.title}</span>
                <span className="text-[11px] text-zinc-500">{u.date}</span>
              </div>
              {u.summary && <p className="text-zinc-600 dark:text-zinc-400">{u.summary}</p>}
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                updateStore((p) => ({ ...p, updates: p.updates.filter((x) => x.id !== u.id) }))
              }
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminMediaLibraryPanel({
  store,
  updateStore,
}: {
  store: AdminModulesStore;
  updateStore: (fn: (p: AdminModulesStore) => AdminModulesStore) => void;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleUpload = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const asset: MediaAsset = {
          id: crypto.randomUUID(),
          name: file.name,
          dataUrl: String(reader.result),
          addedAt: new Date().toLocaleDateString('tr-TR'),
        };
        updateStore((p) => ({ ...p, media: [asset, ...p.media] }));
      };
      reader.readAsDataURL(file);
    });
  };

  return (
    <Card className="p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
        <span className="flex items-center gap-2 font-semibold text-sm">
          <ImageIcon className="h-4 w-4 text-zinc-500" />
          Medya Kütüphanesi ({store.media.length})
        </span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 px-3 py-1.5 font-medium">
          <UploadCloud className="h-3.5 w-3.5" />
          Görsel Yükle
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => handleUpload(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {store.media.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 py-10 text-center text-zinc-500">
          Henüz medya dosyası yüklenmedi.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {store.media.map((m) => (
            <div
              key={m.id}
              className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.dataUrl} alt={m.name} className="h-28 w-full object-cover" />
              <div className="flex items-center justify-between gap-1 bg-zinc-50 dark:bg-zinc-900 px-2 py-1.5">
                <span className="truncate text-[10px] text-zinc-600 dark:text-zinc-400">
                  {m.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(m.dataUrl);
                      setCopiedId(m.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    title="Kopyala"
                    className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    {copiedId === m.id ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateStore((p) => ({
                        ...p,
                        media: p.media.filter((x) => x.id !== m.id),
                      }))
                    }
                    className="p-1 text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
