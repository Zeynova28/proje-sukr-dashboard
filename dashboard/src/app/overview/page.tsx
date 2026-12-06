'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  ArrowRight01Icon,
  Building01Icon,
  File01Icon,
  HardHatIcon,
  Logout01Icon,
  Moon01Icon,
  ShieldUserIcon,
  Sun01Icon,
} from '@hugeicons/core-free-icons';
import {
  Eye,
  EyeOff,
  ImagePlus,
  Palette,
  Pencil,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ProfileSettingsModal } from '@/components/auth/ProfileSettingsModal';
import { supabase, type Profile, type Project } from '@/lib/supabase';
import { importProject } from '@/lib/importProject';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const STORAGE_PROJECT_KEY = 'proje_sukr_project_id';
const STORAGE_BLOCK_KEY = 'proje_sukr_block_id';
const STORAGE_META_KEY = 'proje_sukr_project_meta';

type ProjectColorKey = 'blue' | 'emerald' | 'amber' | 'purple' | 'rose' | 'slate';

const COLOR_THEMES: Record<
  ProjectColorKey,
  { label: string; dot: string; gradient: string }
> = {
  blue: {
    label: 'Mavi',
    dot: 'bg-blue-600',
    gradient: 'from-blue-600 via-blue-700 to-indigo-800',
  },
  emerald: {
    label: 'Yeşil',
    dot: 'bg-emerald-600',
    gradient: 'from-emerald-600 via-teal-600 to-cyan-800',
  },
  amber: {
    label: 'Turuncu',
    dot: 'bg-amber-500',
    gradient: 'from-amber-500 via-orange-600 to-rose-700',
  },
  purple: {
    label: 'Mor',
    dot: 'bg-purple-600',
    gradient: 'from-purple-600 via-violet-700 to-indigo-900',
  },
  rose: {
    label: 'Kırmızı',
    dot: 'bg-rose-600',
    gradient: 'from-rose-600 via-pink-700 to-purple-900',
  },
  slate: {
    label: 'Antrasit',
    dot: 'bg-zinc-700',
    gradient: 'from-zinc-700 via-zinc-800 to-zinc-950',
  },
};

interface ProjectVisualMeta {
  color?: ProjectColorKey;
  coverDataUrl?: string;
  hidden?: boolean;
}

interface ProjectSummary extends Project {
  blockCount: number;
  contractCount: number;
}

function compressCover(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas oluşturulamadı.'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function OverviewPage() {
  return (
    <PlanGuard>
      {(profile) => <OverviewContent profile={profile} />}
    </PlanGuard>
  );
}

