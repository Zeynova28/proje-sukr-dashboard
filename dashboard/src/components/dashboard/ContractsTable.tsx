'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/modal';
import { CheckCircle2, ClipboardList, Clock, Phone, Trash2, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Contract } from '@/lib/supabase';

export interface ContractInput {
  contractor_name: string;
  scope: string;
  phone: string;
  amount: number | null;
  paid_amount: number | null;
  status: 'completed' | 'remaining';
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 2,
  }).format(val);

interface ContractsTableProps {
  contracts: Contract[];
  searchQuery?: string;
  addModalOpen?: boolean;
  onCloseAddModal?: () => void;
  onAddContract: (input: ContractInput) => Promise<void>;
  onUpdateContract: (id: string, input: ContractInput) => Promise<void>;
  onDeleteContract: (id: string) => Promise<void>;
}

export function ContractsTable({
  contracts,
  searchQuery = '',
  addModalOpen = false,
  onCloseAddModal,
  onAddContract,
  onUpdateContract,
  onDeleteContract,
}: ContractsTableProps) {
  const [filter, setFilter] = useState<'all' | 'completed' | 'remaining'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [saving, setSaving] = useState(false);

  const [contractorName, setContractorName] = useState('');
  const [scope, setScope] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [status, setStatus] = useState<'completed' | 'remaining'>('remaining');

  const openEdit = (c: Contract) => {
    setEditing(c);
    setContractorName(c.contractor_name === 'Belirlenmedi' ? '' : c.contractor_name);
    setScope(c.scope);
    setPhone(c.phone ?? '');
    setAmount(
      c.amount !== null && c.amount !== undefined && Number.isFinite(Number(c.amount))
        ? String(c.amount)
        : ''
    );
    setPaidAmount(
      c.paid_amount !== null && c.paid_amount !== undefined && Number.isFinite(Number(c.paid_amount))
        ? String(c.paid_amount)
        : ''
    );
    setStatus(c.status);
    setModalOpen(true);
  };

  useEffect(() => {
    if (!addModalOpen) return;
    const id = setTimeout(() => {
      setEditing(null);
      setContractorName('');
      setScope('');
      setPhone('');
      setAmount('');
      setPaidAmount('');
      setStatus('completed');
      setModalOpen(true);
      onCloseAddModal?.();
    }, 0);
    return () => clearTimeout(id);
  }, [addModalOpen, onCloseAddModal]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scope.trim()) return;
    setSaving(true);
    try {
      const normalized = amount.trim().replace(/\s+/g, '').replace(',', '.');
      const parsed = normalized === '' ? null : Number(normalized);
      const validAmount =
        parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;

      const normPaid = paidAmount.trim().replace(/\s+/g, '').replace(',', '.');
      const parsedPaid = normPaid === '' ? null : Number(normPaid);
      const validPaid =
        parsedPaid !== null && Number.isFinite(parsedPaid) && parsedPaid >= 0 ? parsedPaid : null;

      const payload: ContractInput = {
        contractor_name: contractorName.trim() || 'Belirlenmedi',
        scope: scope.trim(),
        phone: phone.trim(),
        amount: validAmount,
        paid_amount: validPaid,
        status,
      };
      if (editing) {
        await onUpdateContract(editing.id, payload);
      } else {
        await onAddContract(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!confirm(`"${editing.scope}" sözleşmesi silinsin mi?`)) return;
    setSaving(true);
    try {
      await onDeleteContract(editing.id);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = contracts.filter((c) => {
    if (filter !== 'all' && c.status !== filter) return false;
    if (!q) return true;
    return (
      c.contractor_name.toLowerCase().includes(q) ||
      c.scope.toLowerCase().includes(q) ||
      (c.phone ?? '').toLowerCase().includes(q)
    );
  });
  const completedCount = contracts.filter((c) => c.status === 'completed').length;
  const remainingCount = contracts.filter((c) => c.status === 'remaining').length;

  return (
    <>
      <Card className="overflow-hidden">
        {/* Üst Filtre Çubuğu */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tümü (${contracts.length})` },
                { id: 'completed', label: `Yapılan (${completedCount})` },
                { id: 'remaining', label: `Kalan (${remainingCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  filter === f.id
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="hidden text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline">
            Düzenlemek için durum butonuna tıklayın
          </span>
        </div>

        {/* Sözleşmeler Tablosu */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5">Taşeron</th>
                <th className="px-4 py-2.5">Sözleşme Kapsamı</th>
                <th className="px-4 py-2.5">İrtibat Numarası</th>
                <th className="px-4 py-2.5 text-right">Sözleşme Bedeli</th>
                <th className="px-4 py-2.5 text-right">Ödenen Bedel</th>
                <th className="px-4 py-2.5 text-right">Kalan Bedel</th>
                <th className="px-4 py-2.5 text-right sm:text-left">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-500 dark:text-zinc-400">
                    <ClipboardList className="mr-1.5 inline h-4 w-4 text-zinc-400" />
                    Kayıtlı sözleşme bulunmuyor.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                    <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                      {c.contractor_name}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{c.scope}</td>
                    <td className="px-4 py-2.5 font-mono text-zinc-600 dark:text-zinc-400">
                      {c.phone ? (
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex items-center gap-1 hover:text-zinc-950 dark:hover:text-zinc-100"
                        >
                          <Phone className="h-3 w-3 text-zinc-400" />
                          {c.phone}
                        </a>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-800 dark:text-zinc-200">
                      {c.amount !== null &&
                      c.amount !== undefined &&
                      Number.isFinite(Number(c.amount)) ? (
                        fmtCurrency(Number(c.amount))
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                      {c.paid_amount !== null &&
                      c.paid_amount !== undefined &&
                      Number.isFinite(Number(c.paid_amount)) &&
                      Number(c.paid_amount) > 0 ? (
                        fmtCurrency(Number(c.paid_amount))
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                      {c.amount !== null &&
                      c.amount !== undefined &&
                      Number.isFinite(Number(c.amount)) ? (
                        fmtCurrency(Math.max(0, Number(c.amount) - Number(c.paid_amount ?? 0)))
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right sm:text-left">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        title="Sözleşmeyi düzenle"
                        className="cursor-pointer transition-transform hover:scale-105 active:scale-95"
                      >
                        {c.status === 'completed' ? (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" /> Yapılan
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            <Clock className="h-3 w-3" /> Kalan
                          </Badge>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Düzenleme / Ekleme Modalı */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        disabled={saving}
        panelClassName="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
      >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {editing ? 'Sözleşmeyi Düzenle' : 'Yeni Sözleşme Ekle'}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Taşeron, kapsam, irtibat ve durum bilgilerini güncelleyin
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setModalOpen(false)}
                  aria-label="Kapat"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Taşeron / Firma Adı
                  </label>
                  <input
                    type="text"
                    value={contractorName}
                    onChange={(e) => setContractorName(e.target.value)}
                    placeholder="Örn: Yılmaz Yapı - Ahmet Bey"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Sözleşme Kapsamı *
                  </label>
                  <input
                    type="text"
                    required
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    placeholder="Örn: EVİYE / MUTFAK DOLAPLARI"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    İrtibat Numarası
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0532 000 00 00"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Sözleşme Bedeli (₺)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Örn: 1500000"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Ödenen Bedel (₺)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      placeholder="Örn: 500000"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-medium text-zinc-700 dark:text-zinc-300">
                    Durum
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatus('completed')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 font-medium transition-colors cursor-pointer ${
                        status === 'completed'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Yapılan
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus('remaining')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 font-medium transition-colors cursor-pointer ${
                        status === 'remaining'
                          ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Kalan
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                  {editing ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={saving}
                      onClick={handleDelete}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Sil
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => setModalOpen(false)}
                    >
                      İptal
                    </Button>
                    <Button type="submit" variant="default" size="sm" disabled={saving}>
                      {saving ? 'Kaydediliyor...' : 'Kaydet'}
                    </Button>
                  </div>
                </div>
              </form>
      </Modal>
    </>
  );
}
