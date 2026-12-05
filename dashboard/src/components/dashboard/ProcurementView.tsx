'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import * as XLSX from 'xlsx';
import {
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Eye,
  FileSpreadsheet,
  Hourglass,
  Plus,
  RotateCcw,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimatedNumber } from '@/components/ui/animated-number';
import type { Block, Project } from '@/lib/supabase';

export type ProcurementStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'ordered'
  | 'delivered'
  | 'returned';

export interface ProcurementItemLine {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface PurchaseRequest {
  id: string;
  requestNo: string;
  title: string;
  requester: string;
  urgent: boolean;
  costCenter: string;
  status: ProcurementStatus;
  items: ProcurementItemLine[];
  notes: string;
  createdAt: string;
}

const STATUS_META: Record<
  ProcurementStatus,
  { label: string; badgeVariant: 'secondary' | 'warning' | 'success' | 'default' | 'outline'; step: number }
> = {
  draft: { label: 'Taslak', badgeVariant: 'secondary', step: 1 },
  pending: { label: 'Onay Bekliyor', badgeVariant: 'warning', step: 2 },
  approved: { label: 'Onaylı — Sipariş Bekliyor', badgeVariant: 'success', step: 2 },
  ordered: { label: 'Tamamı Siparişte', badgeVariant: 'default', step: 3 },
  delivered: { label: 'Teslim Edildi', badgeVariant: 'success', step: 5 },
  returned: { label: 'İade Edildi', badgeVariant: 'outline', step: 1 },
};

const TABS: { id: 'all' | ProcurementStatus; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'pending', label: 'Onay Bekliyor' },
  { id: 'approved', label: 'Onaylandı' },
  { id: 'ordered', label: 'Siparişte' },
  { id: 'returned', label: 'İade Edildi' },
  { id: 'draft', label: 'Taslak' },
];

const STEPS = [
  { step: 1, label: 'Talep Oluşturuldu' },
  { step: 2, label: 'Onay Süreci' },
  { step: 3, label: 'Sipariş' },
  { step: 4, label: 'Teslimat' },
  { step: 5, label: 'Tamamlandı' },
];

const PROCUREMENT_UNITS = ['Adet', 'm³', 'm²', 'mtül', 'metre', 'ton', 'kg', 'Takım', 'Götürü'];

const fmtTRY = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

function calcRequestTotal(req: PurchaseRequest): number {
  return req.items.reduce((s, it) => {
    const q = Number(it.quantity);
    const p = Number(it.unitPrice);
    if (!Number.isFinite(q) || !Number.isFinite(p)) return s;
    return s + q * p;
  }, 0);
}

