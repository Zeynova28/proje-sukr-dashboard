'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  HardHat,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Lock,
  Package,
  PauseCircle,
  Pencil,
  Plus,
  Sun,
  Trash2,
  TrendingUp,
  UploadCloud,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Project } from '@/lib/supabase';

export interface CustomAgendaField {
  id: string;
  label: string;
  note: string;
}

export interface AgendaPhoto {
  id: string;
  name: string;
  dataUrl: string;
  addedAt: string;
}

export type AgendaWorkUnit = 'm³' | 'm²' | 'mtül' | 'metre' | 'ton' | 'adet';

export interface DailyAgendaEntry {
  date: string;
  weather: string;
  meal: string;
  workerCount: string;
  materials: string;
  worksDone: string;
  workItemName: string;
  workQuantity: string;
  workUnit: AgendaWorkUnit;
  startTime: string;
  endTime: string;
  stoppageHoursAndReasons: string;
  dailyProgress: string;
  siteIssues: string;
  customFields: CustomAgendaField[];
  photos: AgendaPhoto[];
  updatedAt: string;
}

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const WEATHER_OPTIONS = ['Güneşli', 'Parçalı Bulutlu', 'Bulutlu', 'Yağmurlu', 'Rüzgarlı', 'Karlı'];
const UNIT_LIST: AgendaWorkUnit[] = ['m³', 'm²', 'mtül', 'metre', 'ton', 'adet'];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isDayLocked(dateKey: string, hasSavedEntry: boolean): boolean {
  if (!hasSavedEntry) return false;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return false;
  const lockAt = new Date(y, m - 1, d + 1, 3, 0, 0, 0);
  return Date.now() >= lockAt.getTime();
}

