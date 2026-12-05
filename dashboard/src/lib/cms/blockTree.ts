import type { LandingBlockSection } from './pageEditorTypes';

export type BlockInsertTarget = {
  /** null = kök tuval */
  parentId: string | null;
  index: number;
};

export function findBlockInTree(
  blocks: LandingBlockSection[],
  blockId: string,
  parentId: string | null = null
): { block: LandingBlockSection; parentId: string | null; index: number } | null {
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.id === blockId) {
      return { block, parentId, index };
    }
    if (block.blockType === 'container' && block.content.children?.length) {
      const nested = findBlockInTree(block.content.children, blockId, block.id);
      if (nested) return nested;
    }
  }
  return null;
}

export function findBlockById(
  blocks: LandingBlockSection[],
  blockId: string | null | undefined
): LandingBlockSection | null {
  if (!blockId) return null;
  return findBlockInTree(blocks, blockId)?.block ?? null;
}

export function insertBlockAt(
  blocks: LandingBlockSection[],
  block: LandingBlockSection,
  target: BlockInsertTarget | null
): LandingBlockSection[] {
  if (!target) {
    return [...blocks, block];
  }

  if (target.parentId === null) {
    const next = [...blocks];
    const index = Math.min(Math.max(0, target.index), next.length);
    next.splice(index, 0, block);
    return next;
  }

  return blocks.map((entry) => {
    if (entry.blockType === 'container' && entry.id === target.parentId) {
      const children = [...(entry.content.children || [])];
      const index = Math.min(Math.max(0, target.index), children.length);
      children.splice(index, 0, block);
      return { ...entry, content: { ...entry.content, children } };
    }
    if (entry.blockType === 'container' && entry.content.children?.length) {
      return {
        ...entry,
        content: {
          ...entry.content,
          children: insertBlockAt(entry.content.children, block, target),
        },
      };
    }
    return entry;
  });
}

export function deleteBlockFromTree(
  blocks: LandingBlockSection[],
  blockId: string
): LandingBlockSection[] {
  return blocks
    .filter((block) => block.id !== blockId)
    .map((block) => {
      if (block.blockType === 'container' && block.content.children?.length) {
        return {
          ...block,
          content: {
            ...block.content,
            children: deleteBlockFromTree(block.content.children, blockId),
          },
        };
      }
      return block;
    });
}

export function updateBlockInTree(
  blocks: LandingBlockSection[],
  blockId: string,
  updates: Partial<LandingBlockSection>
): LandingBlockSection[] {
  return blocks.map((block) => {
    if (block.id === blockId) {
      return {
        ...block,
        ...updates,
        content: updates.content ? { ...block.content, ...updates.content } : block.content,
      };
    }
    if (block.blockType === 'container' && block.content.children?.length) {
      return {
        ...block,
        content: {
          ...block.content,
          children: updateBlockInTree(block.content.children, blockId, updates),
        },
      };
    }
    return block;
  });
}

export function moveBlockInTree(
  blocks: LandingBlockSection[],
  blockId: string,
  direction: 'up' | 'down'
): LandingBlockSection[] {
  const found = findBlockInTree(blocks, blockId);
  if (!found) return blocks;

  const newIndex = direction === 'up' ? found.index - 1 : found.index + 1;

  if (found.parentId === null) {
    if (newIndex < 0 || newIndex >= blocks.length) return blocks;
    const next = [...blocks];
    const [item] = next.splice(found.index, 1);
    next.splice(newIndex, 0, item);
    return next;
  }

  return blocks.map((block) => {
    if (block.blockType === 'container' && block.id === found.parentId) {
      const children = [...(block.content.children || [])];
      if (newIndex < 0 || newIndex >= children.length) return block;
      const [item] = children.splice(found.index, 1);
      children.splice(newIndex, 0, item);
      return { ...block, content: { ...block.content, children } };
    }
    if (block.blockType === 'container' && block.content.children?.length) {
      return {
        ...block,
        content: {
          ...block.content,
          children: moveBlockInTree(block.content.children, blockId, direction),
        },
      };
    }
    return block;
  });
}

export function duplicateBlockInTree(
  blocks: LandingBlockSection[],
  blockId: string,
  duplicateFn: (block: LandingBlockSection) => LandingBlockSection
): { blocks: LandingBlockSection[]; newBlockId: string } {
  const found = findBlockInTree(blocks, blockId);
  if (!found) return { blocks, newBlockId: blockId };
  const copy = duplicateFn(found.block);
  return {
    blocks: insertBlockAt(blocks, copy, {
      parentId: found.parentId,
      index: found.index + 1,
    }),
    newBlockId: copy.id,
  };
}

export function describeInsertTarget(
  blocks: LandingBlockSection[],
  target: BlockInsertTarget | null
): string {
  if (!target) return 'Sayfa sonuna eklenecek';
  if (target.parentId === null) {
    return `Ana sayfa · ${target.index + 1}. sıra`;
  }
  const parent = findBlockById(blocks, target.parentId);
  return `${parent?.name || 'Konteynır'} · ${target.index + 1}. sıra`;
}
