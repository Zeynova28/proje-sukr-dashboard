'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Add01Icon, Link01Icon, UserGroup02Icon } from '@hugeicons/core-free-icons';
import { supabase, type SiteDiary } from '@/lib/supabase';
import { fmtCurrencyTR, fmtDateTR, roundMoney } from '@/lib/sozlesmePozCalc';
import type { HakedisLaborLog } from '@/lib/hakedisPhase2Calc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Widget, WidgetHeader } from '@/components/ui/widget';

export function LaborPuantajModule({ projectId }: { projectId: string }) {
  const [logs, setLogs] = useState<HakedisLaborLog[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    log_date: new Date().toISOString().slice(0, 10),
    work_group: 'Kaba Yapı',
    poz_no: '',
    worker_type: 'kendi' as 'kendi' | 'taseron',
    subcontractor_name: '',
    worker_count: 10,
    regular_hours: 80,
    overtime_hours: 0,
    daily_cost_excl_vat: 0,
    planned_worker_count: 10,
    notes: '',
  });

  const loadData = useCallback(async () => {
    const { data } = await supabase
      .from('hakedis_labor_logs')
      .select('*')
      .eq('project_id', projectId)
      .order('log_date', { ascending: false });
    setLogs((data ?? []) as HakedisLaborLog[]);
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = useMemo(() => {
    let workers = 0;
    let planned = 0;
    let regHours = 0;
    let otHours = 0;
    let cost = 0;
    let subWorkers = 0;
    for (const l of logs) {
      workers += Number(l.worker_count || 0);
      planned += Number(l.planned_worker_count || 0);
      regHours += Number(l.regular_hours || 0);
      otHours += Number(l.overtime_hours || 0);
      cost = roundMoney(cost + Number(l.daily_cost_excl_vat || 0));
      if (l.worker_type === 'taseron') subWorkers += Number(l.worker_count || 0);
    }
    return { workers, planned, regHours, otHours, cost, subWorkers };
  }, [logs]);

  const syncFromDiaries = async () => {
    const { data, error } = await supabase
      .from('site_diaries')
      .select('diary_date,tech_count,master_count,worker_count,other_count,notes')
      .eq('project_id', projectId)
      .order('diary_date', { ascending: false })
      .limit(30);
    if (error) {
      setMsg(`Günlük okuma hatası: ${error.message}`);
      return;
    }
    const existingDates = new Set(logs.map((l) => l.log_date));
    let added = 0;
    for (const d of (data ?? []) as Partial<SiteDiary>[]) {
      if (!d.diary_date || existingDates.has(d.diary_date)) continue;
      const count =
        Number(d.tech_count || 0) +
        Number(d.master_count || 0) +
        Number(d.worker_count || 0) +
        Number(d.other_count || 0);
      if (count <= 0) continue;
      const { error: iErr } = await supabase.from('hakedis_labor_logs').insert({
        project_id: projectId,
        log_date: d.diary_date,
        work_group: 'Genel Şantiye',
        worker_type: 'kendi',
        worker_count: count,
        regular_hours: count * 8,
        overtime_hours: 0,
        daily_cost_excl_vat: 0,
        planned_worker_count: count,
        notes: 'Şantiye günlüğünden aktarıldı',
      });
      if (!iErr) added += 1;
    }
    setMsg(added > 0 ? `Şantiye günlüklerinden ${added} puantaj kaydı aktarıldı.` : 'Yeni günlük puantaj kaydı bulunamadı.');
    await loadData();
  };

  const saveLog = async () => {
    const { error } = await supabase.from('hakedis_labor_logs').insert({
      project_id: projectId,
      ...form,
    });
    if (error) setMsg(`Hata: ${error.message}`);
    else {
      setOpen(false);
      setMsg('İşçilik ve puantaj kaydı eklendi.');
      await loadData();
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Widget index={0} className="p-4">
          <p className="text-[11px] text-zinc-500">Toplam Adam-Gün</p>
          <p className="mt-1 text-lg font-bold">{totals.workers} <span className="text-xs font-normal text-zinc-500">(Plan: {totals.planned})</span></p>
        </Widget>
        <Widget index={1} className="p-4">
          <p className="text-[11px] text-zinc-500">Normal / Fazla Mesai</p>
          <p className="mt-1 text-lg font-bold">{totals.regHours}s <span className="text-xs font-semibold text-amber-600">+{totals.otHours}s FM</span></p>
        </Widget>
        <Widget index={2} className="p-4">
          <p className="text-[11px] text-zinc-500">Taşeron Personeli</p>
          <p className="mt-1 text-lg font-bold text-blue-700">{totals.subWorkers}</p>
        </Widget>
        <Widget index={3} className="p-4">
          <p className="text-[11px] text-zinc-500">İşçilik Maliyeti (KDV Hariç)</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">{fmtCurrencyTR(totals.cost)}</p>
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
          icon={<HugeiconsIcon icon={UserGroup02Icon} size={15} />}
          tint="blue"
          title="İşçilik ve Puantaj Entegrasyonu"
          subtitle="İK / Şantiye Günlüğü verileri ile sözleşme ve iş programı karşılaştırması"
          extra={
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={syncFromDiaries}>
                <HugeiconsIcon icon={Link01Icon} size={14} className="mr-1.5" />
                Günlükten Çek
              </Button>
              <Button size="sm" onClick={() => setOpen(true)}>
                <HugeiconsIcon icon={Add01Icon} size={14} className="mr-1.5" />
                Puantaj Ekle
              </Button>
            </div>
          }
        />

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500">
                <th className="py-2 pr-2">Tarih</th>
                <th className="py-2 pr-2">Tür / Taşeron</th>
                <th className="py-2 pr-2">İş Grubu / Poz</th>
                <th className="py-2 pr-2 text-right">Gerçek / Plan</th>
                <th className="py-2 pr-2 text-right">Normal / FM (Saat)</th>
                <th className="py-2 text-right">İşçilik Maliyeti</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-zinc-400">Puantaj kaydı yok.</td></tr>
              ) : (
                logs.map((l) => {
                  const diff = l.worker_count - l.planned_worker_count;
                  return (
                    <tr key={l.id} className="border-b border-zinc-100">
                      <td className="py-2 pr-2">{fmtDateTR(l.log_date)}</td>
                      <td className="py-2 pr-2">
                        <Badge className={l.worker_type === 'taseron' ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white'}>
                          {l.worker_type === 'taseron' ? 'Taşeron' : 'Kendi'}
                        </Badge>
                        {l.subcontractor_name && <span className="ml-2 text-zinc-700">{l.subcontractor_name}</span>}
                      </td>
                      <td className="py-2 pr-2">{l.work_group} {l.poz_no && `/ ${l.poz_no}`}</td>
                      <td className="py-2 pr-2 text-right">
                        <strong>{l.worker_count}</strong> / {l.planned_worker_count}
                        {diff !== 0 && (
                          <span className={`ml-1 text-[10px] font-semibold ${diff > 0 ? 'text-amber-600' : 'text-red-600'}`}>
                            ({diff > 0 ? `+${diff}` : diff})
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-2 text-right">{l.regular_hours}s / +{l.overtime_hours}s</td>
                      <td className="py-2 text-right font-semibold">{fmtCurrencyTR(l.daily_cost_excl_vat)}</td>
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
          <h3 className="text-sm font-bold text-zinc-900">Puantaj & İşçilik Kaydı</h3>
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-zinc-500 hover:text-zinc-900">Kapat</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[11px] text-zinc-600">Tarih <input type="date" value={form.log_date} onChange={(e) => setForm({ ...form, log_date: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">
            Tür
            <select value={form.worker_type} onChange={(e) => setForm({ ...form, worker_type: e.target.value as 'kendi' | 'taseron' })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs">
              <option value="kendi">Kendi Personeli</option>
              <option value="taseron">Taşeron Personeli</option>
            </select>
          </label>
          <label className="text-[11px] text-zinc-600">İş Grubu <input value={form.work_group} onChange={(e) => setForm({ ...form, work_group: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Taşeron Adı <input value={form.subcontractor_name} onChange={(e) => setForm({ ...form, subcontractor_name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Çalışan Sayısı <input type="number" value={form.worker_count} onChange={(e) => setForm({ ...form, worker_count: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Planlanan (İş Prog.) <input type="number" value={form.planned_worker_count} onChange={(e) => setForm({ ...form, planned_worker_count: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Normal Saat <input type="number" value={form.regular_hours} onChange={(e) => setForm({ ...form, regular_hours: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="text-[11px] text-zinc-600">Fazla Mesai (Saat) <input type="number" value={form.overtime_hours} onChange={(e) => setForm({ ...form, overtime_hours: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
          <label className="col-span-2 text-[11px] text-zinc-600">Günlük Maliyet (KDV Hariç TL) <input type="number" step="0.01" value={form.daily_cost_excl_vat} onChange={(e) => setForm({ ...form, daily_cost_excl_vat: Number(e.target.value) })} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 px-2 text-xs" /></label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>İptal</Button>
          <Button onClick={saveLog}>Kaydet</Button>
        </div>
      </Modal>
    </div>
  );
}
