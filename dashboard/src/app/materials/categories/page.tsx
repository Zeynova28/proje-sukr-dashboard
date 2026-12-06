'use client';

import { useEffect, useState } from 'react';
import { supabase, type MaterialCategory } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon } from '@hugeicons/core-free-icons';

export default function MaterialCategoriesPage() {
  return (
    <MaterialsShell
      title="Malzeme Kategorileri"
      breadcrumbs={[
        { label: 'Malzeme & Stok', href: '/materials/overview' },
        { label: 'Kategoriler' },
      ]}
    >
      {({ projectId }) => <CategoriesContent projectId={projectId} />}
    </MaterialsShell>
  );
}

function CategoriesContent({ projectId }: { projectId: string | null }) {
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from('material_categories')
      .select('*')
      .order('sort_order', { ascending: true });
    setCategories((data ?? []) as MaterialCategory[]);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await supabase.from('material_categories').insert({
        project_id: projectId,
        parent_id: parentId || null,
        code: code.trim().toUpperCase(),
        name: name.trim(),
      });
      setCode('');
      setName('');
      setParentId('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: MaterialCategory) => {
    await supabase.from('material_categories').update({ is_active: !c.is_active }).eq('id', c.id);
    await load();
  };

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3 text-xs">
          <div className="w-32">
            <label className="mb-1 block font-medium">Kod *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="KAT-01"
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block font-medium">Kategori Adı *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Kaba Yapı Malzemeleri"
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
            />
          </div>
          <div className="w-48">
            <label className="mb-1 block font-medium">Üst Kategori</label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
            >
              <option value="">Ana Kategori</option>
              {categories
                .filter((c) => !c.parent_id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <Button type="submit" variant="default" size="sm" disabled={saving} className="h-9">
            <HugeiconsIcon icon={Add01Icon} size={14} /> Kategori Ekle
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-2.5">Kod</th>
              <th className="px-4 py-2.5">Kategori Adı</th>
              <th className="px-4 py-2.5">Üst Kategori</th>
              <th className="px-4 py-2.5">Durum</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {categories.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                  Henüz kategori yok. Yukarıdan ekleyebilirsiniz.
                </td>
              </tr>
            ) : (
              categories.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                  <td className="px-4 py-2.5 font-mono text-zinc-500">{c.code}</td>
                  <td className="px-4 py-2.5 font-medium">{c.name}</td>
                  <td className="px-4 py-2.5 text-zinc-500">
                    {c.parent_id ? catMap.get(c.parent_id) ?? '—' : 'Ana Kategori'}
                  </td>
                  <td className="px-4 py-2.5">
                    <button onClick={() => toggleActive(c)} className="cursor-pointer">
                      <Badge variant={c.is_active ? 'success' : 'secondary'}>
                        {c.is_active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
