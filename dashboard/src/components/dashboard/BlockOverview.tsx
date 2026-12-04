'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  ArrowUpRight01Icon,
  Building01Icon,
  Cancel01Icon,
  Delete01Icon,
} from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader, type WidgetTint } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ProgressBar, type ProgressTone } from '@/components/ui/progress-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Block, BlockNote, WorkSection } from '@/lib/supabase';
import { SECTION_TABS } from '@/lib/workItemTemplates';

export interface BlockStat extends Block {
  progress: number;
  total: number;
  sectionProgress?: Record<WorkSection, number>;
}

interface BlockOverviewProps {
  blockStats: BlockStat[];
  notes: BlockNote[];
  onSaveBlockNotes: (blockId: string, ongoing: string[], planned: string[]) => Promise<void>;
  onGoToMatrix: (blockId: string) => void;
}

const MAX_ONGOING = 3;
const MAX_PLANNED = 2;

export function BlockOverview({
  blockStats,
  notes,
  onSaveBlockNotes,
  onGoToMatrix,
}: BlockOverviewProps) {
  const [editingBlock, setEditingBlock] = useState<BlockStat | null>(null);
  const [ongoingList, setOngoingList] = useState<string[]>([]);
  const [plannedList, setPlannedList] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const openModal = (b: BlockStat) => {
    const bn = notes.filter((n) => n.block_id === b.id);
    const og = bn
      .filter((n) => n.note_type === 'ongoing')
      .slice(0, MAX_ONGOING)
      .map((n) => n.content);
    const pl = bn
      .filter((n) => n.note_type === 'planned')
      .slice(0, MAX_PLANNED)
      .map((n) => n.content);
    setOngoingList(og.length ? og : ['']);
    setPlannedList(pl.length ? pl : ['']);
    setEditingBlock(b);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBlock) return;
    setSaving(true);
    try {
      const cleanOngoing = ongoingList
        .map((s) => s.trim().toLocaleUpperCase('tr-TR'))
        .filter(Boolean)
        .slice(0, MAX_ONGOING)
        .map((s) =>
          /DEVAM EDİYOR\.?$|TAMAMLANDI\.?$/i.test(s) ? s : `${s} DEVAM EDİYOR.`
        );
      const cleanPlanned = plannedList
        .map((s) => s.trim().toLocaleUpperCase('tr-TR'))
        .filter(Boolean)
        .slice(0, MAX_PLANNED);
      await onSaveBlockNotes(editingBlock.id, cleanOngoing, cleanPlanned);
      setEditingBlock(null);
    } finally {
      setSaving(false);
    }
  };

  if (blockStats.length === 0) {
    return (
      <Widget index={0}>
        <div className="py-10 text-center text-sm text-zinc-500">
          Henüz blok verisi yok. Sol menüden <strong>Yeni Proje</strong> oluşturabilirsiniz.
        </div>
      </Widget>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {blockStats.map((b, idx) => {
          const bn = notes.filter((n) => n.block_id === b.id);
          const ongoingNotes = bn.filter((n) => n.note_type === 'ongoing').slice(0, MAX_ONGOING);
          const plannedNotes = bn.filter((n) => n.note_type === 'planned').slice(0, MAX_PLANNED);
          const pctValue = Number((b.progress * 100).toFixed(1));

          const tint: WidgetTint =
            b.progress >= 0.75 ? 'green' : b.progress >= 0.4 ? 'amber' : 'zinc';
          const tone: ProgressTone =
            b.progress >= 0.75 ? 'green' : b.progress >= 0.4 ? 'amber' : 'zinc';
          const badgeVariant =
            b.progress >= 0.75 ? 'success' : b.progress >= 0.4 ? 'warning' : 'secondary';
          const statusLabel =
            b.progress >= 0.75 ? 'İleri Safha' : b.progress >= 0.4 ? 'Devam Ediyor' : 'Başlangıç';

          return (
            <Widget
              key={b.id}
              index={idx}
              pressable
              onPress={() => openModal(b)}
              label={b.name}
            >
              <WidgetHeader
                icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
                title={b.name}
                subtitle={`${b.floors.length} kat / bölüm`}
                tint={tint}
                extra={
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onGoToMatrix(b.id);
                    }}
                    title="Matrise git"
                    className="inline-flex size-6 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-900 hover:text-white dark:hover:bg-zinc-100 dark:hover:text-zinc-900 transition-colors cursor-pointer"
                  >
                    <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} />
                  </button>
                }
              />

              {/* Panora büyük sayı + durum etiketi yerleşimi */}
              <div className="mt-4 flex items-end justify-between gap-2">
                <div className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  <AnimatedNumber
                    value={pctValue}
                    prefix="%"
                    format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                  />
                </div>
                <Badge variant={badgeVariant}>{statusLabel}</Badge>
              </div>

              {/* Spring animasyonlu progress bar */}
              <div className="mt-3 space-y-1.5">
                <ProgressBar value={pctValue} tone={tone} delay={0.04 * idx} height="md" />
                <div className="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                  <span>Tamamlanma</span>
                  <span className="font-mono">{pctValue.toFixed(1)} / 100</span>
                </div>
              </div>

              {b.sectionProgress && (
                <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px]">
                  {SECTION_TABS.map((sec) => (
                    <div
                      key={sec.id}
                      className="flex items-center justify-between rounded-lg border border-zinc-200/60 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 px-2.5 py-1.5 text-zinc-600 dark:text-zinc-400"
                    >
                      <span className="truncate">{sec.shortLabel}</span>
                      <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        %{(b.sectionProgress![sec.id] * 100).toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {(ongoingNotes.length > 0 || plannedNotes.length > 0) && (
                <div className="mt-3.5 space-y-1 border-t border-zinc-100 dark:border-zinc-800 pt-3 text-xs">
                  {ongoingNotes.map((n) => (
                    <div
                      key={n.id}
                      className="truncate font-medium uppercase text-emerald-600 dark:text-emerald-400"
                    >
                      ● {n.content.toLocaleUpperCase('tr-TR')}
                    </div>
                  ))}
                  {plannedNotes.map((n) => (
                    <div
                      key={n.id}
                      className="truncate font-medium uppercase text-amber-600 dark:text-amber-400"
                    >
                      ○ PLANLANAN: {n.content.toLocaleUpperCase('tr-TR')}
                    </div>
                  ))}
                </div>
              )}
            </Widget>
          );
        })}
      </div>

      {/* Blok İş Notları 2 Kısımlı Popup Modal */}
      <AnimatePresence>
        {editingBlock && (
          <motion.div
            key="block-notes-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !saving && setEditingBlock(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="block-notes-panel"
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
                    {editingBlock.name} — Saha İş Durumu
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    En fazla {MAX_ONGOING} devam eden ve {MAX_PLANNED} planlanan iş ekleyebilirsiniz
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditingBlock(null)}
                  aria-label="Kapat"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </Button>
              </div>

              <form onSubmit={handleSave} className="mt-4 space-y-5 text-xs">
                {/* 1. Kısım: Devam Eden İşler (Yeşil, max 3) */}
                <div className="space-y-2 rounded-xl border border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      ● Devam Eden İşler ({ongoingList.length}/{MAX_ONGOING})
                    </span>
                    {ongoingList.length < MAX_ONGOING && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setOngoingList((prev) => [...prev, ''])}
                        className="h-7 px-2 text-[11px]"
                      >
                        <HugeiconsIcon icon={Add01Icon} size={12} /> Ekle
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {ongoingList.map((val, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setOngoingList((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))
                          }
                          placeholder={`${i + 1}. devam eden iş (örn: ASMA TAVAN)`}
                          className="h-9 flex-1 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-zinc-900 px-3 uppercase text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        {ongoingList.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setOngoingList((prev) => prev.filter((_, idx) => idx !== i))}
                            title="Satırı sil"
                          >
                            <HugeiconsIcon icon={Delete01Icon} size={14} className="text-zinc-400 hover:text-rose-600" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Kısım: Yapılması Planlanan İşler (Sarı, max 2) */}
                <div className="space-y-2 rounded-xl border border-amber-200/70 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      ○ Yapılması Planlanan İşler ({plannedList.length}/{MAX_PLANNED})
                    </span>
                    {plannedList.length < MAX_PLANNED && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPlannedList((prev) => [...prev, ''])}
                        className="h-7 px-2 text-[11px]"
                      >
                        <HugeiconsIcon icon={Add01Icon} size={12} /> Ekle
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {plannedList.map((val, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setPlannedList((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))
                          }
                          placeholder={`${i + 1}. planlanan iş (örn: SATEN ALÇI)`}
                          className="h-9 flex-1 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-zinc-900 px-3 uppercase text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        {plannedList.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setPlannedList((prev) => prev.filter((_, idx) => idx !== i))}
                            title="Satırı sil"
                          >
                            <HugeiconsIcon icon={Delete01Icon} size={14} className="text-zinc-400 hover:text-rose-600" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const id = editingBlock.id;
                      setEditingBlock(null);
                      onGoToMatrix(id);
                    }}
                  >
                    <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} />
                    Matrise Git
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => setEditingBlock(null)}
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
    </>
  );
}
