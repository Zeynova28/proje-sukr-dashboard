'use client';

import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  CheckmarkBadge01Icon,
  Delete01Icon,
  Download01Icon,
  FileEditIcon,
  PrinterIcon,
  RefreshIcon,
} from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  FINANCIAL_STAGE_LABELS,
  OVERHEAD_METHOD_LABELS,
  POZ_CHECKLIST_ITEMS,
  SOURCE_MODULE_LABELS,
  type BudgetAuditLog,
  type BudgetCostEntry,
  type BudgetOverheadAllocation,
  type BudgetPosition,
  type BudgetRevision,
  type BudgetVersion,
  type ComputedPozMetrics,
  type FinancialStage,
  type OverheadAllocationMethod,
  type ProjectBudgetSummary,
  type SourceModule,
} from '@/lib/budgetPozTypes';
import { calculateOverheadShares, formatPct, formatQty, formatTRY } from '@/lib/budgetPozCalc';

// 1. PROJE BÜTÇELERİ
export function ProjectVersionsPanel({
  versions,
  summary,
  onOpenNewVersion,
  onChangeStatus,
  onSyncHakedis,
  onOpenLibraryImport,
  syncing,
}: {
  versions: BudgetVersion[];
  summary: ProjectBudgetSummary;
  onOpenNewVersion: () => void;
  onChangeStatus: (v: BudgetVersion, status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'arsiv') => Promise<void>;
  onSyncHakedis: () => Promise<void>;
  onOpenLibraryImport: () => void;
  syncing: boolean;
}) {
  return (
    <div className="space-y-4">
      <Widget className="!p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <WidgetHeader
            title="Proje Bütçeleri ve Versiyon Yönetimi"
            subtitle="Onaylı bütçe doğrudan değiştirilmez; yeni versiyon veya revizyon talebi açılır."
            tint="blue"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onOpenLibraryImport}>Poz Kütüphanesinden Aktar</Button>
            <Button size="sm" variant="outline" onClick={onSyncHakedis} disabled={syncing}>
              <HugeiconsIcon icon={RefreshIcon} size={14} className="mr-1" />
              {syncing ? 'Aktarılıyor...' : 'Hakediş İcmalinden Çek'}
            </Button>
            <Button size="sm" onClick={onOpenNewVersion}>
              <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1" /> Yeni Versiyon
            </Button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/40">
            <div className="text-[10px] font-semibold text-zinc-500">İlk Bütçe Toplamı</div>
            <div className="mt-1 text-base font-extrabold">{formatTRY(summary.initialBudget)}</div>
          </div>
          <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/40">
            <div className="text-[10px] font-semibold text-zinc-500">Güncel Revize Bütçe</div>
            <div className="mt-1 text-base font-extrabold text-blue-600">{formatTRY(summary.totalBudget)}</div>
          </div>
          <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/40">
            <div className="text-[10px] font-semibold text-zinc-500">Sözleşme Bedeli</div>
            <div className="mt-1 text-base font-extrabold">{formatTRY(summary.contractAmount)}</div>
          </div>
        </div>
      </Widget>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {versions.length === 0 ? (
          <Widget className="md:col-span-2 py-8 text-center text-xs text-zinc-400">
            Henüz bütçe versiyonu oluşturulmadı. &ldquo;Yeni Versiyon&rdquo; butonu ile başlayın.
          </Widget>
        ) : (
          versions.map((v) => (
            <Widget key={v.id} className="!p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{v.version_label}</span>
                    {v.is_current && <Badge variant="default">Güncel</Badge>}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    İşveren: {v.employer_name || '—'} · Yönetici: {v.project_manager || '—'}
                  </div>
                </div>
                <Badge variant={v.status === 'onaylandi' ? 'success' : v.status === 'onay_bekliyor' ? 'warning' : 'secondary'}>
                  {v.status === 'onaylandi' ? 'Onaylandı' : v.status === 'onay_bekliyor' ? 'Onay Bekliyor' : v.status === 'arsiv' ? 'Arşiv' : 'Taslak'}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-zinc-500">Sözleşme:</span> <strong>{formatTRY(v.contract_amount)}</strong></div>
                <div><span className="text-zinc-500">Para Birimi:</span> <strong>{v.currency}</strong></div>
                <div><span className="text-zinc-500">Başlangıç:</span> {v.start_date || '—'}</div>
                <div><span className="text-zinc-500">Bitiş:</span> {v.end_date || '—'}</div>
              </div>
              {v.status !== 'onaylandi' && (
                <div className="flex gap-2 pt-1">
                  <Button size="sm" onClick={() => onChangeStatus(v, 'onaylandi')}>Onayla ve Kilitle</Button>
                </div>
              )}
            </Widget>
          ))
        )}
      </div>
    </div>
  );
}

