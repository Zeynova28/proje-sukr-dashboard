'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, CheckmarkBadge01Icon, Package01Icon } from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import type { ErpContract, RolePermissions } from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, fmtDateTR, roundMoney } from '@/lib/sozlesmePozCalc';
import {
  calcMaterialIssueMetrics,
  type SubcontractorMaterialIssue,
} from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Widget, WidgetHeader } from '@/components/ui/widget';

interface MaterialOffsetModuleProps {
  projectId: string;
  contracts: ErpContract[];
  profile: Profile;
  permissions: RolePermissions;
}

const STATUS_BADGE: Record<SubcontractorMaterialIssue['offset_status'], { label: string; cls: string }> = {
  bekliyor: { label: 'Bekliyor', cls: 'bg-zinc-500 text-white' },
  oneri: { label: 'Mahsup Önerisi', cls: 'bg-amber-600 text-white' },
  onaylandi: { label: 'Onaylandı', cls: 'bg-blue-600 text-white' },
  mahsup_edildi: { label: 'Mahsup Edildi', cls: 'bg-emerald-600 text-white' },
  reddedildi: { label: 'Reddedildi', cls: 'bg-red-600 text-white' },
  iade: { label: 'İade Edildi', cls: 'bg-zinc-700 text-white' },
};

export function MaterialOffsetModule({
  projectId,
  contracts,
  profile,
  permissions,
}: MaterialOffsetModuleProps) {
  const [rows, setRows] = useState<SubcontractorMaterialIssue[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    contract_id: '',
    material_name: '',
    unit: 'adet',
    issued_qty: 0,
    returned_qty: 0,
    unit_cost: 0,
    issue_date: new Date().toISOString().slice(0, 10),
    received_by: '',
    subcontractor_name: '',
    work_group: '',
    poz_no: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const { data } = await supabase
      .from('subcontractor_material_issues')
      .select('*')
      .eq('project_id', projectId)
      .order('issue_date', { ascending: false });
    setRows((data ?? []) as SubcontractorMaterialIssue[]);
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = useMemo(() => {
    let pendingAmount = 0;
    let appliedAmount = 0;
    for (const r of rows) {
      const m = calcMaterialIssueMetrics(r);
      if (r.offset_status === 'mahsup_edildi') appliedAmount = roundMoney(appliedAmount + m.totalCost);
      else if (r.offset_status === 'bekliyor' || r.offset_status === 'oneri' || r.offset_status === 'onaylandi') {
        pendingAmount = roundMoney(pendingAmount + m.totalCost);
      }
    }
    return { pendingAmount, appliedAmount };
  }, [rows]);

  const saveIssue = async () => {
    if (!form.material_name.trim() || !form.subcontractor_name.trim()) return;
    const { error } = await supabase.from('subcontractor_material_issues').insert({
      project_id: projectId,
      contract_id: form.contract_id || null,
      material_name: form.material_name,
      unit: form.unit,
      issued_qty: Number(form.issued_qty || 0),
      returned_qty: Number(form.returned_qty || 0),
      unit_cost: Number(form.unit_cost || 0),
      issue_date: form.issue_date,
      received_by: form.received_by,
      subcontractor_name: form.subcontractor_name,
      work_group: form.work_group,
      poz_no: form.poz_no,
      offset_status: 'oneri', // otomatik mahsup önerisi oluşturur, ancak onay olmadan kesinti yapmaz
      contract_clause_verified: false,
      notes: form.notes,
    });
    if (error) setMsg(`Hata: ${error.message}`);
    else {
      setOpen(false);
      setMsg('Malzeme çıkışı kaydedildi ve taşeron hakedişi için mahsup önerisi oluşturuldu (onay bekleniyor).');
      await loadData();
    }
  };

  const toggleContractVerify = async (r: SubcontractorMaterialIssue) => {
    await supabase
      .from('subcontractor_material_issues')
      .update({ contract_clause_verified: !r.contract_clause_verified })
      .eq('id', r.id);
    await loadData();
  };

  const approveAndApplyOffset = async (r: SubcontractorMaterialIssue) => {
    if (!permissions.canApprove) {
      setMsg('Mahsup onay yetkiniz bulunmuyor.');
      return;
    }
    if (!r.contract_clause_verified) {
      setMsg('Kesinti uygulanmadan önce "Sözleşme Şartı Kontrol Edildi" kutucuğu işaretlenmelidir.');
      return;
    }
    await supabase
      .from('subcontractor_material_issues')
      .update({
        offset_status: 'onaylandi',
        approved_by: profile.full_name || profile.email,
        approved_at: new Date().toISOString(),
      })
      .eq('id', r.id);
    setMsg(`${r.material_name} için mahsup onaylandı. Gider Hakedişi ekranından kesinti olarak yansıtılabilir.`);
    await loadData();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <strong>Kontrol Kuralı:</strong> Depodan taşerona verilen malzemeler otomatik olarak <strong>Mahsup Önerisi</strong> oluşturur; ancak <strong>onay</strong> ve <strong>sözleşme kontrolü</strong> yapılmadan hakedişten kesinti yapılmaz.
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Widget index={0} className="p-4">
          <p className="text-[11px] text-zinc-500">Mahsup Bekleyen / Önerilen Tutar</p>
          <p className="mt-1 text-lg font-bold text-amber-700">{fmtCurrencyTR(totals.pendingAmount)}</p>
        </Widget>
        <Widget index={1} className="p-4">
          <p className="text-[11px] text-zinc-500">Mahsup Edilmiş Tutar</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{fmtCurrencyTR(totals.appliedAmount)}</p>
        </Widget>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-semibold hover:underline">Kapat</button>
        </div>
      )}

      <Widget index={1} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={Package01Icon} size={15} />}
          tint="orange"
          title="Depo Çıkışı & Taşeron Malzeme Mahsubu"
          subtitle="Çıkış, iade, kullanılan miktar, birim maliyet ve onaylı mahsup takibi"
          extra={
            <Button size="sm" onClick={() => setOpen(true)}>
              <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
              Malzeme Çıkışı Ekle
            </Button>
          }
        />

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                <th className="py-2 pr-2">Malzeme</th>
                <th className="py-2 pr-2">Taşeron / Teslim Alan</th>
                <th className="py-2 pr-2">Tarih</th>
                <th className="py-2 pr-2 text-right">Çıkış</th>
                <th className="py-2 pr-2 text-right">İade</th>
                <th className="py-2 pr-2 text-right">Kullanılan</th>
                <th className="py-2 pr-2 text-right">Birim Maliyet</th>
                <th className="py-2 pr-2 text-right">Mahsup Tutarı</th>
                <th className="py-2 pr-2 text-center">Sözleşme Kontrol</th>
                <th className="py-2 text-right">Durum / İşlem</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={10} className="py-6 text-center text-zinc-400">Depodan taşerona malzeme çıkışı kaydı yok.</td></tr>
              ) : (
                rows.map((r) => {
                  const m = calcMaterialIssueMetrics(r);
                  const st = STATUS_BADGE[r.offset_status];
                  return (
                    <tr key={r.id} className="border-b border-zinc-100">
                      <td className="py-2 pr-2">
                        <div className="font-semibold text-zinc-900">{r.material_name}</div>
                        <div className="text-[10px] text-zinc-500">{r.work_group || '—'} {r.poz_no && `• ${r.poz_no}`}</div>
                      </td>
                      <td className="py-2 pr-2">
                        <div>{r.subcontractor_name}</div>
                        <div className="text-[10px] text-zinc-500">Teslim alan: {r.received_by || '—'}</div>
                      </td>
                      <td className="py-2 pr-2">{fmtDateTR(r.issue_date)}</td>
                      <td className="py-2 pr-2 text-right">{r.issued_qty} {r.unit}</td>
                      <td className="py-2 pr-2 text-right text-blue-700">{r.returned_qty} {r.unit}</td>
                      <td className="py-2 pr-2 text-right font-semibold">{m.usedQty} {r.unit}</td>
                      <td className="py-2 pr-2 text-right">{fmtCurrencyTR(r.unit_cost)}</td>
                      <td className="py-2 pr-2 text-right font-bold text-amber-700">{fmtCurrencyTR(m.totalCost)}</td>
                      <td className="py-2 pr-2 text-center">
                        <input
                          type="checkbox"
                          checked={r.contract_clause_verified}
                          onChange={() => toggleContractVerify(r)}
                          title="Sözleşmede malzeme mahsubu maddesi doğrulandı"
                        />
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Badge className={st.cls}>{st.label}</Badge>
                          {(r.offset_status === 'bekliyor' || r.offset_status === 'oneri') && (
                            <Button size="sm" variant="outline" onClick={() => approveAndApplyOffset(r)}>
                              <HugeiconsIcon icon={CheckmarkBadge01Icon} size={12} className="mr-1" />
                              Onayla
                            </Button>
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

      <Modal open={open} onClose={() => setOpen(false)} panelClassName="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-zinc-200">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-900">Depodan Taşerona Malzeme Çıkışı</h3>
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 text-[11px] text-zinc-600">
            Sözleşme
            <select
              value={form.contract_id}
              onChange={(e) => {
                const c = contracts.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  contract_id: e.target.value,
                  subcontractor_name: c?.subcontractor_name || c?.contractor_name || form.subcontractor_name,
                });
              }}
              className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs"
            >
              <option value="">Seçiniz (opsiyonel)</option>
              {contracts.map((c) => <option key={c.id} value={c.id}>{c.contract_no} — {c.name}</option>)}
            </select>
          </label>
          <label className="col-span-2 text-[11px] text-zinc-600">Malzeme Adı <input value={form.material_name} onChange={(e) => setForm({ ...form, material_name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Taşeron <input value={form.subcontractor_name} onChange={(e) => setForm({ ...form, subcontractor_name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Teslim Alan <input value={form.received_by} onChange={(e) => setForm({ ...form, received_by: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Çıkış Miktarı <input type="number" step="0.01" value={form.issued_qty} onChange={(e) => setForm({ ...form, issued_qty: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">İade Miktarı <input type="number" step="0.01" value={form.returned_qty} onChange={(e) => setForm({ ...form, returned_qty: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Birim Maliyet (TL) <input type="number" step="0.01" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Birim <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Teslim Tarihi <input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">İş Grubu <input value={form.work_group} onChange={(e) => setForm({ ...form, work_group: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={saveIssue}>Öneri Olarak Kaydet</Button>
        </div>
      </Modal>
    </div>
  );
}
