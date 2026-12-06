'use client';

import {
  AlignLeft,
  BarChart3,
  Box,
  Building2,
  Columns,
  CreditCard,
  FileText,
  Grid3X3,
  HelpCircle,
  Image as ImageIcon,
  Layout,
  Megaphone,
  Minus,
  Play,
  Quote,
  ShieldCheck,
  Type,
} from 'lucide-react';
import { BLOCK_CATEGORIES, LANDING_BLOCK_CATALOG } from '@/lib/cms/blockCatalog';
import { describeInsertTarget, type BlockInsertTarget } from '@/lib/cms/blockTree';
import type { LandingBlockSection, LandingBlockType } from '@/lib/cms/pageEditorTypes';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Layout,
  Image: ImageIcon,
  FileText,
  ShieldCheck,
  Columns,
  Grid3X3,
  Type,
  Megaphone,
  Box,
  Minus,
  AlignLeft,
  BarChart3,
  HelpCircle,
  Building2,
  Quote,
  CreditCard,
  Play,
};

interface BlockLibraryProps {
  blocks: LandingBlockSection[];
  insertTarget: BlockInsertTarget | null;
  onClearInsertTarget: () => void;
  onAddBlock: (type: LandingBlockType) => void;
}

export function BlockLibrary({
  blocks,
  insertTarget,
  onClearInsertTarget,
  onAddBlock,
}: BlockLibraryProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {insertTarget && (
        <div className="mx-2 mt-2 shrink-0 rounded-lg border border-blue-500/40 bg-blue-500/5 p-2">
          <p className="mb-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
            Ekleme konumu seçildi
          </p>
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            {describeInsertTarget(blocks, insertTarget)}
          </p>
          <button
            type="button"
            className="mt-1 text-[10px] text-zinc-500 underline hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            onClick={onClearInsertTarget}
          >
            Temizle (sona ekle)
          </button>
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto p-2">
        {BLOCK_CATEGORIES.map((category) => {
          const items = LANDING_BLOCK_CATALOG.filter((b) => b.category === category.id);
          if (items.length === 0) return null;
          return (
            <div key={category.id}>
              <p className="mb-1 px-1 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                {category.label}
              </p>
              <div className="space-y-1">
                {items.map((block) => {
                  const Icon = ICON_MAP[block.icon] || Layout;
                  return (
                    <button
                      key={block.type}
                      type="button"
                      onClick={() => onAddBlock(block.type)}
                      className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 text-left transition-colors hover:border-blue-500/50 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 cursor-pointer"
                    >
                      <div className="shrink-0 rounded-md bg-blue-600/10 p-1 text-blue-600 dark:text-blue-400">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <span className="flex-1 truncate text-[11px] font-medium">{block.name}</span>
                      {block.type === 'container' && (
                        <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 text-[8px] font-semibold text-zinc-500">
                          Layout
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
