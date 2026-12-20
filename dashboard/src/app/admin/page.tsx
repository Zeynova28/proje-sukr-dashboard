'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  Building01Icon,
  CheckmarkBadge01Icon,
  File01Icon,
  Logout01Icon,
  Moon01Icon,
  ShieldUserIcon,
  SidebarLeft01Icon,
  Sun01Icon,
  UserMultiple02Icon,
} from '@hugeicons/core-free-icons';
import {
  BarChart3,
  Briefcase,
  Building2,
  Check,
  Crown,
  Globe,
  Headphones,
  Image as ImageIcon,
  KeyRound,
  LayoutTemplate,
  Mail,
  Megaphone,
  Menu,
  Newspaper,
  Palette,
  Pencil,
  Plus,
  Receipt,
  Save,
  Search,
  Send,
  Settings,
  Smartphone,
  UserCircle,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  AdminAnalyticsPanel,
  AdminBlogPanel,
  AdminCompaniesPanel,
  AdminContactPanel,
  AdminMediaLibraryPanel,
  AdminOrdersPanel,
  AdminSettingsHub,
  AdminSupportPanel,
  AdminUIKitPanel,
  AdminUpdatesPanel,
  useAdminModulesStore,
} from '@/components/admin/AdminExtraModules';
import { AdminDesignSystemPanel } from '@/components/admin/AdminDesignSystemPanel';
import {
  supabase,
  type Contract,
  type CustomerRole,
  type Profile,
  type Project,
  type UserPlan,
  type UserRole,
} from '@/lib/supabase';
import {
  DEFAULT_SITE_CONFIG,
  loadSiteConfig,
  loadSiteConfigRemote,
  saveSiteConfigRemote,
  type SiteConfig,
} from '@/lib/siteConfig';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { PageEditor } from '@/components/page-editor/PageEditor';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

type AdminTab =
  | 'overview'
  | 'projects'
  | 'contracts'
  | 'orders'
  | 'page-editor'
  | 'blog'
  | 'contact'
  | 'support'
  | 'users'
  | 'edit-companies'
  | 'teams'
  | 'plans'
  | 'analytics'
  | 'mail'
  | 'pwa'
  | 'settings'
  | 'ui-kit'
  | 'updates'
  | 'media-library'
  | 'theme';

interface AdminNavItem {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

const USER_TYPE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  user: 'Müşteri',
};

const CUSTOMER_ROLE_LABELS: Record<CustomerRole, string> = {
  muteahhit: 'Müteahhit (Team Leader)',
  sef: 'Şef (Yönetici)',
  isci: 'İşçi',
};

const PLAN_LABELS: Record<UserPlan, string> = {
  free: 'Ücretsiz',
  individual: 'Bireysel',
  team: 'Takım',
  pro: 'Bireysel (Pro)',
  enterprise: 'Takım (Kurumsal)',
};

const USER_META_KEY = 'proje_sukr_user_meta';

interface ExtendedUserMeta {
  first_name?: string;
  last_name?: string;
  company?: string;
  position?: string;
  customer_role?: CustomerRole | null;
  plan?: UserPlan;
  team_leader_id?: string | null;
  assigned_project_ids?: string[];
}

interface MailLogItem {
  id: string;
  to: string;
  subject: string;
  ok: boolean;
  detail: string;
  at: string;
}

function splitName(fullName: string | null | undefined): { first: string; last: string } {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'projects',
  'contracts',
  'orders',
  'page-editor',
  'blog',
  'contact',
  'support',
  'users',
  'edit-companies',
  'teams',
  'plans',
  'analytics',
  'mail',
  'pwa',
  'settings',
  'ui-kit',
  'updates',
  'media-library',
  'theme',
];

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 text-xs text-zinc-500">
          Admin paneli yükleniyor...
        </div>
      }
    >
      <PlanGuard requireAdmin>
        {(profile) => <AdminContent currentProfile={profile} />}
      </PlanGuard>
    </Suspense>
  );
}

