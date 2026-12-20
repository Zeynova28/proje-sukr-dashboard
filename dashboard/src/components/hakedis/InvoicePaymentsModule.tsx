'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, BankIcon, Invoice01Icon } from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import { fmtCurrencyTR, fmtDateTR, roundMoney } from '@/lib/sozlesmePozCalc';
import type { HakedisDirection, HakedisPaymentRow } from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Widget, WidgetHeader } from '@/components/ui/widget';

interface ReportDiffRow {
  id: string;
  report_no: string;
  hakedis_direction: HakedisDirection;
  employer_name: string;
  contractor_name: string;
  net_payable_amount: number;
  gross_amount: number;
  kdv_rate: number;
  tevkifat_rate: number;
  invoice_no: string;
  invoice_date: string | null;
  invoice_amount: number;
  collected_or_paid_amount: number;
  due_date: string | null;
}

export function InvoicePaymentsModule({ projectId, profile }: { projectId: string; profile: Profile }) {
  const [reports, setReports] = useState<ReportDiffRow[]>([]);
  const [payments, setPayments] = useState<HakedisPaymentRow[]>([]);
  const [filterDir, setFilterDir] = useState<'all' | HakedisDirection>('all');
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    direction: 'gelir' as HakedisDirection,
    hakedis_report_id: '',
    party_name: '',
    invoice_no: '',
    invoice_date: new Date().toISOString().slice(0, 10),
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Havale / EFT',
    amount: 0,
    bank_ref: '',
    accounting_voucher_no: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const [rRes, pRes] = await Promise.all([
      supabase
        .from('hakedis_reports')
        .select('id,report_no,hakedis_direction,employer_name,contractor_name,net_payable_amount,gross_amount,kdv_rate,tevkifat_rate,invoice_no,invoice_date,invoice_amount,collected_or_paid_amount,due_date')
        .eq('project_id', projectId)
        .order('issue_date', { ascending: false }),
      supabase
        .from('hakedis_payments')
        .select('*')
        .eq('project_id', projectId)
        .order('payment_date', { ascending: false }),
    ]);
    setReports((rRes.data ?? []) as ReportDiffRow[]);
    setPayments((pRes.data ?? []) as HakedisPaymentRow[]);
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const diffList = useMemo(() => {
    return reports
      .filter((r) => filterDir === 'all' || r.hakedis_direction === filterDir)
      .map((r) => {
        const kdv = Number(r.gross_amount || 0) * (Number(r.kdv_rate || 0) / 100);
        const tev = kdv * (Number(r.tevkifat_rate || 0) / 100);
        const expectedInvoice = roundMoney(Number(r.gross_amount || 0) + kdv - tev);
        const invoiceDiff = Number(r.invoice_amount || 0) > 0 ? roundMoney(Number(r.invoice_amount) - expectedInvoice) : 0;
        const remaining = roundMoney(Math.max(0, Number(r.net_payable_amount || 0) - Number(r.collected_or_paid_amount || 0)));
        return { r, expectedInvoice, invoiceDiff, remaining };
      });
  }, [reports, filterDir]);

  const totals = useMemo(() => {
    let recRemaining = 0;
    let payRemaining = 0;
    let diffCount = 0;
    for (const d of diffList) {
      if (d.r.hakedis_direction === 'gelir') recRemaining = roundMoney(recRemaining + d.remaining);
      else payRemaining = roundMoney(payRemaining + d.remaining);
      if (Math.abs(d.invoiceDiff) > 0.01) diffCount += 1;
    }
    return { recRemaining, payRemaining, diffCount };
  }, [diffList]);

  const saveMovement = async () => {
    if (Number(form.amount) <= 0) return;
    const { error } = await supabase.from('hakedis_payments').insert({
      project_id: projectId,
      hakedis_report_id: form.hakedis_report_id || null,
      direction: form.direction,
      party_name: form.party_name,
      invoice_no: form.invoice_no,
      invoice_date: form.invoice_date || null,
      payment_type: form.direction === 'gelir' ? 'tahsilat' : 'odeme',
      payment_method: form.payment_method,
      payment_date: form.payment_date,
      amount: Number(form.amount),
      bank_ref: form.bank_ref,
      accounting_voucher_no: form.accounting_voucher_no,
      notes: form.notes,
      created_by: profile.full_name || profile.email,
    });
    if (error) setMsg(`Hata: ${error.message}`);
    else {
      if (form.hakedis_report_id) {
        const rep = reports.find((x) => x.id === form.hakedis_report_id);
        if (rep) {
          await supabase
            .from('hakedis_reports')
            .update({
              collected_or_paid_amount: roundMoney(Number(rep.collected_or_paid_amount || 0) + Number(form.amount)),
              last_payment_date: form.payment_date,
            })
            .eq('id', rep.id);
        }
      }
      setOpen(false);
      setMsg('Banka / muhasebe hareketi kaydedildi.');
      await loadData();
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Widget index={0} className="p-4">
          <p className="text-[11px] text-zinc-500">Kalan Alacak (İşveren)</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{fmtCurrencyTR(totals.recRemaining)}</p>
        </Widget>
        <Widget index={1} className="p-4">
          <p className="text-[11px] text-zinc-500">Kalan Borç (Taşeron)</p>
          <p className="mt-1 text-lg font-bold text-amber-700">{fmtCurrencyTR(totals.payRemaining)}</p>
        </Widget>
        <Widget index={2} className="p-4">
          <p className="text-[11px] text-zinc-500">Fatura - Hakediş Farkı Olan</p>
          <p className="mt-1 text-lg font-bold text-red-600">{totals.diffCount} kayıt</p>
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
          icon={<HugeiconsIcon icon={Invoice01Icon} size={15} />}
          tint="green"
          title="Fatura ve Hakediş Mutabakatı"
          subtitle="İşveren kesilen fatura / tahsilat ve taşeron gelen fatura / ödeme fark analizi"
          extra={
            <div className="flex gap-2">
              <select value={filterDir} onChange={(e) => setFilterDir(e.target.value as typeof filterDir)} className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs">
                <option value="all">Tümü</option>
                <option value="gelir">Gelir (İşveren)</option>
                <option value="gider">Gider (Taşeron)</option>
              </select>
              <Button size="sm" onClick={() => setOpen(true)}>
                <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
                Tahsilat / Ödeme Ekle
              </Button>
            </div>
          }
        />

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                <th className="py-2 pr-2">Yön / No</th>
                <th className="py-2 pr-2">Taraf</th>
                <th className="py-2 pr-2">Fatura No / Tarih</th>
                <th className="py-2 pr-2 text-right">Hakediş (KDV Dahil)</th>
                <th className="py-2 pr-2 text-right">Fatura Tutarı</th>
                <th className="py-2 pr-2 text-right">Fark</th>
                <th className="py-2 pr-2 text-right">Tahsil / Ödenen</th>
                <th className="py-2 text-right">Kalan</th>
              </tr>
            </thead>
            <tbody>
              {diffList.map(({ r, expectedInvoice, invoiceDiff, remaining }) => (
                <tr key={r.id} className="border-b border-zinc-100">
                  <td className="py-2 pr-2">
                    <Badge className={r.hakedis_direction === 'gelir' ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'}>
                      {r.hakedis_direction === 'gelir' ? 'Gelir' : 'Gider'}
                    </Badge>
                    <span className="ml-2 font-semibold">{r.report_no}</span>
                  </td>
                  <td className="py-2 pr-2">{r.hakedis_direction === 'gelir' ? r.employer_name : r.contractor_name}</td>
                  <td className="py-2 pr-2">{r.invoice_no || '—'} {r.invoice_date ? `(${fmtDateTR(r.invoice_date)})` : ''}</td>
                  <td className="py-2 pr-2 text-right">{fmtCurrencyTR(expectedInvoice)}</td>
                  <td className="py-2 pr-2 text-right">{r.invoice_amount > 0 ? fmtCurrencyTR(r.invoice_amount) : '—'}</td>
                  <td className={`py-2 pr-2 text-right font-semibold ${Math.abs(invoiceDiff) > 0.01 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {fmtCurrencyTR(invoiceDiff)}
                  </td>
                  <td className="py-2 pr-2 text-right text-emerald-700">{fmtCurrencyTR(r.collected_or_paid_amount)}</td>
                  <td className="py-2 text-right font-bold text-zinc-900">{fmtCurrencyTR(remaining)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Widget>

      <Widget index={2} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={BankIcon} size={15} />}
          tint="blue"
          title="Banka ve Muhasebe Hareket Kayıtları"
          subtitle="Tüm kısmi tahsilat, ödeme, banka dekont ve muhasebe fiş eşleşmeleri"
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                <th className="py-2 pr-2">Tarih</th>
                <th className="py-2 pr-2">Yön</th>
                <th className="py-2 pr-2">Taraf</th>
                <th className="py-2 pr-2">Banka Ref</th>
                <th className="py-2 pr-2">Muhasebe Fiş No</th>
                <th className="py-2 text-right">Tutar</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-zinc-100">
                  <td className="py-2 pr-2">{fmtDateTR(p.payment_date)}</td>
                  <td className="py-2 pr-2">
                    <Badge className={p.direction === 'gelir' ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'}>
                      {p.direction === 'gelir' ? 'Tahsilat' : 'Ödeme'}
                    </Badge>
                  </td>
                  <td className="py-2 pr-2">{p.party_name || '—'}</td>
                  <td className="py-2 pr-2">{p.bank_ref || '—'}</td>
                  <td className="py-2 pr-2">{p.accounting_voucher_no || '—'}</td>
                  <td className="py-2 text-right font-semibold">{fmtCurrencyTR(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Widget>

      <Modal open={open} onClose={() => setOpen(false)} panelClassName="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">Fatura / Banka Hareketi Ekle</h3>
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[11px] text-zinc-600">
            İşlem Yönü
            <select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value as HakedisDirection })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs">
              <option value="gelir">Tahsilat (Gelir)</option>
              <option value="gider">Ödeme (Gider)</option>
            </select>
          </label>
          <label className="text-[11px] text-zinc-600">
            Hakediş Bağlantısı
            <select value={form.hakedis_report_id} onChange={(e) => {
              const rep = reports.find((x) => x.id === e.target.value);
              setForm({
                ...form,
                hakedis_report_id: e.target.value,
                party_name: rep ? (rep.hakedis_direction === 'gelir' ? rep.employer_name : rep.contractor_name) : form.party_name,
                invoice_no: rep?.invoice_no || form.invoice_no,
              });
            }} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs">
              <option value="">Bağımsız</option>
              {reports.map((r) => <option key={r.id} value={r.id}>{r.report_no}</option>)}
            </select>
          </label>
          <label className="text-[11px] text-zinc-600">Taraf <input value={form.party_name} onChange={(e) => setForm({ ...form, party_name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Tutar (TL) <input type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Banka Ref <input value={form.bank_ref} onChange={(e) => setForm({ ...form, bank_ref: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Muhasebe Fiş No <input value={form.accounting_voucher_no} onChange={(e) => setForm({ ...form, accounting_voucher_no: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={saveMovement}>Kaydet</Button>
        </div>
      </Modal>
    </div>
  );
}
