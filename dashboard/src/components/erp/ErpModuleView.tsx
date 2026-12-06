'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Cancel01Icon,
  CheckmarkBadge01Icon,
  Delete01Icon,
  File01Icon,
  Layers01Icon,
  Search01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { supabase, type ModuleRecord, type Profile, type Project } from '@/lib/supabase';
import { type ErpModuleConfig, type ErpModuleKey } from '@/lib/erpModules';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { type DashboardTab } from '@/components/layout/Sidebar';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const STORAGE_PROJECT_KEY = 'proje_sukr_project_id';

export function ErpModuleView({ config }: { config: ErpModuleConfig }) {
  return (
    <PlanGuard>
      {(profile) => <ErpModuleContent config={config} profile={profile} />}
    </PlanGuard>
  );
}

function ErpModuleContent({
  config,
  profile,
}: {
  config: ErpModuleConfig;
  profile: Profile;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [records, setRecords] = useState<ModuleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [msg, setMsg] = useState<string | null>(null);

  // Ortada açılan Popup Modal state'leri
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [partyName, setPartyName] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState(config.defaultUnit);
  const [amount, setAmount] = useState('0');
  const [status, setStatus] = useState(config.statuses[0]);
  const [recordDate, setRecordDate] = useState('2026-12-06');
  const [notes, setNotes] = useState('');

  const selectProject = useCallback((id: string | null) => {
    setProjectId(id);
    if (typeof window !== 'undefined') {
      if (id) window.sessionStorage.setItem(STORAGE_PROJECT_KEY, id);
      else window.sessionStorage.removeItem(STORAGE_PROJECT_KEY);
    }
  }, []);

  useEffect(() => {
    const loadProjects = async () => {
      const { data } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: true });
      const list = (data ?? []) as Project[];
      setProjects(list);
      const saved =
        typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_PROJECT_KEY) : null;
      const chosen = list.find((p) => p.id === saved)?.id ?? list[0]?.id ?? null;
      setProjectId(chosen);
    };
    loadProjects();
  }, []);

  const loadRecords = useCallback(
    async (pid: string) => {
      setLoading(true);
      const { data, error } = await supabase
        .from('module_records')
        .select('*')
        .eq('project_id', pid)
        .eq('module_key', config.key)
        .order('created_at', { ascending: false });
      if (error) setMsg(`Hata: ${error.message}`);
      setRecords((data ?? []) as ModuleRecord[]);
      setLoading(false);
    },
    [config.key]
  );

  useEffect(() => {
    if (projectId) loadRecords(projectId);
    else setLoading(false);
  }, [projectId, loadRecords]);

  const openNew = () => {
    setEditing(null);
    setCode('');
    setTitle('');
    setPartyName('');
    setCategory('');
    setQuantity('1');
    setUnit(config.defaultUnit);
    setAmount('0');
    setStatus(config.statuses[0]);
    setRecordDate('2026-12-06');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setCode(r.code ?? '');
    setTitle(r.title);
    setPartyName(r.party_name ?? '');
    setCategory(r.category ?? '');
    setQuantity(String(r.quantity ?? 1));
    setUnit(r.unit ?? config.defaultUnit);
    setAmount(String(r.amount ?? 0));
    setStatus(r.status);
    setRecordDate(r.record_date ?? '2026-12-06');
    setNotes(r.notes ?? '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        project_id: projectId,
        module_key: config.key,
        code: code.trim() || null,
        title: title.trim(),
        party_name: partyName.trim() || null,
        category: category.trim() || null,
        quantity: Number(quantity.replace(',', '.')) || 0,
        unit: unit.trim() || config.defaultUnit,
        amount: Number(amount.replace(',', '.')) || 0,
        status,
        record_date: recordDate || null,
        notes: notes.trim() || null,
      };
      if (editing) {
        const { data, error } = await supabase
          .from('module_records')
          .update(payload)
          .eq('id', editing.id)
          .select()
          .single();
        if (error) throw error;
        setRecords((prev) => prev.map((r) => (r.id === editing.id ? (data as ModuleRecord) : r)));
      } else {
        const { data, error } = await supabase
          .from('module_records')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        setRecords((prev) => [data as ModuleRecord, ...prev]);
      }
      setModalOpen(false);
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || !confirm(`"${editing.title}" kaydı silinsin mi?`)) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('module_records').delete().eq('id', editing.id);
      if (error) throw error;
      setRecords((prev) => prev.filter((r) => r.id !== editing.id));
      setModalOpen(false);
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const addSampleRecord = async () => {
    if (!projectId) return;
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('module_records')
        .insert({
          project_id: projectId,
          module_key: config.key,
          code: `${config.key.toUpperCase().slice(0, 3)}-001`,
          title: config.sampleTitle,
          party_name: config.sampleParty,
          category: config.sampleCategory,
          quantity: 1,
          unit: config.defaultUnit,
          amount: 125000,
          status: config.statuses[0],
          record_date: '2026-12-06',
        })
        .select()
        .single();
      if (error) throw error;
      if (data) setRecords((prev) => [data as ModuleRecord, ...prev]);
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLocaleLowerCase('tr-TR').includes(q) ||
        (r.code ?? '').toLocaleLowerCase('tr-TR').includes(q) ||
        (r.party_name ?? '').toLocaleLowerCase('tr-TR').includes(q) ||
        (r.category ?? '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [records, search, statusFilter]);

  const totalAmount = useMemo(
    () => records.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    [records]
  );
  const positiveCount = useMemo(
    () => records.filter((r) => r.status === config.positiveStatus).length,
    [records, config.positiveStatus]
  );

  const navigateTab = (t: DashboardTab) => {
    const TAB_ROUTES: Partial<Record<DashboardTab, string>> = {
      panel: '/panel',
      overview: '/overview',
      matrix: '/matris',
      weekly: '/haftalik',
      contracts: '/sozlesmeler',
      cost: '/maliyet',
      procurement: '/satin-alma',
      agenda: '/ajanda',
      agency: '/ajans',
      tasks: '/gorevler',
      support: '/destek',
      planner: '/plan-editoru',
      admin: '/admin',
    };
    const route = TAB_ROUTES[t];
    if (route) {
      if (t === 'admin') {
        router.push('/admin');
        return;
      }
      const code = activeProject?.code;
      router.push(code ? `/${code}${route}` : route);
      return;
    }
    router.push(`/moduller/${t}`);
  };

  const activeProject = projects.find((p) => p.id === projectId);

  return (
    <AppShell
      title={config.title}
      subtitle={`${activeProject?.name ?? 'Proje'} — ${config.subtitle}`}
      activeTab={config.key as ErpModuleKey}
      onSelectTab={navigateTab}
      projects={projects}
      projectId={projectId}
      onSelectProject={selectProject}
      onCreateProject={() => router.push('/panel')}
      onDeleteProject={() => {}}
      profile={profile}
      onSignOut={async () => {
        await supabase.auth.signOut();
        router.replace('/giris');
      }}
    >
      {msg && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-xs">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="text-zinc-400 hover:text-zinc-900">
            Kapat
          </button>
        </div>
      )}

      {/* Üst Kompakt KPI Kartları (Panora stilinde, sayılar sağ üstte) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Widget index={0} className="!p-3.5 sm:!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Layers01Icon} size={15} />}
            title="Toplam Kayıt"
            subtitle={config.title}
            tint={config.tint}
            extra={
              <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                <AnimatedNumber value={records.length} />
              </span>
            }
          />
        </Widget>
        <Widget index={1} className="!p-3.5 sm:!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Wallet01Icon} size={15} />}
            title="Toplam Tutar"
            subtitle="Ortak maliyet merkezi"
            tint="blue"
            extra={
              <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                <AnimatedNumber value={totalAmount} prefix="₺" />
              </span>
            }
          />
        </Widget>
        <Widget index={2} className="!p-3.5 sm:!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={CheckmarkBadge01Icon} size={15} />}
            title={config.positiveStatus}
            subtitle="Tamamlanan / onaylı"
            tint="green"
            extra={
              <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                <AnimatedNumber value={positiveCount} />
              </span>
            }
          />
        </Widget>
      </div>

      {/* Kayıt Tablosu */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <HugeiconsIcon
                icon={Search01Icon}
                size={14}
                className="pointer-events-none absolute left-2.5 top-2.5 text-zinc-400"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ara..."
                className="h-8 w-44 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {['all', ...config.statuses].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                  }`}
                >
                  {st === 'all' ? 'Tümü' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {records.length === 0 && projectId && (
              <Button variant="outline" size="sm" onClick={addSampleRecord} disabled={saving}>
                Örnek Kayıt Ekle
              </Button>
            )}
            <Button variant="default" size="sm" onClick={openNew} disabled={!projectId}>
              <HugeiconsIcon icon={Add01Icon} size={14} />
              Yeni Kayıt
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5">{config.codeLabel}</th>
                <th className="px-4 py-2.5">{config.titleLabel}</th>
                <th className="px-4 py-2.5">{config.partyLabel}</th>
                <th className="px-4 py-2.5">{config.categoryLabel}</th>
                <th className="px-4 py-2.5 text-right">Miktar</th>
                <th className="px-4 py-2.5 text-right">Tutar</th>
                <th className="px-4 py-2.5">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                    Kayıtlar yükleniyor...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-500 dark:text-zinc-400">
                    <HugeiconsIcon icon={File01Icon} size={16} className="mr-1.5 inline text-zinc-400" />
                    Henüz kayıt yok. Sağ üstten <strong>Yeni Kayıt</strong> veya{' '}
                    <strong>Örnek Kayıt Ekle</strong> ile başlayabilirsiniz.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const variant =
                    r.status === config.positiveStatus
                      ? 'success'
                      : r.status === config.warningStatus
                      ? 'warning'
                      : 'secondary';
                  return (
                    <tr
                      key={r.id}
                      onClick={() => openEdit(r)}
                      className="cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-4 py-2.5 font-mono text-zinc-500 dark:text-zinc-400">
                        {r.code || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                        {r.title}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                        {r.party_name || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                        {r.category || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-zinc-700 dark:text-zinc-300">
                        {Number(r.quantity)} {r.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        ₺{Number(r.amount || 0).toLocaleString('tr-TR')}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={variant}>{r.status}</Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Ortada Açılan Animasyonlu Düzenleme / Ekleme Popup Modalı */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            key="erp-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !saving && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="erp-modal-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {editing ? `${config.title} — Kayıt Düzenle` : `${config.title} — Yeni Kayıt`}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {activeProject?.name}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setModalOpen(false)}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </Button>
              </div>

              <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      {config.codeLabel}
                    </label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="POZ-001"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      {config.titleLabel} *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={config.sampleTitle}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      {config.partyLabel}
                    </label>
                    <input
                      type="text"
                      value={partyName}
                      onChange={(e) => setPartyName(e.target.value)}
                      placeholder={config.sampleParty}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      {config.categoryLabel}
                    </label>
                    <input
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder={config.sampleCategory}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Miktar
                    </label>
                    <input
                      type="text"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Birim
                    </label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Tutar (₺)
                    </label>
                    <input
                      type="text"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Durum
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      {config.statuses.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Tarih
                    </label>
                    <input
                      type="date"
                      value={recordDate}
                      onChange={(e) => setRecordDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  {editing ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={saving}
                      onClick={handleDelete}
                    >
                      <HugeiconsIcon icon={Delete01Icon} size={14} /> Sil
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => setModalOpen(false)}
                    >
                      İptal
                    </Button>
                    <Button type="submit" variant="default" size="sm" disabled={saving}>
                      {saving ? 'Kaydediliyor...' : 'Kaydet'}
                    </Button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
