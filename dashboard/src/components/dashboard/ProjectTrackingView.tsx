'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, Compass, Link2, Lock, RotateCw } from 'lucide-react';
import { isOtherBlockName } from '@/lib/workItemTemplates';
import type { Block, WorkSection } from '@/lib/supabase';

export interface TrackingBlock extends Block {
  sectionProgress?: Record<WorkSection, number>;
  activeProgress?: number;
}

interface ProjectTrackingViewProps {
  projectId: string | null;
  blocks: TrackingBlock[];
  overall?: number;
  onNavigateToMatrix?: (blockId: string, section?: WorkSection) => void;
}

interface StageDefinition {
  id: WorkSection | 'teslim';
  order: number;
  title: string;
  image: string;
  linkedSection?: WorkSection;
}

const STAGES: StageDefinition[] = [
  { id: 'hafriyat', order: 1, title: '1. Hafriyat', image: '/images/stages/stage-1.jpg', linkedSection: 'hafriyat' },
  { id: 'temel', order: 2, title: '2. Temel', image: '/images/stages/stage-2.jpg', linkedSection: 'temel' },
  { id: 'kaba', order: 3, title: '3. Kaba İnşaat', image: '/images/stages/stage-3.jpg', linkedSection: 'kaba' },
  { id: 'duvar', order: 4, title: '4. Duvar', image: '/images/stages/stage-4.jpg', linkedSection: 'duvar' },
  { id: 'cati', order: 5, title: '5. Çatı', image: '/images/stages/stage-5.jpg', linkedSection: 'cati' },
  { id: 'mekanik', order: 6, title: '6. Mekanik', image: '/images/stages/stage-6.jpg', linkedSection: 'mekanik' },
  { id: 'ince', order: 7, title: '7. İnce İşler', image: '/images/stages/stage-7.jpg', linkedSection: 'ince' },
  { id: 'elektrik', order: 8, title: '8. Elektrik', image: '/images/stages/stage-8.jpg', linkedSection: 'elektrik' },
  { id: 'teslim', order: 9, title: '9. Teslim', image: '/images/stages/stage-9.jpg' },
];

type EnvStageId = 'sosyal_tesis' | 'peyzaj' | 'cevre_duzenleme' | 'otopark';

interface EnvStageDefinition {
  id: EnvStageId;
  title: string;
  image: string;
}

const ENV_STAGES: EnvStageDefinition[] = [
  {
    id: 'sosyal_tesis',
    title: 'Sosyal Tesis',
    image: '/images/stages/env-sosyal-tesis.jpg',
  },
  {
    id: 'peyzaj',
    title: 'Peyzaj',
    image: '/images/stages/env-peyzaj.jpg',
  },
  {
    id: 'cevre_duzenleme',
    title: 'Çevre Düzenleme',
    image: '/images/stages/env-cevre.jpg',
  },
  {
    id: 'otopark',
    title: 'Otopark İşleri',
    image: '/images/stages/env-otopark.jpg',
  },
];

