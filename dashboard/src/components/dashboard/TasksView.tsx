'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  GripVertical,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import {
  supabase,
  type Block,
  type ProjectTask,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/supabase';
import { Modal } from '@/components/ui/modal';

interface TasksViewProps {
  projectId: string | null;
  blocks: Block[];
  defaultAssignee?: string;
}

const STATUS_COLUMNS: { id: TaskStatus; label: string; badge: string; dot: string }[] = [
  {
    id: 'todo',
    label: 'Yapılacak',
    badge: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300',
    dot: 'bg-slate-400',
  },
  {
    id: 'in_progress',
    label: 'Devam Ediyor',
    badge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    dot: 'bg-blue-600',
  },
  {
    id: 'review',
    label: 'İncelemede',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  {
    id: 'done',
    label: 'Tamamlandı',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
];

const PRIORITY_META: Record<TaskPriority, { label: string; cls: string }> = {
  low: { label: 'Düşük', cls: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300' },
  medium: { label: 'Orta', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
  high: { label: 'Yüksek', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
  urgent: { label: 'Acil', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
};

export function TasksView({ projectId, blocks, defaultAssignee = '' }: TasksViewProps) {
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium' as TaskPriority,
    status: 'todo' as TaskStatus,
    assignee: defaultAssignee,
    block_name: blocks[0]?.name ?? '',
    due_date: '',
  });

  const loadTasks = useCallback(async (pid: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('project_tasks')
        .select('*')
        .eq('project_id', pid)
        .order('created_at', { ascending: false });
      if (!error) setTasks((data ?? []) as ProjectTask[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!projectId) {
      setTasks([]);
      return;
    }
    void loadTasks(projectId);
  }, [projectId, loadTasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.assignee.toLowerCase().includes(q) ||
        t.block_name.toLowerCase().includes(q)
      );
    });
  }, [tasks, search, priorityFilter]);

  const counts = useMemo(() => {
    return {
      total: tasks.length,
      todo: tasks.filter((t) => t.status === 'todo').length,
      in_progress: tasks.filter((t) => t.status === 'in_progress').length,
      done: tasks.filter((t) => t.status === 'done').length,
    };
  }, [tasks]);

  const openCreateModal = () => {
    setEditingTask(null);
    setSaveError(null);
    setForm({
      title: '',
      description: '',
      priority: 'medium',
      status: 'todo',
      assignee: defaultAssignee,
      block_name: blocks[0]?.name ?? '',
      due_date: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (task: ProjectTask) => {
    setEditingTask(task);
    setSaveError(null);
    setForm({
      title: task.title,
      description: task.description ?? '',
      priority: task.priority,
      status: task.status,
      assignee: task.assignee ?? '',
      block_name: task.block_name ?? '',
      due_date: task.due_date ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !form.title.trim() || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        priority: form.priority,
        status: form.status,
        assignee: form.assignee.trim(),
        block_name: form.block_name,
        due_date: form.due_date || null,
      };

      if (editingTask) {
        const { data, error } = await supabase
          .from('project_tasks')
          .update(payload)
          .eq('id', editingTask.id)
          .select()
          .single();

        if (error) {
          setSaveError(error.message);
          return;
        }
        if (data) {
          setTasks((prev) =>
            prev.map((t) => (t.id === editingTask.id ? (data as ProjectTask) : t))
          );
          setModalOpen(false);
          setEditingTask(null);
        }
      } else {
        const { data, error } = await supabase
          .from('project_tasks')
          .insert({ project_id: projectId, ...payload })
          .select()
          .single();

        if (error) {
          setSaveError(error.message);
          return;
        }

        if (data) {
          setTasks((prev) => [data as ProjectTask, ...prev]);
          setModalOpen(false);
        }
      }
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    await supabase.from('project_tasks').update({ status }).eq('id', id);
  };

  const handleDelete = async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    await supabase.from('project_tasks').delete().eq('id', id);
  };

  if (!projectId) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-slate-500">
        Görevleri görüntülemek için bir proje seçin.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Üst Başlık */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
              Görev Yönetimi
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Saha ve teknik ofis görevlerini blok, sorumlu ve önceliğe göre takip edin.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-zinc-300'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Panolar
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-zinc-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Liste
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 text-xs font-semibold text-white cursor-pointer shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni Görev
          </button>
        </div>
      </div>

      {/* KPI Kartları */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500">Toplam Görev</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-zinc-50">
            {counts.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500">Yapılacak</div>
          <div className="mt-1 text-2xl font-bold text-slate-700 dark:text-zinc-200">
            {counts.todo}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-blue-600">Devam Ediyor</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">{counts.in_progress}</div>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-2xs">
          <div className="text-[11px] font-medium text-emerald-600">Tamamlandı</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{counts.done}</div>
        </div>
      </div>

      {/* Filtre Çubuğu */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Görev, sorumlu veya blok ara..."
            className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 pl-8 pr-3 text-xs"
          />
        </div>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
          className="h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs font-medium"
        >
          <option value="all">Tüm Öncelikler</option>
          <option value="urgent">Acil</option>
          <option value="high">Yüksek</option>
          <option value="medium">Orta</option>
          <option value="low">Düşük</option>
        </select>
      </div>

      {/* Kanban veya Liste Görünümü */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">Görevler yükleniyor...</div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_COLUMNS.map((col) => {
            const items = filtered.filter((t) => t.status === col.id);
            const isDropTarget = dragOverCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverCol !== col.id) setDragOverCol(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverCol((prev) => (prev === col.id ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData('text/plain') || draggingId;
                  setDragOverCol(null);
                  setDraggingId(null);
                  if (!taskId) return;
                  const dragged = tasks.find((t) => t.id === taskId);
                  if (dragged && dragged.status !== col.id) {
                    void handleStatusChange(taskId, col.id);
                  }
                }}
                className={`flex flex-col rounded-xl border p-3 transition-colors ${
                  isDropTarget
                    ? 'border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                    : 'border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60'
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                    <span className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                      {col.label}
                    </span>
                  </div>
                  <span className="rounded-full bg-white dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1 min-h-[80px]">
                  {items.length === 0 ? (
                    <div
                      className={`rounded-lg border border-dashed py-6 text-center text-[11px] transition-colors ${
                        isDropTarget
                          ? 'border-blue-400 text-blue-600 dark:text-blue-400'
                          : 'border-slate-200 dark:border-zinc-700 text-slate-400'
                      }`}
                    >
                      {isDropTarget ? 'Buraya bırakın' : 'Görev yok'}
                    </div>
                  ) : (
                    items.map((task) => {
                      const pMeta = PRIORITY_META[task.priority];
                      const isDragging = draggingId === task.id;
                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', task.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggingId(task.id);
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          className={`rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 shadow-2xs space-y-2 cursor-grab active:cursor-grabbing transition-all ${
                            isDragging ? 'opacity-45 scale-[0.98] ring-2 ring-blue-500/40' : 'hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <GripVertical className="h-3.5 w-3.5 text-slate-300 dark:text-zinc-600 shrink-0" />
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${pMeta.cls}`}
                              >
                                {pMeta.label}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openEditModal(task)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                              title="Düzenle"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                              {task.title}
                          </div>
                            {task.description && (
                              <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-zinc-400">
                                {task.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-zinc-400">
                            {task.block_name && (
                              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 font-medium">
                                {task.block_name}
                              </span>
                            )}
                            {task.assignee && (
                              <span className="inline-flex items-center gap-1">
                                <User className="h-3 w-3" />
                                {task.assignee}
                              </span>
                            )}
                            {task.due_date && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {task.due_date}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-zinc-800 text-[11px] text-slate-500">
                <th className="p-3">Görev</th>
                <th className="p-3">Blok</th>
                <th className="p-3">Sorumlu</th>
                <th className="p-3">Öncelik</th>
                <th className="p-3">Durum</th>
                <th className="p-3">Termin</th>
                <th className="p-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {filtered.map((task) => {
                const pMeta = PRIORITY_META[task.priority];
                return (
                  <tr key={task.id}>
                    <td className="p-3 font-medium text-slate-900 dark:text-zinc-100">
                      {task.title}
                    </td>
                    <td className="p-3 text-slate-500">{task.block_name || '-'}</td>
                    <td className="p-3 text-slate-600 dark:text-zinc-300">
                      {task.assignee || '-'}
                    </td>
                    <td className="p-3">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${pMeta.cls}`}>
                        {pMeta.label}
                      </span>
                    </td>
                    <td className="p-3">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          void handleStatusChange(task.id, e.target.value as TaskStatus)
                        }
                        className="h-7 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2 text-[11px]"
                      >
                        {STATUS_COLUMNS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 text-slate-500">
                      {task.due_date ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {task.due_date}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => void handleDelete(task.id)}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Kayıtlı görev bulunamadı.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Yeni Görev / Düzenle Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        disabled={saving}
        panelClassName="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {editingTask ? 'Görevi Düzenle' : 'Yeni Görev Oluştur'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingTask(null);
                }}
                className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                Kapat
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">
                Görev Başlığı *
              </label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                placeholder="Örn: A Blok 3. kat demir kontrolü"
                className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">Açıklama</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                placeholder="Görev detayları..."
                className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 p-2.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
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
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Blok</label>
                <select
                  value={form.block_name}
                  onChange={(e) => setForm((s) => ({ ...s, block_name: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs"
                >
                  <option value="">Genel</option>
                  {blocks.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Sorumlu</label>
                <input
                  value={form.assignee}
                  onChange={(e) => setForm((s) => ({ ...s, assignee: e.target.value }))}
                  placeholder="Ad Soyad"
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Termin Tarihi
                </label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm((s) => ({ ...s, due_date: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs"
                />
              </div>
            </div>

            {saveError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {saveError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2">
              {editingTask ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    await handleDelete(editingTask.id);
                    setModalOpen(false);
                    setEditingTask(null);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 px-3 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Sil
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setSaveError(null);
                    setModalOpen(false);
                    setEditingTask(null);
                  }}
                  className="h-8 rounded-lg border border-slate-200 dark:border-zinc-700 px-3 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </div>
          </form>
      </Modal>
    </div>
  );
}
