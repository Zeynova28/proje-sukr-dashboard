'use client';

import { Building2, CheckCircle2, FileSpreadsheet, Layers } from 'lucide-react';
import { Widget, WidgetHeader } from '@/components/ui/widget';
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

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <Widget index={0} label="Genel İlerleme">
        <WidgetHeader
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          title="Genel İlerleme"
          subtitle="Ağırlıklı ortalama"
          tint="green"
        />
        <div className="mt-4 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
          %{(overall * 100).toFixed(1)}
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${Math.min(100, overall * 100)}%` }}
          />
        </div>
      </Widget>

      <Widget index={1} label="Blok ve Alanlar">
        <WidgetHeader
          icon={<Building2 className="h-3.5 w-3.5" />}
          title="Blok / Alan"
          subtitle="Aktif takip edilen"
          tint="blue"
        />
        <div className="mt-4 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
          {blockCount}
        </div>
        <p className="mt-2 text-[11px] text-zinc-500">Şantiye bölümü</p>
      </Widget>

      <Widget index={2} label="İmalat Kalemi">
        <WidgetHeader
          icon={<Layers className="h-3.5 w-3.5" />}
          title="İmalat Kalemi"
          subtitle="Standart kalemler"
          tint="amber"
        />
        <div className="mt-4 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
          {workItemCount}
        </div>
        <p className="mt-2 text-[11px] text-zinc-500">{entryCount} ilerleme kaydı</p>
      </Widget>

      <Widget index={3} label="Sözleşmeler">
        <WidgetHeader
          icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
          title="Sözleşmeler"
          subtitle="Taşeron takibi"
          tint="purple"
        />
        <div className="mt-4 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
          {contracts.length}
        </div>
        <p className="mt-2 text-[11px] text-zinc-500">
          {completedContracts} yapılan / {remainingContracts} kalan
        </p>
      </Widget>
    </div>
  );
}
