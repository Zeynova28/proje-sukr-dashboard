'use client';

import { useCallback, useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, CheckmarkBadge01Icon, Shield01Icon } from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import type { ErpContract, RolePermissions } from '@/lib/sozlesmePozTypes';
import { fmtCurrencyTR, fmtDateTR } from '@/lib/sozlesmePozCalc';
import {
  FINAL_ACCOUNT_STAGE_LABELS,
  type ContractFinalAccount,
  type DefectItem,
  type FinalAccountStage,
} from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Widget, WidgetHeader } from '@/components/ui/widget';

const STAGES: FinalAccountStage[] = [
  'hazirlik',
  'gecici_kabul',
  'eksik_kusurlu',
  'is_tamamlama',
  'kesin_hesap',
  'son_hakedis',
  'kesin_kabul',
  'garanti_suresi',
  'teminat_iadesi',
  'kapatildi',
];

export function FinalAccountModule({
  projectId,
  contracts,
  profile,
  permissions,
}: {
  projectId: string;
  contracts: ErpContract[];
  profile: Profile;
  permissions: RolePermissions;
}) {
  const [selectedContractId, setSelectedContractId] = useState(contracts[0]?.id || '');
  const [record, setRecord] = useState<ContractFinalAccount | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [newDefect, setNewDefect] = useState({ title: '', block: '', cost_estimate: 0 });

  useEffect(() => {
    if (!selectedContractId && contracts[0]?.id) setSelectedContractId(contracts[0].id);
  }, [contracts, selectedContractId]);

  const loadRecord = useCallback(async () => {
    if (!selectedContractId) {
      setRecord(null);
      return;
    }
    const { data } = await supabase
      .from('contract_final_accounts')
      .select('*')
      .eq('contract_id', selectedContractId)
      .maybeSingle();

    if (data) {
      setRecord(data as ContractFinalAccount);
    } else {
      const c = contracts.find((x) => x.id === selectedContractId);
      setRecord({
        id: '',
        project_id: projectId,
        contract_id: selectedContractId,
        direction: (c?.contract_direction as 'gelir' | 'gider') || 'gider',
        stage: 'hazirlik',
        provisional_acceptance_date: null,
        defects_deadline: null,
        defects_list: [],
        completion_date: null,
        final_account_amount: Number(c?.current_amount || 0),
        final_hakedis_no: '',
        final_hakedis_amount: 0,
        remaining_receivable: 0,
        remaining_payable: 0,
        final_acceptance_date: null,
        warranty_start_date: null,
        warranty_end_date: null,
        collateral_held_amount: Number(c?.bond_amount || 0),
        collateral_refunded_amount: 0,
        collateral_refund_date: null,
        closed_at: null,
        closed_by: '',
        notes: '',
      });
    }
  }, [selectedContractId, projectId, contracts]);

  useEffect(() => {
    loadRecord();
  }, [loadRecord]);

  const saveRecord = async (override?: Partial<ContractFinalAccount>) => {
    if (!record) return;
    const next = { ...record, ...override };
    const payload = {
      project_id: projectId,
      contract_id: next.contract_id,
      direction: next.direction,
      stage: next.stage,
      provisional_acceptance_date: next.provisional_acceptance_date || null,
      defects_deadline: next.defects_deadline || null,
      defects_list: next.defects_list ?? [],
      completion_date: next.completion_date || null,
      final_account_amount: Number(next.final_account_amount || 0),
      final_hakedis_no: next.final_hakedis_no || '',
      final_hakedis_amount: Number(next.final_hakedis_amount || 0),
      remaining_receivable: Number(next.remaining_receivable || 0),
      remaining_payable: Number(next.remaining_payable || 0),
      final_acceptance_date: next.final_acceptance_date || null,
      warranty_start_date: next.warranty_start_date || null,
      warranty_end_date: next.warranty_end_date || null,
      collateral_held_amount: Number(next.collateral_held_amount || 0),
      collateral_refunded_amount: Number(next.collateral_refunded_amount || 0),
      collateral_refund_date: next.collateral_refund_date || null,
      closed_at: next.stage === 'kapatildi' ? next.closed_at || new Date().toISOString() : null,
      closed_by: next.stage === 'kapatildi' ? profile.full_name || profile.email : '',
      notes: next.notes || '',
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('contract_final_accounts')
      .upsert(payload, { onConflict: 'contract_id' })
      .select()
      .single();
    if (error) setMsg(`Hata: ${error.message}`);
    else {
      setRecord(data as ContractFinalAccount);
      setMsg(`Kesin hesap süreci kaydedildi (${FINAL_ACCOUNT_STAGE_LABELS[next.stage]}).`);
    }
  };

  const addDefect = () => {
    if (!record || !newDefect.title.trim()) return;
    const item: DefectItem = {
      id: crypto.randomUUID(),
      title: newDefect.title.trim(),
      block: newDefect.block.trim() || 'Genel',
      severity: 'orta',
      status: 'acik',
      cost_estimate: Number(newDefect.cost_estimate || 0),
    };
    const list = [...(record.defects_list ?? []), item];
    setRecord({ ...record, defects_list: list });
    setNewDefect({ title: '', block: '', cost_estimate: 0 });
  };

  const toggleDefect = (id: string) => {
    if (!record) return;
    const list = (record.defects_list ?? []).map((d) =>
      d.id === id
        ? { ...d, status: (d.status === 'acik' ? 'giderildi' : 'acik') as DefectItem['status'], resolved_at: d.status === 'acik' ? new Date().toISOString() : undefined }
        : d
    );
    setRecord({ ...record, defects_list: list });
  };

  const openDefectsCount = (record?.defects_list ?? []).filter((d) => d.status === 'acik').length;

  return (
    <div className="space-y-4">
      {msg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-semibold hover:underline">Kapat</button>
        </div>
      )}

      <Widget index={0} className="p-4">
        <WidgetHeader
          icon={<HugeiconsIcon icon={Shield01Icon} size={15} />}
          tint="blue"
          title="Kesin Hesap ve Kabul Süreci"
          subtitle="Geçici kabul, eksik/kusurlu işler, son hakediş, garanti süresi, teminat iadesi ve sözleşme kapatma"
          extra={
            <select
              value={selectedContractId}
              onChange={(e) => setSelectedContractId(e.target.value)}
              className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs"
            >
              {contracts.length === 0 && <option value="">Sözleşme bulunamadı</option>}
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.contract_no} — {c.name}
                </option>
              ))}
            </select>
          }
        />

        {record && (
          <div className="mt-4 space-y-4">
            {/* Aşama Akışı */}
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((st, idx) => {
                const activeIdx = STAGES.indexOf(record.stage);
                const done = idx < activeIdx;
                const current = idx === activeIdx;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setRecord({ ...record, stage: st })}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      current
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    {idx + 1}. {FINAL_ACCOUNT_STAGE_LABELS[st]}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card className="p-4 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Kabul & Garanti Tarihleri</h4>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-[11px] text-zinc-600">Geçici Kabul Tarihi <input type="date" value={record.provisional_acceptance_date || ''} onChange={(e) => setRecord({ ...record, provisional_acceptance_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Eksik Giderme Termini <input type="date" value={record.defects_deadline || ''} onChange={(e) => setRecord({ ...record, defects_deadline: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">İş Tamamlama Tarihi <input type="date" value={record.completion_date || ''} onChange={(e) => setRecord({ ...record, completion_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Kesin Kabul Tarihi <input type="date" value={record.final_acceptance_date || ''} onChange={(e) => setRecord({ ...record, final_acceptance_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Garanti Başlangıç <input type="date" value={record.warranty_start_date || ''} onChange={(e) => setRecord({ ...record, warranty_start_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Garanti Bitiş <input type="date" value={record.warranty_end_date || ''} onChange={(e) => setRecord({ ...record, warranty_end_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                </div>
              </Card>

              <Card className="p-4 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Kesin Hesap, Bakiye & Teminat İadesi</h4>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-[11px] text-zinc-600">Kesin Hesap Tutarı <input type="number" step="0.01" value={record.final_account_amount} onChange={(e) => setRecord({ ...record, final_account_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Son Hakediş No <input value={record.final_hakedis_no} onChange={(e) => setRecord({ ...record, final_hakedis_no: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Kalan Alacak (TL) <input type="number" step="0.01" value={record.remaining_receivable} onChange={(e) => setRecord({ ...record, remaining_receivable: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Kalan Borç (TL) <input type="number" step="0.01" value={record.remaining_payable} onChange={(e) => setRecord({ ...record, remaining_payable: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">Tutulan Teminat (TL) <input type="number" step="0.01" value={record.collateral_held_amount} onChange={(e) => setRecord({ ...record, collateral_held_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="text-[11px] text-zinc-600">İade Edilen Teminat <input type="number" step="0.01" value={record.collateral_refunded_amount} onChange={(e) => setRecord({ ...record, collateral_refunded_amount: Number(e.target.value) })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                  <label className="col-span-2 text-[11px] text-zinc-600">Teminat İade Tarihi <input type="date" value={record.collateral_refund_date || ''} onChange={(e) => setRecord({ ...record, collateral_refund_date: e.target.value })} className="mt-1 h-8 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
                </div>
              </Card>
            </div>

            {/* Eksik ve Kusurlu İşler */}
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Eksik ve Kusurlu İşler ({openDefectsCount} açık)
                </h4>
                <div className="flex flex-wrap gap-2">
                  <input value={newDefect.title} onChange={(e) => setNewDefect({ ...newDefect, title: e.target.value })} placeholder="Eksik/kusur tanımı..." className="h-8 rounded-lg border border-zinc-200 px-2 text-xs" />
                  <input value={newDefect.block} onChange={(e) => setNewDefect({ ...newDefect, block: e.target.value })} placeholder="Blok/Mahal" className="h-8 w-28 rounded-lg border border-zinc-200 px-2 text-xs" />
                  <input type="number" value={newDefect.cost_estimate} onChange={(e) => setNewDefect({ ...newDefect, cost_estimate: Number(e.target.value) })} placeholder="Tahmini TL" className="h-8 w-28 rounded-lg border border-zinc-200 px-2 text-xs" />
                  <Button size="sm" variant="outline" onClick={addDefect}>
                    <HugeiconsIcon icon={Add01Icon} size={13} className="mr-1" /> Ekle
                  </Button>
                </div>
              </div>
              <div className="mt-3 space-y-1.5">
                {(record.defects_list ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400">Kayıtlı eksik veya kusurlu iş bulunmuyor.</p>
                ) : (
                  (record.defects_list ?? []).map((d) => (
                    <div key={d.id} className="flex items-center justify-between rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={d.status === 'giderildi'} onChange={() => toggleDefect(d.id)} />
                        <span className={d.status === 'giderildi' ? 'line-through text-zinc-400' : 'font-medium text-zinc-800'}>
                          {d.title} — <span className="text-zinc-500">{d.block}</span>
                        </span>
                      </label>
                      <div className="flex items-center gap-2">
                        <span>{fmtCurrencyTR(d.cost_estimate)}</span>
                        <Badge className={d.status === 'giderildi' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}>
                          {d.status === 'giderildi' ? 'Giderildi' : 'Açık'}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-zinc-500">
                {record.closed_at && `Kapatıldı: ${fmtDateTR(record.closed_at)} (${record.closed_by})`}
              </div>
              <div className="flex gap-2">
                {permissions.canApprove && record.stage !== 'kapatildi' && openDefectsCount === 0 && (
                  <Button variant="outline" onClick={() => saveRecord({ stage: 'kapatildi' })}>
                    Sözleşmeyi Kapat
                  </Button>
                )}
                <Button onClick={() => saveRecord()}>
                  <HugeiconsIcon icon={CheckmarkBadge01Icon} size={14} className="mr-1.5" />
                  Değişiklikleri Kaydet
                </Button>
              </div>
            </div>
          </div>
        )}
      </Widget>
    </div>
  );
}