function emptyEntry(dateKey: string): DailyAgendaEntry {
  return {
    date: dateKey,
    weather: 'Güneşli',
    meal: '',
    workerCount: '',
    materials: '',
    worksDone: '',
    workItemName: '',
    workQuantity: '',
    workUnit: 'm³',
    startTime: '08:00',
    endTime: '17:30',
    stoppageHoursAndReasons: '',
    dailyProgress: '',
    siteIssues: '',
    customFields: [],
    photos: [],
    updatedAt: new Date().toISOString(),
  };
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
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

function SectionBox({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900">
      <div className="flex items-center gap-2 border-b border-slate-200/80 dark:border-zinc-800 bg-slate-100/80 dark:bg-zinc-800/70 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-zinc-100">
        <span className="text-slate-600 dark:text-zinc-400">{icon}</span>
        <span>{title}</span>
      </div>
      <div className="p-3.5 space-y-3">{children}</div>
    </div>
  );
}

export function AgendaView({ project }: { project: Project | undefined }) {
  const storageKey = project ? `proje_sukr_agenda_${project.id}` : 'proje_sukr_agenda_default';

  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [entries, setEntries] = useState<Record<string, DailyAgendaEntry>>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [form, setForm] = useState<DailyAgendaEntry>(() => emptyEntry(toDateKey(new Date())));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        setEntries(raw ? (JSON.parse(raw) as Record<string, DailyAgendaEntry>) : {});
      } catch {
        setEntries({});
      }
    }, 0);
    return () => clearTimeout(id);
  }, [storageKey]);

  const persistEntries = (next: Record<string, DailyAgendaEntry>) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setEntries(next);
      setErrorMsg(null);
      return true;
    } catch {
      setErrorMsg('Tarayıcı depolama alanı doldu. Lütfen daha küçük veya daha az fotoğraf yükleyin.');
      return false;
    }
  };

  const todayKey = toDateKey(new Date());

  const calendarCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: { dateKey: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startOffset; i++) cells.push({ dateKey: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateKey: toDateKey(new Date(year, month, d)),
        dayNum: d,
      });
    }
    while (cells.length % 7 !== 0) cells.push({ dateKey: null, dayNum: null });
    return cells;
  }, [cursor]);

  const monthLabel = cursor.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  const filledCount = Object.keys(entries).filter((k) =>
    k.startsWith(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`)
  ).length;

  const openDay = (dateKey: string) => {
    setErrorMsg(null);
    setSelectedDate(dateKey);
    const existing = entries[dateKey];
    setForm(
      existing
        ? { ...emptyEntry(dateKey), ...existing, workItemName: existing.workItemName ?? '' }
        : emptyEntry(dateKey)
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) return;
    if (isDayLocked(selectedDate, Boolean(entries[selectedDate]))) {
      setErrorMsg('Bu günün kaydı saat 03:00 itibarıyla kilitlenmiştir; düzenleme yapılamaz.');
      return;
    }
    const next = {
      ...entries,
      [selectedDate]: { ...form, date: selectedDate, updatedAt: new Date().toISOString() },
    };
    if (persistEntries(next)) setSelectedDate(null);
  };

  const handleDeleteDay = () => {
    if (!selectedDate) return;
    if (isDayLocked(selectedDate, Boolean(entries[selectedDate]))) return;
    if (!confirm(`${selectedDate} tarihli günlük ajanda kaydı silinsin mi?`)) return;
    const next = { ...entries };
    delete next[selectedDate];
    if (persistEntries(next)) setSelectedDate(null);
  };

  const selectedLocked = selectedDate
    ? isDayLocked(selectedDate, Boolean(entries[selectedDate]))
    : false;

  const addCustomField = () => {
    setForm((prev) => ({
      ...prev,
      customFields: [
        ...prev.customFields,
        { id: crypto.randomUUID(), label: '', note: '' },
      ],
    }));
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const added: AgendaPhoto[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await compressImage(file);
        added.push({
          id: crypto.randomUUID(),
          name: file.name,
          dataUrl,
          addedAt: new Date().toISOString(),
        });
      }
      setForm((prev) => ({ ...prev, photos: [...prev.photos, ...added] }));
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  return (
    <>
      <Card className="overflow-hidden">
        {/* Takvim Üst Çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-4 w-4 text-zinc-500" />
            <div>
              <h2 className="text-sm font-semibold capitalize text-zinc-950 dark:text-zinc-50">
                {monthLabel}
              </h2>
              <p className="text-[11px] text-zinc-500">
                {project?.name ?? 'Proje'} · Bu ayda {filledCount} gün kayıtlı
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const now = new Date();
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
            >
              Bugün
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Gün Başlıkları */}
        <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-center text-[11px] font-medium uppercase text-zinc-500">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-2">
              {w}
            </div>
          ))}
        </div>

        {/* İnteraktif Takvim Günleri */}
        <div className="grid grid-cols-7 divide-x divide-y divide-zinc-100 dark:divide-zinc-800">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateKey || !cell.dayNum) {
              return <div key={`empty-${idx}`} className="min-h-[84px] bg-zinc-50/40 dark:bg-zinc-950/40" />;
            }
            const entry = entries[cell.dateKey];
            const isToday = cell.dateKey === todayKey;
            const locked = isDayLocked(cell.dateKey, Boolean(entry));

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => openDay(cell.dateKey!)}
                className={`group flex min-h-[88px] flex-col justify-between p-2 text-left transition-colors cursor-pointer hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 ${
                  isToday ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      isToday
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  {locked ? (
                    <Lock className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-label="Kilitli kayıt" />
                  ) : entry ? (
                    <span className="h-2 w-2 rounded-full bg-emerald-500" title="Kayıt mevcut" />
                  ) : null}
                </div>

                {entry ? (
                  <div className="mt-1 space-y-0.5 text-[10px] text-zinc-600 dark:text-zinc-400">
                    {entry.workerCount && (
                      <div className="flex items-center gap-1 truncate font-medium text-zinc-800 dark:text-zinc-200">
                        <Users className="h-2.5 w-2.5 shrink-0" />
                        {entry.workerCount} işçi
                      </div>
                    )}
                    {(entry.workItemName || entry.worksDone) && (
                      <div className="truncate">{entry.workItemName || entry.worksDone}</div>
                    )}
                    {entry.photos.length > 0 && (
                      <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <Camera className="h-2.5 w-2.5 shrink-0" />
                        {entry.photos.length} foto
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-[10px] text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100">
                    + Günlük ekle
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Gün Detayı / Şantiye Günlüğü Modalı */}
      <AnimatePresence>
        {selectedDate && (
          <motion.div
            key="agenda-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedDate(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2.5 sm:p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="agenda-modal-panel"
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950 shadow-2xl"
            >
              {/* Üst Başlık */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1e3a5f] text-white shadow-xs">
                    <HardHat className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-zinc-50">
                      Şantiye Günlüğü —{' '}
                      {new Date(selectedDate + 'T00:00:00').toLocaleDateString('tr-TR', { dateStyle: 'full' })}
                    </h3>
                    <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                      {project?.name ?? 'Proje'} · Günlük saha bilgileri, özel notlar ve fotoğraflar
                    </p>
                  </div>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setSelectedDate(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* İçerik Formu */}
              <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
                <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
                  {selectedLocked && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Bu günün kaydı ertesi gün saat <strong>03:00</strong> itibarıyla kilitlenmiştir. Görüntüleyebilirsiniz ancak düzenleme veya silme yapılamaz.
                      </span>
                    </div>
                  )}
                  {errorMsg && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                      {errorMsg}
                    </div>
                  )}

                  <fieldset disabled={selectedLocked} className="space-y-3 disabled:opacity-80">
                  {/* 1. Genel Bilgiler */}
                  <SectionBox icon={<ClipboardList className="h-3.5 w-3.5" />} title="Genel Bilgiler">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Tarih<span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="date"
                            value={form.date}
                            readOnly
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 pl-8 pr-3 text-slate-700 dark:text-zinc-200"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Hava Durumu<span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <Sun className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-amber-500" />
                          <select
                            value={form.weather}
                            onChange={(e) => setForm({ ...form, weather: e.target.value })}
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-3"
                          >
                            {WEATHER_OPTIONS.map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Şantiyeye Gelen İşçi Adedi<span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <UserCheck className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="number"
                            min="0"
                            value={form.workerCount}
                            onChange={(e) => setForm({ ...form, workerCount: e.target.value })}
                            placeholder="28"
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-3"
                          />
                        </div>
                      </div>
                    </div>
                  </SectionBox>

                  {/* 2. Şantiyede Yemek ve Malzeme */}
                  <SectionBox icon={<Utensils className="h-3.5 w-3.5" />} title="Şantiyede Yemek ve Malzeme">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Şantiyede Verilen Yemek
                        </label>
                        <div className="relative flex items-center">
                          <Utensils className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={form.meal}
                            onChange={(e) => setForm({ ...form, meal: e.target.value })}
                            placeholder="Örn: Mercimek çorbası, tavuk sote, pilav, ayran"
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-3"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Şantiyeye Gelen Malzeme
                        </label>
                        <div className="relative flex items-center">
                          <Package className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={form.materials}
                            onChange={(e) => setForm({ ...form, materials: e.target.value })}
                            placeholder="Örn: 40 m³ C30 beton, 12 ton Ø14 demir"
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-3"
                          />
                        </div>
                      </div>
                    </div>
                  </SectionBox>

                  {/* 3. Yapılan İşler */}
                  <SectionBox icon={<ListChecks className="h-3.5 w-3.5" />} title="Yapılan İşler">
                    <div>
                      <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                        Şantiyede Yapılan İşler
                      </label>
                      <div className="relative">
                        <FileText className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <textarea
                          rows={2}
                          value={form.worksDone}
                          onChange={(e) => setForm({ ...form, worksDone: e.target.value })}
                          placeholder="Gün içinde yapılan imalatlar ve faaliyetler..."
                          className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 py-2 pl-8 pr-3"
                        />
                      </div>
                    </div>
                  </SectionBox>

                  {/* 4. İmalat ve Çalışma Bilgileri */}
                  <SectionBox icon={<BarChart3 className="h-3.5 w-3.5" />} title="İmalat ve Çalışma Bilgileri">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Yapılan İmalat İsmi
                        </label>
                        <div className="relative flex items-center">
                          <Layers className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={form.workItemName}
                            onChange={(e) => setForm({ ...form, workItemName: e.target.value })}
                            placeholder="Örn: C30 Beton Dökümü"
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-3"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-4">
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Yapılan İmalatın Miktarı
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={form.workQuantity}
                            onChange={(e) => setForm({ ...form, workQuantity: e.target.value })}
                            placeholder="120"
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3"
                          />
                          <select
                            value={form.workUnit}
                            onChange={(e) =>
                              setForm({ ...form, workUnit: e.target.value as AgendaWorkUnit })
                            }
                            className="h-9 shrink-0 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2"
                          >
                            {UNIT_LIST.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Başlangıç Saati
                        </label>
                        <div className="relative flex items-center">
                          <Clock className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="time"
                            value={form.startTime}
                            onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-2"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Bitiş Saati
                        </label>
                        <div className="relative flex items-center">
                          <Clock className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="time"
                            value={form.endTime}
                            onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                            className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 pl-8 pr-2"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Çalışmanın Durduğu Saatler ve Nedenleri
                        </label>
                        <div className="relative">
                          <PauseCircle className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <textarea
                            rows={2}
                            value={form.stoppageHoursAndReasons}
                            onChange={(e) =>
                              setForm({ ...form, stoppageHoursAndReasons: e.target.value })
                            }
                            placeholder="Örn: 14:00–15:30 arası şiddetli yağış / elektrik kesintisi"
                            className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 py-2 pl-8 pr-3"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                          Günlük İlerleme Durumu
                        </label>
                        <div className="relative">
                          <TrendingUp className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <textarea
                            rows={2}
                            value={form.dailyProgress}
                            onChange={(e) => setForm({ ...form, dailyProgress: e.target.value })}
                            placeholder="Örn: A Blok 2. kat duvar imalatı %85 tamamlandı."
                            className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 py-2 pl-8 pr-3"
                          />
                        </div>
                      </div>
                    </div>
                  </SectionBox>

                  {/* 5. Sorunlar */}
                  <SectionBox icon={<AlertTriangle className="h-3.5 w-3.5" />} title="Sorunlar">
                    <div>
                      <label className="mb-1 block font-medium text-slate-700 dark:text-zinc-300">
                        Şantiyede Yaşanan Sorunlar
                      </label>
                      <div className="relative">
                        <AlertTriangle className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <textarea
                          rows={2}
                          value={form.siteIssues}
                          onChange={(e) => setForm({ ...form, siteIssues: e.target.value })}
                          placeholder="İSG, malzeme gecikmesi, ekipman arızası vb."
                          className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 py-2 pl-8 pr-3"
                        />
                      </div>
                    </div>
                  </SectionBox>

                  {/* 6. Ek Alanlar */}
                  <SectionBox icon={<Pencil className="h-3.5 w-3.5" />} title="Ek Alanlar">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        Ek Alanlar & Özel Notlar
                      </span>
                      <Button type="button" variant="outline" size="sm" onClick={addCustomField}>
                        <Plus className="h-3.5 w-3.5" />
                        Yeni Satır Ekle
                      </Button>
                    </div>
                    {form.customFields.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-800/50 px-3 py-2 text-[11px] text-slate-500">
                        <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        İsterseniz ek kalemler ekleyip karşısına not alabilirsiniz.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {form.customFields.map((cf) => (
                          <div key={cf.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <input
                              type="text"
                              value={cf.label}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  customFields: prev.customFields.map((x) =>
                                    x.id === cf.id ? { ...x, label: e.target.value } : x
                                  ),
                                }))
                              }
                              placeholder="Başlık (Örn: Ziyaretçi / Denetim)"
                              className="h-8 flex-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5"
                            />
                            <input
                              type="text"
                              value={cf.note}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  customFields: prev.customFields.map((x) =>
                                    x.id === cf.id ? { ...x, note: e.target.value } : x
                                  ),
                                }))
                              }
                              placeholder="Karşısına not..."
                              className="h-8 flex-[1.5] rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  customFields: prev.customFields.filter((x) => x.id !== cf.id),
                                }))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </SectionBox>

                  {/* 7. Fotoğraflar */}
                  <SectionBox icon={<ImageIcon className="h-3.5 w-3.5" />} title="Fotoğraflar">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        Saha Fotoğrafları ({form.photos.length})
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-1.5 font-medium text-slate-700 dark:text-zinc-200 shadow-2xs hover:bg-slate-50 dark:hover:bg-zinc-700">
                        <UploadCloud className="h-3.5 w-3.5" />
                        Fotoğraf Yükle
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={(e) => void handlePhotoUpload(e.target.files)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {form.photos.length > 0 && (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {form.photos.map((ph) => (
                          <div
                            key={ph.id}
                            className="group relative overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-800"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ph.dataUrl}
                              alt={ph.name}
                              className="h-24 w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  photos: prev.photos.filter((x) => x.id !== ph.id),
                                }))
                              }
                              className="absolute right-1 top-1 rounded-full bg-zinc-950/70 p-1 text-white opacity-90 hover:bg-rose-600 cursor-pointer"
                              title="Fotoğrafı kaldır"
                            >
                              <X className="h-3 w-3" />
                            </button>
                            <div className="truncate bg-slate-50 dark:bg-zinc-900 px-1.5 py-1 text-[10px] text-slate-500">
                              {ph.name}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </SectionBox>
                  </fieldset>
                </div>

                {/* Alt İşlem Çubuğu */}
                <div className="flex items-center justify-between border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-3">
                  {selectedLocked ? (
                    <Badge variant="warning">
                      <Lock className="h-3 w-3" /> Kilitli (03:00)
                    </Badge>
                  ) : entries[selectedDate] ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDeleteDay}
                      className="border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Günü Sil
                    </Button>
                  ) : (
                    <Badge variant="secondary">Yeni Gün Kaydı</Badge>
                  )}
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setSelectedDate(null)}>
                      {selectedLocked ? 'Kapat' : 'İptal'}
                    </Button>
                    {!selectedLocked && (
                      <Button
                        type="submit"
                        variant="default"
                        size="sm"
                        className="bg-[#1e3a5f] text-white hover:bg-[#162d4a] dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Kaydet
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