export function ProcurementView({
  project,
  blocks,
  searchQuery = '',
  addModalOpen = false,
  onCloseAddModal,
}: {
  project: Project | undefined;
  blocks: Block[];
  searchQuery?: string;
  addModalOpen?: boolean;
  onCloseAddModal?: () => void;
}) {
  const storageKey = project
    ? `proje_sukr_procurement_${project.id}`
    : 'proje_sukr_procurement_default';

  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | ProcurementStatus>('all');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const d = sp.get('durum');
    if (d && ['all', 'draft', 'pending', 'approved', 'ordered', 'rejected'].includes(d)) {
      const id = setTimeout(() => setActiveTab(d as 'all' | ProcurementStatus), 0);
      return () => clearTimeout(id);
    }
  }, []);

  const selectProcurementTab = (next: 'all' | ProcurementStatus) => {
    setActiveTab(next);
    const url = new URL(window.location.href);
    if (next === 'all') url.searchParams.delete('durum');
    else url.searchParams.set('durum', next);
    window.history.replaceState({}, '', url.pathname + url.search);
  };
  const [costCenterFilter, setCostCenterFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PurchaseRequest | null>(null);

  // Modal Form State
  const [title, setTitle] = useState('');
  const [requester, setRequester] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [costCenter, setCostCenter] = useState('Proje Geneli');
  const [status, setStatus] = useState<ProcurementStatus>('pending');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<ProcurementItemLine[]>([]);

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        const parsed = raw ? (JSON.parse(raw) as PurchaseRequest[]) : [];
        setRequests(parsed);
        setSelectedId(parsed[0]?.id ?? null);
      } catch {
        setRequests([]);
        setSelectedId(null);
      }
    }, 0);
    return () => clearTimeout(id);
  }, [storageKey]);

  const persist = (next: PurchaseRequest[]) => {
    setRequests(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore quota
    }
  };

  const costCenterOptions = useMemo(() => {
    const base = new Set<string>(['Proje Geneli', 'Kaba İnşaat', 'İnce İnşaat', 'Mekanik', 'Elektrik']);
    blocks.forEach((b) => base.add(b.name));
    requests.forEach((r) => {
      if (r.costCenter) base.add(r.costCenter);
    });
    return Array.from(base);
  }, [blocks, requests]);

  const counts = useMemo(() => {
    const c: Record<'all' | ProcurementStatus, number> = {
      all: requests.length,
      draft: 0,
      pending: 0,
      approved: 0,
      ordered: 0,
      delivered: 0,
      returned: 0,
    };
    requests.forEach((r) => {
      c[r.status] = (c[r.status] ?? 0) + 1;
    });
    return c;
  }, [requests]);

  const totalEstimatedAll = useMemo(
    () => requests.reduce((s, r) => s + calcRequestTotal(r), 0),
    [requests]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (activeTab !== 'all' && r.status !== activeTab) return false;
      if (costCenterFilter !== 'all' && r.costCenter !== costCenterFilter) return false;
      if (!q) return true;
      return (
        r.requestNo.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.requester.toLowerCase().includes(q) ||
        r.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });
  }, [requests, activeTab, costCenterFilter, searchQuery]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, r) => s + calcRequestTotal(r), 0),
    [filtered]
  );

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedId) ?? filtered[0] ?? null,
    [requests, selectedId, filtered]
  );

  useEffect(() => {
    if (!addModalOpen) return;
    const id = setTimeout(() => {
      setEditing(null);
      setTitle('');
      setRequester('');
      setUrgent(false);
      setCostCenter(costCenterOptions[0] ?? 'Proje Geneli');
      setStatus('pending');
      setNotes('');
      setItems([{ id: crypto.randomUUID(), name: '', quantity: 1, unit: 'Adet', unitPrice: 0 }]);
      setModalOpen(true);
      onCloseAddModal?.();
    }, 0);
    return () => clearTimeout(id);
  }, [addModalOpen, costCenterOptions, onCloseAddModal]);

  const openEdit = (r: PurchaseRequest) => {
    setEditing(r);
    setTitle(r.title);
    setRequester(r.requester);
    setUrgent(r.urgent);
    setCostCenter(r.costCenter);
    setStatus(r.status);
    setNotes(r.notes);
    setItems(r.items.length ? r.items.map((x) => ({ ...x })) : []);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cleanItems = items.filter((it) => it.name.trim());
    if (editing) {
      const next = requests.map((r) =>
        r.id === editing.id
          ? {
              ...r,
              title: title.trim(),
              requester: requester.trim() || 'Şantiye',
              urgent,
              costCenter,
              status,
              notes: notes.trim(),
              items: cleanItems,
            }
          : r
      );
      persist(next);
      setSelectedId(editing.id);
    } else {
      const nextNo = `PR-${String(requests.length + 1).padStart(3, '0')}`;
      const newReq: PurchaseRequest = {
        id: crypto.randomUUID(),
        requestNo: nextNo,
        title: title.trim(),
        requester: requester.trim() || 'Şantiye',
        urgent,
        costCenter,
        status,
        notes: notes.trim(),
        items: cleanItems,
        createdAt: new Date().toISOString(),
      };
      const next = [newReq, ...requests];
      persist(next);
      setSelectedId(newReq.id);
    }
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    if (!confirm('Bu satın alma talebi silinsin mi?')) return;
    const next = requests.filter((r) => r.id !== id);
    persist(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  };

  const exportExcel = () => {
    const rows = filtered.map((r) => ({
      'Talep No': r.requestNo,
      Başlık: r.title,
      'Talep Eden': r.requester,
      Acil: r.urgent ? 'Evet' : 'Hayır',
      'Kalem Sayısı': r.items.length,
      'Maliyet Merkezi': r.costCenter,
      'Tahmini Tutar (TRY)': calcRequestTotal(r),
      Durum: STATUS_META[r.status].label,
      Tarih: new Date(r.createdAt).toLocaleDateString('tr-TR'),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Satın Alma Talepleri');
    XLSX.writeFile(wb, `satin-alma-talepleri-${project?.name ?? 'proje'}.xlsx`);
  };

  const activeStep = selectedRequest ? STATUS_META[selectedRequest.status].step : 0;

  return (
    <div className="space-y-4">
      {/* 5 KPI Özet Kartı */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
            <ClipboardList className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Tüm Talepler</div>
            <div className="text-lg font-bold">
              <AnimatedNumber value={counts.all} />
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
            <Hourglass className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Onay Bekleyen</div>
            <div className="text-lg font-bold">
              <AnimatedNumber value={counts.pending} />
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Onaylanan</div>
            <div className="text-lg font-bold">
              <AnimatedNumber value={counts.approved} />
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
            <Truck className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Siparişte / Tedarikte</div>
            <div className="text-lg font-bold">
              <AnimatedNumber value={counts.ordered} />
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
            <Coins className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Tahmini Toplam</div>
            <div className="truncate text-base font-bold">{fmtTRY(totalEstimatedAll)}</div>
          </div>
        </Card>
      </div>

      {/* Durum Sekmeleri, Arama ve Tablo */}
      <Card className="overflow-hidden">
        {/* Sekmeler + Arama, Maliyet Merkezi, Excel İndir ve Yeni Talep */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {TABS.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectProcurementTab(t.id)}
                  className={`flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {counts[t.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={costCenterFilter}
              onChange={(e) => setCostCenterFilter(e.target.value)}
              className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs"
            >
              <option value="all">Maliyet Merkezi (Tümü)</option>
              {costCenterOptions.map((cc) => (
                <option key={cc} value={cc}>
                  {cc}
                </option>
              ))}
            </select>

            <Button variant="outline" size="sm" onClick={exportExcel} disabled={filtered.length === 0}>
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Excel İndir
            </Button>
          </div>
        </div>

        {/* Talepler Tablosu */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Talep No</th>
                <th className="px-4 py-2.5">Başlık</th>
                <th className="px-4 py-2.5 text-center">Kalem</th>
                <th className="px-4 py-2.5">Maliyet Merkezi</th>
                <th className="px-4 py-2.5 text-right">Tahmini Tutar</th>
                <th className="px-4 py-2.5">Durum</th>
                <th className="px-4 py-2.5 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-500">
                    Henüz satın alma talebi bulunmuyor. Sağ üstteki <strong>Yeni Talep</strong> butonuyla oluşturabilirsiniz.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const isSelected = selectedRequest?.id === r.id;
                  const meta = STATUS_META[r.status];
                  const reqTotal = calcRequestTotal(r);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/25'
                          : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {r.requestNo}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
                          <span>{r.title}</span>
                          {r.urgent && (
                            <Badge variant="outline" className="border-rose-600 bg-rose-600 text-white">
                              Acil
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500">{r.requester}</div>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
                          <Box className="h-3.5 w-3.5 text-zinc-400" />
                          {r.items.length}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{r.costCenter}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        {fmtTRY(reqTotal)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(r)} title="Görüntüle / Düzenle">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDelete(r.id)} title="Sil">
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filtered.length > 0 && (
              <tfoot className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 text-xs font-semibold">
                <tr>
                  <td colSpan={4} className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                    Toplam: {filtered.length} kayıt
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-950 dark:text-zinc-50">
                    Toplam Tutar: {fmtTRY(filteredTotal)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {/* Alt Özet: Satın Alma Süreci + Seçili Talep Özeti */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <Clock className="h-4 w-4 text-blue-600" />
            Satın Alma Süreci
          </div>
          <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1">
            {STEPS.map((st, idx) => {
              const done = activeStep > st.step;
              const current = activeStep === st.step;
              return (
                <div key={st.step} className="flex flex-1 items-center">
                  <div className="flex flex-col items-center gap-1.5 text-center min-w-[70px]">
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                        done
                          ? 'bg-emerald-600 text-white'
                          : current
                          ? 'bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-950'
                          : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : st.step}
                    </div>
                    <span
                      className={`text-[10px] leading-tight ${
                        current ? 'font-semibold text-blue-600 dark:text-blue-400' : 'text-zinc-500'
                      }`}
                    >
                      {st.label}
                    </span>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <div
                      className={`mx-1 h-0.5 flex-1 ${
                        done ? 'bg-emerald-500' : 'bg-zinc-200 dark:bg-zinc-800'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Seçili Talep Özeti {selectedRequest ? `— ${selectedRequest.requestNo}` : ''}
            </span>
            {selectedRequest && (
              <Button variant="outline" size="sm" onClick={() => openEdit(selectedRequest)}>
                Detayı Gör
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          {selectedRequest ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[11px] text-zinc-500">Başlık</div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                  {selectedRequest.title}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500">Tahmini Tutar</div>
                <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {fmtTRY(calcRequestTotal(selectedRequest))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500">Maliyet Merkezi</div>
                <div className="text-zinc-700 dark:text-zinc-300">{selectedRequest.costCenter}</div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-500">Durum</div>
                <Badge variant={STATUS_META[selectedRequest.status].badgeVariant}>
                  {STATUS_META[selectedRequest.status].label}
                </Badge>
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">Özetini görmek için tablodan bir talep seçin.</p>
          )}
        </Card>
      </div>

      {/* Yeni Talep / Düzenleme Modalı */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            key="pr-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-[2px]"
          >
            <motion.div
              key="pr-modal-panel"
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold">
                    {editing ? `Talebi Düzenle (${editing.requestNo})` : 'Yeni Satın Alma Talebi'}
                  </h3>
                  <p className="text-[11px] text-zinc-500">{project?.name ?? 'Proje'}</p>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setModalOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleSave} className="flex-1 space-y-3.5 overflow-y-auto p-5 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium">Talep Başlığı *</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Örn: Hazır beton C30 sevkiyatı"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Talep Eden</label>
                    <input
                      type="text"
                      value={requester}
                      onChange={(e) => setRequester(e.target.value)}
                      placeholder="Örn: Şantiye Şefi"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-medium">Maliyet Merkezi</label>
                    <select
                      value={costCenter}
                      onChange={(e) => setCostCenter(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    >
                      {costCenterOptions.map((cc) => (
                        <option key={cc} value={cc}>
                          {cc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Durum</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ProcurementStatus)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    >
                      <option value="draft">Taslak</option>
                      <option value="pending">Onay Bekliyor</option>
                      <option value="approved">Onaylı — Sipariş Bekliyor</option>
                      <option value="ordered">Tamamı Siparişte</option>
                      <option value="delivered">Teslim Edildi</option>
                      <option value="returned">İade Edildi</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-rose-600 dark:text-rose-400">
                      <input
                        type="checkbox"
                        checked={urgent}
                        onChange={(e) => setUrgent(e.target.checked)}
                        className="h-4 w-4 rounded accent-rose-600"
                      />
                      Acil Talep
                    </label>
                  </div>
                </div>

                {/* Kalemler */}
                <div className="space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Talep Kalemleri ({items.length})</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setItems((prev) => [
                          ...prev,
                          { id: crypto.randomUUID(), name: '', quantity: 1, unit: 'Adet', unitPrice: 0 },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Kalem Ekle
                    </Button>
                  </div>
                  <div className="grid grid-cols-12 gap-2 text-[10px] font-medium uppercase text-zinc-500">
                    <span className="col-span-5">Malzeme / İmalat Adı</span>
                    <span className="col-span-2">Miktar</span>
                    <span className="col-span-2">Birim</span>
                    <span className="col-span-2">Birim Fiyat (₺)</span>
                    <span className="col-span-1" />
                  </div>
                  {items.map((it) => (
                    <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={it.name}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x))
                          )
                        }
                        placeholder="Malzeme / İmalat adı"
                        className="col-span-5 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === it.id ? { ...x, quantity: Number(e.target.value) } : x
                            )
                          )
                        }
                        placeholder="Miktar"
                        className="col-span-2 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2"
                      />
                      <select
                        value={it.unit}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) => (x.id === it.id ? { ...x, unit: e.target.value } : x))
                          )
                        }
                        className="col-span-2 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2"
                      >
                        {PROCUREMENT_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.unitPrice || ''}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === it.id ? { ...x, unitPrice: Number(e.target.value) || 0 } : x
                            )
                          )
                        }
                        placeholder="0,00 ₺"
                        title="Birim Fiyat (₺)"
                        className="col-span-2 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="col-span-1"
                        onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block font-medium">Notlar / Açıklama</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Teslimat adresi, teknik şartname vb."
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2.5"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                  <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                    İptal
                  </Button>
                  <Button type="submit" size="sm" className="bg-blue-600 text-white hover:bg-blue-700">
                    Kaydet
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
