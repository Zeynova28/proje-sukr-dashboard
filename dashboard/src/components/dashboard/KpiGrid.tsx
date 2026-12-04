'use client';

import { Building2, CheckCircle2, FileSpreadsheet, Layers } from 'lucide-react';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ProgressBar } from '@/components/ui/progress-bar';
import type { Contract } from '@/lib/supabase';

interface KpiGridProps {
  overall: number;
  blockCount: number;
  workItemCount: number;
  entryCount: number;
  contracts: Contract[];
}

export function KpiGrid({ overall, blockCount, workItemCount, entryCount, contracts }: KpiGridProps) {
  const completedContracts = contracts.filter((c) => c.status === 'completed').length;
  const remainingContracts = contracts.filter((c) => c.status === 'remaining').length;
  const overallPct = Number((overall * 100).toFixed(1));

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Widget index={0} label="Genel İlerleme" className="!p-3.5 sm:!p-4">
        <WidgetHeader
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          title="Genel İlerleme"
          subtitle="Ağırlıklı ortalama"
          tint="green"
          extra={
            <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              <AnimatedNumber
                value={overallPct}
                prefix="%"
                format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
              />
            </span>
          }
        />
        <ProgressBar value={overallPct} tone="green" delay={0.1} height="sm" className="mt-3" />
      </Widget>

      <Widget index={1} label="Blok ve Alanlar" className="!p-3.5 sm:!p-4">
        <WidgetHeader
          icon={<Building2 className="h-3.5 w-3.5" />}
          title="Blok / Alan"
          subtitle="Aktif şantiye bölümü"
          tint="blue"
          extra={
            <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              <AnimatedNumber value={blockCount} />
            </span>
          }
        />
      </Widget>

      <Widget index={2} label="İmalat Kalemi" className="!p-3.5 sm:!p-4">
        <WidgetHeader
          icon={<Layers className="h-3.5 w-3.5" />}
          title="İmalat Kalemi"
          subtitle={`${entryCount} ilerleme kaydı`}
          tint="amber"
          extra={
            <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              <AnimatedNumber value={workItemCount} />
            </span>
          }
        />
      </Widget>

      <Widget index={3} label="Sözleşmeler" className="!p-3.5 sm:!p-4">
        <WidgetHeader
          icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
          title="Sözleşmeler"
          subtitle={`${completedContracts} yapılan / ${remainingContracts} kalan`}
          tint="purple"
          extra={
            <span className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              <AnimatedNumber value={contracts.length} />
            </span>
          }
        />
      </Widget>
    </div>
  );
}
