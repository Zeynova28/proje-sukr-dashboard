'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkBadge01Icon,
  Delete01Icon,
  Invoice01Icon,
  MoneyReceiveSquareIcon,
  MoneySendSquareIcon,
} from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import type { ErpContract, RolePermissions } from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, fmtDateTR, roundMoney } from '@/lib/sozlesmePozCalc';
import {
  calcBidirectionalHakedis,
  type HakedisDirection,
  type HakedisPaymentRow,
} from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Widget, WidgetHeader } from '@/components/ui/widget';

interface BidirectionalHakedisModuleProps {
  direction: HakedisDirection;
  projectId: string;
  projectName?: string;
  contracts: ErpContract[];
  profile: Profile;
  permissions: RolePermissions;
}

interface ReportRow {
  id: string;
  project_id: string;
  contract_id: string | null;
  report_no: string;
  period_index: number;
  hakedis_direction: HakedisDirection;
  employer_name: string;
  contractor_name: string;
  work_name: string;
  work_group: string;
  contract_no: string;
  contract_amount: number;
  manufacturing_period: string;
  issue_date: string | null;
  due_date: string | null;
  kdv_rate: number;
  tevkifat_rate: number;
  advance_given: number;
  advance_rate: number;
  collateral_rate: number;
  barter_rate: number;
  stopaj_rate: number;
  price_diff_amount: number;
  extra_work_amount: number;
  deduction_work_amount: number;
  material_offset_amount: number;
  labor_offset_amount: number;
  penalty_amount: number;
  other_tax_amount: number;
  gross_amount: number;
  net_payable_amount: number;
  invoice_no: string;
  invoice_date: string | null;
  invoice_amount: number;
  collected_or_paid_amount: number;
  last_payment_date: string | null;
  accounting_ref: string;
  bank_account_ref: string;
  approval_status: string;
  status_note: string;
}

const emptyForm = (direction: HakedisDirection, projectId: string, nextPeriod: number) => ({
  report_no: direction === 'gelir' ? `GHK-${String(nextPeriod).padStart(2, '0')}` : `THK-${String(nextPeriod).padStart(2, '0')}`,
  period_index: Math.min(15, Math.max(1, nextPeriod)),
  contract_id: '',
  contract_no: '',
  employer_name: '',
  contractor_name: '',
  work_name: '',
  work_group: 'Kaba Yapı',
  contract_amount: 0,
  manufacturing_period: new Date().toISOString().slice(0, 7),
  issue_date: new Date().toISOString().slice(0, 10),
  due_date: '',
  curr_amount: 0,
  price_diff_amount: 0,
  extra_work_amount: 0,
  deduction_work_amount: 0,
  kdv_rate: 20,
  tevkifat_rate: direction === 'gelir' ? 40 : 0,
  advance_rate: 0,
  advance_given: 0,
  collateral_rate: 5,
  stopaj_rate: 0,
  barter_rate: 0,
  material_offset_amount: 0,
  labor_offset_amount: 0,
  penalty_amount: 0,
  other_tax_amount: 0,
  invoice_no: '',
  invoice_date: '',
  invoice_amount: 0,
  accounting_ref: '',
  bank_account_ref: '',
  status_note: '',
  project_id: projectId,
});

