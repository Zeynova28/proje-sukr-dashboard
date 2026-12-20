'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Analytics01Icon,
  Delete01Icon,
  Download04Icon,
} from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import type { ErpContract, RolePermissions } from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, roundMoney } from '@/lib/sozlesmePozCalc';
import {
  COST_CATEGORY_LABELS,
  type CostCategory,
  type ProjectCostEntry,
} from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Widget, WidgetHeader } from '@/components/ui/widget';

interface ProfitabilityAnalysisModuleProps {
  projectId: string;
  contracts: ErpContract[];
  profile: Profile;
  permissions: RolePermissions;
}

interface ReportLite {
  id: string;
  hakedis_direction: 'gelir' | 'gider';
  employer_name: string;
  contractor_name: string;
  work_group: string;
  gross_amount: number;
  net_payable_amount: number;
  invoice_amount: number;
  collected_or_paid_amount: number;
}

type ProfitTab = 'ozet' | 'karsilastirma' | 'taseron' | 'maliyetler';

export function ProfitabilityAnalysisModule({
  projectId,
  contracts,
  profile,
  permissions,
}: ProfitabilityAnalysisModuleProps) {
  const [tab, setTab] = useState<ProfitTab>('ozet');
  const [reports, setReports] = useState<ReportLite[]>([]);
  const [costs, setCosts] = useState<ProjectCostEntry[]>([]);
  const [laborTotal, setLaborTotal] = useState(0);
  const [warehouseIssueTotal, setWarehouseIssueTotal] = useState(0);
  const [approvedBudget, setApprovedBudget] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    cost_category: 'malzeme_satin_alma' as CostCategory,
    work_group: 'Betonarme',
    poz_no: '',
    description: '',
    quantity: 1,
    unit: 'adet',
    unit_cost_excl_vat: 0,
    vat_rate: 20,
    is_vat_deductible: true,
    budget_amount: 0,
    entry_date: new Date().toISOString().slice(0, 10),
    party_name: '',
    document_no: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const [pRes, rRes, cRes, lRes, mRes] = await Promise.all([
      supabase.from('projects').select('approved_budget').eq('id', projectId).single(),
      supabase
        .from('hakedis_reports')
        .select('id,hakedis_direction,employer_name,contractor_name,work_group,gross_amount,net_payable_amount,invoice_amount,collected_or_paid_amount')
        .eq('project_id', projectId),
      supabase
        .from('project_cost_entries')
        .select('*')
        .eq('project_id', projectId)
        .order('entry_date', { ascending: false }),
      supabase.from('hakedis_labor_logs').select('daily_cost_excl_vat').eq('project_id', projectId),
      supabase
        .from('subcontractor_material_issues')
        .select('issued_qty,returned_qty,unit_cost')
        .eq('project_id', projectId),
    ]);

    setApprovedBudget(Number(pRes.data?.approved_budget || 0));
    setReports((rRes.data ?? []) as ReportLite[]);
    setCosts((cRes.data ?? []) as ProjectCostEntry[]);
    setLaborTotal(
      roundMoney(
        (lRes.data ?? []).reduce((s, r: { daily_cost_excl_vat?: number }) => s + Number(r.daily_cost_excl_vat || 0), 0)
      )
    );
    setWarehouseIssueTotal(
      roundMoney(
        (mRes.data ?? []).reduce(
          (s, r: { issued_qty?: number; returned_qty?: number; unit_cost?: number }) =>
            s + Math.max(0, Number(r.issued_qty || 0) - Number(r.returned_qty || 0)) * Number(r.unit_cost || 0),
          0
        )
      )
    );
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = useMemo(() => {
    let incomeAccrued = 0;
    let incomeInvoiced = 0;
    let incomeCollected = 0;
    let expenseSubAccrued = 0;
    let expenseSubInvoiced = 0;
    let expenseSubPaid = 0;

    for (const r of reports) {
      if (r.hakedis_direction === 'gelir') {
        incomeAccrued = roundMoney(incomeAccrued + Number(r.gross_amount || 0));
        incomeInvoiced = roundMoney(incomeInvoiced + Number(r.invoice_amount || 0));
        incomeCollected = roundMoney(incomeCollected + Number(r.collected_or_paid_amount || 0));
      } else {
        expenseSubAccrued = roundMoney(expenseSubAccrued + Number(r.gross_amount || 0));
        expenseSubInvoiced = roundMoney(expenseSubInvoiced + Number(r.invoice_amount || 0));
        expenseSubPaid = roundMoney(expenseSubPaid + Number(r.collected_or_paid_amount || 0));
      }
    }

    const byCat: Record<CostCategory, number> = {
      malzeme_satin_alma: 0,
      malzeme_depo: warehouseIssueTotal,
      iscilik: laborTotal,
      makine: 0,
      nakliye: 0,
      pompa_ekipman: 0,
      santiye_genel: 0,
      taseron: expenseSubAccrued,
      diger: 0,
    };

    let deductibleVatTotal = 0;
    let nonDeductibleVatTotal = 0;
    let entryBudgetTotal = 0;

    for (const c of costs) {
      byCat[c.cost_category] = roundMoney((byCat[c.cost_category] || 0) + Number(c.amount_excl_vat || 0));
      if (c.is_vat_deductible) deductibleVatTotal = roundMoney(deductibleVatTotal + Number(c.vat_amount || 0));
      else {
        nonDeductibleVatTotal = roundMoney(nonDeductibleVatTotal + Number(c.vat_amount || 0));
        byCat[c.cost_category] = roundMoney(byCat[c.cost_category] + Number(c.vat_amount || 0));
      }
      entryBudgetTotal = roundMoney(entryBudgetTotal + Number(c.budget_amount || 0));
    }

    const directCosts = roundMoney(
      byCat.taseron +
        byCat.malzeme_satin_alma +
        byCat.malzeme_depo +
        byCat.iscilik +
        byCat.makine +
        byCat.nakliye +
        byCat.pompa_ekipman
    );
    const totalCosts = roundMoney(directCosts + byCat.santiye_genel + byCat.diger);
    const grossProfit = roundMoney(incomeAccrued - directCosts);
    const netOperatingResult = roundMoney(incomeAccrued - totalCosts);
    const grossMarginPct = incomeAccrued > 0 ? roundMoney((grossProfit / incomeAccrued) * 100) : 0;
    const netMarginPct = incomeAccrued > 0 ? roundMoney((netOperatingResult / incomeAccrued) * 100) : 0;
    const effectiveBudget = approvedBudget > 0 ? approvedBudget : entryBudgetTotal;
    const budgetVariance = roundMoney(effectiveBudget - totalCosts);

    return {
      incomeAccrued,
      incomeInvoiced,
      incomeCollected,
      expenseSubAccrued,
      expenseSubInvoiced,
      expenseSubPaid,
      byCat,
      deductibleVatTotal,
      nonDeductibleVatTotal,
      directCosts,
      totalCosts,
      grossProfit,
      netOperatingResult,
      grossMarginPct,
      netMarginPct,
      effectiveBudget,
      budgetVariance,
    };
  }, [reports, costs, laborTotal, warehouseIssueTotal, approvedBudget]);

  // İş grubu bazlı Gelir vs Gider karşılaştırması (Bölüm 5)
  const groupComparison = useMemo(() => {
    const map = new Map<
      string,
      { group: string; income: number; subcontractor: number; material: number; machineryTransport: number; labor: number; other: number }
    >();
    const ensure = (g: string) => {
      const key = (g || 'Genel').trim();
      if (!map.has(key)) {
        map.set(key, { group: key, income: 0, subcontractor: 0, material: 0, machineryTransport: 0, labor: 0, other: 0 });
      }
      return map.get(key)!;
    };

    for (const r of reports) {
      const bucket = ensure(r.work_group);
      if (r.hakedis_direction === 'gelir') bucket.income = roundMoney(bucket.income + Number(r.gross_amount || 0));
      else bucket.subcontractor = roundMoney(bucket.subcontractor + Number(r.gross_amount || 0));
    }

    for (const c of costs) {
      const bucket = ensure(c.work_group);
      const amt = Number(c.amount_excl_vat || 0) + (c.is_vat_deductible ? 0 : Number(c.vat_amount || 0));
      if (c.cost_category === 'malzeme_satin_alma' || c.cost_category === 'malzeme_depo') bucket.material = roundMoney(bucket.material + amt);
      else if (c.cost_category === 'makine' || c.cost_category === 'nakliye' || c.cost_category === 'pompa_ekipman') bucket.machineryTransport = roundMoney(bucket.machineryTransport + amt);
      else if (c.cost_category === 'iscilik') bucket.labor = roundMoney(bucket.labor + amt);
      else if (c.cost_category === 'taseron') bucket.subcontractor = roundMoney(bucket.subcontractor + amt);
      else bucket.other = roundMoney(bucket.other + amt);
    }

    return Array.from(map.values()).map((row) => {
      const totalCost = roundMoney(row.subcontractor + row.material + row.machineryTransport + row.labor + row.other);
      const profit = roundMoney(row.income - totalCost);
      const margin = row.income > 0 ? roundMoney((profit / row.income) * 100) : 0;
      return { ...row, totalCost, profit, margin };
    });
  }, [reports, costs]);

  // Taşeron bazlı karşılaştırma
  const subcontractorStats = useMemo(() => {
    const map = new Map<string, { name: string; accrued: number; invoiced: number; paid: number; contractAmount: number }>();
    for (const c of contracts) {
      if ((c.contract_direction || 'gider') === 'gider' && (c.subcontractor_name || c.contractor_name)) {
        const name = c.subcontractor_name || c.contractor_name;
        const curr = map.get(name) ?? { name, accrued: 0, invoiced: 0, paid: 0, contractAmount: 0 };
        curr.contractAmount = roundMoney(curr.contractAmount + Number(c.current_amount || 0));
        map.set(name, curr);
      }
    }
    for (const r of reports) {
      if (r.hakedis_direction === 'gider') {
        const name = r.contractor_name || 'Tanımsız Taşeron';
        const curr = map.get(name) ?? { name, accrued: 0, invoiced: 0, paid: 0, contractAmount: 0 };
        curr.accrued = roundMoney(curr.accrued + Number(r.gross_amount || 0));
        curr.invoiced = roundMoney(curr.invoiced + Number(r.invoice_amount || 0));
        curr.paid = roundMoney(curr.paid + Number(r.collected_or_paid_amount || 0));
        map.set(name, curr);
      }
    }
    return Array.from(map.values()).map((s) => ({
      ...s,
      remaining: roundMoney(Math.max(0, s.accrued - s.paid)),
      realization: s.contractAmount > 0 ? roundMoney((s.accrued / s.contractAmount) * 100) : 0,
    }));
  }, [contracts, reports]);

  const saveCostEntry = async () => {
    if (!form.description.trim()) return;
    const amountExcl = roundMoney(Number(form.quantity || 0) * Number(form.unit_cost_excl_vat || 0));
    const vatAmt = roundMoney(amountExcl * (Number(form.vat_rate || 0) / 100));
    const { error } = await supabase.from('project_cost_entries').insert({
      project_id: projectId,
      cost_category: form.cost_category,
      work_group: form.work_group,
      poz_no: form.poz_no,
      description: form.description,
      quantity: Number(form.quantity || 1),
      unit: form.unit,
      unit_cost_excl_vat: Number(form.unit_cost_excl_vat || 0),
      amount_excl_vat: amountExcl,
      vat_rate: Number(form.vat_rate || 0),
      vat_amount: vatAmt,
      is_vat_deductible: form.is_vat_deductible,
      budget_amount: Number(form.budget_amount || 0),
      entry_date: form.entry_date,
      party_name: form.party_name,
      document_no: form.document_no,
      source_module: 'manuel',
      notes: form.notes,
      created_by: profile.full_name || profile.email,
    });
    if (error) {
      setMsg(`Hata: ${error.message}`);
    } else {
      setModalOpen(false);
      setMsg('Maliyet kalemi KDV hariç faaliyet maliyeti olarak kaydedildi.');
      setForm({ ...form, description: '', poz_no: '', document_no: '', notes: '', unit_cost_excl_vat: 0, budget_amount: 0 });
      await loadData();
    }
  };

  const deleteCost = async (id: string) => {
    if (!permissions.canDelete) return;
    await supabase.from('project_cost_entries').delete().eq('id', id);
    await loadData();
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const summaryRows = [
      { Kalem: 'İşveren Hakediş Geliri (Tahakkuk - KDV Hariç)', Tutar: totals.incomeAccrued },
      { Kalem: 'İşveren Kesilen Fatura Toplamı', Tutar: totals.incomeInvoiced },
      { Kalem: 'İşverenden Tahsil Edilen (Nakit)', Tutar: totals.incomeCollected },
      { Kalem: 'Toplam Doğrudan Maliyetler (KDV Hariç)', Tutar: totals.directCosts },
      { Kalem: 'Proje Brüt Kârı', Tutar: totals.grossProfit },
      { Kalem: 'Şantiye Genel Giderleri', Tutar: totals.byCat.santiye_genel },
      { Kalem: 'Diğer Proje Giderleri', Tutar: totals.byCat.diger },
      { Kalem: 'Net Faaliyet Sonucu (KDV Hariç)', Tutar: totals.netOperatingResult },
      { Kalem: 'İndirilebilir KDV (Maliyete Dahil Edilmez)', Tutar: totals.deductibleVatTotal },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Gelir-Gider Özeti');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(groupComparison), 'İş Grubu Karşılaştırma');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(subcontractorStats), 'Taşeron Analizi');
    XLSX.writeFile(wb, `Proje_Karlilik_Analizi_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs text-blue-900">
        <strong>Muhasebe Esası:</strong> Kârlılık hesaplarında <strong>tahakkuk (KDV hariç faaliyet tutarı)</strong> esas alınır. İndirilebilir KDV faaliyet maliyetiyle karıştırılmaz ({fmtCurrencyTR(totals.deductibleVatTotal)} ayrı izlenir). Tahsilat/ödeme nakit akışı olarak ayrıca raporlanır.
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Widget index={0} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">İşveren Geliri (Tahakkuk)</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{fmtCurrencyTR(totals.incomeAccrued)}</p>
          <p className="text-[10px] text-zinc-500">Tahsil Edilen: {fmtCurrencyTR(totals.incomeCollected)}</p>
        </Widget>
        <Widget index={1} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">Toplam Maliyet (KDV Hariç)</p>
          <p className="mt-1 text-lg font-bold text-zinc-900">{fmtCurrencyTR(totals.totalCosts)}</p>
          <p className="text-[10px] text-zinc-500">Doğrudan: {fmtCurrencyTR(totals.directCosts)}</p>
        </Widget>
        <Widget index={2} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">Proje Brüt Kârı</p>
          <p className={`mt-1 text-lg font-bold ${totals.grossProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
            {fmtCurrencyTR(totals.grossProfit)}
          </p>
          <p className="text-[10px] text-zinc-500">Brüt Marj: %{totals.grossMarginPct}</p>
        </Widget>
        <Widget index={3} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">Net Faaliyet Sonucu</p>
          <p className={`mt-1 text-lg font-bold ${totals.netOperatingResult >= 0 ? 'text-blue-700' : 'text-red-600'}`}>
            {fmtCurrencyTR(totals.netOperatingResult)}
          </p>
          <p className="text-[10px] text-zinc-500">Bütçe Sapması: {fmtCurrencyTR(totals.budgetVariance)}</p>
        </Widget>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-semibold hover:underline">Kapat</button>
        </div>
      )}

      <Widget index={1} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={Analytics01Icon} size={15} />}
          tint="blue"
          title="Proje Gelir-Gider ve Kârlılık Merkezi"
          subtitle="Tahakkuk, fatura ve nakit ayrımıyla çok boyutlu maliyet analizi"
          extra={
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={exportExcel}>
                <HugeiconsIcon icon={Download04Icon} size={14} className="mr-1.5" />
                Excel
              </Button>
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
                Maliyet Ekle
              </Button>
            </div>
          }
        />

        <div className="mt-3 flex flex-wrap gap-1.5">
          {[
            { id: 'ozet', label: 'Gelir-Gider Tablosu & Bütçe' },
            { id: 'karsilastirma', label: 'İş Grubu Gelir vs Gider' },
            { id: 'taseron', label: 'Taşeron Kârlılık / Gerçekleşme' },
            { id: 'maliyetler', label: `Maliyet Kayıtları (${costs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as ProfitTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'ozet' && (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Proje Gider Dağılımı (KDV Hariç)</h4>
              <div className="mt-3 space-y-2 text-xs">
                {(Object.keys(COST_CATEGORY_LABELS) as CostCategory[]).map((cat) => (
                  <div key={cat} className="flex items-center justify-between border-b border-zinc-100 pb-1.5">
                    <span className="text-zinc-700">{COST_CATEGORY_LABELS[cat]}</span>
                    <span className="font-semibold tabular-nums text-zinc-900">{fmtCurrencyTR(totals.byCat[cat])}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-sm font-bold">
                  <span>Toplam Faaliyet Gideri</span>
                  <span>{fmtCurrencyTR(totals.totalCosts)}</span>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Tahakkuk / Fatura / Nakit Ayrımı</h4>
              <div className="mt-3 space-y-3 text-xs">
                <div className="rounded-lg bg-emerald-50 p-3">
                  <p className="font-semibold text-emerald-900">Gelir Tarafı (İşveren)</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    <div><span className="text-zinc-500">Tahakkuk</span><div className="font-bold">{fmtCurrencyTR(totals.incomeAccrued)}</div></div>
                    <div><span className="text-zinc-500">Fatura</span><div className="font-bold">{fmtCurrencyTR(totals.incomeInvoiced)}</div></div>
                    <div><span className="text-zinc-500">Tahsilat</span><div className="font-bold text-emerald-700">{fmtCurrencyTR(totals.incomeCollected)}</div></div>
                  </div>
                </div>
                <div className="rounded-lg bg-amber-50 p-3">
                  <p className="font-semibold text-amber-900">Gider Tarafı (Taşeron Hakedişleri)</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    <div><span className="text-zinc-500">Tahakkuk</span><div className="font-bold">{fmtCurrencyTR(totals.expenseSubAccrued)}</div></div>
                    <div><span className="text-zinc-500">Gelen Fatura</span><div className="font-bold">{fmtCurrencyTR(totals.expenseSubInvoiced)}</div></div>
                    <div><span className="text-zinc-500">Ödenen</span><div className="font-bold text-amber-800">{fmtCurrencyTR(totals.expenseSubPaid)}</div></div>
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-50 p-3">
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Onaylı Bütçe:</span>
                    <span className="font-semibold">{fmtCurrencyTR(totals.effectiveBudget)}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-zinc-600">Gerçekleşen Maliyet:</span>
                    <span className="font-semibold">{fmtCurrencyTR(totals.totalCosts)}</span>
                  </div>
                  <div className="mt-1 flex justify-between font-bold">
                    <span>Bütçe Sapması:</span>
                    <span className={totals.budgetVariance >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                      {fmtCurrencyTR(totals.budgetVariance)}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'karsilastirma' && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                  <th className="py-2 pr-2">İş Grubu / Poz</th>
                  <th className="py-2 pr-2 text-right">İşveren Geliri</th>
                  <th className="py-2 pr-2 text-right">Taşeron</th>
                  <th className="py-2 pr-2 text-right">Malzeme</th>
                  <th className="py-2 pr-2 text-right">Pompa / Makine / Nakliye</th>
                  <th className="py-2 pr-2 text-right">Kendi İşçilik</th>
                  <th className="py-2 pr-2 text-right">Toplam Maliyet</th>
                  <th className="py-2 pr-2 text-right">Kâr / Zarar</th>
                  <th className="py-2 text-right">Marj</th>
                </tr>
              </thead>
              <tbody>
                {groupComparison.length === 0 ? (
                  <tr><td colSpan={9} className="py-6 text-center text-zinc-400">Karşılaştırılacak veri bulunamadı.</td></tr>
                ) : (
                  groupComparison.map((row) => (
                    <tr key={row.group} className="border-b border-zinc-100">
                      <td className="py-2.5 pr-2 font-semibold text-zinc-900">{row.group}</td>
                      <td className="py-2.5 pr-2 text-right text-emerald-700">{fmtCurrencyTR(row.income)}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(row.subcontractor)}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(row.material)}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(row.machineryTransport)}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(row.labor)}</td>
                      <td className="py-2.5 pr-2 text-right font-semibold">{fmtCurrencyTR(row.totalCost)}</td>
                      <td className={`py-2.5 pr-2 text-right font-bold ${row.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {fmtCurrencyTR(row.profit)}
                      </td>
                      <td className="py-2.5 text-right">
                        <Badge className={row.margin >= 0 ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}>
                          %{row.margin}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'taseron' && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                  <th className="py-2 pr-2">Taşeron</th>
                  <th className="py-2 pr-2 text-right">Sözleşme Bedeli</th>
                  <th className="py-2 pr-2 text-right">Tahakkuk Hakediş</th>
                  <th className="py-2 pr-2 text-right">Gelen Fatura</th>
                  <th className="py-2 pr-2 text-right">Ödenen</th>
                  <th className="py-2 pr-2 text-right">Kalan Borç</th>
                  <th className="py-2 text-right">Gerçekleşme</th>
                </tr>
              </thead>
              <tbody>
                {subcontractorStats.length === 0 ? (
                  <tr><td colSpan={7} className="py-6 text-center text-zinc-400">Taşeron kaydı bulunamadı.</td></tr>
                ) : (
                  subcontractorStats.map((s) => (
                    <tr key={s.name} className="border-b border-zinc-100">
                      <td className="py-2.5 pr-2 font-semibold">{s.name}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(s.contractAmount)}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(s.accrued)}</td>
                      <td className="py-2.5 pr-2 text-right">{fmtCurrencyTR(s.invoiced)}</td>
                      <td className="py-2.5 pr-2 text-right text-emerald-700">{fmtCurrencyTR(s.paid)}</td>
                      <td className="py-2.5 pr-2 text-right text-amber-700 font-semibold">{fmtCurrencyTR(s.remaining)}</td>
                      <td className="py-2.5 text-right"><Badge className="bg-blue-600 text-white">%{s.realization}</Badge></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'maliyetler' && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                  <th className="py-2 pr-2">Tarih</th>
                  <th className="py-2 pr-2">Kategori</th>
                  <th className="py-2 pr-2">İş Grubu / Poz</th>
                  <th className="py-2 pr-2">Açıklama</th>
                  <th className="py-2 pr-2 text-right">KDV Hariç</th>
                  <th className="py-2 pr-2 text-right">KDV</th>
                  <th className="py-2 pr-2 text-right">Bütçe</th>
                  <th className="py-2 text-right">Sil</th>
                </tr>
              </thead>
              <tbody>
                {costs.length === 0 ? (
                  <tr><td colSpan={8} className="py-6 text-center text-zinc-400">Manuel maliyet kaydı yok.</td></tr>
                ) : (
                  costs.map((c) => (
                    <tr key={c.id} className="border-b border-zinc-100">
                      <td className="py-2 pr-2">{c.entry_date}</td>
                      <td className="py-2 pr-2">{COST_CATEGORY_LABELS[c.cost_category]}</td>
                      <td className="py-2 pr-2">{c.work_group} {c.poz_no && `/ ${c.poz_no}`}</td>
                      <td className="py-2 pr-2 font-medium">{c.description}</td>
                      <td className="py-2 pr-2 text-right font-semibold">{fmtCurrencyTR(c.amount_excl_vat)}</td>
                      <td className="py-2 pr-2 text-right text-zinc-500">
                        {fmtCurrencyTR(c.vat_amount)} {c.is_vat_deductible ? '(İnd.)' : '(Maliyet)'}
                      </td>
                      <td className="py-2 pr-2 text-right">{fmtCurrencyTR(c.budget_amount)}</td>
                      <td className="py-2 text-right">
                        {permissions.canDelete && (
                          <button onClick={() => deleteCost(c.id)} className="text-zinc-400 hover:text-red-600">
                            <HugeiconsIcon icon={Delete01Icon} size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Widget>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} panelClassName="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">Proje Maliyet Girdisi Ekle (KDV Hariç Esaslı)</h3>
          <button type="button" onClick={() => setModalOpen(false)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[11px] font-medium text-zinc-600">
              Kategori
              <select
                value={form.cost_category}
                onChange={(e) => setForm({ ...form, cost_category: e.target.value as CostCategory })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                {(Object.keys(COST_CATEGORY_LABELS) as CostCategory[]).map((k) => (
                  <option key={k} value={k}>{COST_CATEGORY_LABELS[k]}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              İş Grubu
              <input value={form.work_group} onChange={(e) => setForm({ ...form, work_group: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="col-span-2 text-[11px] font-medium text-zinc-600">
              Açıklama
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Örn: C30 Hazır Beton, Pompa Hizmeti" className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Miktar
              <input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Birim Maliyet (KDV Hariç)
              <input type="number" step="0.01" value={form.unit_cost_excl_vat} onChange={(e) => setForm({ ...form, unit_cost_excl_vat: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              KDV (%)
              <input type="number" value={form.vat_rate} onChange={(e) => setForm({ ...form, vat_rate: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Bütçe Karşılığı (TL)
              <input type="number" value={form.budget_amount} onChange={(e) => setForm({ ...form, budget_amount: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Poz No
              <input value={form.poz_no} onChange={(e) => setForm({ ...form, poz_no: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Tarih
              <input type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs" />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-700">
            <input type="checkbox" checked={form.is_vat_deductible} onChange={(e) => setForm({ ...form, is_vat_deductible: e.target.checked })} />
            İndirilebilir KDV (faaliyet maliyetine dahil edilmesin)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>İptal</Button>
            <Button onClick={saveCostEntry}>Kaydet</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
