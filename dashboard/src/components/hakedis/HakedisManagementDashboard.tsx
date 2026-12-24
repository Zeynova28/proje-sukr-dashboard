'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, type Project } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { roundMoney } from '@/lib/hakedisEngine';

type RecordInnerTab = 'icmal_kesinti' | 'yesil_defter_poz' | 'atacman_kanit' | 'onay_denetim';

interface ContractRow {
  id: string;
  project_id: string;
  contract_no: string;
  name: string;
  initial_amount: number;
  contract_direction: string;
  currency: string;
}

interface ReportRow {
  id: string;
  project_id: string;
  contract_id: string;
  period_no: number;
  ledger_direction: 'isveren' | 'taseron';
  status: string;
  amount_a: number;
  amount_c: number;
  amount_d: number;
  amount_e: number;
  total_deductions: number;
  net_payable: number;
  is_deductions_draft: boolean;
  reconciliation_ok: boolean;
  currency: string;
}

interface SlaQueueItem {
  hakedis_id: string;
  period_no: number;
  status: string;
  net_payable: number;
  elapsed_hours: number;
  sla_state: 'ZAMANINDA' | 'RISKTE' | 'SLA_ASILDI' | 'SLA_KURALI_YOK';
  escalation_role: string | null;
}

function fmtTL(val: number): string {
  return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(val) ? val : 0)} ₺`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function HakedisManagementDashboard() {
  const router = useRouter();

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>('');
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [contractId, setContractId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [reports, setReports] = useState<ReportRow[]>([]);
  const [slaItems, setSlaItems] = useState<SlaQueueItem[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [innerTab, setInnerTab] = useState<RecordInnerTab>('icmal_kesinti');
  const [detailLines, setDetailLines] = useState<Array<Record<string, unknown>>>([]);
  const [detailDeductions, setDetailDeductions] = useState<Array<Record<string, unknown>>>([]);
  const [detailHistory, setDetailHistory] = useState<Array<Record<string, unknown>>>([]);
  const [detailTrace, setDetailTrace] = useState<Record<string, Array<Record<string, unknown>>>>({});
  const [loading, setLoading] = useState(false);

  // Load projects
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
      const list = (data ?? []) as Project[];
      setProjects(list);
      if (list[0]?.id) setProjectId(list[0].id);
    })();
  }, []);

  // Load contracts, hakedis reports & SLA queue for selected project
  const loadDashboard = useCallback(async (pid: string, cid: string) => {
    if (!pid) return;
    setLoading(true);
    try {
      const headers = await authHeaders();
      const [cRes, hRes, sRes] = await Promise.all([
        fetch(`/api/contracts?projectId=${encodeURIComponent(pid)}`, { headers }),
        fetch(
          cid !== 'ALL' ? `/api/hakedis?contractId=${encodeURIComponent(cid)}` : '/api/hakedis',
          { headers }
        ),
        fetch(`/api/sla/queue?projectId=${encodeURIComponent(pid)}`, { headers }),
      ]);
      const [cJson, hJson, sJson] = await Promise.all([cRes.json(), hRes.json(), sRes.json()]);
      const cList = (cJson.items ?? cJson.contracts ?? []) as ContractRow[];
      setContracts(cList);
      const rList = ((hJson.reports ?? []) as ReportRow[]).filter(
        (r) => r.project_id === pid && (cid === 'ALL' || r.contract_id === cid)
      );
      setReports(rList);
      if (rList.length > 0 && !rList.some((r) => r.id === selectedReportId)) {
        setSelectedReportId(rList[rList.length - 1].id);
      }
      setSlaItems((sJson.items ?? []) as SlaQueueItem[]);
    } finally {
      setLoading(false);
    }
  }, [selectedReportId]);

  useEffect(() => {
    if (projectId) loadDashboard(projectId, contractId);
  }, [projectId, contractId, loadDashboard]);

  // Load detail for selected report
  useEffect(() => {
    if (!selectedReportId) {
      setDetailLines([]);
      setDetailDeductions([]);
      setDetailHistory([]);
      setDetailTrace({});
      return;
    }
    (async () => {
      const headers = await authHeaders();
      const res = await fetch(`/api/hakedis?hakedisId=${encodeURIComponent(selectedReportId)}`, { headers });
      const json = await res.json();
      if (json.ok) {
        setDetailLines((json.lines ?? []) as Array<Record<string, unknown>>);
        setDetailDeductions((json.deductions ?? []) as Array<Record<string, unknown>>);
        setDetailHistory((json.history ?? []) as Array<Record<string, unknown>>);
        setDetailTrace((json.traceabilityByPosId ?? {}) as Record<string, Array<Record<string, unknown>>>);
      }
    })();
  }, [selectedReportId]);

  const filteredReports = useMemo(
    () => reports.filter((r) => statusFilter === 'ALL' || r.status === statusFilter),
    [reports, statusFilter]
  );

  // 5 KPI Metrics (real DB values)
  const kpis = useMemo(() => {
    const totalContract = roundMoney(contracts.reduce((s, c) => s + Number(c.initial_amount || 0), 0));
    const latestByContract = new Map<string, ReportRow>();
    for (const r of reports) {
      if (r.status === 'iptal') continue;
      const cur = latestByContract.get(r.contract_id);
      if (!cur || r.period_no > cur.period_no) latestByContract.set(r.contract_id, r);
    }
    const cumulativeRealized = roundMoney(
      Array.from(latestByContract.values()).reduce((s, r) => s + Number(r.amount_c || 0), 0)
    );
    const currentNet = roundMoney(
      Array.from(latestByContract.values()).reduce((s, r) => s + Number(r.net_payable || 0), 0)
    );
    const slaAlerts = slaItems.filter((s) => s.sla_state === 'RISKTE' || s.sla_state === 'SLA_ASILDI').length;
    const overrunCount = detailLines.filter(
      (l) => Number(l.contract_qty) > 0 && Number(l.cumulative_qty) > Number(l.contract_qty)
    ).length;

    return { totalContract, cumulativeRealized, currentNet, pendingCount: slaItems.length, slaAlerts, overrunCount };
  }, [contracts, reports, slaItems, detailLines]);

  const deductionBreakdown = useMemo(() => {
    const totals = { avans: 0, teminat: 0, malzeme: 0, stopaj: 0, diger: 0 };
    for (const d of detailDeductions) {
      const code = String(d.deduction_code || '');
      const amt = Number(d.amount || 0);
      if (code === 'avans_mahsup') totals.avans += amt;
      else if (code === 'teminat') totals.teminat += amt;
      else if (code === 'malzeme_mahsup') totals.malzeme += amt;
      else if (code === 'stopaj') totals.stopaj += amt;
      else totals.diger += amt;
    }
    return totals;
  }, [detailDeductions]);

  const maxChartVal = Math.max(kpis.totalContract, kpis.cumulativeRealized, kpis.currentNet, 1);

  return (
    <div className="space-y-4">
      {/* 1. ÜST 5 KPI ŞERİDİ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Widget className="p-4">
          <div className="text-[11px] text-zinc-400">Toplam Sözleşme Bedeli</div>
          <div className="mt-1 font-mono text-base font-bold text-zinc-100">{fmtTL(kpis.totalContract)}</div>
        </Widget>
        <Widget className="p-4">
          <div className="text-[11px] text-zinc-400">Kümülatif Gerçekleşen Hakediş</div>
          <div className="mt-1 font-mono text-base font-bold text-emerald-300">{fmtTL(kpis.cumulativeRealized)}</div>
        </Widget>
        <Widget className="p-4">
          <div className="text-[11px] text-zinc-400">Bu Dönem Ödenecek Net</div>
          <div className="mt-1 font-mono text-base font-bold text-amber-300">{fmtTL(kpis.currentNet)}</div>
        </Widget>
        <Widget className="p-4">
          <div className="text-[11px] text-zinc-400">Bekleyen Onay / SLA Uyarısı</div>
          <div className="mt-1 flex items-center gap-2 font-mono text-base font-bold text-zinc-100">
            <span>{kpis.pendingCount}</span>
            {kpis.slaAlerts > 0 && <Badge variant="destructive">{kpis.slaAlerts} SLA</Badge>}
          </div>
        </Widget>
        <Widget className="p-4">
          <div className="text-[11px] text-zinc-400">Keşif Aşım Riski</div>
          <div className={`mt-1 font-mono text-base font-bold ${kpis.overrunCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
            {kpis.overrunCount > 0 ? `${kpis.overrunCount} Poz Aşımda` : 'Aşım Yok'}
          </div>
        </Widget>
      </div>

      {/* 2. FİLTRE BARI */}
      <Widget className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectId}
            onChange={(e) => { setProjectId(e.target.value); setContractId('ALL'); }}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
            ))}
          </select>
          <select
            value={contractId}
            onChange={(e) => setContractId(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
          >
            <option value="ALL">Tüm Sözleşmeler ({contracts.length})</option>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>{c.contract_no} — {c.name}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
          >
            <option value="ALL">Durum: Tümü</option>
            <option value="taslak">DRAFT (Taslak)</option>
            <option value="kontrolde">SUBMITTED (Kontrolde)</option>
            <option value="onayli">APPROVED / LOCKED (Onaylı)</option>
            <option value="odendi">Ödendi</option>
          </select>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => router.push(`/yesil-defter?projectId=${encodeURIComponent(projectId)}`)}>
            Yeşil Defter
          </Button>
          <Button size="sm" onClick={() => router.push(`/hakedis-hesabi?projectId=${encodeURIComponent(projectId)}`)}>
            + Yeni Hakediş
          </Button>
        </div>
      </Widget>

      {/* 3. ANA 70 / 30 YERLEŞİM */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-10">
        {/* SOL (%70): KÜMÜLATİF İCMAL GRAFİĞİ + HAKEDİŞ LİSTESİ */}
        <div className="space-y-4 lg:col-span-7">
          <Widget className="space-y-3 p-4">
            <WidgetHeader title="Kümülatif Hakediş İcmal Grafiği (Sözleşme vs Yeşil Defter vs Net Ödeme)" />
            <div className="space-y-2.5 text-xs">
              {[
                { label: 'Planlanan Sözleşme Bedeli', val: kpis.totalContract, color: 'bg-zinc-500' },
                { label: 'Gerçekleşen Yeşil Defter / Hakediş (C)', val: kpis.cumulativeRealized, color: 'bg-emerald-500' },
                { label: 'Bu Dönem Ödenecek Net Tutar', val: kpis.currentNet, color: 'bg-amber-500' },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-zinc-300">
                    <span>{bar.label}</span>
                    <span className="font-mono font-semibold">{fmtTL(bar.val)}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full rounded-full ${bar.color}`}
                      style={{ width: `${Math.min(100, Math.max(2, (bar.val / maxChartVal) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Widget>

          <Widget className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <WidgetHeader title="Hakediş Listesi ve Kanıt Zinciri Tablosu" />
              {loading && <span className="text-xs text-zinc-400">Yükleniyor...</span>}
            </div>
            <div className="overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-900 text-zinc-400">
                  <tr className="border-b border-zinc-800">
                    <th className="px-3 py-2">Dönem</th>
                    <th className="px-3 py-2">Taraf</th>
                    <th className="px-3 py-2 text-right">Brüt (E)</th>
                    <th className="px-3 py-2 text-right">Kesinti</th>
                    <th className="px-3 py-2 text-right">Net Ödenecek</th>
                    <th className="px-3 py-2">Durum / Kilit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {filteredReports.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-zinc-500">
                        Seçili filtrede hakediş kaydı yok. Kapalı Yeşil Defter&apos;den yeni hakediş üretebilirsiniz.
                      </td>
                    </tr>
                  ) : (
                    filteredReports.map((r) => {
                      const locked = ['onayli', 'faturalandi', 'odendi'].includes(r.status);
                      return (
                        <tr
                          key={r.id}
                          onClick={() => setSelectedReportId(r.id)}
                          className={`cursor-pointer hover:bg-zinc-800/60 ${selectedReportId === r.id ? 'bg-amber-500/10' : ''}`}
                        >
                          <td className="px-3 py-2 font-mono font-semibold text-amber-300">Hakediş #{r.period_no}</td>
                          <td className="px-3 py-2">{r.ledger_direction === 'taseron' ? 'Taşeron' : 'İşveren'}</td>
                          <td className="px-3 py-2 text-right font-mono">{fmtTL(Number(r.amount_e))}</td>
                          <td className="px-3 py-2 text-right font-mono text-red-300">−{fmtTL(Number(r.total_deductions))}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-300">{fmtTL(Number(r.net_payable))}</td>
                          <td className="px-3 py-2">
                            <Badge variant={locked ? 'destructive' : 'outline'}>
                              {locked ? '🔒 ' : ''}{r.status}
                            </Badge>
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

        {/* SAĞ (%30): BEKLENEN ONAYLAR & SLA KUYRUĞU + KESİNTİ DAĞILIMI */}
        <div className="space-y-4 lg:col-span-3">
          <Widget className="space-y-3 p-4">
            <WidgetHeader title={`Beklenen Onaylar & SLA Kuyruğu (${slaItems.length})`} />
            {slaItems.length === 0 ? (
              <p className="text-xs text-zinc-500">Bekleyen SLA onay kuyruğu temiz.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {slaItems.map((s) => (
                  <div
                    key={s.hakedis_id}
                    onClick={() => setSelectedReportId(s.hakedis_id)}
                    className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 hover:border-amber-500/50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-100">Hakediş #{s.period_no}</span>
                      <Badge
                        variant={
                          s.sla_state === 'SLA_ASILDI'
                            ? 'destructive'
                            : s.sla_state === 'RISKTE'
                              ? 'secondary'
                              : 'outline'
                        }
                      >
                        {s.sla_state}
                      </Badge>
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-zinc-400">
                      <span>Geçen: {s.elapsed_hours}s</span>
                      <span className="font-mono text-amber-300">{fmtTL(s.net_payable)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Widget>

          <Widget className="space-y-2.5 p-4">
            <WidgetHeader title="Kesinti Dağılımı" />
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-zinc-400">Avans Mahsubu</span><span className="font-mono">{fmtTL(deductionBreakdown.avans)}</span></div>
              <div className="flex justify-between"><span className="text-zinc-400">Nakit Teminat</span><span className="font-mono">{fmtTL(deductionBreakdown.teminat)}</span></div>
              <div className="flex justify-between"><span className="text-zinc-400">Malzeme / İrsaliye</span><span className="font-mono">{fmtTL(deductionBreakdown.malzeme)}</span></div>
              <div className="flex justify-between"><span className="text-zinc-400">Stopaj</span><span className="font-mono">{fmtTL(deductionBreakdown.stopaj)}</span></div>
              <div className="flex justify-between border-t border-zinc-800 pt-1.5 font-semibold">
                <span>Diğer / Toplam</span>
                <span className="font-mono text-red-300">
                  {fmtTL(deductionBreakdown.avans + deductionBreakdown.teminat + deductionBreakdown.malzeme + deductionBreakdown.stopaj + deductionBreakdown.diger)}
                </span>
              </div>
            </div>
          </Widget>
        </div>
      </div>

      {/* 4. KAYIT İÇİ 4 SEKME */}
      {selectedReportId && (
        <Widget className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { k: 'icmal_kesinti', l: '1. İcmal ve Kesintiler' },
                  { k: 'yesil_defter_poz', l: `2. Yeşil Defter ve Pozlar (${detailLines.length})` },
                  { k: 'atacman_kanit', l: '3. Ataçman ve Saha Kanıtları' },
                  { k: 'onay_denetim', l: `4. Onay Akışı ve Denetim İzi (${detailHistory.length})` },
                ] as Array<{ k: RecordInnerTab; l: string }>
              ).map((t) => (
                <button
                  key={t.k}
                  onClick={() => setInnerTab(t.k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    innerTab === t.k ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(`/hakedis-hesabi?projectId=${encodeURIComponent(projectId)}&hakedisId=${encodeURIComponent(selectedReportId)}`)
              }
            >
              Tam Hakediş Çalışma Alanını Aç →
            </Button>
          </div>

          {innerTab === 'icmal_kesinti' && (
            <div className="text-xs text-zinc-300">
              Seçili hakedişte <strong>{detailLines.length}</strong> poz satırı ve{' '}
              <strong>{detailDeductions.length}</strong> parametreli kesinti satırı bulunmaktadır.
            </div>
          )}

          {innerTab === 'yesil_defter_poz' && (
            <div className="overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-900 text-zinc-400">
                  <tr className="border-b border-zinc-800">
                    <th className="px-3 py-2">Poz</th>
                    <th className="px-3 py-2">Tanım</th>
                    <th className="px-3 py-2 text-right">Keşif</th>
                    <th className="px-3 py-2 text-right">Toplam</th>
                    <th className="px-3 py-2 text-right">Tutar</th>
                    <th className="px-3 py-2">Keşif Aşım Bayrağı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {detailLines.map((l) => {
                    const overrun = Number(l.contract_qty) > 0 && Number(l.cumulative_qty) > Number(l.contract_qty);
                    return (
                      <tr key={String(l.id)}>
                        <td className="px-3 py-2 font-mono text-amber-300">{String(l.poz_code)}</td>
                        <td className="px-3 py-2">{String(l.description)}</td>
                        <td className="px-3 py-2 text-right font-mono">{String(l.contract_qty)}</td>
                        <td className="px-3 py-2 text-right font-mono">{String(l.cumulative_qty)}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtTL(Number(l.cumulative_amount))}</td>
                        <td className="px-3 py-2">
                          {overrun ? <Badge variant="destructive">Keşif Aşımı</Badge> : <span className="text-zinc-500">Uygun</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {innerTab === 'atacman_kanit' && (
            <div className="space-y-2 text-xs">
              {Object.values(detailTrace).flat().length === 0 ? (
                <p className="text-zinc-500">Bağlı ataşman/kanıt kaydı bulunmuyor.</p>
              ) : (
                Object.values(detailTrace)
                  .flat()
                  .slice(0, 20)
                  .map((m) => (
                    <div key={String(m.id)} className="rounded border border-zinc-800 bg-zinc-900/60 p-2">
                      <span className="font-mono text-amber-300">{String(m.movement_kind)}</span> ·{' '}
                      <span>{String(m.quantity)} {String(m.unit)}</span> ·{' '}
                      <span className="text-zinc-400">Tarih: {String(m.effective_date)}</span>
                    </div>
                  ))
              )}
            </div>
          )}

          {innerTab === 'onay_denetim' && (
            <div className="divide-y divide-zinc-800 text-xs">
              {detailHistory.length === 0 ? (
                <p className="text-zinc-500">Henüz audit_log kaydı yok.</p>
              ) : (
                detailHistory.map((h) => (
                  <div key={String(h.id)} className="flex justify-between py-1.5">
                    <span>
                      <Badge variant="outline">{String(h.action)}</Badge> {String(h.actor_email || 'Sistem')}
                    </span>
                    <span className="font-mono text-zinc-500">{new Date(String(h.created_at)).toLocaleString('tr-TR')}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </Widget>
      )}
    </div>
  );
}
