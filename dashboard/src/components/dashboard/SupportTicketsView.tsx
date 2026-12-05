'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LifeBuoy,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  supabase,
  type Profile,
  type SupportTicket,
  type TaskPriority,
  type TicketComment,
  type TicketStatus,
} from '@/lib/supabase';

interface SupportTicketsViewProps {
  projectId: string | null;
  profile: Profile;
}

const CATEGORIES = [
  'Teknik Destek',
  'Şantiye / Saha',
  'Malzeme / Lojistik',
  'İSG / Kalite',
  'Yazılım / Erişim',
];

const STATUS_META: Record<TicketStatus, { label: string; cls: string }> = {
  open: { label: 'Açık', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
  in_progress: {
    label: 'İnceleniyor',
    cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  resolved: {
    label: 'Çözüldü',
    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  closed: {
    label: 'Kapatıldı',
    cls: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300',
  },
};

const PRIORITY_META: Record<TaskPriority, { label: string; cls: string }> = {
  low: { label: 'Düşük', cls: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300' },
  medium: { label: 'Orta', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
  high: { label: 'Yüksek', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  urgent: { label: 'Acil', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
};

export function SupportTicketsView({ projectId, profile }: SupportTicketsViewProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [replyText, setReplyText] = useState('');

  const [form, setForm] = useState({
    subject: '',
    category: CATEGORIES[0],
    priority: 'medium' as TaskPriority,
    description: '',
  });

  const loadTickets = useCallback(async (pid: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('project_id', pid)
        .order('created_at', { ascending: false });
      if (!error) {
        const list = (data ?? []) as SupportTicket[];
        setTickets(list);
        setSelectedId((cur) => (cur && list.some((t) => t.id === cur) ? cur : list[0]?.id ?? null));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!projectId) {
      setTickets([]);
      setSelectedId(null);
      return;
    }
    void loadTickets(projectId);
  }, [projectId, loadTickets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.ticket_no.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.requester_name.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter]);

  const selected = useMemo(
    () => tickets.find((t) => t.id === selectedId) ?? null,
    [tickets, selectedId]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !form.subject.trim()) return;
    const ticketNo = `DST-${Math.floor(1000 + Math.random() * 9000)}`;
    const { data, error } = await supabase
      .from('support_tickets')
      .insert({
        project_id: projectId,
        ticket_no: ticketNo,
        subject: form.subject.trim(),
        category: form.category,
        priority: form.priority,
        status: 'open',
        requester_name: profile.full_name || profile.email,
        requester_email: profile.email,
        description: form.description.trim(),
        comments: [],
      })
      .select()
      .single();

    if (!error && data) {
      const created = data as SupportTicket;
      setTickets((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setForm({ subject: '', category: CATEGORIES[0], priority: 'medium', description: '' });
      setModalOpen(false);
    }
  };

  const handleStatusChange = async (id: string, status: TicketStatus) => {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    await supabase.from('support_tickets').update({ status }).eq('id', id);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    const comment: TicketComment = {
      id: crypto.randomUUID(),
      author: profile.full_name || profile.email,
      message: replyText.trim(),
      created_at: new Date().toISOString(),
    };
    const nextComments = [...(selected.comments ?? []), comment];
    setTickets((prev) =>
      prev.map((t) => (t.id === selected.id ? { ...t, comments: nextComments } : t))
    );
    setReplyText('');
    await supabase
      .from('support_tickets')
      .update({ comments: nextComments })
      .eq('id', selected.id);
  };

  const handleDelete = async (id: string) => {
    setTickets((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (selectedId === id) setSelectedId(next[0]?.id ?? null);
      return next;
    });
    await supabase.from('support_tickets').delete().eq('id', id);
  };

  if (!projectId) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-slate-500">
        Destek taleplerini görüntülemek için bir proje seçin.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Üst Başlık */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <LifeBuoy className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
              Destek Talepleri
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Saha, teknik ofis ve sistem destek taleplerini tek merkezden yönetin ve yanıtlayın.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 text-xs font-semibold text-white cursor-pointer shadow-xs self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Yeni Destek Talebi
        </button>
      </div>

      {/* KPI Özeti */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Toplam Talep</div>
          <div className="mt-1 text-2xl font-bold">{tickets.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
          <div className="text-[11px] font-medium text-rose-600">Açık</div>
          <div className="mt-1 text-2xl font-bold text-rose-600">
            {tickets.filter((t) => t.status === 'open').length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
          <div className="text-[11px] font-medium text-amber-600">İnceleniyor</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">
            {tickets.filter((t) => t.status === 'in_progress').length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
          <div className="text-[11px] font-medium text-emerald-600">Çözüldü</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length}
          </div>
        </div>
      </div>

      {/* Liste + Detay Paneli */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Sol Liste */}
        <div className="space-y-3 lg:col-span-5">
          <div className="flex gap-2 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Talep no veya konu ara..."
                className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 pl-8 pr-2.5 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)}
              className="h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2 text-xs"
            >
              <option value="all">Tümü</option>
              <option value="open">Açık</option>
              <option value="in_progress">İnceleniyor</option>
              <option value="resolved">Çözüldü</option>
              <option value="closed">Kapatıldı</option>
            </select>
          </div>

          <div className="space-y-2">
            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Yükleniyor...</div>
            ) : filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-slate-400">
                Henüz destek talebi yok.
              </div>
            ) : (
              filtered.map((t) => {
                const st = STATUS_META[t.status];
                const pr = PRIORITY_META[t.priority];
                const active = selected?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs'
                        : 'border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-blue-600">
                        {t.ticket_no}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${pr.cls}`}>
                          {pr.label}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      {t.subject}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{t.category}</span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {(t.comments ?? []).length}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Sağ Detay & Yanıt Akışı */}
        <div className="lg:col-span-7">
          {selected ? (
            <div className="flex h-full flex-col rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-600">
                      {selected.ticket_no}
                    </span>
                    <span className="rounded bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                      {selected.category}
                    </span>
                  </div>
                  <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-zinc-50">
                    {selected.subject}
                  </h2>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Talep Eden: <span className="font-medium">{selected.requester_name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      void handleStatusChange(selected.id, e.target.value as TicketStatus)
                    }
                    className="h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs font-medium"
                  >
                    <option value="open">Durum: Açık</option>
                    <option value="in_progress">Durum: İnceleniyor</option>
                    <option value="resolved">Durum: Çözüldü</option>
                    <option value="closed">Durum: Kapatıldı</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleDelete(selected.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 text-rose-500 hover:bg-rose-50 cursor-pointer"
                    title="Talebi Sil"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 rounded-lg bg-slate-50 dark:bg-zinc-800/60 p-3 text-xs leading-relaxed text-slate-700 dark:text-zinc-200">
                {selected.description || 'Açıklama girilmedi.'}
              </div>

              {/* Yanıtlar */}
              <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto max-h-[320px]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Yanıt Geçmişi ({(selected.comments ?? []).length})
                </div>
                {(selected.comments ?? []).length === 0 ? (
                  <div className="py-4 text-xs text-slate-400">Henüz yanıt eklenmedi.</div>
                ) : (
                  (selected.comments ?? []).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-800/40 p-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-800 dark:text-zinc-100">
                          {c.author}
                        </span>
                        <span className="text-slate-400">
                          {new Date(c.created_at).toLocaleString('tr-TR')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700 dark:text-zinc-300">{c.message}</p>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSendReply}
                className="mt-4 flex gap-2 border-t border-slate-100 dark:border-zinc-800 pt-3"
              >
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Talebe yanıt yazın..."
                  className="h-9 flex-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 text-xs font-semibold text-white cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Gönder
                </button>
              </form>
            </div>
          ) : (
            <div className="flex h-full min-h-[300px] items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-xs text-slate-400">
              Detayları görmek için soldan bir destek talebi seçin veya yeni talep oluşturun.
            </div>
          )}
        </div>
      </div>

      {/* Yeni Destek Talebi Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                Yeni Destek Talebi
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                Kapat
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">Konu *</label>
              <input
                required
                value={form.subject}
                onChange={(e) => setForm((s) => ({ ...s, subject: e.target.value }))}
                placeholder="Örn: B Blok elektrik projesi revizyonu"
                className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Kategori
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((s) => ({ ...s, category: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Öncelik</label>
                <select
                  value={form.priority}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, priority: e.target.value as TaskPriority }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs"
                >
                  <option value="low">Düşük</option>
                  <option value="medium">Orta</option>
                  <option value="high">Yüksek</option>
                  <option value="urgent">Acil</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">
                Detaylı Açıklama
              </label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                placeholder="Sorunu veya talebi açıklayın..."
                className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 p-2.5 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 rounded-lg border border-slate-200 dark:border-zinc-700 px-3 text-xs font-medium cursor-pointer"
              >
                İptal
              </button>
              <button
                type="submit"
                className="h-8 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 text-xs font-semibold text-white cursor-pointer"
              >
                Talep Oluştur
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
