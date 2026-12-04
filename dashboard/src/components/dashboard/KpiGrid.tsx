import { Building2, CheckCircle2, FileSpreadsheet, Layers } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500">Genel İlerleme</CardTitle>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold tracking-tight text-zinc-950">
            %{(overall * 100).toFixed(1)}
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full bg-zinc-900 transition-all"
              style={{ width: `${Math.min(100, overall * 100)}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500">Blok / Alan</CardTitle>
          <Building2 className="h-4 w-4 text-zinc-400" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold tracking-tight text-zinc-950">{blockCount}</div>
          <p className="mt-1 text-xs text-zinc-500">Aktif takip edilen alan</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500">İmalat Kalemi</CardTitle>
          <Layers className="h-4 w-4 text-zinc-400" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold tracking-tight text-zinc-950">{workItemCount}</div>
          <p className="mt-1 text-xs text-zinc-500">{entryCount} ilerleme kaydı</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500">Sözleşmeler</CardTitle>
          <FileSpreadsheet className="h-4 w-4 text-zinc-400" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-semibold tracking-tight text-zinc-950">{contracts.length}</div>
          <p className="mt-1 text-xs text-zinc-500">
            {completedContracts} yapılan / {remainingContracts} kalan
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