export function ProjectTrackingView({
  projectId,
  blocks,
  overall = 0,
  onNavigateToMatrix,
}: ProjectTrackingViewProps) {
  const teslimStorageKey = projectId
    ? `proje_sukr_teslim_progress_${projectId}`
    : 'proje_sukr_teslim_progress_default';

  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [manualTeslimMap, setManualTeslimMap] = useState<Record<string, number>>({});
  const [editingTeslim, setEditingTeslim] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(teslimStorageKey);
        setManualTeslimMap(raw ? (JSON.parse(raw) as Record<string, number>) : {});
      } catch {
        setManualTeslimMap({});
      }
    }, 0);
    return () => clearTimeout(id);
  }, [teslimStorageKey]);

  const activeBlockId = useMemo(() => {
    if (selectedBlockId && blocks.some((b) => b.id === selectedBlockId)) {
      return selectedBlockId;
    }
    return blocks[0]?.id ?? '';
  }, [selectedBlockId, blocks]);

  const activeBlock = useMemo(
    () => blocks.find((b) => b.id === activeBlockId),
    [blocks, activeBlockId]
  );

  const isOtherBlock = isOtherBlockName(activeBlock?.name);

  const getStagePercent = (block: TrackingBlock, stage: StageDefinition): number => {
    if (stage.linkedSection) {
      const ratio = block.sectionProgress?.[stage.linkedSection] ?? 0;
      return Math.max(0, Math.min(100, Math.round(ratio * 100)));
    }
    const first8 = STAGES.slice(0, 8);
    const allDone = first8.every((s) => {
      const ratio = s.linkedSection ? block.sectionProgress?.[s.linkedSection] ?? 0 : 0;
      return Math.round(ratio * 100) >= 100;
    });
    if (allDone) return 100;
    return manualTeslimMap[block.id] ?? 0;
  };

  const getBlockOverall = (block: TrackingBlock): number => {
    if (isOtherBlockName(block.name)) {
      const sum = ENV_STAGES.reduce(
        (acc, env) => acc + Math.round((block.sectionProgress?.[env.id] ?? 0) * 100),
        0
      );
      return Math.round(sum / ENV_STAGES.length);
    }
    const sum = STAGES.reduce((acc, s) => acc + getStagePercent(block, s), 0);
    return Math.round(sum / STAGES.length);
  };

  const overallPercent = Math.max(0, Math.min(100, Math.round(overall * 100)));

  const updateTeslimProgress = (value: number) => {
    if (!activeBlock) return;
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    const next = { ...manualTeslimMap, [activeBlock.id]: clamped };
    setManualTeslimMap(next);
    try {
      localStorage.setItem(teslimStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  if (!projectId) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-slate-500">
        Proje takibini görüntülemek için bir proje seçin.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Üst Başlık & Listbox Blok Seçimi */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
              Proje Takibi
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {isOtherBlock
                ? 'Sosyal Tesis, Peyzaj, Çevre Düzenleme ve Otopark işleri görsel takibi.'
                : 'İmalat Takibi verilerine bağlı blok bazlı görsel aşama onayları.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {blocks.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 shadow-2xs">
              <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <select
                aria-label="Blok Seçimi"
                value={activeBlockId}
                onChange={(e) => {
                  setSelectedBlockId(e.target.value);
                  setEditingTeslim(false);
                }}
                className="h-8 min-w-[200px] bg-transparent text-xs font-semibold text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer"
              >
                {blocks.map((block) => (
                  <option key={block.id} value={block.id} className="dark:bg-zinc-900">
                    {block.name} (%{getBlockOverall(block)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 shadow-2xs">
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Genel İlerleme (Tüm İnşaat)
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                %{overallPercent}
              </div>
            </div>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${overallPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center text-xs text-slate-500">
          Bu projede henüz tanımlı blok bulunmuyor.
        </div>
      ) : activeBlock && isOtherBlock ? (
        /* Görünüm 1: DİĞER Bloğu İçin 4'lü Resimli Takip */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ENV_STAGES.map((env) => {
            const pct = Math.max(
              0,
              Math.min(100, Math.round((activeBlock.sectionProgress?.[env.id] ?? 0) * 100))
            );
            const isCompleted = pct >= 100;
            const isInProgress = pct > 0 && pct < 100;

            return (
              <div
                key={env.id}
                onDoubleClick={() => onNavigateToMatrix?.(activeBlock.id, env.id)}
                title="İmalat takibine gitmek için çift tıklayın"
                className={`group relative flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 p-3.5 transition-all cursor-pointer ${
                  isInProgress
                    ? 'border-2 border-blue-500 shadow-md shadow-blue-500/10'
                    : isCompleted
                    ? 'border border-emerald-200 dark:border-emerald-900/60 shadow-xs'
                    : 'border border-slate-200/90 dark:border-zinc-800 shadow-xs'
                }`}
              >
                <div className="relative mb-3 flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={env.image}
                    alt={env.title}
                    className={`h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] ${
                      pct === 0 ? 'opacity-85' : ''
                    }`}
                  />
                  <span
                    className={`absolute right-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs ${
                      isCompleted
                        ? 'bg-emerald-600/90'
                        : isInProgress
                        ? 'bg-amber-500/90'
                        : 'bg-zinc-900/75'
                    }`}
                  >
                    %{pct}
                  </span>
                </div>

                <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                      {env.title}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                      <Link2 className="h-2.5 w-2.5" />
                      İmalat Takibine Bağlı (%{pct})
                    </div>
                  </div>

                  {isCompleted ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : isInProgress ? (
                    <RotateCw className="h-5 w-5 shrink-0 text-amber-500" />
                  ) : (
                    <Lock className="h-5 w-5 shrink-0 text-slate-400 dark:text-zinc-500" />
                  )}
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCompleted
                        ? 'bg-emerald-500'
                        : isInProgress
                        ? 'bg-amber-400'
                        : 'bg-transparent'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : activeBlock ? (
        /* Görünüm 2: Normal Bloklar İçin 9 Aşamalı Görsel Kart Grid'i */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STAGES.map((stage) => {
            const pct = getStagePercent(activeBlock, stage);
            const isCompleted = pct >= 100;
            const isInProgress = pct > 0 && pct < 100;
            const isTeslim = stage.id === 'teslim';

            return (
              <div
                key={stage.id}
                onClick={() => {
                  if (isTeslim) setEditingTeslim((v) => !v);
                }}
                onDoubleClick={() => {
                  if (stage.linkedSection) {
                    onNavigateToMatrix?.(activeBlock.id, stage.linkedSection);
                  }
                }}
                title={
                  stage.linkedSection
                    ? 'İmalat takibindeki karşılığına gitmek için çift tıklayın'
                    : undefined
                }
                className={`group relative flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 p-3.5 transition-all ${
                  isTeslim || stage.linkedSection ? 'cursor-pointer' : ''
                } ${
                  isInProgress || (isTeslim && editingTeslim)
                    ? 'border-2 border-blue-500 shadow-md shadow-blue-500/10'
                    : isCompleted
                    ? 'border border-emerald-200 dark:border-emerald-900/60 shadow-xs'
                    : 'border border-slate-200/90 dark:border-zinc-800 shadow-xs'
                }`}
              >
                <div className="relative mb-3 flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={stage.image}
                    alt={stage.title}
                    className={`h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] ${
                      pct === 0 ? 'opacity-85' : ''
                    }`}
                  />
                  <span
                    className={`absolute right-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs ${
                      isCompleted
                        ? 'bg-emerald-600/90'
                        : isInProgress
                        ? 'bg-amber-500/90'
                        : 'bg-zinc-900/75'
                    }`}
                  >
                    %{pct}
                  </span>
                </div>

                <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                      {stage.title}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                      <Link2 className="h-2.5 w-2.5" />
                      {stage.linkedSection
                        ? `İmalat Takibine Bağlı (%${pct})`
                        : `Tüm aşamalar bitince otomatik onaylanır (%${pct})`}
                    </div>
                  </div>

                  {isCompleted ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : isInProgress ? (
                    <RotateCw className="h-5 w-5 shrink-0 text-amber-500" />
                  ) : (
                    <Lock className="h-5 w-5 shrink-0 text-slate-400 dark:text-zinc-500" />
                  )}
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCompleted
                        ? 'bg-emerald-500'
                        : isInProgress
                        ? 'bg-amber-400'
                        : 'bg-transparent'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {isTeslim && editingTeslim && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 space-y-2 border-t border-slate-100 dark:border-zinc-800 pt-3"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-600 dark:text-zinc-400">
                        {activeBlock.name} — Teslim Durumu
                      </span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">%{pct}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={pct}
                      onChange={(e) => updateTeslimProgress(Number(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[0, 25, 50, 75, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateTeslimProgress(preset)}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                            pct === preset
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          %{preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