function AdminContent({ currentProfile }: { currentProfile: Profile }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab') as AdminTab | null;
  const activeTab: AdminTab = rawTab && VALID_ADMIN_TABS.includes(rawTab) ? rawTab : 'overview';
  const rawSettingsTab = searchParams.get('settingsTab');
  const settingsSubTab: 'identity' | 'imprint' | 'mode' | 'stripe' =
    rawSettingsTab === 'imprint'
      ? 'imprint'
      : rawSettingsTab === 'mode'
        ? 'mode'
        : rawSettingsTab === 'stripe'
          ? 'stripe'
          : 'identity';

  const navigateTab = useCallback(
    (tab: AdminTab) => {
      if (tab === 'settings') {
        router.push('/admin?tab=settings&settingsTab=site&sitePage=identity', { scroll: false });
      } else {
        router.push(`/admin?tab=${tab}`, { scroll: false });
      }
    },
    [router]
  );

  const navigateSettingsSubTab = useCallback(
    (sub: 'identity' | 'imprint' | 'mode' | 'stripe') => {
      if (sub === 'identity') {
        router.push('/admin?tab=settings&settingsTab=site&sitePage=identity', { scroll: false });
      } else {
        router.push(`/admin?tab=settings&settingsTab=${sub}`, { scroll: false });
      }
    },
    [router]
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const [users, setUsers] = useState<Profile[]>([]);
  const [projects, setProjects] = useState<(Project & { blockCount: number; contractCount: number })[]>([]);
  const [contracts, setContracts] = useState<(Contract & { projectName: string })[]>([]);
  const [userMetaMap, setUserMetaMap] = useState<Record<string, ExtendedUserMeta>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [dark, setDark] = useState(false);

  const [headerSearch, setHeaderSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | UserRole>('all');
  const [customerRoleFilter, setCustomerRoleFilter] = useState<'all' | CustomerRole>('all');
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const { store: adminStore, updateStore: updateAdminStore } = useAdminModulesStore();

  // User Create/Edit Modal State
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uFirstName, setUFirstName] = useState('');
  const [uLastName, setULastName] = useState('');
  const [uCompany, setUCompany] = useState('');
  const [uPosition, setUPosition] = useState('');
  const [uRole, setURole] = useState<UserRole>('user');
  const [uCustomerRole, setUCustomerRole] = useState<CustomerRole>('isci');
  const [uPlan, setUPlan] = useState<UserPlan>('free');
  const [uStatus, setUStatus] = useState<'active' | 'inactive'>('active');
  const [uTeamLeaderId, setUTeamLeaderId] = useState<string>('');
  const [uAssignedProjects, setUAssignedProjects] = useState<string[]>([]);
  const [showAllProjectsOverride, setShowAllProjectsOverride] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

  // Resend Test Mail State
  const [testTo, setTestTo] = useState(currentProfile.email);
  const [testSubject, setTestSubject] = useState('Şantiye Yönetim Sistemi — Test E-postası');
  const [testBody, setTestBody] = useState(
    'Merhaba, Resend e-posta entegrasyonu başarıyla çalışıyor.'
  );
  const [sendingMail, setSendingMail] = useState(false);
  const [mailLogs, setMailLogs] = useState<MailLogItem[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    const isDark = saved === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const id = setTimeout(() => {
      setDark(isDark);
      setConfig(loadSiteConfig());
      void loadSiteConfigRemote().then((remote) => setConfig(remote));
      try {
        const raw = localStorage.getItem(USER_META_KEY);
        if (raw) setUserMetaMap(JSON.parse(raw) as Record<string, ExtendedUserMeta>);
      } catch {
        setUserMetaMap({});
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const saveUserMeta = (next: Record<string, ExtendedUserMeta>) => {
    setUserMetaMap(next);
    try {
      localStorage.setItem(USER_META_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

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
    const [uRes, pRes, bRes, cRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('projects').select('*').order('created_at', { ascending: true }),
      supabase.from('blocks').select('project_id'),
      supabase.from('contracts').select('*').order('created_at', { ascending: false }),
    ]);
    if (uRes.error) setMsg(`Hata: ${uRes.error.message}`);
    setUsers((uRes.data ?? []) as Profile[]);

    const pList = (pRes.data ?? []) as Project[];
    const pNames = new Map(pList.map((p) => [p.id, p.name]));

    const bCounts = new Map<string, number>();
    (bRes.data ?? []).forEach((b: { project_id: string }) => {
      bCounts.set(b.project_id, (bCounts.get(b.project_id) ?? 0) + 1);
    });

    const cList = (cRes.data ?? []) as Contract[];
    const cCounts = new Map<string, number>();
    cList.forEach((c) => {
      cCounts.set(c.project_id, (cCounts.get(c.project_id) ?? 0) + 1);
    });

    setProjects(
      pList.map((p) => ({
        ...p,
        blockCount: bCounts.get(p.id) ?? 0,
        contractCount: cCounts.get(p.id) ?? 0,
      }))
    );
    setContracts(
      cList.map((c) => ({
        ...c,
        projectName: pNames.get(c.project_id) ?? 'Proje',
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const mergedUsers = useMemo(() => {
    return users.map((u) => {
      const m = userMetaMap[u.id] ?? {};
      const parts = splitName(u.full_name);
      return {
        ...u,
        first_name: u.first_name ?? m.first_name ?? parts.first,
        last_name: u.last_name ?? m.last_name ?? parts.last,
        company: u.company ?? m.company ?? null,
        position: u.position ?? m.position ?? null,
        customer_role: u.role === 'admin' ? null : (u.customer_role ?? m.customer_role ?? 'isci'),
        plan: m.plan ?? u.plan,
        team_leader_id: u.team_leader_id ?? m.team_leader_id ?? null,
        assigned_project_ids: u.assigned_project_ids ?? m.assigned_project_ids ?? [],
      };
    });
  }, [users, userMetaMap]);

  const teamLeaders = useMemo(
    () =>
      mergedUsers.filter(
        (u) =>
          (u.role === 'user' && u.customer_role === 'muteahhit') ||
          u.plan === 'team' ||
          u.plan === 'enterprise'
      ),
    [mergedUsers]
  );

  // Projeler global değildir: şirket, takım lideri veya mevcut kullanıcı atamasına göre filtrelenir.
  const { scopedProjectsForModal, projectScopeLabel } = useMemo(() => {
    if (uRole === 'admin' || showAllProjectsOverride) {
      return {
        scopedProjectsForModal: projects,
        projectScopeLabel: uRole === 'admin' ? 'Admin (Tümü)' : 'Admin İstisnası (Tümü)',
      };
    }

    const allowedIds = new Set<string>(uAssignedProjects);

    if (uTeamLeaderId) {
      const leader = mergedUsers.find((u) => u.id === uTeamLeaderId);
      const leaderAssigned = leader?.assigned_project_ids ?? [];
      leaderAssigned.forEach((id) => allowedIds.add(id));
      const filtered = projects.filter((p) => allowedIds.has(p.id));
      return {
        scopedProjectsForModal: filtered,
        projectScopeLabel: `Lider: ${leader?.full_name || leader?.email || 'Seçili'}`,
      };
    }

    const companyKey = uCompany.trim().toLowerCase();
    if (companyKey) {
      mergedUsers.forEach((u) => {
        if ((u.company ?? '').trim().toLowerCase() === companyKey) {
          (u.assigned_project_ids ?? []).forEach((id) => allowedIds.add(id));
        }
      });
      const filtered = projects.filter((p) => allowedIds.has(p.id));
      return {
        scopedProjectsForModal: filtered,
        projectScopeLabel: `Şirket: ${uCompany.trim()}`,
      };
    }

    return {
      scopedProjectsForModal: projects.filter((p) => allowedIds.has(p.id)),
      projectScopeLabel: 'Şirket / Lider seçilmedi',
    };
  }, [uRole, showAllProjectsOverride, projects, uAssignedProjects, uTeamLeaderId, uCompany, mergedUsers]);

  const navGroups: AdminNavGroup[] = useMemo(
    () => [
      {
        id: 'primary',
        label: 'Genel & Operasyon',
        items: [
          { id: 'overview', label: 'Genel Bakış', icon: Zap },
          { id: 'projects', label: 'Projeler & Bloklar', icon: Building2, badge: projects.length },
          { id: 'contracts', label: 'Sözleşmeler', icon: Receipt, badge: contracts.length },
          { id: 'orders', label: 'Siparişler & Faturalar', icon: Receipt, badge: adminStore.orders.length },
          { id: 'page-editor', label: 'Sayfa Yöneticisi', icon: LayoutTemplate },
          { id: 'blog', label: 'Blog Yönetimi', icon: Newspaper, badge: adminStore.posts.length },
        ],
      },
      {
        id: 'support',
        label: 'İletişim & Destek',
        items: [
          { id: 'contact', label: 'İletişim Mesajları', icon: Mail, badge: adminStore.contacts.length },
          { id: 'support', label: 'Destek Talepleri', icon: Headphones, badge: adminStore.tickets.length },
        ],
      },
      {
        id: 'users',
        label: 'Kullanıcılar & Erişim',
        items: [
          { id: 'users', label: 'Kullanıcılar', icon: Users, badge: users.length },
          { id: 'edit-companies', label: 'Şirketler & Ajanslar', icon: Building2 },
          { id: 'teams', label: 'Takımlar', icon: UserCircle, badge: teamLeaders.length },
          { id: 'plans', label: 'Planlar', icon: Crown },
        ],
      },
      {
        id: 'platform',
        label: 'Platform & Analitik',
        items: [
          { id: 'analytics', label: 'Analitik', icon: BarChart3 },
          { id: 'mail', label: 'E-posta (Resend)', icon: Mail },
          { id: 'pwa', label: 'PWA & Mobil', icon: Smartphone },
        ],
      },
      {
        id: 'configuration',
        label: 'Yapılandırma',
        items: [
          { id: 'settings', label: 'Site Ayarları', icon: Settings },
          { id: 'ui-kit', label: 'UI Kit', icon: Palette },
          { id: 'updates', label: 'Sürüm Notları', icon: Megaphone, badge: adminStore.updates.length },
          { id: 'media-library', label: 'Medya Kütüphanesi', icon: ImageIcon, badge: adminStore.media.length },
          { id: 'theme', label: 'Tema & Görünüm', icon: Palette },
        ],
      },
    ],
    [
      projects.length,
      contracts.length,
      users.length,
      teamLeaders.length,
      adminStore.orders.length,
      adminStore.posts.length,
      adminStore.contacts.length,
      adminStore.tickets.length,
      adminStore.updates.length,
      adminStore.media.length,
    ]
  );

  const activeNavLabel =
    navGroups.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ?? 'Admin Paneli';

  const openNewUser = () => {
    setEditingUser(null);
    setUEmail('');
    setUPassword('');
    setUFirstName('');
    setULastName('');
    setUCompany('');
    setUPosition('');
    setURole('user');
    setUCustomerRole('isci');
    setUPlan('team');
    setUStatus('active');
    setUTeamLeaderId('');
    setUAssignedProjects([]);
    setShowAllProjectsOverride(false);
    setUserModalOpen(true);
  };

  const openEditUser = (u: Profile) => {
    const m = userMetaMap[u.id] ?? {};
    const parts = splitName(u.full_name);
    setEditingUser(u);
    setUEmail(u.email);
    setUPassword('');
    setUFirstName(u.first_name ?? m.first_name ?? parts.first);
    setULastName(u.last_name ?? m.last_name ?? parts.last);
    setUCompany(u.company ?? m.company ?? '');
    setUPosition(u.position ?? m.position ?? '');
    setURole(u.role);
    setUCustomerRole(u.customer_role ?? m.customer_role ?? 'isci');
    setUPlan(m.plan ?? u.plan);
    setUStatus(u.plan_status);
    setUTeamLeaderId(u.team_leader_id ?? m.team_leader_id ?? '');
    setUAssignedProjects(u.assigned_project_ids ?? m.assigned_project_ids ?? []);
    setShowAllProjectsOverride(false);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      const dbRole: UserRole = uRole === 'admin' ? 'admin' : 'user';
      const dbPlan = uPlan === 'free' ? 'free' : uPlan === 'team' ? 'enterprise' : 'pro';
      const fName = uFirstName.trim();
      const lName = uLastName.trim();
      const combinedName = `${fName} ${lName}`.trim();
      const effectiveCustomerRole = dbRole === 'user' ? uCustomerRole : null;

      if (editingUser) {
        const { data, error } = await supabase
          .from('profiles')
          .update({
            full_name: combinedName || null,
            role: dbRole,
            plan: dbPlan,
            plan_status: uStatus,
          })
          .eq('id', editingUser.id)
          .select()
          .single();
        if (error) throw error;

        if (uPassword.trim()) {
          const pwRes = await fetch('/api/admin/users', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: editingUser.id, password: uPassword.trim() }),
          });
          const pwJson = (await pwRes.json()) as { ok?: boolean; error?: string };
          if (!pwJson.ok) {
            setMsg(`Profil güncellendi ancak şifre güncellenemedi: ${pwJson.error}`);
          } else {
            setMsg('Kullanıcı bilgileri ve şifresi güncellendi.');
          }
        } else {
          setMsg('Kullanıcı bilgileri ve atamaları güncellendi.');
        }

        if (data) {
          setUsers((prev) => prev.map((x) => (x.id === editingUser.id ? (data as Profile) : x)));
        }
        saveUserMeta({
          ...userMetaMap,
          [editingUser.id]: {
            first_name: fName,
            last_name: lName,
            company: uCompany.trim(),
            position: uPosition.trim(),
            customer_role: effectiveCustomerRole,
            plan: uPlan,
            team_leader_id: dbRole === 'user' ? uTeamLeaderId || null : null,
            assigned_project_ids: uAssignedProjects,
          },
        });
        setUserModalOpen(false);
      } else {
        const res = await fetch('/api/admin/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: uEmail.trim(),
            password: uPassword.trim(),
            first_name: fName,
            last_name: lName,
            full_name: combinedName,
            company: uCompany.trim(),
            position: uPosition.trim(),
            role: dbRole,
            plan: dbPlan,
            plan_status: uStatus,
          }),
        });
        const json = (await res.json()) as { ok?: boolean; profile?: Profile; error?: string };
        if (!json.ok || !json.profile) {
          throw new Error(json.error || 'Kullanıcı oluşturulamadı.');
        }
        setUsers((prev) => [json.profile!, ...prev]);
        saveUserMeta({
          ...userMetaMap,
          [json.profile.id]: {
            first_name: fName,
            last_name: lName,
            company: uCompany.trim(),
            position: uPosition.trim(),
            customer_role: effectiveCustomerRole,
            plan: uPlan,
            team_leader_id: dbRole === 'user' ? uTeamLeaderId || null : null,
            assigned_project_ids: uAssignedProjects,
          },
        });
        setMsg(`"${combinedName || uEmail}" kullanıcısı oluşturuldu.`);
        setUserModalOpen(false);
      }
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveConfig = () => {
    void saveSiteConfigRemote(config).then(() => {
      setMsg('Site, logo, tema renkleri, tipografi, PWA ve e-posta yapılandırması kaydedildi.');
    });
  };

  const handleSendTestMail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingMail(true);
    try {
      const res = await fetch('/api/mail/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: testTo,
          subject: testSubject,
          text: testBody,
          fromName: config.mail.fromName,
          fromEmail: config.mail.fromEmail,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; id?: string; error?: string };
      const log: MailLogItem = {
        id: crypto.randomUUID(),
        to: testTo,
        subject: testSubject,
        ok: Boolean(json.ok),
        detail: json.ok ? `Gönderildi (${json.id ?? 'OK'})` : json.error || 'Hata',
        at: new Date().toLocaleTimeString('tr-TR'),
      };
      setMailLogs((prev) => [log, ...prev]);
      setMsg(json.ok ? 'Test e-postası Resend üzerinden gönderildi.' : `Mail Hatası: ${log.detail}`);
    } catch (err) {
      setMsg(`Mail Hatası: ${(err as Error).message}`);
    } finally {
      setSendingMail(false);
    }
  };

  const paidCount = mergedUsers.filter((u) => u.plan !== 'free' && u.plan_status === 'active').length;
  const adminCount = mergedUsers.filter((u) => u.role === 'admin').length;

  const filteredUsers = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    return mergedUsers.filter((u) => {
      if (typeFilter !== 'all' && u.role !== typeFilter) return false;
      if (
        typeFilter === 'user' &&
        customerRoleFilter !== 'all' &&
        u.customer_role !== customerRoleFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.full_name ?? '').toLowerCase().includes(q) ||
        (u.company ?? '').toLowerCase().includes(q) ||
        (u.position ?? '').toLowerCase().includes(q)
      );
    });
  }, [mergedUsers, headerSearch, typeFilter, customerRoleFilter]);

  const filteredProjects = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.location ?? '').toLowerCase().includes(q)
    );
  }, [projects, headerSearch]);

  const filteredContracts = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (!q) return contracts;
    return contracts.filter(
      (c) =>
        c.contractor_name.toLowerCase().includes(q) ||
        c.scope.toLowerCase().includes(q) ||
        c.projectName.toLowerCase().includes(q)
    );
  }, [contracts, headerSearch]);

  const renderSidebarInner = (isMobile = false) => {
    const compact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 select-none">
        {/* Üst Logo Alanı (Header h-16 ile hizalı) */}
        <div
          className={`flex h-16 items-center border-b border-zinc-200 dark:border-zinc-800 ${
            compact ? 'justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {(dark ? config.branding.adminLogoDark || config.branding.logoDark : config.branding.adminLogoLight || config.branding.logoLight) ? (
              <img
                src={
                  dark
                    ? config.branding.adminLogoDark || config.branding.logoDark
                    : config.branding.adminLogoLight || config.branding.logoLight
                }
                alt={config.site.siteName}
                style={{ height: compact ? 24 : config.branding.adminLogoHeight, width: 'auto' }}
                className="max-w-[150px] object-contain"
              />
            ) : (
              <>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                  <HugeiconsIcon icon={ShieldUserIcon} size={18} />
                </div>
                {!compact && (
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-xs font-bold tracking-wide uppercase">
                      Admin Console
                    </div>
                    <div className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                      {config.site.siteName}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          {!isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((c) => !c)}
              title={compact ? 'Menüyü genişlet' : 'Menüyü daralt'}
              className="h-8 w-8 text-zinc-500"
            >
              <HugeiconsIcon icon={SidebarLeft01Icon} size={16} />
            </Button>
          )}
        </div>

        {/* Gruplanmış Bauia Tarzı Navigasyon */}
        <nav className="flex-1 space-y-3 overflow-y-auto p-2">
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-0.5">
              {!compact && (
                <div className="px-2 pb-0.5 text-[10px] font-medium tracking-tight text-zinc-400">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={compact ? item.label : undefined}
                    onClick={() => {
                      navigateTab(item.id);
                      setHeaderSearch('');
                      if (isMobile) setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-md py-1.5 text-[12px] tracking-tight font-medium transition-colors cursor-pointer ${
                      compact ? 'justify-center px-2' : 'px-2 text-left'
                    } ${
                      active
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      {!compact && <span className="truncate">{item.label}</span>}
                    </span>
                    {!compact && item.badge !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                          active
                            ? 'bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-900'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Alt Kısım */}
        <div className="border-t border-zinc-200 dark:border-zinc-800 p-2.5 space-y-1.5">
          <Link
            href="/overview"
            className={`flex w-full items-center rounded-lg py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
              compact ? 'justify-center px-2' : 'gap-2 px-2.5'
            }`}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={15} />
            {!compact && <span>Şantiye Paneline Dön</span>}
          </Link>
          <div className="flex items-center justify-between gap-1 px-1">
            <button
              type="button"
              onClick={toggleDark}
              title={dark ? 'Açık tema' : 'Koyu tema'}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {dark ? (
                <HugeiconsIcon icon={Sun01Icon} size={15} className="text-amber-400" />
              ) : (
                <HugeiconsIcon icon={Moon01Icon} size={15} />
              )}
            </button>
            {!compact && (
              <span className="truncate text-[11px] font-medium text-zinc-500">
                {currentProfile.full_name || currentProfile.email}
              </span>
            )}
            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut();
                router.replace('/giris');
              }}
              title="Çıkış Yap"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <HugeiconsIcon icon={Logout01Icon} size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 transition-[padding] duration-300 ${
        collapsed ? 'lg:pl-[64px]' : 'lg:pl-48'
      }`}
    >
      {/* Masaüstü Sabit Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-zinc-200 dark:border-zinc-800 transition-[width] duration-300 lg:block ${
          collapsed ? 'w-[64px]' : 'w-48'
        }`}
      >
        {renderSidebarInner(false)}
      </aside>

      {/* Mobil Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              key="admin-drawer-bg"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 z-40 bg-zinc-950/50 backdrop-blur-[2px] lg:hidden"
            />
            <motion.aside
              key="admin-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="fixed inset-y-0 left-0 z-50 w-48 border-r border-zinc-200 dark:border-zinc-800 shadow-2xl lg:hidden"
            >
              {renderSidebarInner(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Sticky Top Header (h-16, Sidebar ile tam hizalı) */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden shrink-0 h-9 w-9"
            aria-label="Menüyü aç"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">
              {activeNavLabel}
            </h1>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              Admin Yönetim Konsolu
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(activeTab === 'users' || activeTab === 'projects' || activeTab === 'contracts') && (
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder={
                  activeTab === 'users'
                    ? 'Ad, şirket, e-posta ara...'
                    : activeTab === 'projects'
                      ? 'Proje ara...'
                      : 'Taşeron, kapsam ara...'
                }
                className="h-8 w-48 lg:w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-8 pr-3 text-xs"
              />
            </div>
          )}

          {activeTab === 'users' && (
            <Button size="sm" onClick={openNewUser}>
              <Plus className="h-3.5 w-3.5" />
              Yeni Kullanıcı
            </Button>
          )}

          {(activeTab === 'plans' ||
            activeTab === 'settings' ||
            activeTab === 'pwa' ||
            activeTab === 'mail' ||
            activeTab === 'theme') && (
            <Button size="sm" onClick={handleSaveConfig}>
              <Save className="h-3.5 w-3.5" />
              Kaydet
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
        {msg && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs">
            <span>{msg}</span>
            <button onClick={() => setMsg(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100">
              Kapat
            </button>
          </div>
        )}

        {/* GENEL BAKIŞ */}
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Widget index={0} className="!p-4">
                <WidgetHeader
                  icon={<HugeiconsIcon icon={UserMultiple02Icon} size={15} />}
                  title="Toplam Kullanıcı"
                  subtitle="Kayıtlı hesap"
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
                  title="Aktif Ücretli"
                  subtitle="Bireysel / Takım"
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
                  title="Yönetici"
                  subtitle="Admin rolü"
                  tint="purple"
                  extra={
                    <span className="text-xl font-bold">
                      <AnimatedNumber value={adminCount} />
                    </span>
                  }
                />
              </Widget>
              <Widget index={3} className="!p-4">
                <WidgetHeader
                  icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
                  title="Projeler"
                  subtitle="Toplam şantiye"
                  tint="amber"
                  extra={
                    <span className="text-xl font-bold">
                      <AnimatedNumber value={projects.length} />
                    </span>
                  }
                />
              </Widget>
              <Widget index={4} className="!p-4">
                <WidgetHeader
                  icon={<HugeiconsIcon icon={File01Icon} size={15} />}
                  title="Sözleşmeler"
                  subtitle="Taşeron kaydı"
                  tint="blue"
                  extra={
                    <span className="text-xl font-bold">
                      <AnimatedNumber value={contracts.length} />
                    </span>
                  }
                />
              </Widget>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-blue-600" /> Site Durumu
                  </span>
                  <Badge variant={config.site.maintenanceMode ? 'warning' : 'success'}>
                    {config.site.maintenanceMode ? 'Bakım Modu' : 'Yayında'}
                  </Badge>
                </div>
                <p className="text-zinc-500">{config.site.siteName}</p>
              </Card>

              <Card className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-emerald-600" /> PWA & Offline
                  </span>
                  <Badge variant={config.pwa.enabled ? 'success' : 'secondary'}>
                    {config.pwa.enabled ? 'Aktif' : 'Pasif'}
                  </Badge>
                </div>
                <p className="text-zinc-500">Manifest: /manifest.json · SW: /sw.js</p>
              </Card>

              <Card className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-purple-600" /> Resend Mail
                  </span>
                  <Badge variant="default">API Route</Badge>
                </div>
                <p className="text-zinc-500">Gönderici: {config.mail.fromEmail}</p>
              </Card>
            </div>
          </>
        )}

        {/* PROJELER & BLOKLAR */}
        {activeTab === 'projects' && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Proje Adı</th>
                    <th className="px-4 py-2.5">Blok / Alan</th>
                    <th className="px-4 py-2.5">Sözleşme</th>
                    <th className="px-4 py-2.5">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredProjects.map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-3 font-medium">{p.name}</td>
                      <td className="px-4 py-3">{p.blockCount}</td>
                      <td className="px-4 py-3">{p.contractCount}</td>
                      <td className="px-4 py-3">
                        <Badge variant={(p.status ?? 'active') === 'active' ? 'success' : 'warning'}>
                          {(p.status ?? 'active') === 'active' ? 'Aktif' : 'Pasif'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* SÖZLEŞMELER */}
        {activeTab === 'contracts' && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Proje</th>
                    <th className="px-4 py-2.5">Taşeron</th>
                    <th className="px-4 py-2.5">Kapsam</th>
                    <th className="px-4 py-2.5">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filteredContracts.map((c) => (
                    <tr key={c.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-2.5 text-zinc-500">{c.projectName}</td>
                      <td className="px-4 py-2.5 font-medium">{c.contractor_name}</td>
                      <td className="px-4 py-2.5">{c.scope}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={c.status === 'completed' ? 'success' : 'warning'}>
                          {c.status === 'completed' ? 'Yapılan' : 'Kalan'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* KULLANICILAR */}
        {activeTab === 'users' && (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    const nextType = e.target.value as 'all' | UserRole;
                    setTypeFilter(nextType);
                    if (nextType !== 'user') setCustomerRoleFilter('all');
                  }}
                  className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 text-xs"
                >
                  <option value="all">Tüm Kullanıcı Türleri</option>
                  <option value="admin">Admin</option>
                  <option value="user">Müşteri</option>
                </select>
                {typeFilter === 'user' && (
                  <select
                    value={customerRoleFilter}
                    onChange={(e) => setCustomerRoleFilter(e.target.value as 'all' | CustomerRole)}
                    className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 text-xs"
                  >
                    <option value="all">Tüm Müşteri Rolleri</option>
                    <option value="muteahhit">Müteahhit (Team Leader)</option>
                    <option value="sef">Şef (Yönetici)</option>
                    <option value="isci">İşçi</option>
                  </select>
                )}
              </div>
              <span className="text-[11px] text-zinc-500">{filteredUsers.length} kullanıcı</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Kullanıcı</th>
                    <th className="px-4 py-2.5">Şirket & Pozisyon</th>
                    <th className="px-4 py-2.5">Tür / Rol</th>
                    <th className="px-4 py-2.5">Plan</th>
                    <th className="px-4 py-2.5">Atanan Projeler</th>
                    <th className="px-4 py-2.5">Durum</th>
                    <th className="px-4 py-2.5 text-right">Düzenle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                        Kullanıcılar yükleniyor...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                        Kullanıcı bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const assignedCount = u.assigned_project_ids?.length ?? 0;
                      const leader = u.team_leader_id
                        ? mergedUsers.find((x) => x.id === u.team_leader_id)
                        : null;
                      return (
                        <tr key={u.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                          <td className="px-4 py-3">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {u.full_name || 'İsimsiz'}
                            </div>
                            <div className="text-[11px] text-zinc-500">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-zinc-800 dark:text-zinc-200">
                              {u.company || '—'}
                            </div>
                            <div className="text-[11px] text-zinc-500">{u.position || '—'}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>
                                {USER_TYPE_LABELS[u.role]}
                              </Badge>
                              {u.role === 'user' && u.customer_role && (
                                <Badge variant="outline">
                                  {CUSTOMER_ROLE_LABELS[u.customer_role]}
                                </Badge>
                              )}
                            </div>
                            {leader && (
                              <div className="mt-1 text-[10px] text-zinc-500">
                                Lider: {leader.full_name || leader.email}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={u.plan === 'free' ? 'secondary' : 'success'}>
                              {PLAN_LABELS[u.plan] ?? u.plan}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                            {assignedCount > 0 ? `${assignedCount} proje` : 'Tüm / Atanmadı'}
                          </td>
                          <td className="px-4 py-3">
                            {u.plan_status === 'active' ? (
                              <Badge variant="success">Aktif</Badge>
                            ) : (
                              <Badge variant="warning">Pasif</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditUser(u)}
                              title="Kullanıcıyı düzenle"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAKIMLAR */}
        {activeTab === 'teams' && (
          <div className="space-y-4">
            <Card className="p-4 text-xs text-zinc-600 dark:text-zinc-400">
              <strong>Takım Planı Yapısı:</strong> Müteahhitler <strong>Takım Lideri</strong>,
              Şefler <strong>Yönetici</strong> ve İşçiler <strong>Ekip Üyesi</strong> olarak
              atanır. Atamaları <strong>Kullanıcılar</strong> sekmesindeki düzenleme penceresinden
              yapabilirsiniz.
            </Card>

            {teamLeaders.length === 0 ? (
              <Card className="p-8 text-center text-xs text-zinc-500">
                Henüz Müteahhit (Team Leader) veya Takım planlı kullanıcı bulunmuyor.
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {teamLeaders.map((leader) => {
                  const members = mergedUsers.filter((m) => m.team_leader_id === leader.id);
                  const chiefs = members.filter((m) => m.customer_role === 'sef');
                  const workers = members.filter((m) => m.customer_role === 'isci' || !m.customer_role);
                  return (
                    <Card key={leader.id} className="p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                            <Users className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-semibold">{leader.full_name || leader.email}</div>
                            <div className="text-[11px] text-zinc-500">
                              {leader.company || 'Şirket belirtilmedi'} · Müteahhit (Team Leader)
                            </div>
                          </div>
                        </div>
                        <Badge variant="default">{members.length} Üye</Badge>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase text-zinc-500">
                          Şefler / Yöneticiler ({chiefs.length})
                        </div>
                        {chiefs.length === 0 ? (
                          <div className="text-[11px] text-zinc-400">Atanmış şef yok</div>
                        ) : (
                          chiefs.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between rounded-lg bg-zinc-50 dark:bg-zinc-800/50 px-2.5 py-1.5"
                            >
                              <span>{c.full_name || c.email}</span>
                              <Badge variant="success">Şef</Badge>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase text-zinc-500">
                          İşçiler ({workers.length})
                        </div>
                        {workers.length === 0 ? (
                          <div className="text-[11px] text-zinc-400">Atanmış işçi yok</div>
                        ) : (
                          workers.map((w) => (
                            <div
                              key={w.id}
                              className="flex items-center justify-between rounded-lg bg-zinc-50 dark:bg-zinc-800/50 px-2.5 py-1.5"
                            >
                              <span>{w.full_name || w.email}</span>
                              <Badge variant="secondary">İşçi</Badge>
                            </div>
                          ))
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PLANLAR */}
        {activeTab === 'plans' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {config.plans.map((pl) => (
              <Card key={pl.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <Badge variant={pl.highlight ? 'success' : 'secondary'}>{pl.badge}</Badge>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pl.active}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          plans: prev.plans.map((x) =>
                            x.id === pl.id ? { ...x, active: e.target.checked } : x
                          ),
                        }))
                      }
                      className="h-3.5 w-3.5 accent-emerald-600"
                    />
                    Aktif
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">Plan Adı</label>
                  <input
                    type="text"
                    value={pl.name}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        plans: prev.plans.map((x) =>
                          x.id === pl.id ? { ...x, name: e.target.value } : x
                        ),
                      }))
                    }
                    className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">Fiyat</label>
                    <input
                      type="text"
                      value={pl.price}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          plans: prev.plans.map((x) =>
                            x.id === pl.id ? { ...x, price: e.target.value } : x
                          ),
                        }))
                      }
                      className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-500">Dönem</label>
                    <input
                      type="text"
                      value={pl.period}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          plans: prev.plans.map((x) =>
                            x.id === pl.id ? { ...x, period: e.target.value } : x
                          ),
                        }))
                      }
                      className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-500">Açıklama</label>
                  <textarea
                    rows={2}
                    value={pl.description}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        plans: prev.plans.map((x) =>
                          x.id === pl.id ? { ...x, description: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2"
                  />
                </div>

                <ul className="space-y-1 border-t border-zinc-100 dark:border-zinc-800 pt-2 text-[11px] text-zinc-500">
                  {pl.features.map((f) => (
                    <li key={f} className="flex items-center gap-1.5">
                      <Check className="h-3 w-3 text-emerald-600" />
                      {f}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}

        {/* SİTE AYARLARI (Identity, Mode, Stripe) */}
        {activeTab === 'settings' && (
          <AdminSettingsHub
            config={config}
            setConfig={setConfig}
            store={adminStore}
            updateStore={updateAdminStore}
            onSaveConfig={handleSaveConfig}
            activeSubTab={settingsSubTab}
            onSubTabChange={navigateSettingsSubTab}
          />
        )}

        {activeTab === 'orders' && (
          <AdminOrdersPanel store={adminStore} updateStore={updateAdminStore} />
        )}

        {activeTab === 'page-editor' && <PageEditor onNotify={setMsg} />}

        {activeTab === 'blog' && (
          <AdminBlogPanel store={adminStore} updateStore={updateAdminStore} />
        )}

        {activeTab === 'contact' && (
          <AdminContactPanel store={adminStore} updateStore={updateAdminStore} />
        )}

        {activeTab === 'support' && (
          <AdminSupportPanel store={adminStore} updateStore={updateAdminStore} />
        )}

        {activeTab === 'edit-companies' && <AdminCompaniesPanel users={mergedUsers} />}

        {activeTab === 'analytics' && (
          <AdminAnalyticsPanel
            users={mergedUsers}
            projects={projects}
            contractCount={contracts.length}
          />
        )}

        {activeTab === 'ui-kit' && (
          <AdminDesignSystemPanel
            config={config}
            setConfig={setConfig}
            onSaveConfig={handleSaveConfig}
            dark={dark}
            onToggleDark={toggleDark}
            initialSubTab="typography"
          />
        )}

        {activeTab === 'updates' && (
          <AdminUpdatesPanel store={adminStore} updateStore={updateAdminStore} />
        )}

        {activeTab === 'media-library' && (
          <AdminMediaLibraryPanel store={adminStore} updateStore={updateAdminStore} />
        )}

        {/* TEMA & GÖRÜNÜM */}
        {activeTab === 'theme' && (
          <AdminDesignSystemPanel
            config={config}
            setConfig={setConfig}
            onSaveConfig={handleSaveConfig}
            dark={dark}
            onToggleDark={toggleDark}
            initialSubTab="colors"
          />
        )}

        {/* PWA */}
        {activeTab === 'pwa' && (
          <Card className="p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
              <div>
                <div className="font-medium">Service Worker & Kurulabilir Uygulama</div>
                <div className="text-[11px] text-zinc-500">
                  Mobilde ve masaüstünde &ldquo;Ana Ekrana Ekle&rdquo; desteğini etkinleştirir (`/sw.js` & `/manifest.json`).
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.pwa.enabled}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    pwa: { ...prev.pwa, enabled: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Uygulama Adı</label>
                <input
                  type="text"
                  value={config.pwa.appName}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      pwa: { ...prev.pwa, appName: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Kısa Ad</label>
                <input
                  type="text"
                  value={config.pwa.shortName}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      pwa: { ...prev.pwa, shortName: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Tema Rengi</label>
                <input
                  type="text"
                  value={config.pwa.themeColor}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      pwa: { ...prev.pwa, themeColor: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Arka Plan Rengi</label>
                <input
                  type="text"
                  value={config.pwa.backgroundColor}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      pwa: { ...prev.pwa, backgroundColor: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                />
              </div>
            </div>
          </Card>
        )}

        {/* RESEND E-POSTA */}
        {activeTab === 'mail' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5 space-y-4 text-xs">
              <div className="font-semibold text-sm border-b border-zinc-100 dark:border-zinc-800 pb-3">
                Resend Gönderici & Şablonlar
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Gönderici Adı</label>
                  <input
                    type="text"
                    value={config.mail.fromName}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        mail: { ...prev.mail, fromName: e.target.value },
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Gönderici E-posta</label>
                  <input
                    type="email"
                    value={config.mail.fromEmail}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        mail: { ...prev.mail, fromEmail: e.target.value },
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                {config.mail.templates.map((tpl) => (
                  <div
                    key={tpl.slug}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2"
                  >
                    <div className="font-semibold">{tpl.title}</div>
                    <input
                      type="text"
                      value={tpl.subject}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          mail: {
                            ...prev.mail,
                            templates: prev.mail.templates.map((x) =>
                              x.slug === tpl.slug ? { ...x, subject: e.target.value } : x
                            ),
                          },
                        }))
                      }
                      className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    />
                    <textarea
                      rows={2}
                      value={tpl.body}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          mail: {
                            ...prev.mail,
                            templates: prev.mail.templates.map((x) =>
                              x.slug === tpl.slug ? { ...x, body: e.target.value } : x
                            ),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2"
                    />
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-4 text-xs">
              <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <h3 className="font-semibold text-sm">Resend Test Gönderimi</h3>
                <p className="text-[11px] text-zinc-500">
                  Sunucuda <code>RESEND_API_KEY</code> tanımlı olduğunda doğrudan Resend API üzerinden gönderir.
                </p>
              </div>

              <form onSubmit={handleSendTestMail} className="space-y-3">
                <div>
                  <label className="mb-1 block font-medium">Alıcı E-posta</label>
                  <input
                    type="email"
                    required
                    value={testTo}
                    onChange={(e) => setTestTo(e.target.value)}
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Konu</label>
                  <input
                    type="text"
                    required
                    value={testSubject}
                    onChange={(e) => setTestSubject(e.target.value)}
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Mesaj</label>
                  <textarea
                    rows={3}
                    required
                    value={testBody}
                    onChange={(e) => setTestBody(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2.5"
                  />
                </div>
                <Button type="submit" size="sm" disabled={sendingMail}>
                  <Send className="h-3.5 w-3.5" />
                  {sendingMail ? 'Gönderiliyor...' : 'Test E-postası Gönder'}
                </Button>
              </form>

              {mailLogs.length > 0 && (
                <div className="space-y-1.5 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                  <div className="font-semibold">Gönderim Günlüğü</div>
                  {mailLogs.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between rounded-lg bg-zinc-50 dark:bg-zinc-800/50 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate">{l.to} — {l.detail}</span>
                      <Badge variant={l.ok ? 'success' : 'warning'}>{l.at}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </main>

      {/* Kullanıcı Oluştur / Düzenle Popup Modalı */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        disabled={savingUser}
        panelClassName="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
      >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold">
                    {editingUser ? 'Kullanıcıyı Düzenle' : 'Yeni Kullanıcı Oluştur'}
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Ad, soyad, şirket, pozisyon, tür/rol, plan, şifre ve proje atamaları
                  </p>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setUserModalOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleSaveUser} className="flex-1 space-y-3.5 overflow-y-auto p-5 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium">Ad *</label>
                    <input
                      type="text"
                      required
                      value={uFirstName}
                      onChange={(e) => setUFirstName(e.target.value)}
                      placeholder="Örn: Ahmet"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Soyad *</label>
                    <input
                      type="text"
                      required
                      value={uLastName}
                      onChange={(e) => setULastName(e.target.value)}
                      placeholder="Örn: Yılmaz"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium">E-posta *</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingUser)}
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    placeholder="ornek@firma.com"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 flex items-center gap-1 font-medium">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      Şirket
                    </label>
                    <input
                      type="text"
                      value={uCompany}
                      onChange={(e) => setUCompany(e.target.value)}
                      placeholder="Örn: Yılmaz İnşaat A.Ş."
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1 font-medium">
                      <Briefcase className="h-3.5 w-3.5 text-zinc-400" />
                      Pozisyon
                    </label>
                    <input
                      type="text"
                      value={uPosition}
                      onChange={(e) => setUPosition(e.target.value)}
                      placeholder="Örn: Şantiye Şefi / Müteahhit"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-medium">
                    <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
                    {editingUser ? 'Yeni Şifre (değiştirmek istemiyorsanız boş bırakın)' : 'Şifre *'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    value={uPassword}
                    onChange={(e) => setUPassword(e.target.value)}
                    placeholder="En az 6 karakter"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium">Kullanıcı Türü</label>
                    <select
                      value={uRole}
                      onChange={(e) => setURole(e.target.value as UserRole)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="admin">Admin</option>
                      <option value="user">Müşteri</option>
                    </select>
                  </div>

                  {uRole === 'user' && (
                    <div>
                      <label className="mb-1 block font-medium">Müşteri Rolü</label>
                      <select
                        value={uCustomerRole}
                        onChange={(e) => setUCustomerRole(e.target.value as CustomerRole)}
                        className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                      >
                        <option value="muteahhit">Müteahhit (Team Leader)</option>
                        <option value="sef">Şef (Yönetici)</option>
                        <option value="isci">İşçi</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium">Plan</label>
                    <select
                      value={uPlan}
                      onChange={(e) => {
                        const p = e.target.value as UserPlan;
                        setUPlan(p);
                        setUStatus(p === 'free' ? 'inactive' : 'active');
                      }}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="free">Ücretsiz</option>
                      <option value="individual">Bireysel</option>
                      <option value="team">Takım</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Plan Durumu</label>
                    <select
                      value={uStatus}
                      onChange={(e) => setUStatus(e.target.value as 'active' | 'inactive')}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Pasif</option>
                    </select>
                  </div>
                </div>

                {uRole === 'user' && (uCustomerRole === 'sef' || uCustomerRole === 'isci' || uPlan === 'team') && (
                  <div>
                    <label className="mb-1 block font-medium">
                      Takım Lideri (Müteahhit Ataması)
                    </label>
                    <select
                      value={uTeamLeaderId}
                      onChange={(e) => setUTeamLeaderId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="">Takım Lideri Seçilmedi</option>
                      {teamLeaders
                        .filter((tl) => tl.id !== editingUser?.id)
                        .map((tl) => (
                          <option key={tl.id} value={tl.id}>
                            {tl.full_name || tl.email} ({tl.company || 'Müteahhit'})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        Proje Atamaları ({uAssignedProjects.length} seçili)
                      </span>
                      <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
                        {projectScopeLabel}
                      </span>
                    </div>
                    {uRole !== 'admin' && (
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
                        <input
                          type="checkbox"
                          checked={showAllProjectsOverride}
                          onChange={(e) => setShowAllProjectsOverride(e.target.checked)}
                          className="h-3 w-3 accent-zinc-900"
                        />
                        Tümünü göster (ilk atama)
                      </label>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Projeler kullanıcılara ve şirketlere özeldir; burada yalnızca seçili şirket/takım lideri kapsamındaki projeler listelenir.
                  </p>
                  {scopedProjectsForModal.length === 0 ? (
                    <div className="rounded-lg bg-zinc-50 px-3 py-2.5 text-[11px] text-zinc-500 dark:bg-zinc-800/50">
                      {uCompany.trim() || uTeamLeaderId
                        ? 'Bu şirket veya takım liderine henüz atanmış proje yok. İlk projeyi bağlamak için sağ üstten "Tümünü göster" seçeneğini kullanabilirsiniz.'
                        : 'Önce kullanıcı için şirket adı girin veya bir takım lideri seçin.'}
                    </div>
                  ) : (
                    <div className="grid max-h-32 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                      {scopedProjectsForModal.map((p) => {
                        const checked = uAssignedProjects.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 px-2.5 py-1.5"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setUAssignedProjects((prev) =>
                                  e.target.checked
                                    ? [...prev, p.id]
                                    : prev.filter((id) => id !== p.id)
                                )
                              }
                              className="h-3.5 w-3.5 accent-zinc-900"
                            />
                            <span className="truncate">{p.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setUserModalOpen(false)}
                    disabled={savingUser}
                  >
                    İptal
                  </Button>
                  <Button type="submit" size="sm" disabled={savingUser}>
                    {savingUser ? 'Kaydediliyor...' : 'Kaydet'}
                  </Button>
                </div>
              </form>
      </Modal>
    </div>
  );
}
