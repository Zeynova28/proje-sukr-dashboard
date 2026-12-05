'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  AlertCircleIcon,
  Building01Icon,
  CheckmarkBadge01Icon,
  File01Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import type { Block, Contract, Project } from '@/lib/supabase';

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
  const { totalContractAmount, pricedContractCount, completedCount, remainingCount } = useMemo(() => {
    let sum = 0;
    let priced = 0;
    let completed = 0;
    let remaining = 0;
    contracts.forEach((c) => {
      if (c.status === 'completed') completed += 1;
      else remaining += 1;
      const amt = Number(c.amount);
      if (c.amount !== null && c.amount !== undefined && Number.isFinite(amt) && amt > 0) {
        sum += amt;
        priced += 1;
      }
    });
    return {
      totalContractAmount: sum,
      pricedContractCount: priced,
      completedCount: completed,
      remainingCount: remaining,
    };
  }, [contracts]);

  return (
    <div className="space-y-5">
      {/* Bilgi Notu */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
        <div className="flex items-center gap-2.5">
          <HugeiconsIcon icon={AlertCircleIcon} size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong>Maliyet & Bütçe altyapısı hazırlanıyor:</strong> Bütçe sürümleri, hakediş, fatura ve ödeme tabloları
            Faz 1–4 veritabanı migration onayıyla aktif olacaktır. Aşağıdaki taahhüt özeti mevcut{' '}
            <strong>Sözleşmeler</strong> verilerinizden canlı hesaplanmaktadır.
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
        <Widget index={0} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Wallet01Icon} size={15} />}
            title="Güncel Onaylı Bütçe"
            subtitle="Faz 1 ile tanımlanacak"
            tint="blue"
            extra={<Badge variant="secondary">Bekliyor</Badge>}
          />
          <div className="mt-3 text-2xl font-bold text-zinc-400 dark:text-zinc-600">—</div>
          <p className="mt-1 text-[11px] text-zinc-500">Sürümlü bütçe tablosu henüz kurulmadı</p>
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
              <AnimatedNumber value={totalContractAmount} suffix=" ₺" format={{ maximumFractionDigits: 0 }} />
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
            title="Gerçekleşen Maliyet (AC)"
            subtitle="Onaylı maliyet defteri"
            tint="green"
            extra={<Badge variant="secondary">Faz 3</Badge>}
          />
          <div className="mt-3 text-2xl font-bold text-zinc-400 dark:text-zinc-600">—</div>
          <p className="mt-1 text-[11px] text-zinc-500">Hakediş/fatura eşleştirmesi sonrası aktif olur</p>
        </Widget>

        <Widget index={3} className="!p-4">
          <WidgetHeader
            icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
            title="Açık Borç / Ödenen"
            subtitle={`${blocks.length} blok · ${project?.name ?? 'Proje'}`}
            tint="amber"
            extra={<Badge variant="secondary">Faz 4</Badge>}
          />
          <div className="mt-3 text-2xl font-bold text-zinc-400 dark:text-zinc-600">—</div>
          <p className="mt-1 text-[11px] text-zinc-500">Ödemeler maliyetten ayrı borç mahsubuyla izlenir</p>
        </Widget>
      </div>

      {/* Mevcut Sözleşmelerden Taahhüt Dağılımı */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs font-medium">
          <span>Mevcut Taahhüt Kalemleri (Sözleşmeler)</span>
          <span className="text-[11px] text-zinc-500">
            Proje: {project?.name ?? 'Seçilmedi'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-2.5">Taşeron / Firma</th>
                <th className="px-4 py-2.5">Kapsam</th>
                <th className="px-4 py-2.5">Durum</th>
                <th className="px-4 py-2.5 text-right">Sözleşme Bedeli</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {contracts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                    Bu projede henüz sözleşme kaydı bulunmuyor.
                  </td>
                </tr>
              ) : (
                contracts.map((c) => (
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
                      {c.amount !== null && c.amount !== undefined && Number.isFinite(Number(c.amount))
                        ? fmtCurrency(Number(c.amount))
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
