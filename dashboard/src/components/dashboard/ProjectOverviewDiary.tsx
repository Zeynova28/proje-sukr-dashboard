'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Droplets,
  FileText,
  HardHat,
  Info,
  Layers,
  MoreHorizontal,
  Package,
  Paperclip,
  Plus,
  Printer,
  ShoppingCart,
  Star,
  Sun,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  supabase,
  type DiaryAttachmentEntry,
  type DiaryHighlightEntry,
  type DiaryIssueEntry,
  type DiaryMaterialEntry,
  type DiaryMeasureEntry,
  type DiaryWorkEntry,
  type ProgressEntry,
  type SiteDiary,
  type WorkItem,
} from '@/lib/supabase';
import { ALL_SECTION_TABS } from '@/lib/workItemTemplates';

interface BlockStatSummary {
  id: string;
  name: string;
  progress: number;
}

interface ProjectOverviewDiaryProps {
  projectId: string | null;
  projectName: string;
  overallProgress: number;
  blockStats: BlockStatSummary[];
  workItems?: WorkItem[];
  entries?: ProgressEntry[];
}

const WEATHER_OPTIONS = [
  'Güneşli',
  'Parçalı Bulutlu',
  'Bulutlu',
  'Yağmurlu',
  'Rüzgarlı',
  'Karlı',
];

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function formatTurkishDateLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  });
}

function formatTurkishDateShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${String(d || 1).padStart(2, '0')}.${String(m || 1).padStart(2, '0')}.${y}`;
}

function createEmptyDiary(projectId: string, date: string): Omit<SiteDiary, 'id' | 'created_at' | 'updated_at'> {
  return {
    project_id: projectId,
    diary_date: date,
    weather: 'Güneşli',
    temperature: 12,
    tech_count: 5,
    master_count: 8,
    worker_count: 15,
    other_count: 0,
    prev_total_count: 24,
    concrete_volume: 0,
    notes: '',
    works: [],
    materials: [],
    issues: [],
    measures: [],
    highlights: [],
    attachments: [],
  };
}

export function ProjectOverviewDiary({
  projectId,
  projectName,
  overallProgress,
  blockStats,
  workItems = [],
  entries = [],
}: ProjectOverviewDiaryProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [summaryBlockId, setSummaryBlockId] = useState<string>('all');
  const [diary, setDiary] = useState<Omit<SiteDiary, 'id' | 'created_at' | 'updated_at'> | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveLabel, setSaveLabel] = useState<string | null>(null);
  const [attachmentTab, setAttachmentTab] = useState<'photo' | 'report' | 'document'>('photo');

  // Inline add forms
  const [addingWork, setAddingWork] = useState(false);
  const [newWork, setNewWork] = useState({ name: '', quantity: '', unit: 'm²', unitPrice: '', progress: 100 });

  const [addingMaterial, setAddingMaterial] = useState(false);
  const [newMaterial, setNewMaterial] = useState({ name: '', quantity: '', unit: 'm³' });

  const [addingIssue, setAddingIssue] = useState(false);
  const [newIssue, setNewIssue] = useState({ title: '', description: '' });

  const [addingMeasure, setAddingMeasure] = useState(false);
  const [newMeasure, setNewMeasure] = useState('');

  const [addingHighlight, setAddingHighlight] = useState(false);
  const [newHighlight, setNewHighlight] = useState('');

  const [addingAttachment, setAddingAttachment] = useState(false);
  const [newAttachment, setNewAttachment] = useState({ title: '', url: '' });

  const loadDiary = useCallback(async (pid: string, date: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('site_diaries')
        .select('*')
        .eq('project_id', pid)
        .eq('diary_date', date)
        .maybeSingle();

      if (error) {
        console.warn('Şantiye günlüğü okunamadı:', error.message);
      }

      if (data) {
        setDiary({
          project_id: data.project_id,
          diary_date: data.diary_date,
          weather: data.weather,
          temperature: data.temperature,
          tech_count: data.tech_count,
          master_count: data.master_count,
          worker_count: data.worker_count,
          other_count: data.other_count,
          prev_total_count: data.prev_total_count,
          concrete_volume: Number(data.concrete_volume ?? 0),
          notes: data.notes ?? '',
          works: (data.works as DiaryWorkEntry[]) ?? [],
          materials: (data.materials as DiaryMaterialEntry[]) ?? [],
          issues: (data.issues as DiaryIssueEntry[]) ?? [],
          measures: (data.measures as DiaryMeasureEntry[]) ?? [],
          highlights: (data.highlights as DiaryHighlightEntry[]) ?? [],
          attachments: (data.attachments as DiaryAttachmentEntry[]) ?? [],
        });
      } else {
        setDiary(createEmptyDiary(pid, date));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!projectId) {
      setDiary(null);
      return;
    }
    void loadDiary(projectId, selectedDate);
  }, [projectId, selectedDate, loadDiary]);

  const persistDiary = useCallback(
    async (next: Omit<SiteDiary, 'id' | 'created_at' | 'updated_at'>) => {
      if (!projectId) return;
      setSaving(true);
      setSaveLabel('Kaydediliyor...');
      try {
        const { error } = await supabase
          .from('site_diaries')
          .upsert(next, { onConflict: 'project_id,diary_date' });
        if (error) {
          setSaveLabel(`Hata: ${error.message}`);
        } else {
          setSaveLabel('Kaydedildi');
          setTimeout(() => setSaveLabel(null), 1800);
        }
      } finally {
        setSaving(false);
      }
    },
    [projectId]
  );

  const updateField = <K extends keyof Omit<SiteDiary, 'id' | 'created_at' | 'updated_at'>>(
    key: K,
    value: Omit<SiteDiary, 'id' | 'created_at' | 'updated_at'>[K],
    immediate = true
  ) => {
    if (!diary) return;
    const next = { ...diary, [key]: value };
    setDiary(next);
    if (immediate) void persistDiary(next);
  };

  const dailyMatrixChanges = useMemo(() => {
    const start = new Date(`${selectedDate}T00:00:00`);
    const end = new Date(`${selectedDate}T23:59:59.999`);
    const startMs = start.getTime();
    const endMs = end.getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) return [];

    const wiMap = new Map(workItems.map((w) => [w.id, w]));
    const blockMap = new Map(blockStats.map((b) => [b.id, b]));
    const results: {
      id: string;
      blockId: string;
      blockName: string;
      itemName: string;
      sectionLabel: string;
      floorName: string;
      ratePct: number;
      timeStr: string;
      timestamp: number;
    }[] = [];

    entries.forEach((e) => {
      if (summaryBlockId !== 'all' && e.block_id !== summaryBlockId) return;
      const rawTs = e.recorded_at;
      if (!rawTs) return;
      const ts = new Date(rawTs).getTime();
      if (Number.isNaN(ts) || ts < startMs || ts > endMs) return;

      const wi = wiMap.get(e.work_item_id);
      const blk = blockMap.get(e.block_id);
      if (!wi || !blk) return;

      const secLabel =
        ALL_SECTION_TABS.find((t) => t.id === (wi.section ?? 'ince'))?.label ?? 'İmalat';
      const timeStr = new Date(ts).toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      results.push({
        id: e.id,
        blockId: e.block_id,
        blockName: blk.name,
        itemName: wi.name,
        sectionLabel: secLabel,
        floorName: e.floor_name,
        ratePct: Math.round(Number(e.completion_rate ?? 0) * 100),
        timeStr,
        timestamp: ts,
      });
    });

    return results.sort((a, b) => b.timestamp - a.timestamp);
  }, [entries, workItems, blockStats, selectedDate, summaryBlockId]);

  const visibleSummaryBlocks = useMemo(() => {
    if (summaryBlockId === 'all') return blockStats;
    return blockStats.filter((b) => b.id === summaryBlockId);
  }, [blockStats, summaryBlockId]);

  const totalWorkers = useMemo(() => {
    if (!diary) return 0;
    return (
      (Number(diary.tech_count) || 0) +
      (Number(diary.master_count) || 0) +
      (Number(diary.worker_count) || 0) +
      (Number(diary.other_count) || 0)
    );
  }, [diary]);

  const workerDelta = useMemo(() => {
    if (!diary) return 0;
    return totalWorkers - (Number(diary.prev_total_count) || 0);
  }, [diary, totalWorkers]);

  const autoSummary = useMemo(() => {
    if (!diary) return '';
    const dateStr = formatTurkishDateShort(diary.diary_date);
    const parts: string[] = [
      `${dateStr} tarihinde ${projectName} şantiyesinde toplam ${totalWorkers} personel ile çalışılmıştır.`,
    ];
    if (diary.works.length > 0) {
      const workDesc = diary.works
        .slice(0, 3)
        .map((w) => `${w.name} (${w.quantity} ${w.unit}, %${w.progress})`)
        .join(', ');
      parts.push(`Yapılan başlıca imalatlar: ${workDesc}.`);
    }
    if (Number(diary.concrete_volume) > 0) {
      parts.push(`Gün içinde toplam ${diary.concrete_volume} m³ beton dökümü gerçekleştirilmiştir.`);
    }
    if (diary.issues.length > 0) {
      parts.push(`${diary.issues.length} adet duruş/sorun kaydı girilmiştir: ${diary.issues[0].title}.`);
    } else {
      parts.push('Gün içinde iş güvenliği veya saha kaynaklı duruş yaşanmamıştır.');
    }
    return parts.join(' ');
  }, [diary, projectName, totalWorkers]);

  const photoAttachments = (diary?.attachments ?? []).filter((a) => a.category === 'photo');
  const reportAttachments = (diary?.attachments ?? []).filter((a) => a.category === 'report');
  const documentAttachments = (diary?.attachments ?? []).filter((a) => a.category === 'document');

  const visibleAttachments =
    attachmentTab === 'photo'
      ? photoAttachments
      : attachmentTab === 'report'
        ? reportAttachments
        : documentAttachments;

  if (!projectId || !diary) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-slate-500">
        {loading ? 'Şantiye günlüğü yükleniyor...' : 'Görüntülenecek proje seçilmedi.'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Üst Başlık & Tarih Gezgini & Aksiyonlar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
                Şantiye Günlüğü
              </h1>
              {saveLabel && (
                <span className="rounded-full bg-blue-50 dark:bg-blue-950/50 px-2.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  {saving ? 'Kaydediliyor...' : saveLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Günlük şantiye faaliyetlerini, personel, imalat, malzeme, hava ve saha notlarıyla kaydedin.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tarih Gezgini */}
          <div className="flex items-center rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              title="Önceki gün"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-700 dark:text-zinc-200">
              <CalendarCheck2 className="h-3.5 w-3.5 text-blue-600" />
              <span>{formatTurkishDateLong(selectedDate)}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              title="Sonraki gün"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer shadow-2xs"
          >
            <Printer className="h-3.5 w-3.5 text-slate-500" />
            Günlük Raporu Yazdır
          </button>

          <button
            type="button"
            onClick={() => {
              const today = todayIso();
              setSelectedDate(today);
              if (projectId) {
                const empty = createEmptyDiary(projectId, today);
                setDiary(empty);
                void persistDiary(empty);
              }
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 text-xs font-semibold text-white cursor-pointer shadow-xs transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni Günlük
          </button>
        </div>
      </div>

      {/* 6 Adet Üst KPI Kartı */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-600">
            <HardHat className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Çalışan Sayısı
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-slate-900 dark:text-zinc-50">
                {totalWorkers}
              </span>
              {workerDelta !== 0 && (
                <span
                  className={`text-[11px] font-semibold ${
                    workerDelta > 0 ? 'text-emerald-600' : 'text-rose-500'
                  }`}
                >
                  {workerDelta > 0 ? `↑ +${workerDelta}` : `↓ ${workerDelta}`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600">
            <Layers className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Yapılan İmalat
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-zinc-50">
              {diary.works.length}{' '}
              <span className="text-xs font-medium text-slate-500">Kalem</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Kullanılan Malzeme
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-zinc-50">
              {diary.materials.length}{' '}
              <span className="text-xs font-medium text-slate-500">Kalem</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-500">
            <Droplets className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Beton Dökümü
            </div>
            <div className="flex items-baseline gap-1">
              <input
                type="number"
                min={0}
                value={diary.concrete_volume}
                onChange={(e) => updateField('concrete_volume', Number(e.target.value) || 0, false)}
                onBlur={() => void persistDiary(diary)}
                className="w-14 bg-transparent text-lg font-bold text-slate-900 dark:text-zinc-50 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-0.5"
              />
              <span className="text-xs font-medium text-slate-500">m³</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/50 text-red-500">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Duruş / Sorun
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-zinc-50">
              {diary.issues.length}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3 shadow-2xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-500">
            <Sun className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Hava Durumu
            </div>
            <div className="truncate text-sm font-bold text-slate-900 dark:text-zinc-50">
              {diary.weather} {diary.temperature}°C
            </div>
          </div>
        </div>
      </div>

      {/* 3 Kolonlu Ana Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* SOL KOLON (5/12) */}
        <div className="space-y-4 lg:col-span-5">
          {/* Günlük Bilgiler */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2.5">
              <ClipboardList className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Günlük Bilgiler
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Tarih</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-800 px-2 text-xs font-medium text-slate-800 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Hava Durumu
                </label>
                <select
                  value={diary.weather}
                  onChange={(e) => updateField('weather', e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-800 px-2 text-xs font-medium text-slate-800 dark:text-zinc-100"
                >
                  {WEATHER_OPTIONS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Sıcaklık (°C)
                </label>
                <input
                  type="number"
                  value={diary.temperature}
                  onChange={(e) => updateField('temperature', Number(e.target.value) || 0, false)}
                  onBlur={() => void persistDiary(diary)}
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-800 px-2.5 text-xs font-medium text-slate-800 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Şantiye Mevcudu
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[
                  { label: 'Teknik Ekip', key: 'tech_count' as const, icon: Users },
                  { label: 'Usta', key: 'master_count' as const, icon: Wrench },
                  { label: 'İşçi', key: 'worker_count' as const, icon: HardHat },
                  { label: 'Diğer', key: 'other_count' as const, icon: MoreHorizontal },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.key}
                      className="rounded-lg border border-slate-200/80 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-800/60 p-2 text-center"
                    >
                      <div className="truncate text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                        {item.label}
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-1">
                        <Icon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <input
                          type="number"
                          min={0}
                          value={diary[item.key]}
                          onChange={(e) =>
                            updateField(item.key, Math.max(0, Number(e.target.value) || 0), false)
                          }
                          onBlur={() => void persistDiary(diary)}
                          className="w-8 bg-transparent text-center text-sm font-bold text-slate-900 dark:text-zinc-50 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 p-2 text-center">
                  <div className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                    Toplam
                  </div>
                  <div className="mt-1 text-base font-bold text-blue-900 dark:text-blue-100">
                    {totalWorkers}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bugün Yapılan İmalatlar */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Bugün Yapılan İmalatlar
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingWork((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                İmalat Ekle
              </button>
            </div>

            {addingWork && (
              <div className="mb-3 grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/40 dark:bg-blue-950/20 p-3 sm:grid-cols-12 items-end">
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    İmalat Türü
                  </label>
                  <input
                    type="text"
                    placeholder="Ör. A Blok 2. Kat Kolon"
                    value={newWork.name}
                    onChange={(e) => setNewWork((s) => ({ ...s, name: e.target.value }))}
                    className="h-8 w-full rounded border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    İmalat Miktarı
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Ör. 120"
                    value={newWork.quantity}
                    onChange={(e) => setNewWork((s) => ({ ...s, quantity: e.target.value }))}
                    className="h-8 w-full rounded border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    Birim
                  </label>
                  <select
                    value={newWork.unit}
                    onChange={(e) => setNewWork((s) => ({ ...s, unit: e.target.value }))}
                    className="h-8 w-full rounded border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs cursor-pointer"
                  >
                    {['Adet', 'Ton', 'm³', 'm²', 'm', 'mtül', 'kg', 'Götürü', 'Takım'].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    Birim Fiyat
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Ör. 1.250 ₺"
                    value={newWork.unitPrice}
                    onChange={(e) => setNewWork((s) => ({ ...s, unitPrice: e.target.value }))}
                    className="h-8 w-full rounded border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!newWork.name.trim()) return;
                      const item: DiaryWorkEntry = {
                        id: crypto.randomUUID(),
                        name: newWork.name.trim(),
                        quantity: newWork.quantity || '1',
                        unit: newWork.unit || 'Adet',
                        unitPrice: newWork.unitPrice.trim() || undefined,
                        progress: newWork.progress,
                      };
                      updateField('works', [...diary.works, item]);
                      setNewWork({ name: '', quantity: '', unit: 'm²', unitPrice: '', progress: 100 });
                      setAddingWork(false);
                    }}
                    className="flex h-8 w-full items-center justify-center rounded bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    title="Ekle"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-zinc-800 text-[11px] font-medium text-slate-400">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">İmalat Türü</th>
                    <th className="py-2 pr-2 text-right">İmalat Miktarı</th>
                    <th className="py-2 pr-2">Birim</th>
                    <th className="py-2 pr-2 text-right">Birim Fiyat</th>
                    <th className="py-2 w-6" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {diary.works.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-5 text-center text-slate-400">
                        Henüz bugün için imalat eklenmedi.
                      </td>
                    </tr>
                  ) : (
                    diary.works.map((w, idx) => (
                      <tr key={w.id} className="group">
                        <td className="py-2.5 pr-2 text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 pr-2 font-medium text-slate-800 dark:text-zinc-100">
                          {w.name}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono text-slate-700 dark:text-zinc-300">
                          {w.quantity}
                        </td>
                        <td className="py-2.5 pr-2 text-slate-500">{w.unit}</td>
                        <td className="py-2.5 pr-2 text-right font-mono text-slate-700 dark:text-zinc-300">
                          {w.unitPrice ? `${w.unitPrice} ₺` : '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              updateField(
                                'works',
                                diary.works.filter((x) => x.id !== w.id)
                              )
                            }
                            className="opacity-40 group-hover:opacity-100 text-rose-500 cursor-pointer"
                            title="Sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Kullanılan Malzemeler */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2.5">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Kullanılan Malzemeler
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingMaterial((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Malzeme Ekle
              </button>
            </div>

            {addingMaterial && (
              <div className="mb-3 grid grid-cols-12 gap-1.5 rounded-lg border border-blue-200 bg-blue-50/40 dark:bg-blue-950/20 p-2">
                <input
                  placeholder="Malzeme adı (ör. C30 Hazır Beton)"
                  value={newMaterial.name}
                  onChange={(e) => setNewMaterial((s) => ({ ...s, name: e.target.value }))}
                  className="col-span-6 h-8 rounded border border-slate-200 bg-white dark:bg-zinc-900 px-2 text-xs"
                />
                <input
                  placeholder="Miktar"
                  value={newMaterial.quantity}
                  onChange={(e) => setNewMaterial((s) => ({ ...s, quantity: e.target.value }))}
                  className="col-span-3 h-8 rounded border border-slate-200 bg-white dark:bg-zinc-900 px-2 text-xs"
                />
                <input
                  placeholder="Birim"
                  value={newMaterial.unit}
                  onChange={(e) => setNewMaterial((s) => ({ ...s, unit: e.target.value }))}
                  className="col-span-2 h-8 rounded border border-slate-200 bg-white dark:bg-zinc-900 px-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newMaterial.name.trim()) return;
                    const item: DiaryMaterialEntry = {
                      id: crypto.randomUUID(),
                      name: newMaterial.name.trim(),
                      quantity: newMaterial.quantity || '1',
                      unit: newMaterial.unit || 'adet',
                    };
                    updateField('materials', [...diary.materials, item]);
                    setNewMaterial({ name: '', quantity: '', unit: 'm³' });
                    setAddingMaterial(false);
                  }}
                  className="col-span-1 flex h-8 items-center justify-center rounded bg-blue-600 text-white cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-zinc-800 text-[11px] font-medium text-slate-400">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">Malzeme Adı</th>
                    <th className="py-2 pr-2 text-right">Miktar</th>
                    <th className="py-2 pr-2">Birim</th>
                    <th className="py-2 w-6" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {diary.materials.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-slate-400">
                        Henüz malzeme kaydı eklenmedi.
                      </td>
                    </tr>
                  ) : (
                    diary.materials.map((m, idx) => (
                      <tr key={m.id} className="group">
                        <td className="py-2.5 pr-2 text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 pr-2 font-medium text-slate-800 dark:text-zinc-100">
                          {m.name}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono text-slate-700 dark:text-zinc-300">
                          {m.quantity}
                        </td>
                        <td className="py-2.5 pr-2 text-slate-500">{m.unit}</td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              updateField(
                                'materials',
                                diary.materials.filter((x) => x.id !== m.id)
                              )
                            }
                            className="opacity-40 group-hover:opacity-100 text-rose-500 cursor-pointer"
                            title="Sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ORTA KOLON (4/12) */}
        <div className="space-y-4 lg:col-span-4">
          {/* Günlük Notlar */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-2.5 flex items-center gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2">
              <FileText className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Günlük Notlar
              </h2>
            </div>
            <textarea
              rows={4}
              value={diary.notes}
              onChange={(e) => updateField('notes', e.target.value, false)}
              onBlur={() => void persistDiary(diary)}
              placeholder="Saha gözlemleri, kat ve blok bazlı günlük ilerleme notları..."
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-800/60 p-2.5 text-xs leading-relaxed text-slate-800 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>

          {/* Duruş / Sorunlar */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-500" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Duruş / Sorunlar
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingIssue((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Ekle
              </button>
            </div>

            {addingIssue && (
              <div className="mb-3 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/50 p-2.5">
                <input
                  placeholder="Sorun başlığı (ör. Vinç arızası)"
                  value={newIssue.title}
                  onChange={(e) => setNewIssue((s) => ({ ...s, title: e.target.value }))}
                  className="h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-900"
                />
                <div className="flex gap-1.5">
                  <input
                    placeholder="Açıklama..."
                    value={newIssue.description}
                    onChange={(e) => setNewIssue((s) => ({ ...s, description: e.target.value }))}
                    className="h-8 flex-1 rounded border border-slate-200 bg-white px-2 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newIssue.title.trim()) return;
                      updateField('issues', [
                        ...diary.issues,
                        {
                          id: crypto.randomUUID(),
                          title: newIssue.title.trim(),
                          description: newIssue.description.trim(),
                        },
                      ]);
                      setNewIssue({ title: '', description: '' });
                      setAddingIssue(false);
                    }}
                    className="h-8 rounded bg-amber-600 px-3 text-xs font-semibold text-white cursor-pointer"
                  >
                    Ekle
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {diary.issues.length === 0 ? (
                <div className="text-xs text-slate-400">Duruş veya sorun kaydı yok.</div>
              ) : (
                diary.issues.map((issue) => (
                  <div
                    key={issue.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800/60 p-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          {issue.title}
                        </div>
                        {issue.description && (
                          <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                            {issue.description}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'issues',
                          diary.issues.filter((x) => x.id !== issue.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Alınan Önlemler / Kararlar */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Alınan Önlemler / Kararlar
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingMeasure((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Ekle
              </button>
            </div>

            {addingMeasure && (
              <div className="mb-3 flex gap-1.5">
                <input
                  placeholder="Alınan önlem veya karar..."
                  value={newMeasure}
                  onChange={(e) => setNewMeasure(e.target.value)}
                  className="h-8 flex-1 rounded border border-slate-200 bg-white dark:bg-zinc-800 px-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newMeasure.trim()) return;
                    updateField('measures', [
                      ...diary.measures,
                      { id: crypto.randomUUID(), text: newMeasure.trim() },
                    ]);
                    setNewMeasure('');
                    setAddingMeasure(false);
                  }}
                  className="h-8 rounded bg-emerald-600 px-3 text-xs font-semibold text-white cursor-pointer"
                >
                  Ekle
                </button>
              </div>
            )}

            <div className="space-y-2">
              {diary.measures.length === 0 ? (
                <div className="text-xs text-slate-400">Alınan önlem veya karar kaydı yok.</div>
              ) : (
                diary.measures.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800/60 p-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span className="text-xs text-slate-800 dark:text-zinc-100">{m.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'measures',
                          diary.measures.filter((x) => x.id !== m.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Ekler */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">Ekler</h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingAttachment((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Ekle
              </button>
            </div>

            <div className="mb-3 flex items-center gap-1.5">
              {[
                { key: 'photo' as const, label: `Fotoğraf (${photoAttachments.length})` },
                { key: 'report' as const, label: `Tutanak (${reportAttachments.length})` },
                { key: 'document' as const, label: `Belge (${documentAttachments.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setAttachmentTab(t.key)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                    attachmentTab === t.key
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {addingAttachment && (
              <div className="mb-3 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 dark:bg-zinc-800 p-2">
                <input
                  placeholder="Başlık"
                  value={newAttachment.title}
                  onChange={(e) => setNewAttachment((s) => ({ ...s, title: e.target.value }))}
                  className="h-8 w-full rounded border border-slate-200 bg-white dark:bg-zinc-900 px-2 text-xs"
                />
                <div className="flex gap-1.5">
                  <input
                    placeholder="Görsel veya belge URL'si"
                    value={newAttachment.url}
                    onChange={(e) => setNewAttachment((s) => ({ ...s, url: e.target.value }))}
                    className="h-8 flex-1 rounded border border-slate-200 bg-white dark:bg-zinc-900 px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAttachment.url.trim()) return;
                      updateField('attachments', [
                        ...diary.attachments,
                        {
                          id: crypto.randomUUID(),
                          category: attachmentTab,
                          title: newAttachment.title.trim() || 'Ek Dosya',
                          url: newAttachment.url.trim(),
                        },
                      ]);
                      setNewAttachment({ title: '', url: '' });
                      setAddingAttachment(false);
                    }}
                    className="h-8 rounded bg-blue-600 px-3 text-xs font-semibold text-white cursor-pointer"
                  >
                    Ekle
                  </button>
                </div>
              </div>
            )}

            {visibleAttachments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-zinc-700 py-6 text-center text-xs text-slate-400">
                Bu kategoride henüz ek bulunmuyor.
              </div>
            ) : attachmentTab === 'photo' ? (
              <div className="grid grid-cols-2 gap-2">
                {visibleAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="group relative aspect-[16/10] overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-100"
                  >
                    <img
                      src={att.url}
                      alt={att.title}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'attachments',
                          diary.attachments.filter((x) => x.id !== att.id)
                        )
                      }
                      className="absolute right-1.5 top-1.5 hidden group-hover:flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                {visibleAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-zinc-700 px-2.5 py-2 text-xs"
                  >
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate font-medium text-blue-600 hover:underline"
                    >
                      {att.title}
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'attachments',
                          diary.attachments.filter((x) => x.id !== att.id)
                        )
                      }
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* SAĞ KOLON (3/12) */}
        <div className="space-y-4 lg:col-span-3">
          {/* Günlük İlerleme Özeti */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Günlük İlerleme Özeti
                </h2>
              </div>
              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                00:00–23:59
              </span>
            </div>

            {/* Blok Seçimi Listbox */}
            <div className="mb-3">
              <select
                aria-label="Günlük İlerleme Özeti Blok Seçimi"
                value={summaryBlockId}
                onChange={(e) => setSummaryBlockId(e.target.value)}
                className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5 text-xs font-medium text-slate-800 dark:text-zinc-100 cursor-pointer"
              >
                <option value="all">Tüm Bloklar ({blockStats.length})</option>
                {blockStats.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (%{Math.round(b.progress * 100)})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              {visibleSummaryBlocks.map((b) => {
                const pct = Math.round(b.progress * 100);
                return (
                  <div key={b.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-700 dark:text-zinc-300">
                      {b.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 40 ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-semibold text-slate-700 dark:text-zinc-200">
                        %{pct}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* İmalat Takibinden Seçili Gün Değişiklikleri */}
              <div className="border-t border-slate-100 dark:border-zinc-800 pt-2.5">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  <span>İmalat Takibi Değişiklikleri</span>
                  <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-[10px] text-blue-600 dark:text-blue-400">
                    {dailyMatrixChanges.length}
                  </span>
                </div>
                {dailyMatrixChanges.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 dark:border-zinc-800 py-3 text-center text-[11px] text-slate-400">
                    {selectedDate} (00:00–23:59) için imalat kaydı yok.
                  </div>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                    {dailyMatrixChanges.map((ch) => (
                      <div
                        key={ch.id}
                        className="rounded-lg border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-slate-800 dark:text-zinc-100">
                            {ch.itemName}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              ch.ratePct >= 100
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            %{ch.ratePct}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400">
                          <span className="truncate">
                            {ch.blockName} · {ch.sectionLabel} ({ch.floorName})
                          </span>
                          <span className="shrink-0 font-mono">{ch.timeStr}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-zinc-800 pt-2.5 text-xs">
                <span className="font-bold text-slate-900 dark:text-zinc-50">Proje Geneli</span>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${Math.min(100, Math.round(overallProgress * 100))}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-bold text-slate-900 dark:text-zinc-50">
                    %{Math.round(overallProgress * 100)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Günün Öne Çıkanları */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Günün Öne Çıkanları
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingHighlight((v) => !v)}
                className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
              >
                + Ekle
              </button>
            </div>

            {addingHighlight && (
              <div className="mb-2.5 flex gap-1.5">
                <input
                  placeholder="Öne çıkan madde..."
                  value={newHighlight}
                  onChange={(e) => setNewHighlight(e.target.value)}
                  className="h-8 flex-1 rounded border border-slate-200 bg-white dark:bg-zinc-800 px-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newHighlight.trim()) return;
                    updateField('highlights', [
                      ...diary.highlights,
                      { id: crypto.randomUUID(), text: newHighlight.trim(), done: true },
                    ]);
                    setNewHighlight('');
                    setAddingHighlight(false);
                  }}
                  className="h-8 rounded bg-blue-600 px-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Ekle
                </button>
              </div>
            )}

            <div className="space-y-2">
              {diary.highlights.length === 0 ? (
                <div className="text-xs text-slate-400">Henüz öne çıkan madde eklenmedi.</div>
              ) : (
                diary.highlights.map((h) => (
                  <div key={h.id} className="group flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'highlights',
                          diary.highlights.map((x) =>
                            x.id === h.id ? { ...x, done: !x.done } : x
                          )
                        )
                      }
                      className="flex items-start gap-2 text-left cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          h.done
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 bg-white dark:bg-zinc-800'
                        }`}
                      >
                        {h.done && <Check className="h-3 w-3" />}
                      </span>
                      <span className="text-xs text-slate-700 dark:text-zinc-200">{h.text}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateField(
                          'highlights',
                          diary.highlights.filter((x) => x.id !== h.id)
                        )
                      }
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Günlük Özeti (Otomatik) */}
          <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-2xs">
            <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Günlük Özeti (Otomatik)
                </h2>
              </div>
              <Info className="h-3.5 w-3.5 text-slate-400" />
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-blue-200/70 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 p-3 text-xs leading-relaxed text-slate-700 dark:text-zinc-200">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p>{autoSummary}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
