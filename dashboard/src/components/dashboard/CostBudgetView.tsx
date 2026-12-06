'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  AlertCircleIcon,
  Building01Icon,
  Cancel01Icon,
  CheckmarkBadge01Icon,
  File01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { supabase, type Block, type Contract, type Project } from '@/lib/supabase';

interface CostBudgetViewProps {
  project: Project | undefined;
  blocks: Block[];
  contracts: Contract[];
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 0,
  }).format(val);

export function CostBudgetView({ project, blocks, contracts }: CostBudgetViewProps) {
  const [approvedBudget, setApprovedBudget] = useState<number>(Number(project?.approved_budget ?? 0));
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  useEffect(() => {
    setApprovedBudget(Number(project?.approved_budget ?? 0));
  }, [project?.id, project?.approved_budget]);

  const {
    totalContractAmount,
    totalPaidAmount,
    totalRemainingAmount,
    pricedContractCount,
    completedCount,
    remainingCount,
  } = useMemo(() => {
    let sum = 0;
    let paidSum = 0;
    let priced = 0;
    let completed = 0;
    let remaining = 0;
    contracts.forEach((c) => {
      if (c.status === 'completed') completed += 1;
      else remaining += 1;
      const amt = Number(c.amount ?? 0);
      const paid = Number(c.paid_amount ?? 0);
      if (Number.isFinite(amt) && amt > 0) {
        sum += amt;
        priced += 1;
      }
      if (Number.isFinite(paid) && paid > 0) {
        paidSum += paid;
      }
    });
    return {
      totalContractAmount: sum,
      totalPaidAmount: paidSum,
      totalRemainingAmount: Math.max(0, sum - paidSum),
      pricedContractCount: priced,
      completedCount: completed,
      remainingCount: remaining,
    };
  }, [contracts]);

  const openBudgetModal = () => {
    if (!project) return;
    setBudgetInput(approvedBudget > 0 ? String(approvedBudget) : '');
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingBudget(true);
    try {
      const val = Number(budgetInput.replace(',', '.')) || 0;
      const { error } = await supabase
        .from('projects')
        .update({ approved_budget: val })
        .eq('id', project.id);
      if (!error) {
        setApprovedBudget(val);
        setBudgetModalOpen(false);
      }
    } finally {
      setSavingBudget(false);
    }
  };

  return (
    <>
      <div className="space-y-5">
        {/* Bilgi Notu */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <HugeiconsIcon
              icon={AlertCircleIcon}
              size={16}
              className="shrink-0 text-amber-600 dark:text-amber-400"
            />
            <span>
              <strong>Canlı Bütçe & Taahhüt Özeti:</strong> Onaylı bütçe kartına tıklayarak bütçe
              bedelini güncelleyebilirsiniz. Sözleşme, ödenen ve kalan bedeller canlı hesaplanır.
            </span>
          </div>
          <Link href="/sozlesmeler">
            <Button variant="outline" size="sm">
              Sözleşmelere Git
            </Button>
          </Link>
        </div>

        {/* KPI Kartları */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Widget
            index={0}
            pressable
            onPress={openBudgetModal}
            label="Güncel Onaylı Bütçe"
            className="!p-4"
          >
            <WidgetHeader
              icon={<HugeiconsIcon icon={Wallet01Icon} size={15} />}
              title="Güncel Onaylı Bütçe"
              subtitle="Düzenlemek için tıklayın"
              tint="blue"
              extra={<Badge variant={approvedBudget > 0 ? 'success' : 'secondary'}>{approvedBudget > 0 ? 'Tanımlı' : 'Gir'}</Badge>}
            />
            <div className="mt-3 text-2xl font-bold text-zinc-950 dark:text-zinc-50">
              {approvedBudget > 0 ? (
                <AnimatedNumber value={approvedBudget} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
              ) : (
                '—'
              )}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">Üzerine basarak bütçe bedelini girin</p>
          </Widget>

          <Widget index={1} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={File01Icon} size={15} />}
              title="Toplam Sözleşme Taahhüdü"
              subtitle={`${contracts.length} sözleşme (${pricedContractCount} bedelli)`}
              tint="purple"
              extra={<Badge variant="default">Canlı</Badge>}
            />
            <div className="mt-3 text-2xl font-bold text-zinc-950 dark:text-zinc-50">
              {pricedContractCount > 0 ? (
                <AnimatedNumber
                  value={totalContractAmount}
                  suffix=" ₺"
                  format={{ maximumFractionDigits: 0 }}
                />
              ) : (
                '—'
              )}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {completedCount} yapılan · {remainingCount} kalan sözleşme
            </p>
          </Widget>

          <Widget index={2} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={CheckmarkBadge01Icon} size={15} />}
              title="Ödenen Bedel"
              subtitle="Sözleşme ödemeleri toplamı"
              tint="green"
              extra={<Badge variant="success">Canlı</Badge>}
            />
            <div className="mt-3 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              <AnimatedNumber value={totalPaidAmount} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">Taşeronlara yapılan toplam ödeme</p>
          </Widget>

          <Widget index={3} className="!p-4">
            <WidgetHeader
              icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
              title="Kalan Bedel"
              subtitle={`${blocks.length} blok · ${project?.name ?? 'Proje'}`}
              tint="amber"
              extra={<Badge variant="warning">Kalan</Badge>}
            />
            <div className="mt-3 text-2xl font-bold text-amber-600 dark:text-amber-400">
              <AnimatedNumber
                value={totalRemainingAmount}
                suffix=" ₺"
                format={{ maximumFractionDigits: 0 }}
              />
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">Sözleşme bedeli − Ödenen bedel</p>
          </Widget>
        </div>

        {/* Mevcut Sözleşmelerden Taahhüt Dağılımı */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
            <span>Mevcut Taahhüt Kalemleri (Sözleşmeler)</span>
            <span className="text-[11px] text-zinc-500">Proje: {project?.name ?? 'Seçilmedi'}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Taşeron / Firma</th>
                  <th className="px-4 py-2.5">Kapsam</th>
                  <th className="px-4 py-2.5">Durum</th>
                  <th className="px-4 py-2.5 text-right">Sözleşme Bedeli</th>
                  <th className="px-4 py-2.5 text-right">Ödenen Bedel</th>
                  <th className="px-4 py-2.5 text-right">Kalan Bedel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {contracts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                      Bu projede henüz sözleşme kaydı bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  contracts.map((c) => {
                    const amt = Number(c.amount ?? 0);
                    const paid = Number(c.paid_amount ?? 0);
                    const rem = Math.max(0, amt - paid);
                    return (
                      <tr key={c.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                        <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                          {c.contractor_name}
                        </td>
                        <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{c.scope}</td>
                        <td className="px-4 py-2.5">
                          {c.status === 'completed' ? (
                            <Badge variant="success">Yapılan</Badge>
                          ) : (
                            <Badge variant="warning">Kalan</Badge>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {amt > 0 ? fmtCurrency(amt) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                          {paid > 0 ? fmtCurrency(paid) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                          {amt > 0 ? fmtCurrency(rem) : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Güncel Onaylı Bütçe Düzenleme Popup Modalı */}
      <AnimatePresence>
        {budgetModalOpen && (
          <motion.div
            key="budget-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !savingBudget && setBudgetModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="budget-modal-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Güncel Onaylı Bütçe
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{project?.name}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setBudgetModalOpen(false)}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </Button>
              </div>

              <form onSubmit={handleSaveBudget} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Onaylı Bütçe Bedeli (₺)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="Örn: 45000000"
                    className="h-10 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:bg-white dark:focus:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>
                <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingBudget}
                    onClick={() => setBudgetModalOpen(false)}
                  >
                    İptal
                  </Button>
                  <Button type="submit" variant="default" size="sm" disabled={savingBudget}>
                    {savingBudget ? 'Kaydediliyor...' : 'Kaydet'}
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
