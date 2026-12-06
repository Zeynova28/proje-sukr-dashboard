'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, Building01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { supabase, type Warehouse, type WarehouseType } from '@/lib/supabase';
import { MaterialsShell } from '@/components/materials/MaterialsShell';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const TYPE_LABELS: Record<WarehouseType, string> = {
  ana: 'Ana Depo',
  saha: 'Saha Deposu',
  blok: 'Blok Deposu',
  karantina: 'Karantina',
  iade: 'İade Deposu',
};

export default function WarehousesPage() {
  return (
    <MaterialsShell
      title="Depo Listesi"
      breadcrumbs={[{ label: 'Malzeme & Stok', href: '/materials/overview' }, { label: 'Depolar' }]}
    >
      {({ projectId }) => <WarehousesContent projectId={projectId} />}
    </MaterialsShell>
  );
}

function WarehousesContent({ projectId }: { projectId: string | null }) {
  const router = useRouter();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [wType, setWType] = useState<WarehouseType>('ana');
  const [manager, setManager] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async (pid: string) => {
    const { data } = await supabase
      .from('warehouses')
      .select('*')
      .eq('project_id', pid)
      .order('created_at', { ascending: false });
    setWarehouses((data ?? []) as Warehouse[]);
  };

  useEffect(() => {
    if (projectId) load(projectId);
  }, [projectId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await supabase.from('warehouses').insert({
        project_id: projectId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        warehouse_type: wType,
        manager_name: manager.trim() || null,
      });
      setCode('');
      setName('');
      setManager('');
      setModalOpen(false);
      await load(projectId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Widget index={0} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
              title="Aktif Depo"
              subtitle="Proje depoları"
              tint="blue"
              extra={
                <span className="text-xl font-bold">
                  <AnimatedNumber value={warehouses.filter((w) => w.is_active).length} />
                </span>
              }
            />
          </Widget>
          <Widget index={1} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
              title="Ana / Saha Depo"
              subtitle="Fiziksel alanlar"
              tint="green"
              extra={
                <span className="text-xl font-bold">
                  <AnimatedNumber
                    value={warehouses.filter((w) => w.warehouse_type === 'ana' || w.warehouse_type === 'saha').length}
                  />
                </span>
              }
            />
          </Widget>
          <Widget index={2} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
              title="Karantina / İade"
              subtitle="Özel alanlar"
              tint="amber"
              extra={
                <span className="text-xl font-bold">
                  <AnimatedNumber
                    value={warehouses.filter((w) => w.warehouse_type === 'karantina' || w.warehouse_type === 'iade').length}
                  />
                </span>
              }
            />
          </Widget>
        </div>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
            <span>Depolar ({warehouses.length})</span>
            <Button variant="default" size="sm" onClick={() => setModalOpen(true)}>
              <HugeiconsIcon icon={Add01Icon} size={14} /> Yeni Depo
            </Button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Kod</th>
                <th className="px-4 py-2.5">Depo Adı</th>
                <th className="px-4 py-2.5">Tür</th>
                <th className="px-4 py-2.5">Sorumlu</th>
                <th className="px-4 py-2.5">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {warehouses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                    Henüz depo tanımlanmadı. <strong>+ Yeni Depo</strong> ile ekleyebilirsiniz.
                  </td>
                </tr>
              ) : (
                warehouses.map((w) => (
                  <tr
                    key={w.id}
                    onClick={() => router.push(`/warehouses/${w.id}`)}
                    className="cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-2.5 font-mono text-zinc-500">{w.code}</td>
                    <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                      {w.name}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{TYPE_LABELS[w.warehouse_type]}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                      {w.manager_name || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={w.is_active ? 'success' : 'secondary'}>
                        {w.is_active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      </div>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !saving && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <h3 className="text-sm font-semibold">Yeni Depo Tanımla</h3>
                <Button variant="ghost" size="icon" onClick={() => setModalOpen(false)}>
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </Button>
              </div>
              <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-medium">Depo Kodu *</label>
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="DEP-01"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block font-medium">Depo Adı *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Merkez Şantiye Deposu"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium">Depo Türü</label>
                    <select
                      value={wType}
                      onChange={(e) => setWType(e.target.value as WarehouseType)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="ana">Ana Depo</option>
                      <option value="saha">Saha Deposu</option>
                      <option value="blok">Blok Deposu</option>
                      <option value="karantina">Karantina</option>
                      <option value="iade">İade Deposu</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Depo Sorumlusu</label>
                    <input
                      type="text"
                      value={manager}
                      onChange={(e) => setManager(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                  <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                    İptal
                  </Button>
                  <Button type="submit" variant="default" size="sm" disabled={saving}>
                    {saving ? 'Kaydediliyor...' : 'Kaydet'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