function OverviewContent({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [metaMap, setMetaMap] = useState<Record<string, ProjectVisualMeta>>({});
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [dark, setDark] = useState(false);

  const [editingProject, setEditingProject] = useState<ProjectSummary | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<ProjectColorKey>('blue');
  const [editCover, setEditCover] = useState<string | undefined>(undefined);
  const [editStatus, setEditStatus] = useState<'active' | 'inactive'>('active');
  const [editHidden, setEditHidden] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newBlockCount, setNewBlockCount] = useState(2);
  const [newFloorCount, setNewFloorCount] = useState(3);
  const [includeBasement, setIncludeBasement] = useState(true);
  const [includeRoof, setIncludeRoof] = useState(true);
  const [includeOtherBlock, setIncludeOtherBlock] = useState(true);
  const [newProjectBlocks, setNewProjectBlocks] = useState('A BLOK, B BLOK');
  const [newProjectColor, setNewProjectColor] = useState<ProjectColorKey>('blue');
  const [creatingProject, setCreatingProject] = useState(false);

  const [showHidden, setShowHidden] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [currentProfile, setCurrentProfile] = useState(profile);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    const isDark = saved === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const id = setTimeout(() => {
      setDark(isDark);
      try {
        const raw = localStorage.getItem(STORAGE_META_KEY);
        if (raw) setMetaMap(JSON.parse(raw) as Record<string, ProjectVisualMeta>);
      } catch {
        setMetaMap({});
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const saveMeta = (next: Record<string, ProjectVisualMeta>) => {
    setMetaMap(next);
    try {
      localStorage.setItem(STORAGE_META_KEY, JSON.stringify(next));
    } catch {
      setStatusMsg('Görsel boyutu tarayıcı depolama limitini aştı.');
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

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, bRes, cRes] = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: true }),
        supabase.from('blocks').select('project_id'),
        supabase.from('contracts').select('project_id'),
      ]);
      if (pRes.error) throw pRes.error;

      const blockCounts = new Map<string, number>();
      (bRes.data ?? []).forEach((b: { project_id: string }) => {
        blockCounts.set(b.project_id, (blockCounts.get(b.project_id) ?? 0) + 1);
      });

      const contractCounts = new Map<string, number>();
      (cRes.data ?? []).forEach((c: { project_id: string }) => {
        contractCounts.set(c.project_id, (contractCounts.get(c.project_id) ?? 0) + 1);
      });

      const list: ProjectSummary[] = (pRes.data ?? []).map((p) => ({
        ...(p as Project),
        blockCount: blockCounts.get(p.id) ?? 0,
        contractCount: contractCounts.get(p.id) ?? 0,
      }));
      setProjects(list);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadProjects();
    }, 0);
    return () => clearTimeout(id);
  }, [loadProjects]);

  const openProject = (projectId: string, projectCode?: string) => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(STORAGE_PROJECT_KEY, projectId);
      window.sessionStorage.removeItem(STORAGE_BLOCK_KEY);
    }
    const code = projectCode ?? projects.find((p) => p.id === projectId)?.code;
    router.push(code ? `/${code}/overview` : '/panel');
  };

  const generateBlockNames = (count: number) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    return Array.from({ length: Math.max(0, Math.min(20, count)) }, (_, idx) =>
      idx < letters.length ? `${letters[idx]} BLOK` : `${idx + 1}. BLOK`
    );
  };

  const applyBlockCount = (count: number) => {
    const clamped = Math.max(0, Math.min(20, count));
    setNewBlockCount(clamped);
    setNewProjectBlocks(generateBlockNames(clamped).join(', '));
  };

  const openCreateModal = () => {
    setNewProjectName('');
    setNewBlockCount(2);
    setNewFloorCount(3);
    setIncludeBasement(true);
    setIncludeRoof(true);
    setIncludeOtherBlock(true);
    setNewProjectBlocks('A BLOK, B BLOK');
    setNewProjectColor('blue');
    setCreateOpen(true);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newProjectName.trim();
    if (!name) return;

    const parsedBlocks = newProjectBlocks
      .split(',')
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean);

    if (parsedBlocks.length === 0 && !includeOtherBlock) {
      setStatusMsg('En az 1 blok veya Diğer İşler bölümü seçilmelidir.');
      return;
    }

    setCreatingProject(true);
    try {
      const floors: string[] = [];
      if (includeBasement) floors.push('BODRUM KAT');
      floors.push('ZEMİN KAT');
      for (let i = 1; i <= Math.max(0, newFloorCount); i++) {
        floors.push(`${i}.KAT`);
      }
      if (includeRoof) floors.push('ÇATI KATI');

      const blockConfigs = parsedBlocks.map((bName) => ({
        name: bName,
        floors,
        items: [],
      }));

      if (includeOtherBlock && !blockConfigs.some((b) => b.name.includes('DİĞER'))) {
        blockConfigs.push({
          name: 'DİĞER',
          floors: ['GENEL'],
          items: [],
        });
      }

      const id = await importProject(supabase, name, {
        blocks: blockConfigs,
        contracts: [],
        notes: [],
        snapshots: [],
      });
      saveMeta({
        ...metaMap,
        [id]: { color: newProjectColor },
      });
      const { data: createdRow } = await supabase
        .from('projects')
        .select('code')
        .eq('id', id)
        .maybeSingle();
      setCreateOpen(false);
      openProject(id, createdRow?.code);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setCreatingProject(false);
    }
  };

  const openEditModal = (p: ProjectSummary) => {
    const meta = metaMap[p.id] ?? {};
    setEditingProject(p);
    setEditName(p.name);
    setEditColor(meta.color ?? 'blue');
    setEditCover(meta.coverDataUrl);
    setEditStatus((p.status ?? 'active') === 'active' ? 'active' : 'inactive');
    setEditHidden(Boolean(meta.hidden));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject || !editName.trim()) return;
    setSavingEdit(true);
    try {
      const nextName = editName.trim();
      const { error } = await supabase
        .from('projects')
        .update({ name: nextName, status: editStatus })
        .eq('id', editingProject.id);
      if (error) throw error;

      setProjects((prev) =>
        prev.map((x) =>
          x.id === editingProject.id ? { ...x, name: nextName, status: editStatus } : x
        )
      );
      saveMeta({
        ...metaMap,
        [editingProject.id]: {
          color: editColor,
          coverDataUrl: editCover,
          hidden: editHidden,
        },
      });
      setEditingProject(null);
      setStatusMsg(`"${nextName}" güncellendi.`);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteProject = async (p: ProjectSummary) => {
    if (!confirm(`"${p.name}" projesi ve bağlı tüm verileri silinsin mi?`)) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(STORAGE_PROJECT_KEY) === p.id) {
      window.sessionStorage.removeItem(STORAGE_PROJECT_KEY);
      window.sessionStorage.removeItem(STORAGE_BLOCK_KEY);
    }
    setProjects((prev) => prev.filter((x) => x.id !== p.id));
    setEditingProject(null);
    setStatusMsg(`"${p.name}" projesi silindi.`);
  };

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressCover(file);
      setEditCover(dataUrl);
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  };

  const stats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let hidden = 0;
    let totalBlocks = 0;
    let totalContracts = 0;
    projects.forEach((p) => {
      if ((p.status ?? 'active') === 'active') active += 1;
      else inactive += 1;
      if (metaMap[p.id]?.hidden) hidden += 1;
      totalBlocks += p.blockCount;
      totalContracts += p.contractCount;
    });
    return { total: projects.length, active, inactive, hidden, totalBlocks, totalContracts };
  }, [projects, metaMap]);

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const isHidden = Boolean(metaMap[p.id]?.hidden);
      if (!showHidden && isHidden) return false;
      const st = p.status ?? 'active';
      if (statusFilter === 'active' && st !== 'active') return false;
      if (statusFilter === 'inactive' && st === 'active') return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.location ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [projects, metaMap, showHidden, statusFilter, searchQuery]);

  const displayName = useMemo(() => {
    const combined = [currentProfile.first_name, currentProfile.last_name]
      .filter(Boolean)
      .join(' ')
      .trim();
    return combined || currentProfile.full_name?.trim() || currentProfile.email.split('@')[0];
  }, [currentProfile]);

  const roleLabel = useMemo(() => {
    if (currentProfile.role === 'admin') return 'Admin';
    if (currentProfile.customer_role === 'muteahhit') return 'Müteahhit';
    if (currentProfile.customer_role === 'sef') return 'Şef';
    if (currentProfile.customer_role === 'isci') return 'İşçi';
    return 'Kullanıcı';
  }, [currentProfile]);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleCoverFile(e)}
      />

      <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs">
              <HugeiconsIcon icon={HardHatIcon} size={18} />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold tracking-tight">Şantiye Yönetim Sistemi</div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Proje Portföyü · Modülleri açmak için proje seçin
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Proje ara..."
                className="h-8 w-48 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>
            {currentProfile.role === 'admin' && (
              <Link href="/admin" title="Admin Paneli">
                <Button variant="outline" size="icon" aria-label="Admin Paneli">
                  <HugeiconsIcon icon={ShieldUserIcon} size={16} />
                </Button>
              </Link>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setProfileOpen(true)}
              title="Profil & Tercihler"
              aria-label="Profil ve Tercihler"
            >
              <Settings className="h-4 w-4" />
            </Button>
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
            <Button
              variant="ghost"
              size="icon"
              onClick={async () => {
                await supabase.auth.signOut();
                router.replace('/giris');
              }}
              title="Çıkış Yap"
              aria-label="Çıkış Yap"
              className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <HugeiconsIcon icon={Logout01Icon} size={16} />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {statusMsg && (
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100">
              Kapat
            </button>
          </div>
        )}

        {/* Hoş Geldiniz & Yeni Proje Başlık Alanı */}
        <section className="relative overflow-hidden rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xs">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-blue-500/10 blur-3xl dark:bg-blue-500/15" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default" className="bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                  {roleLabel}
                </Badge>
                {currentProfile.company && (
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {currentProfile.company}
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Hoş geldiniz, {displayName}
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Aktif şantiyelerinizi yönetin, ilerleme ve maliyet metriklerini inceleyin veya yeni bir proje başlatın.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <Button
                variant="default"
                onClick={openCreateModal}
                className="h-10 rounded-xl px-4 text-xs font-semibold shadow-sm"
              >
                <HugeiconsIcon icon={Add01Icon} size={16} />
                Yeni Proje
              </Button>
            </div>
          </div>
        </section>

        {/* Genel Proje Metrikleri */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <Widget index={0} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={HardHatIcon} size={15} />}
              title="Toplam Proje"
              subtitle={`${stats.active} aktif · ${stats.inactive} pasif${stats.hidden ? ` · ${stats.hidden} gizli` : ''}`}
              tint="blue"
              extra={
                <span className="text-2xl font-bold tracking-tight">
                  <AnimatedNumber value={stats.total} />
                </span>
              }
            />
          </Widget>
          <Widget index={1} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
              title="Toplam Blok / Alan"
              subtitle="Tüm projelerdeki aktif yapılar"
              tint="green"
              extra={
                <span className="text-2xl font-bold tracking-tight">
                  <AnimatedNumber value={stats.totalBlocks} />
                </span>
              }
            />
          </Widget>
          <Widget index={2} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={File01Icon} size={15} />}
              title="Toplam Sözleşme"
              subtitle="Tüm projelerdeki taşeronlar"
              tint="purple"
              extra={
                <span className="text-2xl font-bold tracking-tight">
                  <AnimatedNumber value={stats.totalContracts} />
                </span>
              }
            />
          </Widget>
        </div>

        {/* Filtre & Mobil Arama Çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: `Tümü (${stats.total})` },
                { id: 'active', label: `Aktif (${stats.active})` },
                { id: 'inactive', label: `Pasif (${stats.inactive})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative sm:hidden">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Proje ara..."
                className="h-8 w-40 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>

            {stats.hidden > 0 && (
              <button
                type="button"
                onClick={() => setShowHidden((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {showHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showHidden ? 'Gizlenenleri Gizle' : `Gizlenenleri Göster (${stats.hidden})`}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-zinc-500">Projeler yükleniyor...</div>
        ) : visibleProjects.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Görüntülenecek proje bulunmuyor.
            </p>
            <Button variant="default" size="sm" className="mt-4" onClick={openCreateModal}>
              <HugeiconsIcon icon={Add01Icon} size={14} />
              Yeni Proje Oluştur
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProjects.map((p, idx) => {
              const meta = metaMap[p.id] ?? {};
              const colorKey: ProjectColorKey = meta.color ?? 'blue';
              const theme = COLOR_THEMES[colorKey];
              const isActive = (p.status ?? 'active') === 'active';
              const isHidden = Boolean(meta.hidden);

              return (
                <div key={p.id} onClick={() => openProject(p.id, p.code)} className="cursor-pointer">
                <Widget
                  index={idx}
                  className={`group relative flex flex-col overflow-hidden !p-0 ${
                    !isActive || isHidden ? 'opacity-75' : ''
                  }`}
                >
                  {/* Cover Görsel / Renk Alanı (16:9, object-cover) */}
                  <div className={`relative aspect-video w-full overflow-hidden bg-gradient-to-br ${theme.gradient}`}>
                    {meta.coverDataUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={meta.coverDataUrl}
                        alt={p.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />

                    {/* Sol Üst Durum Rozetleri */}
                    <div className="absolute left-3 top-3 flex items-center gap-1.5">
                      <Badge variant={isActive ? 'success' : 'warning'}>
                        {isActive ? 'Aktif' : 'Pasif'}
                      </Badge>
                      {isHidden && <Badge variant="secondary">Gizli</Badge>}
                    </div>

                    {/* Sağ Üst Kalem Düzenleme Butonu */}
                    <div
                      className="absolute right-2.5 top-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        title="Projeyi düzenle"
                        aria-label={`${p.name} projesini düzenle`}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/75 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Kart Başlığı Kapak Altında */}
                    <div className="absolute bottom-2.5 left-3.5 right-3.5 text-white">
                      <div className="truncate text-sm font-bold drop-shadow-xs">{p.name}</div>
                      <div className="truncate text-[11px] text-white/80">
                        {p.location || `Proje #${idx + 1}`}
                      </div>
                    </div>
                  </div>

                  {/* Kart Gövdesi: Blok, Sözleşme ve Git ikonu tek satırda */}
                  <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 px-2.5 py-1.5">
                        <span className="text-[11px] text-zinc-500">Blok:</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {p.blockCount}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 px-2.5 py-1.5">
                        <span className="text-[11px] text-zinc-500">Sözleşme:</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {p.contractCount}
                        </span>
                      </div>
                    </div>

                    <span
                      title="Projeye git"
                      aria-label="Projeye git"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 transition-transform group-hover:translate-x-0.5"
                    >
                      <HugeiconsIcon icon={ArrowRight01Icon} size={15} />
                    </span>
                  </div>
                </Widget>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Proje Düzenleme Popup Modalı */}
      <AnimatePresence>
        {editingProject && (
          <motion.div
            key="edit-project-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !savingEdit && setEditingProject(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="edit-project-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold">Proje Ayarları</h3>
                  <p className="text-[11px] text-zinc-500">
                    Ad, kapak görseli, renk, durum ve görünürlük ayarları
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditingProject(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4 p-5 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Proje Adı
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>

                {/* Kapak Görseli Önizleme */}
                <div>
                  <label className="mb-1.5 block font-medium text-zinc-700 dark:text-zinc-300">
                    Kapak Görseli
                  </label>
                  <div
                    className={`relative h-24 w-full overflow-hidden rounded-xl bg-gradient-to-br ${COLOR_THEMES[editColor].gradient}`}
                  >
                    {editCover && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={editCover} alt={editName} className="h-full w-full object-cover" />
                    )}
                    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/25">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        className="bg-white/90 text-zinc-900 hover:bg-white"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        {editCover ? 'Değiştir' : 'Görsel Yükle'}
                      </Button>
                      {editCover && (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => setEditCover(undefined)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Kaldır
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Renk Seçimi */}
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                    <Palette className="h-3.5 w-3.5" />
                    Kart Rengi
                  </label>
                  <div className="flex items-center gap-2">
                    {(Object.keys(COLOR_THEMES) as ProjectColorKey[]).map((ck) => (
                      <button
                        key={ck}
                        type="button"
                        title={COLOR_THEMES[ck].label}
                        onClick={() => setEditColor(ck)}
                        className={`h-7 w-7 rounded-full ${COLOR_THEMES[ck].dot} cursor-pointer transition-transform hover:scale-110 ${
                          editColor === ck ? 'ring-2 ring-zinc-900 dark:ring-white ring-offset-2' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Durum ve Gizleme Toggle Switchleri */}
                <div className="space-y-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-zinc-800 dark:text-zinc-200">
                        Proje Durumu
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {editStatus === 'active' ? 'Aktif proje' : 'Pasif proje'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={editStatus === 'active'}
                      onClick={() =>
                        setEditStatus(editStatus === 'active' ? 'inactive' : 'active')
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        editStatus === 'active'
                          ? 'bg-emerald-600'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          editStatus === 'active' ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="border-t border-zinc-200/80 dark:border-zinc-800 pt-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-zinc-800 dark:text-zinc-200">
                        Liste Görünürlüğü
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {editHidden ? 'Ana listede gizli' : 'Ana listede görünür'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!editHidden}
                      onClick={() => setEditHidden((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        !editHidden
                          ? 'bg-blue-600'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          !editHidden ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={savingEdit}
                    onClick={() => void handleDeleteProject(editingProject)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Projeyi Sil
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingEdit}
                      onClick={() => setEditingProject(null)}
                    >
                      İptal
                    </Button>
                    <Button type="submit" size="sm" disabled={savingEdit}>
                      {savingEdit ? 'Kaydediliyor...' : 'Kaydet'}
                    </Button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Yeni Proje Oluşturma Popup Modalı */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            key="create-project-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !creatingProject && setCreateOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="create-project-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold">Yeni Proje Oluştur</h3>
                  <p className="text-[11px] text-zinc-500">
                    Şantiye adı, başlangıç blokları ve kart rengini belirleyin
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={creatingProject}
                  onClick={() => setCreateOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleCreateProject} className="max-h-[78vh] overflow-y-auto space-y-4 p-5 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Proje Adı
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Örn: Vadi Konutları 2. Etap"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                {/* Blok Sayısı ve Blok İsimleri */}
                <div className="space-y-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-zinc-800 dark:text-zinc-200">
                        Blok Adedi
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Tek daire/bina için 1 veya çoklu blok seçin
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 5].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => applyBlockCount(cnt)}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                            newBlockCount === cnt
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : 'bg-white text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={newBlockCount}
                        onChange={(e) => applyBlockCount(Number(e.target.value) || 0)}
                        className="h-7 w-14 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-center font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      Blok İsimleri (Virgülle ayırarak düzenleyebilirsiniz)
                    </label>
                    <input
                      type="text"
                      value={newProjectBlocks}
                      onChange={(e) => setNewProjectBlocks(e.target.value)}
                      placeholder="A BLOK, B BLOK"
                      className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    />
                  </div>
                </div>

                {/* Kat Planı */}
                <div className="space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-zinc-800 dark:text-zinc-200">
                        Normal Kat Sayısı
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Zemin hariç normal kat adedi (tek kat için 0)
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={newFloorCount}
                      onChange={(e) => setNewFloorCount(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
                      className="h-7 w-16 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-center font-semibold"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeBasement}
                        onChange={(e) => setIncludeBasement(e.target.checked)}
                        className="rounded accent-zinc-900 dark:accent-zinc-100"
                      />
                      Bodrum Kat
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeRoof}
                        onChange={(e) => setIncludeRoof(e.target.checked)}
                        className="rounded accent-zinc-900 dark:accent-zinc-100"
                      />
                      Çatı Katı
                    </label>
                  </div>
                </div>

                {/* Diğer İşler (Sosyal Tesis, Peyzaj, Çevre, Otopark) Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/30 p-3">
                  <div>
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">
                      Diğer İşler Bölümü (1 Adet)
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Sosyal Tesis, Peyzaj, Çevre Düzenleme ve Otopark takibini ekle
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeOtherBlock}
                    onClick={() => setIncludeOtherBlock((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      includeOtherBlock ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        includeOtherBlock ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                    <Palette className="h-3.5 w-3.5" />
                    Kart Rengi
                  </label>
                  <div className="flex items-center gap-2">
                    {(Object.keys(COLOR_THEMES) as ProjectColorKey[]).map((ck) => (
                      <button
                        key={ck}
                        type="button"
                        title={COLOR_THEMES[ck].label}
                        onClick={() => setNewProjectColor(ck)}
                        className={`h-7 w-7 rounded-full ${COLOR_THEMES[ck].dot} cursor-pointer transition-transform hover:scale-110 ${
                          newProjectColor === ck
                            ? 'ring-2 ring-zinc-900 dark:ring-white ring-offset-2'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={creatingProject}
                    onClick={() => setCreateOpen(false)}
                  >
                    İptal
                  </Button>
                  <Button type="submit" size="sm" disabled={creatingProject || !newProjectName.trim()}>
                    {creatingProject ? 'Oluşturuluyor...' : 'Proje Oluştur'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProfileSettingsModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={currentProfile}
        dark={dark}
        onToggleDark={toggleDark}
        onProfileUpdated={(next) => setCurrentProfile(next)}
      />
    </div>
  );
}