// 2. POZ BAZLI BÜTÇE TABLOSU
export function PozBudgetTablePanel({
  metrics,
  onSelectPoz,
  onOpenNewPos,
  onOpenEditPos,
  onDeletePos,
  onOpenLibraryImport,
}: {
  metrics: ComputedPozMetrics[];
  onSelectPoz: (id: string) => void;
  onOpenNewPos: () => void;
  onOpenEditPos: (pos: BudgetPosition) => void;
  onDeletePos: (pos: BudgetPosition) => void;
  onOpenLibraryImport: () => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = metrics.filter(
    (m) =>
      m.position.poz_code.toLowerCase().includes(search.toLowerCase()) ||
      m.position.poz_name.toLowerCase().includes(search.toLowerCase()) ||
      m.position.work_group.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Widget className="!p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WidgetHeader title="Poz Bazlı Bütçe (BOQ)" subtitle="Her pozun keşif, sözleşme, ilk ve revize miktarları ayrı izlenir" tint="blue" />
        <div className="flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Poz kodu, adı veya grup ara..."
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
          />
          <Button size="sm" variant="outline" onClick={onOpenLibraryImport}>Kütüphaneden Aktar</Button>
          <Button size="sm" onClick={onOpenNewPos}>
            <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1" /> Yeni Poz
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="py-2 pr-2 font-semibold">Poz Kodu</th>
              <th className="py-2 px-2 font-semibold">Poz Adı</th>
              <th className="py-2 px-2 font-semibold">İş Grubu</th>
              <th className="py-2 px-2 text-right font-semibold">Keşif</th>
              <th className="py-2 px-2 text-right font-semibold">Revize Mik.</th>
              <th className="py-2 px-2 text-right font-semibold">Birim Bütçe</th>
              <th className="py-2 px-2 text-right font-semibold">Revize Bütçe</th>
              <th className="py-2 px-2 text-right font-semibold">Gerçekleşen</th>
              <th className="py-2 px-2 text-right font-semibold">Sapma</th>
              <th className="py-2 pl-2 text-right font-semibold">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {filtered.length === 0 ? (
              <tr><td colSpan={10} className="py-10 text-center text-zinc-400">Eşleşen poz kaydı bulunamadı.</td></tr>
            ) : (
              filtered.map((m) => (
                <tr key={m.position.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <td className="py-2.5 pr-2 font-mono font-bold text-blue-600 dark:text-blue-400">
                    <button type="button" onClick={() => onSelectPoz(m.position.id)} className="hover:underline">
                      {m.position.poz_code}
                    </button>
                  </td>
                  <td className="py-2.5 px-2 font-semibold">
                    <button type="button" onClick={() => onSelectPoz(m.position.id)} className="text-left hover:text-blue-600">
                      {m.position.poz_name}
                    </button>
                  </td>
                  <td className="py-2.5 px-2">
                    <Badge variant={m.position.is_overhead ? 'warning' : 'secondary'}>{m.position.work_group}</Badge>
                  </td>
                  <td className="py-2.5 px-2 text-right text-zinc-500">{formatQty(m.position.discovery_qty)} {m.position.unit}</td>
                  <td className="py-2.5 px-2 text-right font-semibold">{formatQty(m.position.revised_qty)} {m.position.unit}</td>
                  <td className="py-2.5 px-2 text-right">{formatTRY(m.budgetUnitCost)}</td>
                  <td className="py-2.5 px-2 text-right font-bold">{formatTRY(m.revisedBudget)}</td>
                  <td className="py-2.5 px-2 text-right">{formatTRY(m.actualCost)}</td>
                  <td className={`py-2.5 px-2 text-right font-bold ${m.budgetVariance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {m.budgetVariance > 0 ? '+' : ''}{formatTRY(m.budgetVariance)}
                  </td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                    <button type="button" onClick={() => onSelectPoz(m.position.id)} className="mr-2 text-[11px] font-bold text-blue-600 hover:underline">
                      Analiz
                    </button>
                    <button type="button" onClick={() => onOpenEditPos(m.position)} className="mr-1 rounded p-1 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700" title="Düzenle">
                      <HugeiconsIcon icon={FileEditIcon} size={13} />
                    </button>
                    <button type="button" onClick={() => onDeletePos(m.position)} className="rounded p-1 text-zinc-400 hover:text-rose-600" title="Sil">
                      <HugeiconsIcon icon={Delete01Icon} size={13} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Widget>
  );
}

// 3. KAYNAK BAZLI MALİYET EKRANLARI (Malzeme, İşçilik, Taşeron, Makine)
export function SourceCostEntriesPanel({
  title,
  subtitle,
  modules,
  defaultModule,
  defaultStage,
  entries,
  positions,
  onOpenNewEntry,
  onDeleteEntry,
  onSelectPoz,
}: {
  title: string;
  subtitle: string;
  modules: SourceModule[];
  defaultModule: SourceModule;
  defaultStage: FinancialStage;
  entries: BudgetCostEntry[];
  positions: BudgetPosition[];
  onOpenNewEntry: (mod: SourceModule, stage: FinancialStage) => void;
  onDeleteEntry: (entry: BudgetCostEntry) => Promise<void>;
  onSelectPoz: (posId: string) => void;
}) {
  const posMap = new Map(positions.map((p) => [p.id, p]));
  const filtered = entries.filter((e) => modules.includes(e.source_module));
  const recognizedSum = filtered.filter((e) => e.is_cost_recognized).reduce((a, e) => a + Number(e.amount || 0), 0);
  const committedSum = filtered.filter((e) => e.financial_stage === 'taahhut').reduce((a, e) => a + Number(e.amount || 0), 0);
  const invoicedSum = filtered.filter((e) => e.financial_stage === 'fatura').reduce((a, e) => a + Number(e.amount || 0), 0);
  const paidSum = filtered.filter((e) => e.financial_stage === 'odeme').reduce((a, e) => a + Number(e.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Widget className="!p-3.5">
          <div className="text-[10px] font-semibold text-zinc-500">Gerçekleşen Maliyet</div>
          <div className="mt-1 text-base font-extrabold">{formatTRY(recognizedSum)}</div>
        </Widget>
        <Widget className="!p-3.5">
          <div className="text-[10px] font-semibold text-zinc-500">Taahhüt (Sipariş)</div>
          <div className="mt-1 text-base font-extrabold text-amber-600">{formatTRY(committedSum)}</div>
        </Widget>
        <Widget className="!p-3.5">
          <div className="text-[10px] font-semibold text-zinc-500">Faturalanan</div>
          <div className="mt-1 text-base font-extrabold text-blue-600">{formatTRY(invoicedSum)}</div>
        </Widget>
        <Widget className="!p-3.5">
          <div className="text-[10px] font-semibold text-zinc-500">Ödenen (Nakit)</div>
          <div className="mt-1 text-base font-extrabold text-emerald-600">{formatTRY(paidSum)}</div>
        </Widget>
      </div>

      <Widget className="!p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <WidgetHeader title={title} subtitle={subtitle} tint="amber" />
          <div className="flex flex-wrap gap-2">
            {modules.includes('satinalma') && (
              <Button size="sm" variant="outline" onClick={() => onOpenNewEntry('satinalma', 'taahhut')}>+ Sipariş (Taahhüt)</Button>
            )}
            {modules.includes('hakedis_isveren') && (
              <Button size="sm" variant="outline" onClick={() => onOpenNewEntry('hakedis_isveren', 'gelir')}>+ İşveren Geliri</Button>
            )}
            <Button size="sm" onClick={() => onOpenNewEntry(defaultModule, defaultStage)}>
              <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1" /> Yeni Kayıt
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
              <tr>
                <th className="py-2 pr-2 font-semibold">Tarih</th>
                <th className="py-2 px-2 font-semibold">Bağlı Poz</th>
                <th className="py-2 px-2 font-semibold">Kaynak</th>
                <th className="py-2 px-2 font-semibold">Finansal Durum</th>
                <th className="py-2 px-2 font-semibold">Belge / Cari</th>
                <th className="py-2 px-2 font-semibold">Açıklama</th>
                <th className="py-2 px-2 text-right font-semibold">Tutar</th>
                <th className="py-2 pl-2 text-right font-semibold">Sil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-zinc-400">Bu kategoride henüz kayıt bulunmuyor.</td></tr>
              ) : (
                filtered.map((e) => {
                  const p = posMap.get(e.budget_position_id);
                  return (
                    <tr key={e.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-2 pr-2 text-zinc-500">{e.entry_date}</td>
                      <td className="py-2 px-2">
                        {p ? (
                          <button type="button" onClick={() => onSelectPoz(p.id)} className="font-mono font-bold text-blue-600 hover:underline">
                            {p.poz_code}
                          </button>
                        ) : '—'}
                      </td>
                      <td className="py-2 px-2 font-medium">{SOURCE_MODULE_LABELS[e.source_module]}</td>
                      <td className="py-2 px-2">
                        <Badge variant={e.is_cost_recognized ? 'success' : 'secondary'}>
                          {FINANCIAL_STAGE_LABELS[e.financial_stage]}
                        </Badge>
                      </td>
                      <td className="py-2 px-2 text-zinc-500">{e.document_no || '—'} · {e.party_name}</td>
                      <td className="py-2 px-2 font-medium">
                        {e.description}
                        {e.over_budget_rate > 0 && <span className="ml-2 text-[10px] font-bold text-rose-600">Bütçe üstü +%{e.over_budget_rate}</span>}
                      </td>
                      <td className="py-2 px-2 text-right font-bold">{formatTRY(e.amount)}</td>
                      <td className="py-2 pl-2 text-right">
                        <button type="button" onClick={() => onDeleteEntry(e)} className="rounded p-1 text-zinc-400 hover:text-rose-600">
                          <HugeiconsIcon icon={Delete01Icon} size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Widget>
    </div>
  );
}

// 4. GENEL GİDERLER VE DAĞITIM KURALLARI (GG.*)
export function OverheadPanel({
  metrics,
  allocations,
  onOpenNewOverhead,
  onDistribute,
  onOpenNewEntry,
}: {
  metrics: ComputedPozMetrics[];
  allocations: BudgetOverheadAllocation[];
  onOpenNewOverhead: () => void;
  onDistribute: (overheadPosId: string, method: OverheadAllocationMethod, shares: { positionId: string; sharePercent: number; allocatedAmount: number }[]) => Promise<void>;
  onOpenNewEntry: (posId: string) => void;
}) {
  const [selectedMethods, setSelectedMethods] = useState<Record<string, OverheadAllocationMethod>>({});
  const overheads = metrics.filter((m) => m.position.is_overhead);

  return (
    <Widget className="!p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WidgetHeader
          title="Genel Gider Maliyet Merkezleri (GG.*)"
          subtitle="Şantiye elektrik, su, güvenlik, yönetim gibi ortak giderler dağıtım kurallarıyla izlenir (çift sayım yok)"
          tint="red"
        />
        <Button size="sm" onClick={onOpenNewOverhead}>+ Genel Gider Pozu (GG.*)</Button>
      </div>

      {overheads.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-400">
          Henüz GG.* genel gider maliyet merkezi tanımlanmadı.
        </div>
      ) : (
        <div className="space-y-3">
          {overheads.map((oh) => {
            const method = selectedMethods[oh.position.id] || oh.position.overhead_method || 'imalat_tutari';
            const distributed = allocations
              .filter((a) => a.overhead_position_id === oh.position.id)
              .reduce((acc, a) => acc + Number(a.allocated_amount || 0), 0);
            return (
              <div key={oh.position.id} className="rounded-xl bg-zinc-50 p-3.5 ring-1 ring-zinc-200/80 dark:bg-zinc-800/40 dark:ring-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">
                      <span className="font-mono text-amber-600">{oh.position.poz_code}</span> · {oh.position.poz_name}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Bütçe: {formatTRY(oh.revisedBudget)} · Gerçekleşen: <strong>{formatTRY(oh.actualCost)}</strong> · Dağıtılan: {formatTRY(distributed)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => onOpenNewEntry(oh.position.id)}>+ Gider Gir</Button>
                    <select
                      value={method}
                      onChange={(e) => setSelectedMethods((prev) => ({ ...prev, [oh.position.id]: e.target.value as OverheadAllocationMethod }))}
                      className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      {Object.entries(OVERHEAD_METHOD_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      onClick={() => {
                        const shares = calculateOverheadShares(oh.actualCost, metrics, method);
                        void onDistribute(oh.position.id, method, shares);
                      }}
                    >
                      Pozlara Dağıt
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Widget>
  );
}

// 5. BÜTÇE REVİZYONLARI
export function RevisionsPanel({
  revisions,
  positions,
  onOpenNewRevision,
  onDecide,
}: {
  revisions: BudgetRevision[];
  positions: BudgetPosition[];
  onOpenNewRevision: () => void;
  onDecide: (rev: BudgetRevision, approve: boolean, posCode: string) => Promise<void>;
}) {
  const posMap = new Map(positions.map((p) => [p.id, p]));
  return (
    <Widget className="!p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WidgetHeader title="Bütçe Revizyonları ve Onay Geçmişi" subtitle="Yeni keşif, miktar ve fiyat değişiklikleri onay akışından geçer" tint="purple" />
        <Button size="sm" onClick={onOpenNewRevision}>+ Revizyon Talebi</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="py-2 pr-2 font-semibold">Rev</th>
              <th className="py-2 px-2 font-semibold">Poz</th>
              <th className="py-2 px-2 font-semibold">Gerekçe</th>
              <th className="py-2 px-2 text-right font-semibold">Miktar Değişimi</th>
              <th className="py-2 px-2 text-right font-semibold">Birim Fiyat</th>
              <th className="py-2 px-2 text-right font-semibold">Bütçe Etkisi</th>
              <th className="py-2 px-2 font-semibold">Durum</th>
              <th className="py-2 pl-2 text-right font-semibold">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {revisions.length === 0 ? (
              <tr><td colSpan={8} className="py-8 text-center text-zinc-400">Revizyon talebi bulunmuyor.</td></tr>
            ) : (
              revisions.map((r) => {
                const pos = posMap.get(r.budget_position_id);
                return (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-2 font-bold">Rev.{r.revision_no}</td>
                    <td className="py-2.5 px-2 font-mono font-semibold text-blue-600">{pos?.poz_code || '—'}</td>
                    <td className="py-2.5 px-2">{r.reason}</td>
                    <td className="py-2.5 px-2 text-right">{formatQty(r.old_qty)} → {formatQty(r.new_qty)}</td>
                    <td className="py-2.5 px-2 text-right">{formatTRY(r.old_unit_cost)} → {formatTRY(r.new_unit_cost)}</td>
                    <td className={`py-2.5 px-2 text-right font-bold ${r.delta_amount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {r.delta_amount > 0 ? '+' : ''}{formatTRY(r.delta_amount)}
                    </td>
                    <td className="py-2.5 px-2">
                      <Badge variant={r.status === 'onaylandi' ? 'success' : r.status === 'reddedildi' ? 'destructive' : 'warning'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {r.status === 'onay_bekliyor' && (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" onClick={() => onDecide(r, true, pos?.poz_code || '')}>Onayla</Button>
                          <Button size="sm" variant="outline" onClick={() => onDecide(r, false, pos?.poz_code || '')}>Reddet</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Widget>
  );
}

// 6. MALİYET TAHMİNİ (EAC)
export function ForecastEacPanel({
  metrics,
  summary,
  onSelectPoz,
}: {
  metrics: ComputedPozMetrics[];
  summary: ProjectBudgetSummary;
  onSelectPoz: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Widget className="!p-4">
          <div className="text-xs text-zinc-500">Kalan İş Tahmini (ETC)</div>
          <div className="mt-1 text-xl font-extrabold">{formatTRY(summary.estimateAtCompletion - summary.actualCost)}</div>
        </Widget>
        <Widget className="!p-4">
          <div className="text-xs text-zinc-500">Tahmini Tamamlanma Maliyeti (EAC)</div>
          <div className="mt-1 text-xl font-extrabold text-amber-600">{formatTRY(summary.estimateAtCompletion)}</div>
        </Widget>
        <Widget className="!p-4">
          <div className="text-xs text-zinc-500">Bütçe Yeterlilik / Sapma</div>
          <div className={`mt-1 text-xl font-extrabold ${summary.budgetVariance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {summary.budgetVariance > 0 ? `-${formatTRY(summary.budgetVariance)} Eksik` : `+${formatTRY(Math.abs(summary.budgetVariance))} Yeterli`}
          </div>
        </Widget>
      </div>
      <Widget className="!p-4 overflow-x-auto">
        <table className="w-full min-w-[740px] text-left text-xs">
          <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="py-2 pr-2 font-semibold">Poz</th>
              <th className="py-2 px-2 text-right font-semibold">Kalan Miktar</th>
              <th className="py-2 px-2 text-right font-semibold">Revize Bütçe</th>
              <th className="py-2 px-2 text-right font-semibold">Gerçekleşen</th>
              <th className="py-2 px-2 text-right font-semibold">Kalan Tahmin</th>
              <th className="py-2 px-2 text-right font-semibold">EAC</th>
              <th className="py-2 pl-2 text-right font-semibold">Sapma</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {metrics.map((m) => (
              <tr key={m.position.id} onClick={() => onSelectPoz(m.position.id)} className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                <td className="py-2.5 pr-2 font-semibold"><span className="font-mono text-blue-600">{m.position.poz_code}</span> · {m.position.poz_name}</td>
                <td className="py-2.5 px-2 text-right">{formatQty(m.remainingQty)} {m.position.unit}</td>
                <td className="py-2.5 px-2 text-right">{formatTRY(m.revisedBudget)}</td>
                <td className="py-2.5 px-2 text-right">{formatTRY(m.actualCost)}</td>
                <td className="py-2.5 px-2 text-right">{formatTRY(m.remainingWorkEstimate)}</td>
                <td className="py-2.5 px-2 text-right font-bold">{formatTRY(m.estimateAtCompletion)}</td>
                <td className={`py-2.5 pl-2 text-right font-bold ${m.budgetVariance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {m.budgetVariance > 0 ? '+' : ''}{formatTRY(m.budgetVariance)} ({formatPct(m.budgetVariancePct, true)})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Widget>
    </div>
  );
}

// 7. KÂRLILIK ANALİZİ
export function ProfitabilityPanel({
  metrics,
  summary,
  onSelectPoz,
}: {
  metrics: ComputedPozMetrics[];
  summary: ProjectBudgetSummary;
  onSelectPoz: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Widget className="!p-4">
          <div className="text-xs text-zinc-500">Beklenen Toplam Gelir</div>
          <div className="mt-1 text-xl font-extrabold text-blue-600">{formatTRY(summary.expectedRevenue)}</div>
        </Widget>
        <Widget className="!p-4">
          <div className="text-xs text-zinc-500">Tahmini Gerçek Kâr (Tüm Giderler Dahil)</div>
          <div className={`mt-1 text-xl font-extrabold ${summary.estimatedProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {formatTRY(summary.estimatedProfit)}
          </div>
        </Widget>
        <Widget className="!p-4">
          <div className="text-xs text-zinc-500">Kâr Marjı</div>
          <div className="mt-1 text-xl font-extrabold text-teal-600">{formatPct(summary.profitMarginPct)}</div>
        </Widget>
      </div>
      <Widget className="!p-4 overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="py-2 pr-2 font-semibold">Poz</th>
              <th className="py-2 px-2 text-right font-semibold">Beklenen Gelir</th>
              <th className="py-2 px-2 text-right font-semibold">Gerçekleşen Maliyet</th>
              <th className="py-2 px-2 text-right font-semibold">Tahmini Son (EAC)</th>
              <th className="py-2 px-2 text-right font-semibold">Brüt Kâr / Zarar</th>
              <th className="py-2 pl-2 text-right font-semibold">Kâr Marjı</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {metrics.map((m) => (
              <tr key={m.position.id} onClick={() => onSelectPoz(m.position.id)} className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                <td className="py-2.5 pr-2 font-semibold"><span className="font-mono text-blue-600">{m.position.poz_code}</span> · {m.position.poz_name}</td>
                <td className="py-2.5 px-2 text-right">{m.expectedRevenue > 0 ? formatTRY(m.expectedRevenue) : 'Gelirsiz'}</td>
                <td className="py-2.5 px-2 text-right">{formatTRY(m.actualCost)}</td>
                <td className="py-2.5 px-2 text-right">{formatTRY(m.estimateAtCompletion)}</td>
                <td className={`py-2.5 px-2 text-right font-bold ${m.estimatedProfit === null ? 'text-zinc-400' : m.estimatedProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {m.estimatedProfit === null ? '—' : formatTRY(m.estimatedProfit)}
                </td>
                <td className="py-2.5 pl-2 text-right">
                  {m.profitMarginPct === null ? (
                    <Badge variant="secondary">Maliyet Merkezi</Badge>
                  ) : (
                    <Badge variant={m.profitMarginPct >= 0 ? 'success' : 'destructive'}>{formatPct(m.profitMarginPct)}</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Widget>
    </div>
  );
}

// 8. RAPORLAR, DENETİM KAYITLARI VE 21 MADDELİK KONTROL LİSTESİ
export function ReportsAndAuditPanel({
  auditLogs,
  onExportExcel,
  onPrintPdf,
}: {
  auditLogs: BudgetAuditLog[];
  onExportExcel: () => void;
  onPrintPdf: () => void;
}) {
  return (
    <div className="space-y-4">
      <Widget className="!p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <WidgetHeader title="Maliyet Raporları & Dışa Aktarım" subtitle="Excel (.xlsx) ve PDF/Yazdır çıktıları poz bazlı tüm detayları içerir" tint="green" />
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={onExportExcel}>
              <HugeiconsIcon icon={Download01Icon} size={14} className="mr-1.5" /> Excel İndir (.xlsx)
            </Button>
            <Button size="sm" onClick={onPrintPdf}>
              <HugeiconsIcon icon={PrinterIcon} size={14} className="mr-1.5" /> PDF / Yazdır
            </Button>
          </div>
        </div>
      </Widget>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Widget className="!p-4">
          <WidgetHeader title="Geliştirme Kontrol Listesi (21/21)" subtitle="Poz merkezli mimari kapsamı" tint="blue" />
          <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {POZ_CHECKLIST_ITEMS.map((item) => (
              <div key={item.key} className="flex items-center gap-2 rounded-lg bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <HugeiconsIcon icon={CheckmarkBadge01Icon} size={14} className="shrink-0 text-emerald-600" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </Widget>

        <Widget className="!p-4">
          <WidgetHeader title="Denetim ve Yetki Kayıtları (Audit Log)" subtitle="Son yapılan bütçe ve maliyet işlemleri" tint="zinc" />
          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
            {auditLogs.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-400">Henüz denetim kaydı bulunmuyor.</div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="rounded-xl bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-800/40">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{log.summary}</div>
                  <div className="mt-0.5 text-[10px] text-zinc-500">
                    {log.actor_name} ({log.actor_role}) · {new Date(log.created_at).toLocaleString('tr-TR')}
                  </div>
                </div>
              ))
            )}
          </div>
        </Widget>
      </div>
    </div>
  );
}
