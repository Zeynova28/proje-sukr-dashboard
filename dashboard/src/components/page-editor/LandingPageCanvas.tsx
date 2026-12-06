'use client';

import { Fragment } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Copy,
  Layout,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getBlockDefinition } from '@/lib/cms/blockCatalog';
import type { BlockInsertTarget } from '@/lib/cms/blockTree';
import type { LandingBlockSection } from '@/lib/cms/pageEditorTypes';
import { LandingBlockRenderer } from './LandingBlockRenderer';

interface LandingPageCanvasProps {
  blocks: LandingBlockSection[];
  selectedBlockId: string | null;
  insertTarget: BlockInsertTarget | null;
  onSelectBlock: (id: string | null) => void;
  onSetInsertTarget: (target: BlockInsertTarget | null) => void;
  onDeleteBlock: (id: string) => void;
  onDuplicateBlock: (id: string) => void;
  onMoveBlock: (id: string, direction: 'up' | 'down') => void;
  onApplyTemplate?: () => void;
  isPreviewMode?: boolean;
}

export function LandingPageCanvas({
  blocks,
  selectedBlockId,
  insertTarget,
  onSelectBlock,
  onSetInsertTarget,
  onDeleteBlock,
  onDuplicateBlock,
  onMoveBlock,
  onApplyTemplate,
  isPreviewMode = false,
}: LandingPageCanvasProps) {
  if (isPreviewMode) {
    return (
      <div className="min-h-full bg-[#fafafa] dark:bg-zinc-950 py-8">
        {blocks.map((block) => (
          <LandingBlockRenderer key={block.id} block={block} />
        ))}
      </div>
    );
  }

  if (blocks.length === 0) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
        <Layout className="mb-3 h-10 w-10 text-zinc-300 dark:text-zinc-700" />
        <p className="text-sm font-semibold">Bu sayfa henüz boş</p>
        <p className="mt-1 max-w-md text-xs text-zinc-500">
          Sol panelden blok ekleyebilir veya hazır kurumsal şablonu yükleyerek Elementor tarzı
          düzenlemeye hemen başlayabilirsiniz.
        </p>
        {onApplyTemplate && (
          <Button size="sm" className="mt-5" onClick={onApplyTemplate}>
            <Sparkles className="h-3.5 w-3.5" />
            Kurumsal Şablon Yükle
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className="min-h-full bg-zinc-50/70 dark:bg-zinc-950/60 p-3"
      onClick={() => {
        onSelectBlock(null);
        onSetInsertTarget(null);
      }}
    >
      <div className="mx-auto max-w-4xl">
        <BlockEditorList
          blocks={blocks}
          parentId={null}
          selectedBlockId={selectedBlockId}
          insertTarget={insertTarget}
          onSelectBlock={onSelectBlock}
          onSetInsertTarget={onSetInsertTarget}
          onDeleteBlock={onDeleteBlock}
          onDuplicateBlock={onDuplicateBlock}
          onMoveBlock={onMoveBlock}
        />

        {onApplyTemplate && (
          <div className="flex justify-center pt-4">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={(e) => {
                e.stopPropagation();
                onApplyTemplate();
              }}
            >
              <Sparkles className="h-3 w-3" />
              Kurumsal şablonu yeniden yükle
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

interface BlockEditorListProps {
  blocks: LandingBlockSection[];
  parentId: string | null;
  selectedBlockId: string | null;
  insertTarget: BlockInsertTarget | null;
  onSelectBlock: (id: string | null) => void;
  onSetInsertTarget: (target: BlockInsertTarget | null) => void;
  onDeleteBlock: (id: string) => void;
  onDuplicateBlock: (id: string) => void;
  onMoveBlock: (id: string, direction: 'up' | 'down') => void;
  nested?: boolean;
}

function BlockEditorList({
  blocks,
  parentId,
  selectedBlockId,
  insertTarget,
  onSelectBlock,
  onSetInsertTarget,
  onDeleteBlock,
  onDuplicateBlock,
  onMoveBlock,
  nested = false,
}: BlockEditorListProps) {
  return (
    <div
      className={`space-y-1 ${
        nested ? 'ml-1 border-l-2 border-dashed border-blue-500/25 pl-3' : ''
      }`}
    >
      <BlockInsertZone
        target={{ parentId, index: 0 }}
        insertTarget={insertTarget}
        onSetInsertTarget={onSetInsertTarget}
        label={nested ? 'Konteynır başına ekle' : 'Sayfa başına ekle'}
      />
      {blocks.map((block, index) => (
        <Fragment key={block.id}>
          <BlockEditorItem
            block={block}
            index={index}
            total={blocks.length}
            selectedBlockId={selectedBlockId}
            insertTarget={insertTarget}
            onSelectBlock={onSelectBlock}
            onSetInsertTarget={onSetInsertTarget}
            onDeleteBlock={onDeleteBlock}
            onDuplicateBlock={onDuplicateBlock}
            onMoveBlock={onMoveBlock}
          />
          <BlockInsertZone
            target={{ parentId, index: index + 1 }}
            insertTarget={insertTarget}
            onSetInsertTarget={onSetInsertTarget}
            label={nested ? 'Alta ekle' : 'Blok sonrasına ekle'}
          />
        </Fragment>
      ))}
    </div>
  );
}

function BlockInsertZone({
  target,
  insertTarget,
  onSetInsertTarget,
  label,
}: {
  target: BlockInsertTarget;
  insertTarget: BlockInsertTarget | null;
  onSetInsertTarget: (target: BlockInsertTarget | null) => void;
  label: string;
}) {
  const isActive =
    insertTarget?.parentId === target.parentId && insertTarget?.index === target.index;

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onSetInsertTarget(isActive ? null : target);
      }}
      className={`w-full rounded-md border-2 border-dashed px-2 text-[10px] transition-all cursor-pointer ${
        isActive
          ? 'border-blue-500 bg-blue-500/10 py-1.5 font-semibold text-blue-600 dark:text-blue-400'
          : 'border-transparent py-0.5 text-transparent hover:border-blue-400/40 hover:py-1 hover:text-zinc-500'
      }`}
    >
      <Plus className="mr-1 inline h-2.5 w-2.5" />
      {isActive ? 'Sol panelden blok seçin' : label}
    </button>
  );
}

function BlockEditorItem({
  block,
  index,
  total,
  selectedBlockId,
  insertTarget,
  onSelectBlock,
  onSetInsertTarget,
  onDeleteBlock,
  onDuplicateBlock,
  onMoveBlock,
}: {
  block: LandingBlockSection;
  index: number;
  total: number;
  selectedBlockId: string | null;
  insertTarget: BlockInsertTarget | null;
  onSelectBlock: (id: string | null) => void;
  onSetInsertTarget: (target: BlockInsertTarget | null) => void;
  onDeleteBlock: (id: string) => void;
  onDuplicateBlock: (id: string) => void;
  onMoveBlock: (id: string, direction: 'up' | 'down') => void;
}) {
  const def = getBlockDefinition(block.blockType);
  const isSelected = selectedBlockId === block.id;
  const isContainer = block.blockType === 'container';

  return (
    <div
      className={`group relative rounded-xl border-2 transition-all ${
        isContainer ? 'bg-blue-500/[0.02]' : ''
      } ${
        isSelected
          ? 'border-blue-600 shadow-sm'
          : 'border-transparent hover:border-zinc-300 dark:hover:border-zinc-700'
      }`}
      onClick={(event) => {
        event.stopPropagation();
        onSelectBlock(block.id);
        onSetInsertTarget(null);
      }}
    >
      <div
        className={`absolute -top-3 left-2.5 z-20 flex items-center gap-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-1.5 py-0.5 shadow-sm transition-opacity ${
          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        {isContainer && <Box className="h-3 w-3 text-blue-600" />}
        <Badge variant="secondary" className="mr-0.5 !px-1.5 !py-0 !text-[9px]">
          {block.name || def?.name}
        </Badge>
        <button
          type="button"
          disabled={index === 0}
          className="rounded p-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onMoveBlock(block.id, 'up');
          }}
        >
          <ChevronUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={index === total - 1}
          className="rounded p-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onMoveBlock(block.id, 'down');
          }}
        >
          <ChevronDown className="h-3 w-3" />
        </button>
        <button
          type="button"
          className="rounded p-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onDuplicateBlock(block.id);
          }}
        >
          <Copy className="h-3 w-3" />
        </button>
        <button
          type="button"
          className="rounded p-0.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteBlock(block.id);
          }}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>

      {isContainer ? (
        <div className="overflow-hidden rounded-xl p-4">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <Box className="h-3.5 w-3.5" />
            Konteynır · {(block.content.children || []).length} blok
          </div>
          {(block.content.children || []).length === 0 ? (
            <div
              className="rounded-lg border-2 border-dashed border-blue-400/30 py-8 text-center text-xs text-zinc-500 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSetInsertTarget({ parentId: block.id, index: 0 });
              }}
            >
              <Plus className="mx-auto mb-1.5 h-4 w-4 opacity-60" />
              Konteynır boş — tıklayın ve sol panelden blok ekleyin
            </div>
          ) : (
            <BlockEditorList
              blocks={block.content.children || []}
              parentId={block.id}
              selectedBlockId={selectedBlockId}
              insertTarget={insertTarget}
              onSelectBlock={onSelectBlock}
              onSetInsertTarget={onSetInsertTarget}
              onDeleteBlock={onDeleteBlock}
              onDuplicateBlock={onDuplicateBlock}
              onMoveBlock={onMoveBlock}
              nested
            />
          )}
        </div>
      ) : (
        <div className="pointer-events-none overflow-hidden rounded-xl bg-white dark:bg-zinc-950 py-3">
          <LandingBlockRenderer block={block} isEditing />
        </div>
      )}
    </div>
  );
}
