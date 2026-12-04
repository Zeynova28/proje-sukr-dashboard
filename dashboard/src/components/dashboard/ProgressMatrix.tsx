import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Block, ProgressEntry, WorkItem } from '@/lib/supabase';

interface ProgressMatrixProps {
  blocks: Block[];
  selectedBlock: Block | undefined;
  blockId: string | null;
  blockProgress: number;
  blockItems: WorkItem[];
  entryIndex: Map<string, ProgressEntry>;
  onSelectBlock: (id: string) => void;
  onToggleCell: (entry: ProgressEntry | undefined, blockId: string, workItemId: string, floor: string) => void;
}

export function ProgressMatrix({
  blocks,
  selectedBlock,
  blockId,
  blockProgress,
  blockItems,
  entryIndex,
  onSelectBlock,
  onToggleCell,
}: ProgressMatrixProps) {
  if (!selectedBlock) {
    return (
      <Card className="p-8 text-center text-sm text-zinc-500">
        Görüntülenecek blok bulunamadı.
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/70 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium text-zinc-500">Blok:</span>
          <select
            value={blockId ?? ''}
            onChange={(e) => onSelectBlock(e.target.value)}
            className="h-8 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
          >
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <Badge variant="outline">%{(blockProgress * 100).toFixed(1)}</Badge>
        </div>
        <span className="text-xs text-zinc-500">Hücreye tıklayın: %0 → %50 → %100</span>
      </div>

      <div className="max-h-[65vh] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium uppercase text-zinc-500">
            <tr>
              <th className="sticky left-0 z-20 min-w-[230px] border-r border-zinc-200 bg-zinc-50 px-4 py-2.5">
                İmalat Kalemi
              </th>
              <th className="px-3 py-2.5 text-center">Ağırlık</th>
              {selectedBlock.floors.map((fl) => (
                <th key={fl} className="min-w-[92px] px-3 py-2.5 text-center">
                  {fl}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {blockItems.map((wi, i) => {
              const showCat = wi.category && wi.category !== blockItems[i - 1]?.category;
              const weight =
                entryIndex.get(`${selectedBlock.id}|${wi.id}|${selectedBlock.floors[0]}`)?.weight ?? wi.weight;

              return (
                <React.Fragment key={wi.id}>
                  {showCat && (
                    <tr className="bg-zinc-50/80">
                      <td
                        colSpan={selectedBlock.floors.length + 2}
                        className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-600"
                      >
                        {wi.category}
                      </td>
                    </tr>
                  )}
                  <tr className="hover:bg-zinc-50/60">
                    <td className="sticky left-0 border-r border-zinc-100 bg-white px-4 py-2 font-medium text-zinc-900">
                      {wi.name}
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-zinc-500">{Number(weight)}</td>
                    {selectedBlock.floors.map((fl) => {
                      const entry = entryIndex.get(`${selectedBlock.id}|${wi.id}|${fl}`);
                      const p = Math.round(Number(entry?.completion_rate ?? 0) * 100);
                      const cellCls =
                        p === 100
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : p > 0
                          ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                          : 'bg-zinc-50 text-zinc-400 border-zinc-200 hover:bg-zinc-100';

                      return (
                        <td key={fl} className="px-2 py-1.5 text-center">
                          <button
                            onClick={() => onToggleCell(entry, selectedBlock.id, wi.id, fl)}
                            className={`w-full rounded border py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer ${cellCls}`}
                          >
                            %{p}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
