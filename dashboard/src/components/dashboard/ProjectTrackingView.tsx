'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, Compass, Lock, RotateCw } from 'lucide-react';
import type { Block } from '@/lib/supabase';

interface ProjectTrackingViewProps {
  projectId: string | null;
  blocks: Block[];
}

interface StageDefinition {
  id: string;
  order: number;
  title: string;
  image: string;
}

const STAGES: StageDefinition[] = [
  { id: 'hafriyat', order: 1, title: '1. Hafriyat', image: '/images/stages/stage-1.jpg' },
  { id: 'temel', order: 2, title: '2. Temel', image: '/images/stages/stage-2.jpg' },
  { id: 'kaba', order: 3, title: '3. Kaba İnşaat', image: '/images/stages/stage-3.jpg' },
  { id: 'duvar', order: 4, title: '4. Duvar', image: '/images/stages/stage-4.jpg' },
  { id: 'cati', order: 5, title: '5. Çatı', image: '/images/stages/stage-5.jpg' },
  { id: 'mekanik', order: 6, title: '6. Mekanik', image: '/images/stages/stage-6.jpg' },
  { id: 'ince', order: 7, title: '7. İnce İşler', image: '/images/stages/stage-7.jpg' },
  { id: 'elektrik', order: 8, title: '8. Elektrik', image: '/images/stages/stage-8.jpg' },
  { id: 'teslim', order: 9, title: '9. Teslim', image: '/images/stages/stage-9.jpg' },
];

type BlockStageMap = Record<string, Record<string, number>>;

const DEFAULT_STAGE_PROGRESS: Record<string, number> = {
  hafriyat: 100,
  temel: 100,
  kaba: 100,
  duvar: 55,
  cati: 0,
  mekanik: 0,
  ince: 0,
  elektrik: 0,
  teslim: 0,
};

export function ProjectTrackingView({ projectId, blocks }: ProjectTrackingViewProps) {
  const storageKey = projectId
    ? `proje_sukr_stage_progress_${projectId}`
    : 'proje_sukr_stage_progress_default';

  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [progressMap, setProgressMap] = useState<BlockStageMap>({});
  const [editingStageId, setEditingStageId] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        setProgressMap(raw ? (JSON.parse(raw) as BlockStageMap) : {});
      } catch {
        setProgressMap({});
      }
    }, 0);
    return () => clearTimeout(id);
  }, [storageKey]);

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

  const getBlockStages = (blockId: string, blockIdx: number): Record<string, number> => {
    if (progressMap[blockId]) return progressMap[blockId];
    return blockIdx === 0 ? DEFAULT_STAGE_PROGRESS : {};
  };

  const getBlockOverall = (blockId: string, blockIdx: number): number => {
    const stages = getBlockStages(blockId, blockIdx);
    const sum = STAGES.reduce((acc, s) => acc + (stages[s.id] ?? 0), 0);
    return Math.round(sum / STAGES.length);
  };

  const activeBlockIdx = blocks.findIndex((b) => b.id === activeBlockId);
  const activeStages = activeBlockId
    ? getBlockStages(activeBlockId, Math.max(0, activeBlockIdx))
    : {};
  const activeOverall = activeBlockId
    ? getBlockOverall(activeBlockId, Math.max(0, activeBlockIdx))
    : 0;

  const updateStageProgress = (stageId: string, value: number) => {
    if (!activeBlockId) return;
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    const currentStages = getBlockStages(activeBlockId, Math.max(0, activeBlockIdx));
    const nextMap: BlockStageMap = {
      ...progressMap,
      [activeBlockId]: {
        ...currentStages,
        [stageId]: clamped,
      },
    };
    setProgressMap(nextMap);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextMap));
    } catch {
      // ignore storage quota errors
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
      {/* Üst Başlık & Genel Özet */}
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
              Blok bazlı inşaat aşamalarını ve tamamlanma durumunu takip edin.
            </p>
          </div>
        </div>

        {activeBlock && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 shadow-2xs">
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                {activeBlock.name} Genel İlerleme
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                %{activeOverall}
              </div>
            </div>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${activeOverall}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Üst Blok Seçme Butonları */}
      {blocks.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2.5 shadow-2xs">
          <span className="px-1.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
            Blok Seçimi:
          </span>
          {blocks.map((block, idx) => {
            const isSelected = block.id === activeBlockId;
            const pct = getBlockOverall(block.id, idx);
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => {
                  setSelectedBlockId(block.id);
                  setEditingStageId(null);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>{block.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-600 dark:bg-zinc-900 dark:text-zinc-300'
                  }`}
                >
                  %{pct}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center text-xs text-slate-500">
          Bu projede henüz tanımlı blok bulunmuyor.
        </div>
      )}

      {/* 9 Aşamalı Görsel Kart Grid'i */}
      {activeBlock && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STAGES.map((stage) => {
            const pct = activeStages[stage.id] ?? 0;
            const isCompleted = pct >= 100;
            const isInProgress = pct > 0 && pct < 100;
            const isEditing = editingStageId === stage.id;

            return (
              <div
                key={stage.id}
                onClick={() => setEditingStageId(isEditing ? null : stage.id)}
                className={`group relative flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 p-3.5 transition-all cursor-pointer ${
                  isInProgress || isEditing
                    ? 'border-2 border-blue-500 shadow-md shadow-blue-500/10'
                    : 'border border-slate-200/90 dark:border-zinc-800 shadow-xs hover:shadow-md'
                }`}
              >
                {/* Aşama Görseli */}
                <div className="relative mb-3 flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={stage.image}
                    alt={stage.title}
                    className={`h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] ${
                      pct === 0 ? 'opacity-85' : ''
                    }`}
                  />
                  <span className="absolute right-2 top-2 rounded-md bg-zinc-900/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                    %{pct}
                  </span>
                </div>

                {/* Başlık ve Durum İkonu */}
                <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
                    {stage.title}
                  </h3>

                  {isCompleted ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : isInProgress ? (
                    <RotateCw className="h-5 w-5 shrink-0 text-amber-500" />
                  ) : (
                    <Lock className="h-5 w-5 shrink-0 text-slate-400 dark:text-zinc-500" />
                  )}
                </div>

                {/* İlerleme Çubuğu */}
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

                {/* Kart Tıklandığında Hızlı İlerleme Ayarlayıcı */}
                {isEditing && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 space-y-2 border-t border-slate-100 dark:border-zinc-800 pt-3"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-600 dark:text-zinc-400">
                        {activeBlock.name} — İlerleme Ayarla
                      </span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">%{pct}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={pct}
                      onChange={(e) => updateStageProgress(stage.id, Number(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[0, 25, 50, 75, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateStageProgress(stage.id, preset)}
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
      )}
    </div>
  );
}
