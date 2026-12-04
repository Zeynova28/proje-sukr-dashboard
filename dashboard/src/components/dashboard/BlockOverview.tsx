import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
      <Card>
        <CardContent className="py-12 text-center text-sm text-zinc-500">
          Henüz blok verisi yok. Sağ üstten <strong>Yeni Proje</strong> oluşturabilirsiniz.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {blockStats.map((b) => {
        const bn = notes.filter((n) => n.block_id === b.id);
        const barColor =
          b.progress >= 0.75 ? 'bg-emerald-600' : b.progress >= 0.4 ? 'bg-amber-500' : 'bg-zinc-900';
        const badgeVariant = b.progress >= 0.75 ? 'success' : b.progress >= 0.4 ? 'warning' : 'secondary';

        return (
          <Card
            key={b.id}
            onClick={() => onSelectBlock(b.id)}
            className="cursor-pointer transition-colors hover:border-zinc-400"
          >
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>{b.name}</CardTitle>
                <Badge variant={badgeVariant}>%{(b.progress * 100).toFixed(1)}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                <div className={`h-full transition-all ${barColor}`} style={{ width: `${b.progress * 100}%` }} />
              </div>
              <p className="text-xs text-zinc-500">{b.floors.length} kat / bölüm</p>

              {bn.length > 0 && (
                <div className="space-y-1 border-t border-zinc-100 pt-3 text-xs">
                  {bn
                    .filter((n) => n.note_type === 'ongoing')
                    .slice(0, 3)
                    .map((n) => (
                      <div key={n.id} className="text-emerald-700">
                        ● {n.content}
                      </div>
                    ))}
                  {bn
                    .filter((n) => n.note_type === 'planned')
                    .slice(0, 2)
                    .map((n) => (
                      <div key={n.id} className="text-zinc-500">
                        ○ Planlanan: {n.content}
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
