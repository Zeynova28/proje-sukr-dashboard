'use client';

import { Building2 } from 'lucide-react';
import { Widget, WidgetHeader, type WidgetTint } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import type { Block, BlockNote } from '@/lib/supabase';

export interface BlockStat extends Block {
  progress: number;
  total: number;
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
        const tint: WidgetTint = b.progress >= 0.75 ? 'green' : b.progress >= 0.4 ? 'amber' : 'zinc';
        const barColor =
          b.progress >= 0.75 ? 'bg-emerald-600' : b.progress >= 0.4 ? 'bg-amber-500' : 'bg-zinc-900';
        const badgeVariant = b.progress >= 0.75 ? 'success' : b.progress >= 0.4 ? 'warning' : 'secondary';

        return (
          <Widget
            key={b.id}
            index={idx}
            pressable
            onPress={() => onSelectBlock(b.id)}
            label={b.name}
          >
            <WidgetHeader
              icon={<Building2 className="h-3.5 w-3.5" />}
              title={b.name}
              subtitle={`${b.floors.length} kat / bölüm`}
              tint={tint}
              extra={<Badge variant={badgeVariant}>%{(b.progress * 100).toFixed(1)}</Badge>}
            />

            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                style={{ width: `${b.progress * 100}%` }}
              />
            </div>

            {bn.length > 0 && (
              <div className="mt-3.5 space-y-1 border-t border-zinc-100 pt-3 text-xs">
                {bn
                  .filter((n) => n.note_type === 'ongoing')
                  .slice(0, 3)
                  .map((n) => (
                    <div key={n.id} className="truncate text-emerald-700">
                      ● {n.content}
                    </div>
                  ))}
                {bn
                  .filter((n) => n.note_type === 'planned')
                  .slice(0, 2)
                  .map((n) => (
                    <div key={n.id} className="truncate text-zinc-500">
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
