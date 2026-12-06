'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SECTION_TABS, UNIT_OPTIONS } from '@/lib/workItemTemplates';
import type { Block, ProgressEntry, WorkItem, WorkSection } from '@/lib/supabase';

export interface NewWorkItemInput {
  name: string;
  unit: string;
  weight: number;
  category: string | null;
}

export interface UpdateWorkItemInput {
  name: string;
  unit: string | null;
  weight: number;
  category: string | null;
}

interface ProgressMatrixProps {
  blocks: Block[];
  selectedBlock: Block | undefined;
  blockId: string | null;
  blockProgress: number;
  sectionProgress: Record<WorkSection, number>;
  sectionCounts: Record<WorkSection, number>;
  activeSection: WorkSection;
  onSelectSection: (section: WorkSection) => void;
  sectionItems: WorkItem[];
  allWorkItems: WorkItem[];
  entryIndex: Map<string, ProgressEntry>;
  onSelectBlock: (id: string) => void;
  onToggleCell: (entry: ProgressEntry | undefined, blockId: string, workItemId: string, floor: string) => void;
  onAddWorkItem: (input: NewWorkItemInput) => Promise<boolean>;
  onUpdateWorkItem: (item: WorkItem, input: UpdateWorkItemInput) => Promise<boolean>;
  onDeleteWorkItem: (item: WorkItem) => Promise<boolean>;
  searchQuery?: string;
  addModalOpen?: boolean;
  onCloseAddModal?: () => void;
}

