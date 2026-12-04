'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUpRight01Icon, Building01Icon } from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader, type WidgetTint } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ProgressBar, type ProgressTone } from '@/components/ui/progress-bar';
import { Badge } from '@/components/ui/badge';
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
  onSelectBlock: (blockId: string) => void;
}

export function BlockOverview({ blockStats, notes, onSelectBlock }: BlockOverviewProps) {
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
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {blockStats.map((b, idx) => {
        const bn = notes.filter((n) => n.block_id === b.id);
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
            onPress={() => onSelectBlock(b.id)}
            label={b.name}
          >
            <WidgetHeader
              icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
              title={b.name}
              subtitle={`${b.floors.length} kat / bölüm`}
              tint={tint}
              extra={
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 transition-colors">
                  <HugeiconsIcon icon={ArrowUpRight01Icon} size={14} />
                </span>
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

            {bn.length > 0 && (
              <div className="mt-3.5 space-y-1 border-t border-zinc-100 dark:border-zinc-800 pt-3 text-xs">
                {bn
                  .filter((n) => n.note_type === 'ongoing')
                  .slice(0, 3)
                  .map((n) => (
                    <div key={n.id} className="truncate text-emerald-700 dark:text-emerald-400">
                      ● {n.content}
                    </div>
                  ))}
                {bn
                  .filter((n) => n.note_type === 'planned')
                  .slice(0, 2)
                  .map((n) => (
                    <div key={n.id} className="truncate text-zinc-500 dark:text-zinc-400">
                      ○ Planlanan: {n.content}
                    </div>
                  ))}
              </div>
            )}
          </Widget>
        );
      })}
    </div>
  );
}
