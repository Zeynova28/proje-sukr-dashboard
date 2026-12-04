import { CalendarDays } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { WeeklySnapshot } from '@/lib/supabase';
import type { BlockStat } from './BlockOverview';

interface WeeklyComparisonProps {
  blockStats: BlockStat[];
  snapshots: WeeklySnapshot[];
}

export function WeeklyComparison({ blockStats, snapshots }: WeeklyComparisonProps) {
  const pct = (v: number) => `%${(v * 100).toFixed(1)}`;
  const last = [...snapshots].sort((a, c) => a.snapshot_date.localeCompare(c.snapshot_date)).at(-1);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium text-zinc-700 dark:text-zinc-300">
        <CalendarDays className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
        Haftalık İlerleme Karşılaştırması
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 text-left">Blok / Alan</th>
              {snapshots.map((s) => (
                <th key={s.id} className="px-4 py-2.5 text-right">
                  {new Date(s.snapshot_date).toLocaleDateString('tr-TR')}
                </th>
              ))}
              <th className="px-4 py-2.5 text-right">Güncel</th>
              <th className="px-4 py-2.5 text-right">Fark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
            {blockStats.map((b) => {
              const prev = last?.block_breakdown[b.name];
              const diff = prev !== undefined ? b.progress - prev : null;
              return (
                <tr key={b.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                  <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">{b.name}</td>
                  {snapshots.map((s) => (
                    <td key={s.id} className="px-4 py-2.5 text-right font-mono text-zinc-500 dark:text-zinc-400">
                      {s.block_breakdown[b.name] !== undefined ? pct(s.block_breakdown[b.name]) : '—'}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-100">{pct(b.progress)}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-medium ${
                      diff === null ? 'text-zinc-300 dark:text-zinc-700' : diff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {diff === null ? '—' : `${diff >= 0 ? '+' : ''}${(diff * 100).toFixed(1)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {snapshots.length === 0 && (
        <p className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">Bu projede haftalık karşılaştırma kaydı yok.</p>
      )}
    </Card>
  );
}