const pct = (v: number) => `%${(v * 100).toFixed(1)}`;
const fmtWeight = (w: number) =>
  `%${Number(w).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ProgressMatrix({
  blocks,
  selectedBlock,
  blockId,
  blockProgress,
  sectionProgress,
  sectionCounts,
  activeSection,
  onSelectSection,
  sectionItems,
  allWorkItems,
  entryIndex,
  onSelectBlock,
  onToggleCell,
  onAddWorkItem,
  onUpdateWorkItem,
  onDeleteWorkItem,
  searchQuery = '',
  addModalOpen = false,
  onCloseAddModal,
}: ProgressMatrixProps) {
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('m²');
  const [newItemWeight, setNewItemWeight] = useState('1.00');
  const [newItemCategory, setNewItemCategory] = useState('');
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editCustomCategoryMode, setEditCustomCategoryMode] = useState(false);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>([
      'MİMARİ İŞLER',
      'KABA İNŞAAT İŞLERİ',
      'MEKANİK TESİSAT İŞLERİ',
      'ELEKTRİK TESİSATI İŞLERİ',
      'ÇEVRE DUVAR İŞLERİ',
    ]);
    allWorkItems.forEach((w) => {
      if (w.category?.trim()) set.add(w.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr-TR'));
  }, [allWorkItems]);

  const editingItem = useMemo(
    () => allWorkItems.find((w) => w.id === editingItemId) ?? null,
    [allWorkItems, editingItemId]
  );

  const visibleSectionItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sectionItems;
    return sectionItems.filter(
      (wi) =>
        wi.name.toLowerCase().includes(q) ||
        (wi.code ?? '').toLowerCase().includes(q) ||
        (wi.category ?? '').toLowerCase().includes(q)
    );
  }, [sectionItems, searchQuery]);

  const sectionWeightSum = useMemo(
    () =>
      visibleSectionItems.reduce((sum, wi) => {
        const w =
          selectedBlock && selectedBlock.floors.length
            ? entryIndex.get(`${selectedBlock.id}|${wi.id}|${selectedBlock.floors[0]}`)?.weight ?? wi.weight
            : wi.weight;
        return sum + Number(w);
      }, 0),
    [visibleSectionItems, selectedBlock, entryIndex]
  );

  // Hafriyat ve Tekil İşler için tek kolon (Tamamlanma) göstereceğiz
  const displayFloors = activeSection === 'hafriyat' 
    ? ['TAMAMLANMA'] 
    : selectedBlock?.floors || [];

  const startEdit = (wi: WorkItem) => {
    setEditingItemId(wi.id);
    setEditName(wi.name);
    setEditUnit(wi.unit ?? '');
    setEditWeight(String(wi.weight));
    setEditCategory(wi.category ?? '');
    setEditCustomCategoryMode(false);
  };

  const handleAddSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!newItemName.trim()) return;
    const parsedWeight = Number(newItemWeight.replace(',', '.'));
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) return;

    setSavingItem(true);
    const ok = await onAddWorkItem({
      name: newItemName.trim(),
      unit: newItemUnit.trim() || 'Adet',
      weight: parsedWeight,
      category: newItemCategory.trim() || null,
    });
    setSavingItem(false);
    if (ok) {
      setNewItemName('');
      setNewItemCategory('');
      setCustomCategoryMode(false);
      setNewItemWeight('1.00');
      onCloseAddModal?.();
    }
  };

  const handleSaveEdit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editingItem || !editName.trim()) return;
    const parsedWeight = Number(editWeight.replace(',', '.'));
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) return;

    setSavingItem(true);
    const ok = await onUpdateWorkItem(editingItem, {
      name: editName.trim(),
      unit: editUnit.trim() || null,
      weight: parsedWeight,
      category: editCategory.trim() || null,
    });
    setSavingItem(false);
    if (ok) setEditingItemId(null);
  };

  const handleDelete = async () => {
    if (!editingItem) return;
    setSavingItem(true);
    const ok = await onDeleteWorkItem(editingItem);
    setSavingItem(false);
    if (ok) setEditingItemId(null);
  };

  return (
    <>
      <Card className="overflow-hidden">
        {/* Blok Seçimi */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Blok Seçimi:</span>
            <select
              value={blockId ?? ''}
              onChange={(e) => onSelectBlock(e.target.value)}
              className="h-8 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
            >
              {blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <Badge variant="outline">Genel: {pct(blockProgress)}</Badge>
          </div>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">Yapılan işleri kutucuk ile işaretleyin</span>
        </div>

        {/* 5 Kısım (Bölüm) Seçici */}
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
          {SECTION_TABS.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => {
                  onSelectSection(sec.id);
                  setEditingItemId(null);
                }}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                }`}
              >
                <span>{sec.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] ${
                    isActive
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {sectionCounts[sec.id]}
                </span>
                <span className={isActive ? 'text-emerald-300 dark:text-emerald-700' : 'text-emerald-700 dark:text-emerald-400'}>
                  {pct(sectionProgress[sec.id])}
                </span>
              </button>
            );
          })}
        </div>

        {/* Matris Tablosu */}
        <div className="max-h-[62vh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[11px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
              <tr>
                <th className="w-12 px-3 py-2.5 text-center">Sıra</th>
                <th className="sticky left-0 z-20 min-w-[240px] border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-4 py-2.5">
                  İmalat Kalemi
                </th>
                <th className="min-w-[88px] px-3 py-2.5 text-center">Pursantaj</th>
                {displayFloors.map((fl) => (
                  <th key={fl} className="min-w-[90px] px-3 py-2.5 text-center">
                    {fl}
                  </th>
                ))}
                <th className="min-w-[82px] px-3 py-2.5 text-center">İlerleme</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {visibleSectionItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={displayFloors.length + 4}
                    className="px-4 py-8 text-center text-zinc-400"
                  >
                    Bu bölümde eşleşen imalat kalemi yok.
                  </td>
                </tr>
              ) : (
                visibleSectionItems.map((wi, i) => {
                  const showCat = wi.category && wi.category !== visibleSectionItems[i - 1]?.category;
                  const weight = Number(
                    (selectedBlock?.floors?.length
                      ? entryIndex.get(`${selectedBlock.id}|${wi.id}|${selectedBlock.floors[0]}`)?.weight
                      : undefined) ?? wi.weight
                  );
                  const floorAvg = displayFloors.length && selectedBlock
                    ? displayFloors.reduce(
                        (sum, fl) => {
                          // Hafriyat için her zaman ilk katı kullan
                          const actualFloor = activeSection === 'hafriyat' ? selectedBlock.floors[0] || 'TÜM KATLAR' : fl;
                          return sum + Number(entryIndex.get(`${selectedBlock.id}|${wi.id}|${actualFloor}`)?.completion_rate ?? 0);
                        },
                        0
                      ) / displayFloors.length
                    : 0;
                  const isEditing = editingItemId === wi.id;

                  return (
                    <React.Fragment key={wi.id}>
                      {showCat && (
                        <tr className="bg-zinc-50/80 dark:bg-zinc-800/50">
                          <td
                            colSpan={displayFloors.length + 4}
                            className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400"
                          >
                            {wi.category}
                          </td>
                        </tr>
                      )}
                      <tr className={`hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 ${isEditing ? 'bg-amber-50/60 dark:bg-amber-950/30' : ''}`}>
                        <td className="px-3 py-2 text-center font-mono text-zinc-400">{i + 1}</td>
                        <td className="sticky left-0 border-r border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2 font-medium text-zinc-900 dark:text-zinc-100">
                          <button
                            type="button"
                            onClick={() => startEdit(wi)}
                            title="Düzenlemek için tıklayın"
                            className="text-left hover:text-amber-600 dark:hover:text-amber-400 hover:underline underline-offset-2 cursor-pointer transition-colors"
                          >
                            {wi.name}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-zinc-700 dark:text-zinc-300">{fmtWeight(weight)}</td>
                        {displayFloors.map((fl) => {
                          // Hafriyat için her zaman ilk katı kullan
                          const actualFloor = activeSection === 'hafriyat' && selectedBlock ? selectedBlock.floors[0] || 'TÜM KATLAR' : fl;
                          const entry = selectedBlock ? entryIndex.get(`${selectedBlock.id}|${wi.id}|${actualFloor}`) : undefined;
                          const isDone = Number(entry?.completion_rate ?? 0) >= 1;

                          return (
                            <td key={fl} className="px-2 py-1.5 text-center">
                              <label className="inline-flex items-center justify-center p-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={isDone}
                                  onChange={() => {
                                    // Hafriyat için tüm katları aynı anda güncelle
                                    if (activeSection === 'hafriyat' && selectedBlock) {
                                      // Tüm katlar için aynı entry'yi güncelle
                                      const actualFloor = selectedBlock.floors[0] || 'TÜM KATLAR';
                                      onToggleCell(entry, selectedBlock.id, wi.id, actualFloor);
                                    } else if (selectedBlock) {
                                      onToggleCell(entry, selectedBlock.id, wi.id, fl);
                                    }
                                  }}
                                  aria-label={`${wi.name} - ${fl}`}
                                  className="h-4 w-4 rounded border-zinc-300 accent-emerald-600 cursor-pointer"
                                />
                              </label>
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-center font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                          {pct(floorAvg)}
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
            {visibleSectionItems.length > 0 && (
              <tfoot className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 font-semibold text-zinc-800 dark:text-zinc-200">
                <tr>
                  <td className="px-3 py-2.5 text-center">—</td>
                  <td className="sticky left-0 bg-zinc-50 dark:bg-zinc-900 px-4 py-2.5">
                    TOPLAM ({visibleSectionItems.length} kalem)
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono">{fmtWeight(sectionWeightSum)}</td>
                  <td
                    colSpan={displayFloors.length}
                    className="px-3 py-2.5 text-right font-semibold uppercase text-zinc-600 dark:text-zinc-300"
                  >
                    {selectedBlock ? `${selectedBlock.name} - ` : ''}{' '}
                    {(SECTION_TABS.find((s) => s.id === activeSection)?.label ?? '').toLocaleUpperCase('tr-TR')}{' '}
                    İLERLEMESİ:
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-emerald-700 dark:text-emerald-400">
                    {pct(sectionProgress[activeSection])}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {/* Yeni İmalat Kalemi Ekleme Popup Modalı */}
      <AnimatePresence>
        {addModalOpen && (
          <motion.div
            key="add-workitem-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !savingItem && onCloseAddModal?.()}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="add-workitem-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Yeni İmalat Kalemi Ekle
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Bölüm: {SECTION_TABS.find((s) => s.id === activeSection)?.label}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onCloseAddModal?.()}
                  aria-label="Kapat"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleAddSubmit} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    İmalat Kalemi Adı *
                  </label>
                  <input
                    type="text"
                    required
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="Örn: Asma tavan imalatı"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Birim
                    </label>
                    <input
                      type="text"
                      list="unit-options"
                      value={newItemUnit}
                      onChange={(e) => setNewItemUnit(e.target.value)}
                      placeholder="m²"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Pursantaj (%)
                    </label>
                    <input
                      type="text"
                      required
                      value={newItemWeight}
                      onChange={(e) => setNewItemWeight(e.target.value)}
                      placeholder="1.50"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Alt Grup (opsiyonel)
                  </label>
                  {customCategoryMode ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newItemCategory}
                        onChange={(e) => setNewItemCategory(e.target.value)}
                        placeholder="Yeni alt grup..."
                        className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCustomCategoryMode(false);
                          setNewItemCategory('');
                        }}
                        title="Listeye dön"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <select
                      value={newItemCategory}
                      onChange={(e) => {
                        if (e.target.value === '__NEW__') {
                          setCustomCategoryMode(true);
                          setNewItemCategory('');
                        } else {
                          setNewItemCategory(e.target.value);
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    >
                      <option value="">Alt Grup Yok</option>
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      <option value="__NEW__">+ Yeni Alt Grup Yaz...</option>
                    </select>
                  )}
                </div>

                <datalist id="unit-options">
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>

                <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingItem}
                    onClick={() => onCloseAddModal?.()}
                  >
                    İptal
                  </Button>
                  <Button type="submit" disabled={savingItem} size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    {savingItem ? 'Ekleniyor...' : 'İmalat Kalemi Ekle'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ortada Açılan Animasyonlu Düzenleme Popup Modalı */}
      <AnimatePresence>
        {editingItem && (
          <motion.div
            key="workitem-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setEditingItemId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="workitem-modal-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    İmalat Kalemi Düzenle
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {SECTION_TABS.find((s) => s.id === (editingItem.section ?? 'ince'))?.label}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditingItemId(null)}
                  title="Kapat"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    İş Kalemi Adı
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    placeholder="İş kalemi adı"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Birim
                    </label>
                    <input
                      type="text"
                      list="unit-options"
                      value={editUnit}
                      onChange={(e) => setEditUnit(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                      placeholder="m²"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Pursantaj (%)
                    </label>
                    <input
                      type="text"
                      required
                      value={editWeight}
                      onChange={(e) => setEditWeight(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                      placeholder="0.50"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Alt Grup (opsiyonel)
                  </label>
                  {editCustomCategoryMode ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="Yeni alt grup adı..."
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditCustomCategoryMode(false);
                          setEditCategory(editingItem.category ?? '');
                        }}
                        title="Listeye dön"
                        className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <select
                      value={editCategory}
                      onChange={(e) => {
                        if (e.target.value === '__NEW__') {
                          setEditCustomCategoryMode(true);
                          setEditCategory('');
                        } else {
                          setEditCategory(e.target.value);
                        }
                      }}
                      className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    >
                      <option value="">Alt Grup Yok</option>
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      <option value="__NEW__">+ Yeni Alt Grup Yaz...</option>
                    </select>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleDelete}
                    disabled={savingItem}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Sil
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingItemId(null)}
                    >
                      İptal
                    </Button>
                    <Button type="submit" size="sm" disabled={savingItem}>
                      <Check className="h-3.5 w-3.5" /> Kaydet
                    </Button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