export function BidirectionalHakedisModule({
  direction,
  projectId,
  projectName,
  contracts,
  profile,
  permissions,
}: BidirectionalHakedisModuleProps) {
  const isIncome = direction === 'gelir';
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [payments, setPayments] = useState<HakedisPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [partyFilter, setPartyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'gecikti' | 'vadesinde' | 'kapandi' | 'beklemede'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm(direction, projectId, 1));
  const [saving, setSaving] = useState(false);

  const [payModalRow, setPayModalRow] = useState<ReportRow | null>(null);
  const [payForm, setPayForm] = useState({
    amount: 0,
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Havale / EFT',
    invoice_no: '',
    bank_ref: '',
    accounting_voucher_no: '',
    notes: '',
  });

  const [historyParty, setHistoryParty] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, payRes] = await Promise.all([
        supabase
          .from('hakedis_reports')
          .select('*')
          .eq('project_id', projectId)
          .eq('hakedis_direction', direction)
          .order('period_index', { ascending: true }),
        supabase
          .from('hakedis_payments')
          .select('*')
          .eq('project_id', projectId)
          .eq('direction', direction)
          .order('payment_date', { ascending: false }),
      ]);
      if (repRes.error) {
        setMsg(`Veritabanı notu: ${repRes.error.message} (011_hakedis_phase2_schema.sql uygulanmış olmalıdır.)`);
        setRows([]);
      } else {
        setRows((repRes.data ?? []) as ReportRow[]);
      }
      setPayments((payRes.data ?? []) as HakedisPaymentRow[]);
    } finally {
      setLoading(false);
    }
  }, [projectId, direction]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Aynı sözleşme / taraf için önceki dönem kümülatif hesaplaması
  const enrichedRows = useMemo(() => {
    const runningByKey = new Map<string, number>();
    return rows.map((r) => {
      const key = r.contract_id || r.contract_no || (isIncome ? r.employer_name : r.contractor_name) || r.id;
      const prevAmt = runningByKey.get(key) ?? 0;
      const currWork = Number(r.gross_amount || 0) - Number(r.price_diff_amount || 0) - Number(r.extra_work_amount || 0) + Number(r.deduction_work_amount || 0);
      const calc = calcBidirectionalHakedis({
        hakedis_direction: direction,
        prev_amount: prevAmt,
        curr_amount: currWork,
        price_diff_amount: r.price_diff_amount,
        extra_work_amount: r.extra_work_amount,
        deduction_work_amount: r.deduction_work_amount,
        kdv_rate: r.kdv_rate,
        tevkifat_rate: r.tevkifat_rate,
        advance_rate: r.advance_rate,
        collateral_rate: r.collateral_rate,
        stopaj_rate: r.stopaj_rate,
        barter_rate: r.barter_rate,
        material_offset_amount: r.material_offset_amount,
        labor_offset_amount: r.labor_offset_amount,
        penalty_amount: r.penalty_amount,
        other_tax_amount: r.other_tax_amount,
        invoice_amount: r.invoice_amount,
        collected_or_paid_amount: r.collected_or_paid_amount,
        due_date: r.due_date,
      });
      runningByKey.set(key, calc.cumulativeWorkAmount);
      return { row: r, calc };
    });
  }, [rows, direction, isIncome]);

  const filtered = useMemo(() => {
    return enrichedRows.filter(({ row, calc }) => {
      const party = (isIncome ? row.employer_name : row.contractor_name).toLowerCase();
      if (partyFilter && !party.includes(partyFilter.toLowerCase()) && !row.report_no.toLowerCase().includes(partyFilter.toLowerCase())) {
        return false;
      }
      if (statusFilter !== 'all' && calc.maturityStatus !== statusFilter) return false;
      return true;
    });
  }, [enrichedRows, partyFilter, statusFilter, isIncome]);

  const kpis = useMemo(() => {
    let totalGross = 0;
    let totalNet = 0;
    let totalInvoiced = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let overdueCount = 0;
    for (const { row, calc } of enrichedRows) {
      totalGross = roundMoney(totalGross + calc.grossAmount);
      totalNet = roundMoney(totalNet + calc.netAmount);
      totalInvoiced = roundMoney(totalInvoiced + Number(row.invoice_amount || 0));
      totalPaid = roundMoney(totalPaid + Number(row.collected_or_paid_amount || 0));
      totalRemaining = roundMoney(totalRemaining + calc.remainingBalance);
      if (calc.isOverdue) overdueCount += 1;
    }
    return { totalGross, totalNet, totalInvoiced, totalPaid, totalRemaining, overdueCount };
  }, [enrichedRows]);

  const formPreview = useMemo(() => {
    return calcBidirectionalHakedis({
      hakedis_direction: direction,
      prev_amount: 0,
      curr_amount: form.curr_amount,
      price_diff_amount: form.price_diff_amount,
      extra_work_amount: form.extra_work_amount,
      deduction_work_amount: form.deduction_work_amount,
      kdv_rate: form.kdv_rate,
      tevkifat_rate: form.tevkifat_rate,
      advance_rate: form.advance_rate,
      collateral_rate: form.collateral_rate,
      stopaj_rate: form.stopaj_rate,
      barter_rate: form.barter_rate,
      material_offset_amount: form.material_offset_amount,
      labor_offset_amount: form.labor_offset_amount,
      penalty_amount: form.penalty_amount,
      other_tax_amount: form.other_tax_amount,
      invoice_amount: form.invoice_amount,
      collected_or_paid_amount: 0,
      due_date: form.due_date || null,
    });
  }, [form, direction]);

  const relevantContracts = useMemo(() => {
    const exact = contracts.filter((c) => (c.contract_direction || 'gider') === direction);
    return exact.length > 0 ? exact : contracts;
  }, [contracts, direction]);

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm(direction, projectId, rows.length + 1));
    setFormOpen(true);
  };

  const openEdit = (r: ReportRow) => {
    setEditingId(r.id);
    const currWork = roundMoney(
      Number(r.gross_amount || 0) -
        Number(r.price_diff_amount || 0) -
        Number(r.extra_work_amount || 0) +
        Number(r.deduction_work_amount || 0)
    );
    setForm({
      project_id: r.project_id,
      report_no: r.report_no,
      period_index: r.period_index,
      contract_id: r.contract_id || '',
      contract_no: r.contract_no || '',
      employer_name: r.employer_name || '',
      contractor_name: r.contractor_name || '',
      work_name: r.work_name || '',
      work_group: r.work_group || '',
      contract_amount: Number(r.contract_amount || 0),
      manufacturing_period: r.manufacturing_period || '',
      issue_date: r.issue_date || '',
      due_date: r.due_date || '',
      curr_amount: Math.max(0, currWork),
      price_diff_amount: Number(r.price_diff_amount || 0),
      extra_work_amount: Number(r.extra_work_amount || 0),
      deduction_work_amount: Number(r.deduction_work_amount || 0),
      kdv_rate: Number(r.kdv_rate ?? 20),
      tevkifat_rate: Number(r.tevkifat_rate ?? 0),
      advance_rate: Number(r.advance_rate ?? 0),
      advance_given: Number(r.advance_given ?? 0),
      collateral_rate: Number(r.collateral_rate ?? 0),
      stopaj_rate: Number(r.stopaj_rate ?? 0),
      barter_rate: Number(r.barter_rate ?? 0),
      material_offset_amount: Number(r.material_offset_amount ?? 0),
      labor_offset_amount: Number(r.labor_offset_amount ?? 0),
      penalty_amount: Number(r.penalty_amount ?? 0),
      other_tax_amount: Number(r.other_tax_amount ?? 0),
      invoice_no: r.invoice_no || '',
      invoice_date: r.invoice_date || '',
      invoice_amount: Number(r.invoice_amount ?? 0),
      accounting_ref: r.accounting_ref || '',
      bank_account_ref: r.bank_account_ref || '',
      status_note: r.status_note || '',
    });
    setFormOpen(true);
  };

  const applyContractDefaults = (cid: string) => {
    const c = contracts.find((x) => x.id === cid);
    if (!c) {
      setForm((f) => ({ ...f, contract_id: '' }));
      return;
    }
    setForm((f) => ({
      ...f,
      contract_id: c.id,
      contract_no: c.contract_no,
      employer_name: c.employer_name || f.employer_name,
      contractor_name: c.subcontractor_name || c.contractor_name || f.contractor_name,
      work_name: c.name || f.work_name,
      contract_amount: Number(c.current_amount || 0),
      kdv_rate: Number(c.kdv_rate ?? f.kdv_rate),
      advance_given: Number(c.advance_amount ?? 0),
      advance_rate: Number(c.advance_deduction_rate ?? 0),
      collateral_rate: Number(c.cash_bond_rate ?? f.collateral_rate),
    }));
  };

  const saveRecord = async () => {
    if (!permissions.canCreate && !editingId) {
      setMsg('Yeni hakediş oluşturma yetkiniz bulunmuyor.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        project_id: projectId,
        contract_id: form.contract_id || null,
        hakedis_direction: direction,
        report_no: form.report_no.trim() || (isIncome ? 'GHK-01' : 'THK-01'),
        period_index: Math.min(15, Math.max(1, Number(form.period_index || 1))),
        contract_no: form.contract_no,
        employer_name: form.employer_name,
        contractor_name: form.contractor_name,
        work_name: form.work_name,
        work_group: form.work_group,
        contract_amount: Number(form.contract_amount || 0),
        manufacturing_period: form.manufacturing_period,
        issue_date: form.issue_date || null,
        due_date: form.due_date || null,
        kdv_rate: Number(form.kdv_rate || 0),
        tevkifat_rate: Number(form.tevkifat_rate || 0),
        advance_given: Number(form.advance_given || 0),
        advance_rate: Number(form.advance_rate || 0),
        collateral_rate: Number(form.collateral_rate || 0),
        stopaj_rate: Number(form.stopaj_rate || 0),
        barter_rate: Number(form.barter_rate || 0),
        price_diff_amount: Number(form.price_diff_amount || 0),
        extra_work_amount: Number(form.extra_work_amount || 0),
        deduction_work_amount: Number(form.deduction_work_amount || 0),
        material_offset_amount: Number(form.material_offset_amount || 0),
        labor_offset_amount: Number(form.labor_offset_amount || 0),
        penalty_amount: Number(form.penalty_amount || 0),
        other_tax_amount: Number(form.other_tax_amount || 0),
        gross_amount: formPreview.grossAmount,
        net_payable_amount: formPreview.netAmount,
        invoice_no: form.invoice_no,
        invoice_date: form.invoice_date || null,
        invoice_amount: Number(form.invoice_amount || 0),
        accounting_ref: form.accounting_ref,
        bank_account_ref: form.bank_account_ref,
        status_note: form.status_note,
        prepared_by: profile.full_name || profile.email,
      };

      const res = editingId
        ? await supabase.from('hakedis_reports').update(payload).eq('id', editingId)
        : await supabase.from('hakedis_reports').insert(payload);

      if (res.error) throw res.error;
      setFormOpen(false);
      setMsg(`${payload.report_no} (${isIncome ? 'Gelir' : 'Gider'} hakedişi) kaydedildi.`);
      await loadData();
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: ReportRow) => {
    if (!permissions.canDelete) {
      setMsg('Silme yetkiniz bulunmuyor.');
      return;
    }
    if (!window.confirm(`${r.report_no} kaydını silmek istediğinize emin misiniz?`)) return;
    const { error } = await supabase.from('hakedis_reports').delete().eq('id', r.id);
    if (error) setMsg(`Silme hatası: ${error.message}`);
    else {
      setMsg(`${r.report_no} silindi.`);
      await loadData();
    }
  };

  const savePartialPayment = async () => {
    if (!payModalRow || Number(payForm.amount) <= 0) return;
    setSaving(true);
    try {
      const party = isIncome ? payModalRow.employer_name : payModalRow.contractor_name;
      const { error: pErr } = await supabase.from('hakedis_payments').insert({
        project_id: projectId,
        hakedis_report_id: payModalRow.id,
        contract_id: payModalRow.contract_id,
        direction,
        party_name: party,
        invoice_no: payForm.invoice_no || payModalRow.invoice_no || '',
        payment_type: isIncome ? 'tahsilat' : 'odeme',
        payment_method: payForm.payment_method,
        payment_date: payForm.payment_date,
        due_date: payModalRow.due_date || null,
        amount: Number(payForm.amount),
        bank_ref: payForm.bank_ref,
        accounting_voucher_no: payForm.accounting_voucher_no,
        notes: payForm.notes,
        created_by: profile.full_name || profile.email,
      });
      if (pErr) throw pErr;

      const newTotal = roundMoney(Number(payModalRow.collected_or_paid_amount || 0) + Number(payForm.amount));
      const { error: uErr } = await supabase
        .from('hakedis_reports')
        .update({
          collected_or_paid_amount: newTotal,
          last_payment_date: payForm.payment_date,
        })
        .eq('id', payModalRow.id);
      if (uErr) throw uErr;

      setPayModalRow(null);
      setMsg(
        `${payModalRow.report_no} için ${fmtCurrencyTR(Number(payForm.amount))} ${
          isIncome ? 'kısmi tahsilat' : 'kısmi ödeme'
        } kaydedildi.`
      );
      await loadData();
    } catch (err) {
      setMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const partyHistoryRows = useMemo(() => {
    if (!historyParty) return [];
    return enrichedRows.filter(({ row }) =>
      (isIncome ? row.employer_name : row.contractor_name) === historyParty
    );
  }, [historyParty, enrichedRows, isIncome]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Widget index={0} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {isIncome ? 'Brüt Gelir Hakedişi (Tahakkuk)' : 'Brüt Gider Hakedişi (Tahakkuk)'}
          </p>
          <p className="mt-1 text-lg font-bold text-zinc-900">{fmtCurrencyTR(kpis.totalGross)}</p>
        </Widget>
        <Widget index={1} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {isIncome ? 'Net Alacak (KDV/Kesinti Sonrası)' : 'Net Ödenecek (Kesinti Sonrası)'}
          </p>
          <p className="mt-1 text-lg font-bold text-zinc-900">{fmtCurrencyTR(kpis.totalNet)}</p>
        </Widget>
        <Widget index={2} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {isIncome ? 'Kesilen Fatura Toplamı' : 'Gelen Fatura Toplamı'}
          </p>
          <p className="mt-1 text-lg font-bold text-blue-700">{fmtCurrencyTR(kpis.totalInvoiced)}</p>
        </Widget>
        <Widget index={3} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {isIncome ? 'Tahsil Edilen (Nakit)' : 'Ödenen (Nakit)'}
          </p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{fmtCurrencyTR(kpis.totalPaid)}</p>
        </Widget>
        <Widget index={4} className="p-4">
          <p className="text-[11px] font-medium text-zinc-500">
            {isIncome ? 'Kalan Alacak' : 'Kalan Borç'}
          </p>
          <p className="mt-1 text-lg font-bold text-amber-700">{fmtCurrencyTR(kpis.totalRemaining)}</p>
          {kpis.overdueCount > 0 && (
            <p className="mt-0.5 text-[10px] font-semibold text-red-600">{kpis.overdueCount} adet vadesi geçmiş</p>
          )}
        </Widget>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-semibold hover:underline">
            Kapat
          </button>
        </div>
      )}

      <Widget index={1} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={isIncome ? MoneyReceiveSquareIcon : MoneySendSquareIcon} size={15} />}
          tint={isIncome ? 'green' : 'orange'}
          title={isIncome ? 'Gelir Hakedişleri (İşveren)' : 'Gider Hakedişleri (Taşeron)'}
          subtitle={
            isIncome
              ? 'Tahakkuk, fatura, kısmi tahsilat ve kalan alacak takibi'
              : 'Avans, teminat, malzeme/işçilik mahsubu, ceza, gelen fatura ve kısmi ödeme takibi'
          }
          extra={
            <Button size="sm" onClick={openNew}>
              <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
              {isIncome ? 'Yeni Gelir Hakedişi' : 'Yeni Gider Hakedişi'}
            </Button>
          }
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={partyFilter}
            onChange={(e) => setPartyFilter(e.target.value)}
            placeholder={isIncome ? 'İşveren veya hakediş no ara...' : 'Taşeron veya hakediş no ara...'}
            className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs outline-none focus:border-zinc-400"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs"
          >
            <option value="all">Tüm Vadeler</option>
            <option value="gecikti">Vadesi Geçen</option>
            <option value="vadesinde">Vadesinde</option>
            <option value="beklemede">Vade Tanımsız</option>
            <option value="kapandi">Kapandı</option>
          </select>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold text-zinc-500">
                <th className="py-2 pr-2">Hakediş / Dönem</th>
                <th className="py-2 pr-2">{isIncome ? 'İşveren' : 'Taşeron'}</th>
                <th className="py-2 pr-2">Sözleşme / Grup</th>
                <th className="py-2 pr-2 text-right">Önceki</th>
                <th className="py-2 pr-2 text-right">Bu Dönem Brüt</th>
                <th className="py-2 pr-2 text-right">Kümülatif</th>
                <th className="py-2 pr-2 text-right">Kesinti</th>
                <th className="py-2 pr-2 text-right">{isIncome ? 'Net Alacak' : 'Net Ödenecek'}</th>
                <th className="py-2 pr-2 text-right">Fatura</th>
                <th className="py-2 pr-2 text-right">{isIncome ? 'Tahsil Edilen' : 'Ödenen'}</th>
                <th className="py-2 pr-2 text-right">{isIncome ? 'Kalan Alacak' : 'Kalan Borç'}</th>
                <th className="py-2 pr-2">Vade</th>
                <th className="py-2 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-zinc-400">
                    Yükleniyor...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-zinc-400">
                    Henüz {isIncome ? 'gelir' : 'gider'} hakedişi kaydı bulunmuyor.
                  </td>
                </tr>
              ) : (
                filtered.map(({ row, calc }) => {
                  const party = isIncome ? row.employer_name : row.contractor_name;
                  return (
                    <tr key={row.id} className="border-b border-zinc-100 hover:bg-zinc-50/70">
                      <td className="py-2.5 pr-2">
                        <div className="font-semibold text-zinc-900">{row.report_no}</div>
                        <div className="text-[10px] text-zinc-500">{row.manufacturing_period || `Dönem ${row.period_index}`}</div>
                      </td>
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => setHistoryParty(party || 'Tanımsız')}
                          className="text-left font-medium text-blue-700 hover:underline"
                          title="Geçmiş hakedişleri görüntüle"
                        >
                          {party || '—'}
                        </button>
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="text-zinc-800">{row.contract_no || '—'}</div>
                        <div className="text-[10px] text-zinc-500">{row.work_group || row.work_name || '—'}</div>
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums text-zinc-600">{fmtCurrencyTR(calc.prevAmount)}</td>
                      <td className="py-2.5 pr-2 text-right tabular-nums font-medium text-zinc-900">{fmtCurrencyTR(calc.grossAmount)}</td>
                      <td className="py-2.5 pr-2 text-right tabular-nums text-zinc-700">{fmtCurrencyTR(calc.cumulativeWorkAmount)}</td>
                      <td className="py-2.5 pr-2 text-right tabular-nums text-red-600">{fmtCurrencyTR(calc.totalDeductions)}</td>
                      <td className="py-2.5 pr-2 text-right tabular-nums font-semibold text-zinc-900">{fmtCurrencyTR(calc.netAmount)}</td>
                      <td className="py-2.5 pr-2 text-right tabular-nums">
                        <div className="text-zinc-800">{row.invoice_amount > 0 ? fmtCurrencyTR(row.invoice_amount) : '—'}</div>
                        {row.invoice_no && <div className="text-[10px] text-zinc-500">{row.invoice_no}</div>}
                        {Math.abs(calc.invoiceDiff) > 0.01 && (
                          <div className="text-[10px] font-semibold text-amber-600">Fark: {fmtCurrencyTR(calc.invoiceDiff)}</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums text-emerald-700 font-medium">
                        {fmtCurrencyTR(row.collected_or_paid_amount)}
                        {row.last_payment_date && <div className="text-[10px] text-zinc-400">{fmtDateTR(row.last_payment_date)}</div>}
                      </td>
                      <td className="py-2.5 pr-2 text-right tabular-nums font-semibold text-amber-700">
                        {fmtCurrencyTR(calc.remainingBalance)}
                      </td>
                      <td className="py-2.5 pr-2">
                        {calc.maturityStatus === 'kapandi' && <Badge className="bg-emerald-600 text-white">Kapandı</Badge>}
                        {calc.maturityStatus === 'gecikti' && (
                          <Badge className="bg-red-600 text-white">
                            <HugeiconsIcon icon={Alert02Icon} size={11} className="mr-1" />
                            {calc.overdueDays}g gecikti
                          </Badge>
                        )}
                        {calc.maturityStatus === 'vadesinde' && <Badge className="bg-blue-600 text-white">{fmtDateTR(row.due_date)}</Badge>}
                        {calc.maturityStatus === 'beklemede' && <Badge className="bg-zinc-500 text-white">Bekliyor</Badge>}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPayModalRow(row);
                              setPayForm({
                                amount: calc.remainingBalance > 0 ? calc.remainingBalance : 0,
                                payment_date: new Date().toISOString().slice(0, 10),
                                payment_method: 'Havale / EFT',
                                invoice_no: row.invoice_no || '',
                                bank_ref: '',
                                accounting_voucher_no: '',
                                notes: '',
                              });
                            }}
                          >
                            {isIncome ? 'Tahsilat' : 'Ödeme'}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openEdit(row)}>
                            Düzenle
                          </Button>
                          {permissions.canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(row)}
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              title="Sil"
                            >
                              <HugeiconsIcon icon={Delete01Icon} size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Widget>

      {/* Son Tahsilat / Ödeme Hareketleri */}
      <Widget index={2} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={Invoice01Icon} size={15} />}
          tint="blue"
          title={isIncome ? 'Kısmi Tahsilat Hareketleri' : 'Kısmi Ödeme Hareketleri'}
          subtitle="Banka ve muhasebe fiş referanslarıyla kaydedilen nakit hareketleri"
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold text-zinc-500">
                <th className="py-2 pr-2">Tarih</th>
                <th className="py-2 pr-2">{isIncome ? 'İşveren' : 'Taşeron'}</th>
                <th className="py-2 pr-2">Fatura No</th>
                <th className="py-2 pr-2">Yöntem</th>
                <th className="py-2 pr-2">Banka / Muhasebe Ref</th>
                <th className="py-2 text-right">Tutar</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-zinc-400">
                    Kayıtlı {isIncome ? 'tahsilat' : 'ödeme'} hareketi yok.
                  </td>
                </tr>
              ) : (
                payments.slice(0, 15).map((p) => (
                  <tr key={p.id} className="border-b border-zinc-100">
                    <td className="py-2 pr-2">{fmtDateTR(p.payment_date)}</td>
                    <td className="py-2 pr-2 font-medium text-zinc-800">{p.party_name || '—'}</td>
                    <td className="py-2 pr-2">{p.invoice_no || '—'}</td>
                    <td className="py-2 pr-2">{p.payment_method}</td>
                    <td className="py-2 pr-2 text-zinc-500">
                      {[p.bank_ref, p.accounting_voucher_no].filter(Boolean).join(' / ') || '—'}
                    </td>
                    <td className="py-2 text-right font-semibold text-emerald-700">{fmtCurrencyTR(p.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Widget>

      {/* Oluştur / Düzenle Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        panelClassName="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">
            {editingId
              ? `${isIncome ? 'Gelir' : 'Gider'} Hakedişini Düzenle`
              : `Yeni ${isIncome ? 'Gelir Hakedişi (İşveren)' : 'Gider Hakedişi (Taşeron)'}`}
          </h3>
          <button type="button" onClick={() => setFormOpen(false)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-[11px] font-medium text-zinc-600">
              Sözleşme Seçimi
              <select
                value={form.contract_id}
                onChange={(e) => applyContractDefaults(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                <option value="">Manuel / Bağlantısız</option>
                {relevantContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contract_no} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Hakediş No
              <input
                value={form.report_no}
                onChange={(e) => setForm({ ...form, report_no: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Dönem Sıra (1–15)
              <input
                type="number"
                min={1}
                max={15}
                value={form.period_index}
                onChange={(e) => setForm({ ...form, period_index: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              {isIncome ? 'İşveren Adı' : 'Taşeron Adı'}
              <input
                value={isIncome ? form.employer_name : form.contractor_name}
                onChange={(e) =>
                  setForm(
                    isIncome
                      ? { ...form, employer_name: e.target.value }
                      : { ...form, contractor_name: e.target.value }
                  )
                }
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Proje
              <input
                readOnly
                value={projectName || projectId}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-600"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              İş Grubu
              <input
                value={form.work_group}
                onChange={(e) => setForm({ ...form, work_group: e.target.value })}
                placeholder="Betonarme, Kaba Yapı..."
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Hakediş Dönemi
              <input
                value={form.manufacturing_period}
                onChange={(e) => setForm({ ...form, manufacturing_period: e.target.value })}
                placeholder="2026-12"
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Düzenlenme Tarihi
              <input
                type="date"
                value={form.issue_date}
                onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Vade Tarihi
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
          </div>

          <Card className="p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              İmalat ve Brüt Tutar (KDV Hariç)
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-[11px] text-zinc-600">
                Bu Dönem İmalat
                <input
                  type="number"
                  step="0.01"
                  value={form.curr_amount}
                  onChange={(e) => setForm({ ...form, curr_amount: Number(e.target.value) })}
                  className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs"
                />
              </label>
              <label className="text-[11px] text-zinc-600">
                Fiyat Farkı
                <input
                  type="number"
                  step="0.01"
                  value={form.price_diff_amount}
                  onChange={(e) => setForm({ ...form, price_diff_amount: Number(e.target.value) })}
                  className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs"
                />
              </label>
              <label className="text-[11px] text-zinc-600">
                İlave İşler
                <input
                  type="number"
                  step="0.01"
                  value={form.extra_work_amount}
                  onChange={(e) => setForm({ ...form, extra_work_amount: Number(e.target.value) })}
                  className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs"
                />
              </label>
              <label className="text-[11px] text-zinc-600">
                Eksiltmeler (-)
                <input
                  type="number"
                  step="0.01"
                  value={form.deduction_work_amount}
                  onChange={(e) => setForm({ ...form, deduction_work_amount: Number(e.target.value) })}
                  className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs"
                />
              </label>
            </div>
          </Card>

          <Card className="p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Vergi ve Kesintiler
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-[11px] text-zinc-600">
                KDV (%)
                <input type="number" value={form.kdv_rate} onChange={(e) => setForm({ ...form, kdv_rate: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                KDV Tevkifat (%)
                <input type="number" value={form.tevkifat_rate} onChange={(e) => setForm({ ...form, tevkifat_rate: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Avans Mahsubu (%)
                <input type="number" value={form.advance_rate} onChange={(e) => setForm({ ...form, advance_rate: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Teminat Kesintisi (%)
                <input type="number" value={form.collateral_rate} onChange={(e) => setForm({ ...form, collateral_rate: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Malzeme Mahsubu (TL)
                <input type="number" value={form.material_offset_amount} onChange={(e) => setForm({ ...form, material_offset_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                İşçilik / Sözl. Kesinti (TL)
                <input type="number" value={form.labor_offset_amount} onChange={(e) => setForm({ ...form, labor_offset_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Ceza Kesintisi (TL)
                <input type="number" value={form.penalty_amount} onChange={(e) => setForm({ ...form, penalty_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Diğer Vergi / Kesinti (TL)
                <input type="number" value={form.other_tax_amount} onChange={(e) => setForm({ ...form, other_tax_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
            </div>
          </Card>

          <Card className="p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              {isIncome ? 'Kesilen Fatura ve Muhasebe' : 'Gelen Fatura ve Muhasebe'}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-[11px] text-zinc-600">
                Fatura No
                <input value={form.invoice_no} onChange={(e) => setForm({ ...form, invoice_no: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Fatura Tarihi
                <input type="date" value={form.invoice_date} onChange={(e) => setForm({ ...form, invoice_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Fatura Tutarı (TL)
                <input type="number" step="0.01" value={form.invoice_amount} onChange={(e) => setForm({ ...form, invoice_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
              <label className="text-[11px] text-zinc-600">
                Muhasebe / Banka Ref
                <input value={form.accounting_ref} onChange={(e) => setForm({ ...form, accounting_ref: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" />
              </label>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-xs text-white">
            <div>
              <span className="text-zinc-400">Brüt:</span> <strong>{fmtCurrencyTR(formPreview.grossAmount)}</strong>
              <span className="mx-2 text-zinc-600">|</span>
              <span className="text-zinc-400">KDV:</span> <strong>{fmtCurrencyTR(formPreview.kdvAmount)}</strong>
              <span className="mx-2 text-zinc-600">|</span>
              <span className="text-zinc-400">Tevkifat:</span> <strong>-{fmtCurrencyTR(formPreview.tevkifatAmount)}</strong>
              <span className="mx-2 text-zinc-600">|</span>
              <span className="text-zinc-400">Kesinti:</span> <strong>-{fmtCurrencyTR(formPreview.totalDeductions)}</strong>
            </div>
            <div className="text-sm font-bold text-amber-400">
              {isIncome ? 'Net Alacak: ' : 'Net Ödenecek: '}
              {fmtCurrencyTR(formPreview.netAmount)}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              İptal
            </Button>
            <Button onClick={saveRecord} disabled={saving}>
              <HugeiconsIcon icon={CheckmarkBadge01Icon} size={14} className="mr-1.5" />
              {saving ? 'Kaydediliyor...' : 'Kaydet'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Kısmi Tahsilat / Ödeme Modal */}
      <Modal
        open={Boolean(payModalRow)}
        onClose={() => setPayModalRow(null)}
        panelClassName="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">
            {`${payModalRow?.report_no ?? ''} — ${isIncome ? 'Kısmi Tahsilat Kaydı' : 'Kısmi Ödeme Kaydı'}`}
          </h3>
          <button type="button" onClick={() => setPayModalRow(null)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[11px] font-medium text-zinc-600">
              Tutar (TL)
              <input
                type="number"
                step="0.01"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              {isIncome ? 'Tahsilat Tarihi' : 'Ödeme Tarihi'}
              <input
                type="date"
                value={payForm.payment_date}
                onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Yöntem
              <select
                value={payForm.payment_method}
                onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
              >
                <option>Havale / EFT</option>
                <option>Çek</option>
                <option>Nakit</option>
                <option>Mahsup / Barter</option>
              </select>
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Fatura No
              <input
                value={payForm.invoice_no}
                onChange={(e) => setPayForm({ ...payForm, invoice_no: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Banka Ref / Dekont
              <input
                value={payForm.bank_ref}
                onChange={(e) => setPayForm({ ...payForm, bank_ref: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
            <label className="text-[11px] font-medium text-zinc-600">
              Muhasebe Fiş No
              <input
                value={payForm.accounting_voucher_no}
                onChange={(e) => setPayForm({ ...payForm, accounting_voucher_no: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
              />
            </label>
          </div>
          <label className="block text-[11px] font-medium text-zinc-600">
            Not
            <input
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayModalRow(null)}>
              İptal
            </Button>
            <Button onClick={savePartialPayment} disabled={saving || payForm.amount <= 0}>
              {saving ? 'Kaydediliyor...' : 'Kaydet'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Taraf Bazlı Geçmiş Hakediş Modal */}
      <Modal
        open={Boolean(historyParty)}
        onClose={() => setHistoryParty(null)}
        panelClassName="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">{`${historyParty ?? ''} — Geçmiş Hakedişler`}</h3>
          <button type="button" onClick={() => setHistoryParty(null)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                <th className="py-2 pr-2">No</th>
                <th className="py-2 pr-2">Dönem</th>
                <th className="py-2 pr-2 text-right">Brüt</th>
                <th className="py-2 pr-2 text-right">Net</th>
                <th className="py-2 pr-2 text-right">{isIncome ? 'Tahsil' : 'Ödenen'}</th>
                <th className="py-2 text-right">Kalan</th>
              </tr>
            </thead>
            <tbody>
              {partyHistoryRows.map(({ row, calc }) => (
                <tr key={row.id} className="border-b border-zinc-100">
                  <td className="py-2 pr-2 font-semibold">{row.report_no}</td>
                  <td className="py-2 pr-2">{row.manufacturing_period || `Dönem ${row.period_index}`}</td>
                  <td className="py-2 pr-2 text-right">{fmtCurrencyTR(calc.grossAmount)}</td>
                  <td className="py-2 pr-2 text-right">{fmtCurrencyTR(calc.netAmount)}</td>
                  <td className="py-2 pr-2 text-right text-emerald-700">{fmtCurrencyTR(row.collected_or_paid_amount)}</td>
                  <td className="py-2 text-right text-amber-700 font-semibold">{fmtCurrencyTR(calc.remainingBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
