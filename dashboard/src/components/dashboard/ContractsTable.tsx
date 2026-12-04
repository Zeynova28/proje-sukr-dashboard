import { CheckCircle2, ClipboardList, Clock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Contract } from '@/lib/supabase';

export function ContractsTable({ contracts }: { contracts: Contract[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-2.5">Firma / Taşeron</th>
              <th className="px-4 py-2.5">Sözleşme Kapsamı</th>
              <th className="px-4 py-2.5">Durum</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-xs">
            {contracts.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-zinc-500">
                  <ClipboardList className="mr-1.5 inline h-4 w-4 text-zinc-400" />
                  Kayıtlı sözleşme bulunmuyor.
                </td>
              </tr>
            ) : (
              contracts.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50/60">
                  <td className="px-4 py-2.5 font-medium text-zinc-900">{c.contractor_name}</td>
                  <td className="px-4 py-2.5 text-zinc-600">{c.scope}</td>
                  <td className="px-4 py-2.5">
                    {c.status === 'completed' ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" /> Yapılan
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <Clock className="h-3 w-3" /> Kalan
                      </Badge>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
