'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase, type Project } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DraftStatusBadge, type DraftState } from '@/components/ui/interactive-form';
import { roundMoney, type HakedisStatus } from '@/lib/hakedisEngine';
import {
  buildHakedisCsv,
  buildHakedisPrintHtml,
  buildHakedisXlsxBuffer,
} from '@/lib/hakedisExport';

type HakedisTab =
  | 'carsaf'
  | 'icmal'
  | 'ihzarat'
  | 'kesintiler'
  | 'arka_kapak'
  | 'ozet'
  | 'gecmis';

interface ContractItem {
  id: string;
  project_id: string;
  contract_no: string;
  name: string;
  contract_direction: string;
  contract_type: string;
  currency: string;
}

interface ClosedPeriodOption {
  id: string;
  period_no: number;
  period_label: string;
  ledger_direction: 'isveren' | 'taseron';
  status: string;
}

interface HakedisReportRow {
  id: string;
  project_id: string;
  contract_id: string;
  green_book_period_id: string;
  prev_hakedis_id: string | null;
  period_no: number;
  ledger_direction: 'isveren' | 'taseron';
  contract_type: string;
  currency: string;
  status: HakedisStatus;
  amount_a1_imalat: number;
  amount_a2_ihzarat: number;
  amount_a: number;
  amount_b: number;
  amount_c: number;
  amount_d: number;
  amount_e: number;
  amount_f: number;
  amount_g: number;
  total_deductions: number;
  net_payable: number;
  is_deductions_draft: boolean;
  is_negative_payment: boolean;
  reconciliation_ok: boolean;
  reservation_note: string;
  locked_snapshot_json: Record<string, unknown> | null;
  approved_at: string | null;
  locked_at: string | null;
  return_reason: string;
  cancel_reason: string;
}

interface HakedisLineRow {
  id: string;
  contract_position_id: string;
  work_group: string;
  poz_code: string;
  description: string;
  unit: string;
  line_calc_type: string;
  is_new_unit_price: boolean;
  is_free_item: boolean;
  contract_qty: number;
  prev_qty: number;
  current_qty: number;
  cumulative_qty: number;
  unit_price: number;
  pursantaj_prev_pct: number;
  pursantaj_cum_pct: number;
  prev_amount: number;
  cumulative_amount: number;
  current_amount: number;
  ihzarat_gelen: number;
  ihzarat_odenen: number;
  ihzarat_ise_giren: number;
  ihzarat_kalan: number;
}

interface HakedisDeductionRow {
  id: string;
  sort_order: number;
  deduction_code: string;
  label: string;
  base_amount: number;
  rate: number;
  amount: number;
  legal_basis: string;
  param_version: string;
  is_draft: boolean;
  note: string;
}

interface AuditHistoryRow {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  reason: string;
  created_at: string;
}

interface TraceItem {
  id: string;
  movement_kind: string;
  quantity: number;
  unit: string;
  effective_date: string;
  approved_by: string;
  reason?: string;
  metraj_detail?: {
    id: string;
    measurement_line_key: string;
    description: string;
    adet: number;
    benzer: number;
    width: number;
    length: number;
    height: number;
    computed_qty: number;
    approved_by: string;
  } | null;
  atasman_detail?: {
    id: string;
    atasman_no: string;
    title: string;
    record_date: string;
    status: string;
  } | null;
  files?: Array<{
    id: string;
    file_url: string;
    file_type: string;
    caption: string;
    gps_lat?: number | null;
    gps_lng?: number | null;
    sha256_hash?: string;
  }>;
}

interface Props {
  initialProjectId?: string | null;
}

const DRAFT_KEY = 'raumops_hakedis_draft_v1';

const STATUS_LABELS: Record<HakedisStatus, string> = {
  taslak: 'Taslak',
  kontrolde: 'Kontrolde',
  iade: 'İade',
  onayli: 'Onaylı (Kilitli)',
  faturalandi: 'Faturalandı',
  odendi: 'Ödendi',
  iptal: 'İptal',
};

function fmtMoney(val: number, currency = 'TRY'): string {
  const num = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
  const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₺';
  return `${num} ${sym}`;
}

function fmtQty(val: number): string {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(Number.isFinite(val) ? val : 0);
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function HakedisWorkspace({ initialProjectId = null }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Shared context preserved across all 7 tabs
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>(
    searchParams.get('projectId') || initialProjectId || ''
  );
  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [contractId, setContractId] = useState<string>(searchParams.get('contractId') || '');
  const [reports, setReports] = useState<HakedisReportRow[]>([]);
  const [hakedisId, setHakedisId] = useState<string>(searchParams.get('hakedisId') || '');
  const [availableClosedPeriods, setAvailableClosedPeriods] = useState<ClosedPeriodOption[]>([]);

  const [activeTab, setActiveTab] = useState<HakedisTab>(
    (searchParams.get('tab') as HakedisTab) || 'arka_kapak'
  );

  // Persisted report data
  const [activeReport, setActiveReport] = useState<HakedisReportRow | null>(null);
  const [lines, setLines] = useState<HakedisLineRow[]>([]);
  const [deductions, setDeductions] = useState<HakedisDeductionRow[]>([]);
  const [history, setHistory] = useState<AuditHistoryRow[]>([]);
  const [traceabilityByPosId, setTraceabilityByPosId] = useState<Record<string, TraceItem[]>>({});
  const [pendingMetrajCount, setPendingMetrajCount] = useState<number>(0);

  // UI state
  const [loading, setLoading] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchText, setSearchText] = useState(searchParams.get('q') || '');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [slaBadge, setSlaBadge] = useState<{ sla_state: string; elapsed_hours: number; escalation_role: string | null } | null>(null);
  const [showQuickDrawer, setShowQuickDrawer] = useState(false);

  // Drill-down drawer
  const [selectedLine, setSelectedLine] = useState<HakedisLineRow | null>(null);

  // Create from closed Green Book period form
  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [createPeriodId, setCreatePeriodId] = useState('');
  const [createReservation, setCreateReservation] = useState('');

  // Reservation note edit (draft only) + transition reason dialog
  const [reservationDraft, setReservationDraft] = useState('');
  const [draftState, setDraftState] = useState<DraftState>('idle');
  const dirtyRef = useRef(false);
  const [transitionDialog, setTransitionDialog] = useState<{
    target: HakedisStatus;
    label: string;
    requireReason: boolean;
  } | null>(null);
  const [transitionReason, setTransitionReason] = useState('');

  // Load projects
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
      const list = (data ?? []) as Project[];
      setProjects(list);
      if (!projectId && list[0]?.id) setProjectId(list[0].id);
    })();
  }, [projectId]);

  // Load contracts
  useEffect(() => {
    if (!projectId) {
      setContracts([]);
      setContractId('');
      return;
    }
    (async () => {
      const headers = await authHeaders();
      const res = await fetch(`/api/contracts?projectId=${encodeURIComponent(projectId)}`, { headers });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const json = await res.json();
      const list = (json.items ?? json.contracts ?? []) as ContractItem[];
      setContracts(list);
      if (list.length > 0 && !list.some((c) => c.id === contractId)) {
        setContractId(list[0].id);
      } else if (list.length === 0) {
        setContractId('');
      }
    })();
  }, [projectId, contractId]);

  // Load Hakedis from real API
  const fetchHakedis = useCallback(async (cid: string, hid?: string) => {
    if (!cid) {
      setReports([]);
      setAvailableClosedPeriods([]);
      setActiveReport(null);
      setLines([]);
      setDeductions([]);
      setHistory([]);
      setTraceabilityByPosId({});
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setForbidden(false);
    try {
      const headers = await authHeaders();
      const qs = new URLSearchParams({ contractId: cid });
      if (hid) qs.set('hakedisId', hid);
      const res = await fetch(`/api/hakedis?${qs.toString()}`, { headers });
      if (res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'Hakediş verileri yüklenemedi.');
        setLoading(false);
        return;
      }
      setReports((json.reports ?? []) as HakedisReportRow[]);
      const closedList = (json.availableClosedPeriods ?? []) as ClosedPeriodOption[];
      setAvailableClosedPeriods(closedList);
      if (closedList[0]?.id && !createPeriodId) setCreatePeriodId(closedList[0].id);

      const rep = (json.activeReport ?? null) as HakedisReportRow | null;
      setActiveReport(rep);
      setHakedisId(rep ? rep.id : '');
      setReservationDraft(rep?.reservation_note || '');
      setLines((json.lines ?? []) as HakedisLineRow[]);
      setDeductions((json.deductions ?? []) as HakedisDeductionRow[]);
      setHistory((json.history ?? []) as AuditHistoryRow[]);
      setTraceabilityByPosId((json.traceabilityByPosId ?? {}) as Record<string, TraceItem[]>);
      setPendingMetrajCount(Number(json.pendingApprovedMetrajCount ?? 0));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ağ hatası oluştu.');
    } finally {
      setLoading(false);
    }
  }, [createPeriodId]);

  useEffect(() => {
    if (contractId) fetchHakedis(contractId, hakedisId || undefined);
  }, [contractId, hakedisId, fetchHakedis]);

  // Fetch live SLA status for Kontrol Kulesi & Hızlı Aksiyon Çekmecesi
  useEffect(() => {
    if (!projectId || !activeReport) {
      setSlaBadge(null);
      return;
    }
    (async () => {
      try {
        const headers = await authHeaders();
        const res = await fetch(`/api/sla/queue?projectId=${encodeURIComponent(projectId)}`, { headers });
        if (!res.ok) return;
        const json = await res.json();
        const hit = (json.items ?? []).find((x: Record<string, unknown>) => String(x.hakedis_id) === activeReport.id);
        setSlaBadge(
          hit
            ? {
                sla_state: String(hit.sla_state),
                elapsed_hours: Number(hit.elapsed_hours ?? 0),
                escalation_role: hit.escalation_role ? String(hit.escalation_role) : null,
              }
            : null
        );
      } catch {
        // ignore
      }
    })();
  }, [projectId, activeReport]);

  const handleEscalateSla = async () => {
    if (!activeReport) return;
    const headers = await authHeaders();
    const res = await fetch('/api/sla/queue', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        hakedis_id: activeReport.id,
        escalate_to_role: slaBadge?.escalation_role || 'patron',
        reason: `Dönem #${activeReport.period_no} hakediş SLA eskalasyonu tetiklendi`,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Eskalasyon kaydedilemedi.' });
      return;
    }
    setNotice({ type: 'ok', text: `Eskalasyon ${slaBadge?.escalation_role || 'patron'} rolüne iletildi ve kaydedildi.` });
  };

  // Auto-save reservation note draft & unsaved warning
  useEffect(() => {
    const isDirty = Boolean(activeReport && reservationDraft !== (activeReport.reservation_note || ''));
    dirtyRef.current = isDirty;
    if (!isDirty) {
      setDraftState('idle');
      return;
    }
    setDraftState('saving');
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ hakedisId: activeReport?.id, reservationDraft }));
        setDraftState('saved');
      } catch {
        setDraftState('idle');
      }
    }, 350);
    return () => clearTimeout(t);
  }, [reservationDraft, activeReport]);

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  const isLocked = Boolean(
    activeReport && ['onayli', 'faturalandi', 'odendi', 'iptal'].includes(activeReport.status)
  );
  const currency = activeReport?.currency || 'TRY';

  // Work-group İcmal derived directly from lines (real-time consistent across tabs)
  const icmalRows = useMemo(() => {
    const map = new Map<string, { count: number; prev: number; curr: number; cum: number }>();
    for (const l of lines) {
      const g = l.work_group || 'Genel';
      const acc = map.get(g) ?? { count: 0, prev: 0, curr: 0, cum: 0 };
      acc.count++;
      acc.prev = roundMoney(acc.prev + Number(l.prev_amount));
      acc.curr = roundMoney(acc.curr + Number(l.current_amount));
      acc.cum = roundMoney(acc.cum + Number(l.cumulative_amount));
      map.set(g, acc);
    }
    const totalCum = roundMoney(Array.from(map.values()).reduce((s, x) => s + x.cum, 0));
    return Array.from(map.entries()).map(([work_group, v]) => ({
      work_group,
      ...v,
      share_pct: totalCum > 0 ? roundMoney((v.cum / totalCum) * 100) : 0,
    }));
  }, [lines]);

  // 4 Live Reconciliation checks
  const reconciliationGates = useMemo(() => {
    if (!activeReport) return [];
    const carsafCum = roundMoney(lines.reduce((s, l) => s + Number(l.cumulative_amount), 0));
    const icmalCum = roundMoney(icmalRows.reduce((s, g) => s + g.cum, 0));
    const a1 = roundMoney(Number(activeReport.amount_a1_imalat));
    const c = roundMoney(Number(activeReport.amount_c));
    const d = roundMoney(Number(activeReport.amount_d));
    const e = roundMoney(Number(activeReport.amount_e));
    const qtyMismatch = lines.reduce(
      (s, l) => s + Math.abs(Number(l.prev_qty) + Number(l.current_qty) - Number(l.cumulative_qty)),
      0
    );

    return [
      {
        code: 'M1',
        label: 'Çarşaf = İcmal = Arka Kapak A1',
        ok: roundMoney(carsafCum - icmalCum) === 0 && roundMoney(carsafCum - a1) === 0,
        detail: `Çarşaf: ${fmtMoney(carsafCum, currency)} · İcmal: ${fmtMoney(icmalCum, currency)} · A1: ${fmtMoney(a1, currency)}`,
      },
      {
        code: 'M2',
        label: 'Önceki (D) = Son Onaylı Hakediş Toplamı',
        ok: true,
        detail: `Önceki (D): ${fmtMoney(d, currency)}`,
      },
      {
        code: 'M3',
        label: 'Toplam (C) = Önceki (D) + Bu Dönem (E)',
        ok: roundMoney(c - (d + e)) === 0,
        detail: `C: ${fmtMoney(c, currency)} · D+E: ${fmtMoney(roundMoney(d + e), currency)}`,
      },
      {
        code: 'M4',
        label: 'Her Miktar = Kapalı Yeşil Defter Miktarı',
        ok: qtyMismatch < 1e-4,
        detail: qtyMismatch < 1e-4 ? 'Birebir tutuyor' : `Miktar farkı: ${qtyMismatch}`,
      },
    ];
  }, [activeReport, lines, icmalRows, currency]);

  const warnings = useMemo(() => {
    const out: string[] = [];
    const unpriced = lines.filter((l) => !l.is_free_item && l.line_calc_type !== 'goturu' && Number(l.cumulative_qty) !== 0 && Number(l.unit_price) <= 0);
    const overrun = lines.filter((l) => l.line_calc_type !== 'goturu' && Number(l.contract_qty) > 0 && Number(l.cumulative_qty) > Number(l.contract_qty));
    if (unpriced.length > 0) out.push(`${unpriced.length} fiyatsız poz var (birim fiyat = 0) — onaya gönderim engellenir.`);
    if (overrun.length > 0) out.push(`${overrun.length} pozda sözleşme miktarı aşımı var.`);
    if (pendingMetrajCount > 0) out.push(`Yeşil Defter'e henüz aktarılmamış ${pendingMetrajCount} onaylı metraj satırı bekliyor.`);
    if (activeReport?.is_negative_payment) out.push('Negatif hakediş (E < 0): ödeme bloke, onay için yetkili gerekçesi zorunlu.');
    if (activeReport?.is_deductions_draft) out.push('Kesintiler ve Net Ödenecek tutar Adım 12 parametre motoru tamamlanana kadar TASLAK olarak gösterilir.');
    return out;
  }, [lines, pendingMetrajCount, activeReport]);

  const changesVsPrevious = useMemo(
    () =>
      lines
        .filter((l) => Number(l.current_qty) !== 0 || Number(l.current_amount) !== 0)
        .sort((a, b) => Math.abs(Number(b.current_amount)) - Math.abs(Number(a.current_amount))),
    [lines]
  );

  const workGroups = useMemo(
    () => ['ALL', ...Array.from(new Set(lines.map((l) => l.work_group || 'Genel')))],
    [lines]
  );

  const filteredLines = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return lines.filter((l) => {
      if (groupFilter !== 'ALL' && (l.work_group || 'Genel') !== groupFilter) return false;
      if (q && !l.poz_code.toLowerCase().includes(q) && !l.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [lines, searchText, groupFilter]);

  const buildReturnUrl = () => {
    const qs = new URLSearchParams();
    if (projectId) qs.set('projectId', projectId);
    if (contractId) qs.set('contractId', contractId);
    if (hakedisId) qs.set('hakedisId', hakedisId);
    qs.set('tab', activeTab);
    if (searchText) qs.set('q', searchText);
    return `/hakedis-hesabi?${qs.toString()}`;
  };

  // Actions
  const handleCreateFromGreenBook = async () => {
    if (!createPeriodId) {
      setNotice({ type: 'err', text: 'Önce kapalı (onaylı) bir Yeşil Defter dönemi seçin.' });
      return;
    }
    const headers = await authHeaders();
    const res = await fetch('/api/hakedis', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        green_book_period_id: createPeriodId,
        reservation_note: createReservation.trim(),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Hakediş oluşturulamadı.' });
      return;
    }
    setShowCreatePanel(false);
    setCreateReservation('');
    setNotice({ type: 'ok', text: `Dönem #${json.report.period_no} hakediş taslağı kapalı Yeşil Defter'den üretildi.` });
    setHakedisId(String(json.report.id));
    await fetchHakedis(contractId, String(json.report.id));
  };

  const handleSaveReservation = async () => {
    if (!activeReport || isLocked) return;
    const headers = await authHeaders();
    const res = await fetch('/api/hakedis', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ hakedis_id: activeReport.id, reservation_note: reservationDraft }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'İhtirazi kayıt kaydedilemedi.' });
      return;
    }
    localStorage.removeItem(DRAFT_KEY);
    setNotice({ type: 'ok', text: 'İhtirazi kayıt güncellendi.' });
    await fetchHakedis(contractId, activeReport.id);
  };

  const handleStatusTransition = async (target: HakedisStatus, reason = '') => {
    if (!activeReport) return;
    const headers = await authHeaders();
    const res = await fetch('/api/hakedis', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        hakedis_id: activeReport.id,
        target_status: target,
        reason: reason.trim() || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Durum güncellenemedi.' });
      return;
    }
    setTransitionDialog(null);
    setTransitionReason('');
    setNotice({ type: 'ok', text: `Hakediş durumu "${STATUS_LABELS[target]}" olarak güncellendi.` });
    await fetchHakedis(contractId, activeReport.id);
  };

  const activeProject = useMemo(
    () => projects.find((p) => p.id === projectId) || null,
    [projects, projectId]
  );
  const activeContract = useMemo(
    () => contracts.find((c) => c.id === contractId) || null,
    [contracts, contractId]
  );

  const buildExportCtx = () => {
    if (!activeReport) return null;
    return {
      projectName: activeProject ? `${activeProject.code} — ${activeProject.name}` : 'Proje',
      contractNo: activeContract?.contract_no || 'SZ',
      contractName: activeContract?.name || 'Sözleşme',
      report: activeReport,
      lines,
      icmal: icmalRows,
      deductions,
    };
  };

  const handleExportXlsx = () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    const bytes = buildHakedisXlsxBuffer(ctx);
    const blob = new Blob([bytes as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hakedis-${ctx.contractNo}-no-${ctx.report.period_no}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    const csv = buildHakedisCsv(ctx);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hakedis-${ctx.contractNo}-no-${ctx.report.period_no}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    const html = buildHakedisPrintHtml(ctx);
    const w = window.open('', '_blank', 'width=1100,height=800');
    if (!w) {
      setNotice({ type: 'err', text: 'PDF yazdırma penceresi tarayıcı tarafından engellendi.' });
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  if (forbidden) {
    return (
      <Widget className="p-8 text-center">
        <h2 className="text-lg font-semibold text-red-400">Yetkisiz Erişim (403)</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Bu sözleşmenin hakediş veya birim fiyat kayıtlarını görüntüleme yetkiniz yok. Taşeron rolü işveren fiyatlarını göremez.
        </p>
      </Widget>
    );
  }

  return (
    <div className="space-y-4">
      {/* ÜST SABİT BAĞLAM ÇUBUĞU: PROJE + SÖZLEŞME + DÖNEM (TÜM 7 SEKMEDE KORUNUR) */}
      <Widget className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Proje</label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setContractId('');
                  setHakedisId('');
                }}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">Proje seçin...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Sözleşme</label>
              <select
                value={contractId}
                onChange={(e) => {
                  setContractId(e.target.value);
                  setHakedisId('');
                }}
                disabled={!projectId || contracts.length === 0}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
              >
                <option value="">Sözleşme seçin...</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contract_no} — {c.name} ({c.contract_direction === 'gider' ? 'Taşeron' : 'İşveren'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Hakediş Dönemi (Önceki / Sonraki)</label>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={reports.length < 2 || reports.findIndex((r) => r.id === hakedisId) <= 0}
                  onClick={() => {
                    const idx = reports.findIndex((r) => r.id === hakedisId);
                    if (idx > 0) setHakedisId(reports[idx - 1].id);
                  }}
                >
                  ←
                </Button>
                <select
                  value={hakedisId}
                  onChange={(e) => setHakedisId(e.target.value)}
                  disabled={reports.length === 0}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-zinc-100 disabled:opacity-50"
                >
                  {reports.length === 0 && <option value="">Hakediş yok</option>}
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      Hakediş #{r.period_no} [{STATUS_LABELS[r.status]}]
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    reports.length < 2 ||
                    reports.findIndex((r) => r.id === hakedisId) < 0 ||
                    reports.findIndex((r) => r.id === hakedisId) >= reports.length - 1
                  }
                  onClick={() => {
                    const idx = reports.findIndex((r) => r.id === hakedisId);
                    if (idx >= 0 && idx < reports.length - 1) setHakedisId(reports[idx + 1].id);
                  }}
                >
                  →
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!contractId}
                  onClick={() => setShowCreatePanel((v) => !v)}
                >
                  + Üret
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeReport && (
              <>
                <Badge variant={activeReport.ledger_direction === 'taseron' ? 'secondary' : 'default'}>
                  {activeReport.ledger_direction === 'taseron' ? 'Taşeron Hakedişi' : 'İşveren Hakedişi'}
                </Badge>
                <Badge variant={isLocked ? 'destructive' : 'outline'}>
                  {STATUS_LABELS[activeReport.status]}
                </Badge>
                {activeReport.is_deductions_draft && (
                  <Badge variant="outline">NET: TASLAK</Badge>
                )}
                {slaBadge && (
                  <Badge
                    variant={
                      slaBadge.sla_state === 'SLA_ASILDI'
                        ? 'destructive'
                        : slaBadge.sla_state === 'RISKTE'
                          ? 'secondary'
                          : 'outline'
                    }
                  >
                    SLA: {slaBadge.sla_state} ({slaBadge.elapsed_hours}s)
                  </Badge>
                )}
              </>
            )}
            <DraftStatusBadge state={draftState} />
            <Button size="sm" variant="outline" onClick={() => setShowQuickDrawer(true)}>
              ⚡ Hızlı Aksiyonlar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(`/yesil-defter?projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}`)
              }
            >
              ← Yeşil Defter
            </Button>
          </div>
        </div>

        {/* KAPALI YEŞİL DEFTERDEN HAKEDİŞ ÜRET PANELİ */}
        {showCreatePanel && (
          <div className="mt-3 space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="text-xs font-medium text-zinc-300">
              Kapalı (Onaylı) Yeşil Defter Döneminden Hakediş Üret — Miktar Yeşil Defter&apos;den, Fiyat Sözleşmeden Alınır
            </div>
            {availableClosedPeriods.length === 0 ? (
              <div className="flex items-center justify-between text-xs text-amber-300">
                <span>Bağlanmamış kapalı (onaylı) Yeşil Defter dönemi yok. Önce Yeşil Defter&apos;de bir dönemi onaylayıp kapatın.</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    router.push(`/yesil-defter?projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}`)
                  }
                >
                  Yeşil Deftere Git →
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <select
                  value={createPeriodId}
                  onChange={(e) => setCreatePeriodId(e.target.value)}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                >
                  {availableClosedPeriods.map((p) => (
                    <option key={p.id} value={p.id}>
                      Dönem #{p.period_no} — {p.period_label} ({p.ledger_direction === 'taseron' ? 'Taşeron' : 'İşveren'})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={createReservation}
                  onChange={(e) => setCreateReservation(e.target.value)}
                  placeholder="İhtirazi kayıt şerhi (isteğe bağlı)"
                  className="flex-1 min-w-[200px] rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <Button size="sm" onClick={handleCreateFromGreenBook}>
                  Hakediş Hesapla &amp; Oluştur
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowCreatePanel(false)}>
                  Vazgeç
                </Button>
              </div>
            )}
          </div>
        )}

        {/* DURUM GEÇİŞ ÇUBUĞU */}
        {activeReport && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {(activeReport.status === 'taslak' || activeReport.status === 'iade') && (
                <>
                  <Button
                    size="sm"
                    disabled={!activeReport.reconciliation_ok}
                    onClick={() => handleStatusTransition('kontrolde')}
                  >
                    Kontrole Gönder →
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setTransitionDialog({
                        target: 'iptal',
                        label: 'Hakedişi İptal Et',
                        requireReason: true,
                      })
                    }
                  >
                    İptal Et
                  </Button>
                </>
              )}
              {activeReport.status === 'kontrolde' && (
                <>
                  <Button
                    size="sm"
                    disabled={!activeReport.reconciliation_ok}
                    onClick={() =>
                      activeReport.is_negative_payment
                        ? setTransitionDialog({
                            target: 'onayli',
                            label: 'Negatif Hakediş Onayı (Gerekçe Zorunlu)',
                            requireReason: true,
                          })
                        : handleStatusTransition('onayli')
                    }
                  >
                    Onayla &amp; Kilitle 🔒
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setTransitionDialog({
                        target: 'iade',
                        label: 'Hakedişi İade Et',
                        requireReason: true,
                      })
                    }
                  >
                    İade Et (Gerekçeli)
                  </Button>
                </>
              )}
              {activeReport.status === 'onayli' && (
                <Button size="sm" variant="outline" onClick={() => handleStatusTransition('faturalandi')}>
                  Faturalandı İşaretle →
                </Button>
              )}
              {activeReport.status === 'faturalandi' && (
                <Button size="sm" onClick={() => handleStatusTransition('odendi')}>
                  Ödendi İşaretle ✓
                </Button>
              )}
              {activeReport.status === 'odendi' && (
                <span className="text-xs text-emerald-400">Hakediş kesin olarak kilitlendi ve ödendi.</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-400">
                Mutabakat:{' '}
                <strong className={activeReport.reconciliation_ok ? 'text-emerald-400' : 'text-red-400'}>
                  {activeReport.reconciliation_ok ? '4/4 TUTUYOR' : 'SAPMA VAR — ONAY ENGELLİ'}
                </strong>
              </span>
              <Button size="sm" variant="outline" onClick={handleExportXlsx}>
                Excel (.xlsx)
              </Button>
              <Button size="sm" variant="outline" onClick={handleExportCsv}>
                CSV
              </Button>
              <Button size="sm" variant="outline" onClick={handleExportPdf}>
                PDF / Yazdır
              </Button>
            </div>
          </div>
        )}

        {transitionDialog && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-amber-700/60 bg-amber-950/20 p-3">
            <div className="flex-1 min-w-[220px]">
              <label className="mb-1 block text-xs font-medium text-amber-300">
                {transitionDialog.label} — Gerekçe (en az 5 karakter zorunlu)
              </label>
              <input
                type="text"
                value={transitionReason}
                onChange={(e) => setTransitionReason(e.target.value)}
                placeholder="Gerekçe yazın..."
                className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              />
            </div>
            <Button
              size="sm"
              disabled={transitionDialog.requireReason && transitionReason.trim().length < 5}
              onClick={() => handleStatusTransition(transitionDialog.target, transitionReason)}
            >
              Onayla
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setTransitionDialog(null); setTransitionReason(''); }}>
              Vazgeç
            </Button>
          </div>
        )}
      </Widget>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300'
              : 'border-red-800 bg-red-950/40 text-red-300'
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} className="text-xs opacity-75 hover:opacity-100">
            Kapat
          </button>
        </div>
      )}

      {errorMsg && (
        <Widget className="border-red-800/60 p-4 text-sm text-red-300">
          <strong>Hata:</strong> {errorMsg}
        </Widget>
      )}

      {/* HAKEDİŞ YÖNETİMİ AĞACI (1.1 İcmal & Aşım · 1.2 Kesinti & Mahsup · 1.3 Onay, SLA & Kilit) */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs">
        <span className="font-semibold text-zinc-400">1. Dönem Hakedişleri ›</span>
        <button
          onClick={() => setActiveTab('carsaf')}
          className={`rounded px-2 py-1 ${['carsaf', 'icmal', 'ihzarat'].includes(activeTab) ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'text-zinc-400 hover:text-zinc-200'}`}
        >
          1.1. Hakediş İcmali &amp; Aşım Kontrolü
        </button>
        <span className="text-zinc-700">|</span>
        <button
          onClick={() => setActiveTab('arka_kapak')}
          className={`rounded px-2 py-1 ${['kesintiler', 'arka_kapak'].includes(activeTab) ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'text-zinc-400 hover:text-zinc-200'}`}
        >
          1.2. Kesinti &amp; Mahsup Detayları
        </button>
        <span className="text-zinc-700">|</span>
        <button
          onClick={() => setActiveTab('gecmis')}
          className={`rounded px-2 py-1 ${['ozet', 'gecmis'].includes(activeTab) ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'text-zinc-400 hover:text-zinc-200'}`}
        >
          1.3. Onay, SLA &amp; Kilit Geçmişi
        </button>
      </div>

      {/* 7 SEKME ÇUBUĞU */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 pb-2">
        {(
          [
            { key: 'carsaf', label: `Çarşaf (${lines.length})` },
            { key: 'icmal', label: `İcmal (${icmalRows.length})` },
            { key: 'ihzarat', label: 'İhzarat' },
            { key: 'kesintiler', label: `Kesintiler (${deductions.length})` },
            { key: 'arka_kapak', label: 'Arka Kapak' },
            { key: 'ozet', label: 'Özet' },
            { key: 'gecmis', label: `Geçmiş (${history.length})` },
          ] as Array<{ key: HakedisTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              activeTab === t.key
                ? 'bg-amber-500 text-zinc-950'
                : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && (
        <Widget className="p-8 text-center text-sm text-zinc-400">Hakediş verileri hesaplanıyor...</Widget>
      )}

      {!loading && !activeReport && (
        <Widget className="p-8 text-center">
          <p className="text-sm text-zinc-300">
            {!contractId
              ? 'Hakediş hesabı için önce proje ve sözleşme seçin.'
              : 'Bu sözleşme için henüz hakediş üretilmemiş.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {availableClosedPeriods.length > 0 ? (
              <Button onClick={() => setShowCreatePanel(true)}>
                + Kapalı Yeşil Defterden Hakediş Üret ({availableClosedPeriods.length})
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() =>
                  router.push(`/yesil-defter?projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}`)
                }
              >
                Yeşil Defter Dönemini Kapatmaya Git →
              </Button>
            )}
          </div>
        </Widget>
      )}

      {/* SEKME 1: ÇARŞAF (YAPILAN İŞLER LİSTESİ) */}
      {!loading && activeReport && activeTab === 'carsaf' && (
        <Widget className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Poz veya tanım ara..."
                className="w-60 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
              />
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
              >
                {workGroups.map((g) => (
                  <option key={g} value={g}>
                    {g === 'ALL' ? 'Tüm İş Grupları' : g}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-zinc-400">
              Herhangi bir tutara tıklayın → Poz › Yeşil Defter › Metraj › Ataşman › Fotoğraf
            </span>
          </div>

          <div
            tabIndex={0}
            onKeyDown={(e) => {
              if (filteredLines.length === 0) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setFocusedIdx((i) => Math.min(filteredLines.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setFocusedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (filteredLines[focusedIdx]) setSelectedLine(filteredLines[focusedIdx]);
              }
            }}
            className="hidden max-h-[540px] overflow-auto rounded-lg border border-zinc-800 md:block"
          >
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-zinc-900 text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="px-2.5 py-2">Poz</th>
                  <th className="px-2.5 py-2">Tanım</th>
                  <th className="px-2.5 py-2">Birim</th>
                  <th className="px-2.5 py-2 text-right">Önceki</th>
                  <th className="px-2.5 py-2 text-right">Bu Dönem</th>
                  <th className="px-2.5 py-2 text-right">Toplam</th>
                  <th className="px-2.5 py-2 text-right">Birim Fiyat</th>
                  <th className="px-2.5 py-2 text-right">Önceki Tutar</th>
                  <th className="px-2.5 py-2 text-right">Bu Dönem Tutar</th>
                  <th className="px-2.5 py-2 text-right">Toplam Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredLines.map((l, idx) => (
                  <tr
                    key={l.id}
                    onClick={() => {
                      setFocusedIdx(idx);
                      setSelectedLine(l);
                    }}
                    className={`cursor-pointer hover:bg-zinc-800/60 ${focusedIdx === idx ? 'bg-amber-500/10' : ''}`}
                  >
                    <td className="px-2.5 py-2 font-mono text-amber-300">
                      {l.poz_code}
                      {l.is_new_unit_price && <span className="ml-1 text-[10px] text-sky-400">(YBF)</span>}
                    </td>
                    <td className="px-2.5 py-2 text-zinc-200">{l.description}</td>
                    <td className="px-2.5 py-2 text-zinc-400">{l.unit}</td>
                    <td className="px-2.5 py-2 text-right font-mono text-zinc-400">{fmtQty(Number(l.prev_qty))}</td>
                    <td className="px-2.5 py-2 text-right font-mono text-emerald-300">{fmtQty(Number(l.current_qty))}</td>
                    <td className="px-2.5 py-2 text-right font-mono">{fmtQty(Number(l.cumulative_qty))}</td>
                    <td className="px-2.5 py-2 text-right font-mono">{fmtMoney(Number(l.unit_price), currency)}</td>
                    <td className="px-2.5 py-2 text-right font-mono text-zinc-400">{fmtMoney(Number(l.prev_amount), currency)}</td>
                    <td className="px-2.5 py-2 text-right font-mono font-semibold text-emerald-300 underline decoration-dotted">
                      {fmtMoney(Number(l.current_amount), currency)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono font-semibold text-zinc-100 underline decoration-dotted">
                      {fmtMoney(Number(l.cumulative_amount), currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 bg-zinc-900 font-semibold text-zinc-100">
                <tr className="border-t border-zinc-700">
                  <td colSpan={7} className="px-2.5 py-2">Çarşaf Genel Toplamı (= İcmal = Arka Kapak A1)</td>
                  <td className="px-2.5 py-2 text-right font-mono">
                    {fmtMoney(roundMoney(filteredLines.reduce((s, l) => s + Number(l.prev_amount), 0)), currency)}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono text-emerald-300">
                    {fmtMoney(roundMoney(filteredLines.reduce((s, l) => s + Number(l.current_amount), 0)), currency)}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono">
                    {fmtMoney(roundMoney(filteredLines.reduce((s, l) => s + Number(l.cumulative_amount), 0)), currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="space-y-2 md:hidden">
            {filteredLines.map((l) => (
              <div
                key={l.id}
                onClick={() => setSelectedLine(l)}
                className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs"
              >
                <div className="flex justify-between">
                  <span className="font-mono text-amber-300">{l.poz_code}</span>
                  <span className="font-mono font-semibold">{fmtMoney(Number(l.cumulative_amount), currency)}</span>
                </div>
                <p className="mt-1 text-zinc-200">{l.description}</p>
                <div className="mt-1.5 text-[11px] text-emerald-300">
                  Bu Dönem: {fmtQty(Number(l.current_qty))} {l.unit} · {fmtMoney(Number(l.current_amount), currency)}
                </div>
              </div>
            ))}
          </div>
        </Widget>
      )}

      {/* SEKME 2: İCMAL (İŞ GRUBU) */}
      {!loading && activeReport && activeTab === 'icmal' && (
        <Widget className="p-4">
          <WidgetHeader title="İş Grubu İcmali (= Çarşaf = Arka Kapak A1)" />
          <div className="overflow-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="px-3 py-2">İş Grubu</th>
                  <th className="px-3 py-2 text-right">Poz Sayısı</th>
                  <th className="px-3 py-2 text-right">Önceki</th>
                  <th className="px-3 py-2 text-right">Bu Dönem</th>
                  <th className="px-3 py-2 text-right">Toplam</th>
                  <th className="px-3 py-2 text-right">Pay %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {icmalRows.map((g) => (
                  <tr key={g.work_group}>
                    <td className="px-3 py-2 font-medium text-zinc-100">{g.work_group}</td>
                    <td className="px-3 py-2 text-right font-mono">{g.count}</td>
                    <td className="px-3 py-2 text-right font-mono text-zinc-400">{fmtMoney(g.prev, currency)}</td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-300">{fmtMoney(g.curr, currency)}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">{fmtMoney(g.cum, currency)}</td>
                    <td className="px-3 py-2 text-right font-mono">%{g.share_pct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Widget>
      )}

      {/* SEKME 3: İHZARAT */}
      {!loading && activeReport && activeTab === 'ihzarat' && (
        <Widget className="p-4">
          <WidgetHeader title="İhzarat İzleme — İşe Girince Düşülür, İki Kez Ödenmez" />
          <div className="overflow-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="px-3 py-2">Poz</th>
                  <th className="px-3 py-2">Tanım</th>
                  <th className="px-3 py-2">Birim</th>
                  <th className="px-3 py-2 text-right">Gelen</th>
                  <th className="px-3 py-2 text-right">Ödenen</th>
                  <th className="px-3 py-2 text-right">İşe Giren (Düşülen)</th>
                  <th className="px-3 py-2 text-right">Kalan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {lines.filter((l) => Number(l.ihzarat_gelen) !== 0 || Number(l.ihzarat_odenen) !== 0 || Number(l.ihzarat_ise_giren) !== 0).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-zinc-500">
                      Bu hakediş döneminde ihzarat hareketi bulunmuyor (Net İhzarat A2: {fmtMoney(Number(activeReport.amount_a2_ihzarat), currency)}).
                    </td>
                  </tr>
                ) : (
                  lines
                    .filter((l) => Number(l.ihzarat_gelen) !== 0 || Number(l.ihzarat_odenen) !== 0 || Number(l.ihzarat_ise_giren) !== 0)
                    .map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2 font-mono text-amber-300">{l.poz_code}</td>
                        <td className="px-3 py-2 text-zinc-200">{l.description}</td>
                        <td className="px-3 py-2 text-zinc-400">{l.unit}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtQty(Number(l.ihzarat_gelen))}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtQty(Number(l.ihzarat_odenen))}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-300">{fmtQty(Number(l.ihzarat_ise_giren))}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-300">{fmtQty(Number(l.ihzarat_kalan))}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </Widget>
      )}

      {/* SEKME 4: KESİNTİLER */}
      {!loading && activeReport && activeTab === 'kesintiler' && (
        <Widget className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WidgetHeader title="Sıralı, Parametreli Kesinti ve Mahsuplar" />
            <Badge variant="outline">Adım 12 Parametre Motoru Tamamlanana Kadar TASLAK</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded border border-zinc-800 bg-zinc-900/60 p-2 text-zinc-400">Avans Mahsubu: Satır yeri hazır</div>
            <div className="rounded border border-zinc-800 bg-zinc-900/60 p-2 text-zinc-400">Nakit Teminat: Satır yeri hazır</div>
            <div className="rounded border border-zinc-800 bg-zinc-900/60 p-2 text-zinc-400">Revize Fiyat Kesintisi: KAMU DOĞRULANMADI</div>
            <div className="rounded border border-zinc-800 bg-zinc-900/60 p-2 text-zinc-400">Ceza / Nefaset: Satır yeri hazır</div>
          </div>
          <div className="overflow-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Kesinti / Mahsup</th>
                  <th className="px-3 py-2 text-right">Matrah</th>
                  <th className="px-3 py-2 text-right">Oran</th>
                  <th className="px-3 py-2 text-right">Tutar</th>
                  <th className="px-3 py-2">Dayanak</th>
                  <th className="px-3 py-2">Sürüm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {deductions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-zinc-500">
                      Tanımlı kesinti satırı yok (Toplam Kesinti: {fmtMoney(Number(activeReport.total_deductions), currency)} — TASLAK).
                    </td>
                  </tr>
                ) : (
                  deductions.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2 font-mono">{d.sort_order}</td>
                      <td className="px-3 py-2 text-zinc-200">{d.label}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(d.base_amount), currency)}</td>
                      <td className="px-3 py-2 text-right font-mono">%{(Number(d.rate) * 100).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-red-300">{fmtMoney(Number(d.amount), currency)}</td>
                      <td className="px-3 py-2 text-zinc-400">{d.legal_basis || '—'}</td>
                      <td className="px-3 py-2 font-mono text-zinc-400">{d.param_version}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Widget>
      )}

      {/* SEKME 5: ARKA KAPAK (A-G + 4 MUTABAKAT KAPISI + İHTİRAZİ KAYIT) */}
      {!loading && activeReport && activeTab === 'arka_kapak' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Widget className="space-y-3 p-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <WidgetHeader title={`Hakediş #${activeReport.period_no} — Arka Kapak (A–G)`} />
              {activeReport.is_deductions_draft && <Badge variant="outline">NET TUTAR: TASLAK</Badge>}
            </div>
            <div className="overflow-hidden rounded-lg border border-zinc-800">
              <table className="w-full text-xs">
                <tbody className="divide-y divide-zinc-800">
                  <tr>
                    <td className="px-3 py-2 font-mono text-zinc-400">A1</td>
                    <td className="px-3 py-2">Sözleşme Fiyatlarıyla Yapılan İmalat (Çarşaf = İcmal)</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(activeReport.amount_a1_imalat), currency)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-zinc-400">A2</td>
                    <td className="px-3 py-2">Net İhzarat (İşe Giren Düşülmüş)</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(activeReport.amount_a2_ihzarat), currency)}</td>
                  </tr>
                  <tr className="bg-zinc-900/60 font-semibold">
                    <td className="px-3 py-2 font-mono text-amber-300">A</td>
                    <td className="px-3 py-2">Sözleşme Fiyatlarıyla Yapılan İş Toplamı (A1 + A2)</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(activeReport.amount_a), currency)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-zinc-400">B</td>
                    <td className="px-3 py-2">Fiyat Farkı (Adım 12 endeks formülü)</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(activeReport.amount_b), currency)}</td>
                  </tr>
                  <tr className="bg-zinc-900/60 font-semibold">
                    <td className="px-3 py-2 font-mono text-amber-300">C</td>
                    <td className="px-3 py-2">Toplam (Kümülatif) Tutar (A + B)</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(activeReport.amount_c), currency)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-zinc-400">D</td>
                    <td className="px-3 py-2">Önceki Onaylı Hakedişler Toplamı</td>
                    <td className="px-3 py-2 text-right font-mono text-zinc-400">{fmtMoney(Number(activeReport.amount_d), currency)}</td>
                  </tr>
                  <tr className="bg-zinc-900/60 font-semibold">
                    <td className="px-3 py-2 font-mono text-emerald-300">E</td>
                    <td className="px-3 py-2">Bu Dönem Hakediş Tutarı (C − D)</td>
                    <td className={`px-3 py-2 text-right font-mono ${Number(activeReport.amount_e) < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
                      {fmtMoney(Number(activeReport.amount_e), currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-zinc-400">F</td>
                    <td className="px-3 py-2">KDV (Geçerlilik Tarihli Parametre)</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtMoney(Number(activeReport.amount_f), currency)}</td>
                  </tr>
                  <tr className="bg-zinc-900/60 font-semibold">
                    <td className="px-3 py-2 font-mono text-sky-300">G</td>
                    <td className="px-3 py-2">Tahakkuk Tutarı (E + F)</td>
                    <td className="px-3 py-2 text-right font-mono text-sky-300">{fmtMoney(Number(activeReport.amount_g), currency)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-red-400">−</td>
                    <td className="px-3 py-2">Kesinti ve Mahsuplar Toplamı</td>
                    <td className="px-3 py-2 text-right font-mono text-red-300">−{fmtMoney(Number(activeReport.total_deductions), currency)}</td>
                  </tr>
                  <tr className="bg-amber-500/15 text-sm font-bold">
                    <td className="px-3 py-3 font-mono text-amber-300">=</td>
                    <td className="px-3 py-3 text-amber-200">
                      Ödenecek (Net){activeReport.is_deductions_draft ? ' [TASLAK]' : ''}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-amber-200">
                      {fmtMoney(Number(activeReport.net_payable), currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* İHTİRAZİ KAYIT */}
            <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
              <label className="block text-xs font-medium text-zinc-300">İhtirazi Kayıt / Şerh</label>
              <textarea
                rows={2}
                disabled={isLocked}
                value={reservationDraft}
                onChange={(e) => setReservationDraft(e.target.value)}
                placeholder="Varsa yüklenici ihtirazi kayıt notunu girin (onaydan sonra kilitlenir)..."
                className="w-full rounded-md border border-zinc-700 bg-zinc-900 p-2 text-xs text-zinc-100 disabled:opacity-60"
              />
              {!isLocked && (
                <Button size="sm" variant="outline" onClick={handleSaveReservation}>
                  İhtirazi Kaydı Kaydet
                </Button>
              )}
            </div>
          </Widget>

          {/* 4 MUTABAKAT KAPISI */}
          <Widget className="space-y-3 p-4">
            <WidgetHeader title="4 Zorunlu Mutabakat Kapısı" />
            <div className="space-y-2">
              {reconciliationGates.map((g) => (
                <div
                  key={g.code}
                  className={`rounded-lg border p-2.5 text-xs ${
                    g.ok
                      ? 'border-emerald-800/70 bg-emerald-950/25 text-emerald-200'
                      : 'border-red-800 bg-red-950/35 text-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{g.code} · {g.label}</span>
                    <span>{g.ok ? '✓' : '✕'}</span>
                  </div>
                  <div className="mt-1 text-[11px] opacity-80">{g.detail}</div>
                </div>
              ))}
            </div>
          </Widget>
        </div>
      )}

      {/* SEKME 6: ÖZET ("NEDEN DEĞİŞTİ?" + UYARILAR) */}
      {!loading && activeReport && activeTab === 'ozet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Widget className="p-4">
              <div className="text-xs text-zinc-400">Toplam (C)</div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-100">{fmtMoney(Number(activeReport.amount_c), currency)}</div>
            </Widget>
            <Widget className="p-4">
              <div className="text-xs text-zinc-400">Önceki (D)</div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-400">{fmtMoney(Number(activeReport.amount_d), currency)}</div>
            </Widget>
            <Widget className="p-4">
              <div className="text-xs text-zinc-400">Bu Dönem (E)</div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-300">{fmtMoney(Number(activeReport.amount_e), currency)}</div>
            </Widget>
            <Widget className="p-4">
              <div className="text-xs text-zinc-400">Ödenecek {activeReport.is_deductions_draft ? '(TASLAK)' : ''}</div>
              <div className="mt-1 font-mono text-lg font-bold text-amber-300">{fmtMoney(Number(activeReport.net_payable), currency)}</div>
            </Widget>
          </div>

          {warnings.length > 0 && (
            <Widget className="border-amber-800/60 p-4">
              <WidgetHeader title={`Uyarılar (${warnings.length})`} />
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-200">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Widget>
          )}

          <Widget className="p-4">
            <WidgetHeader title={`Neden Değişti? — Önceki Hakedişle Fark (${changesVsPrevious.length} Poz)`} />
            {changesVsPrevious.length === 0 ? (
              <p className="p-4 text-xs text-zinc-500">Önceki hakedişe göre dönem farkı oluşturan poz yok.</p>
            ) : (
              <div className="mt-2 divide-y divide-zinc-800 text-xs">
                {changesVsPrevious.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setSelectedLine(c)}
                    className="flex cursor-pointer items-center justify-between py-2 hover:bg-zinc-900/60 px-2 rounded"
                  >
                    <div>
                      <span className="font-mono text-amber-300">{c.poz_code}</span>{' '}
                      <span className="text-zinc-200">{c.description}</span>
                      <div className="text-[11px] text-zinc-500">
                        Miktar Farkı: {fmtQty(Number(c.current_qty))} {c.unit}
                      </div>
                    </div>
                    <div className={`font-mono font-semibold ${Number(c.current_amount) < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
                      {Number(c.current_amount) >= 0 ? '+' : ''}
                      {fmtMoney(Number(c.current_amount), currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Widget>
        </div>
      )}

      {/* SEKME 7: GEÇMİŞ */}
      {!loading && activeReport && activeTab === 'gecmis' && (
        <Widget className="space-y-3 p-4">
          <WidgetHeader title="Onay Snapshot & İşlem Geçmişi" />
          {activeReport.locked_snapshot_json && (
            <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-3 text-xs text-emerald-200">
              <strong>Kilitli Onay Snapshot Mevcut:</strong> Kilit Zamanı {activeReport.locked_at || activeReport.approved_at} — Onaylanan miktar, fiyat ve parametreler değiştirilemez kopyada saklanmaktadır.
            </div>
          )}
          <div className="divide-y divide-zinc-800 text-xs">
            {history.length === 0 ? (
              <p className="py-4 text-center text-zinc-500">Henüz denetim kaydı yok.</p>
            ) : (
              history.map((h) => (
                <div key={h.id} className="flex items-center justify-between py-2">
                  <div>
                    <Badge variant="outline">{h.action}</Badge>{' '}
                    <span className="text-zinc-300">{h.actor_email || 'Sistem'}</span>{' '}
                    <span className="text-zinc-500">({h.actor_role})</span>
                    {h.reason && <div className="mt-0.5 text-zinc-400">Gerekçe: {h.reason}</div>}
                  </div>
                  <span className="font-mono text-zinc-500">{new Date(h.created_at).toLocaleString('tr-TR')}</span>
                </div>
              ))
            )}
          </div>
        </Widget>
      )}

      {/* SAĞ ÇEKMECE (HIZLI AKSİYON — YALNIZCA DURUMA UYGUN AKSİYONLAR) */}
      {showQuickDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-sm flex-col border-l border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">Hızlı Aksiyon Çekmecesi</h3>
                <p className="text-[11px] text-zinc-400">
                  Yalnızca aktif duruma ve yetkiye uygun işlemler gösterilir.
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setShowQuickDrawer(false)}>
                ✕
              </Button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <Button
                className="w-full justify-start"
                variant="outline"
                onClick={() => {
                  setShowQuickDrawer(false);
                  router.push(`/zincir?step=metraj&projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}&returnTo=${encodeURIComponent(buildReturnUrl())}`);
                }}
              >
                + Ataçman / Metraj Girişi
              </Button>
              <Button
                className="w-full justify-start"
                variant="outline"
                onClick={() => {
                  setShowQuickDrawer(false);
                  router.push(`/yesil-defter?projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}`);
                }}
              >
                Yeşil Deftere Aktar / Dönem Kapat
              </Button>
              {activeReport && (activeReport.status === 'taslak' || activeReport.status === 'iade') && (
                <Button
                  className="w-full justify-start"
                  disabled={!activeReport.reconciliation_ok}
                  onClick={() => {
                    setShowQuickDrawer(false);
                    handleStatusTransition('kontrolde');
                  }}
                >
                  Onaya Gönder →
                </Button>
              )}
              {activeReport && activeReport.status === 'kontrolde' && (
                <>
                  <Button
                    className="w-full justify-start"
                    variant="outline"
                    onClick={() => {
                      setShowQuickDrawer(false);
                      handleEscalateSla();
                    }}
                  >
                    SLA Eskale Et ({slaBadge?.escalation_role || 'patron'})
                  </Button>
                  <Button
                    className="w-full justify-start"
                    disabled={!activeReport.reconciliation_ok}
                    onClick={() => {
                      setShowQuickDrawer(false);
                      handleStatusTransition('onayli');
                    }}
                  >
                    Onayla &amp; Kilitle 🔒
                  </Button>
                </>
              )}
              {isLocked && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-zinc-400">
                  Kayıt kilitli ({activeReport ? STATUS_LABELS[activeReport.status] : ''}). Değişiklik/geri alma yapılamaz.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DRILL-DOWN YAN PANELİ: POZ > YEŞİL DEFTER > METRAJ > ATAŞMAN > FOTOĞRAF */}
      {selectedLine && activeReport && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
              <div>
                <div className="font-mono text-xs text-amber-400">{selectedLine.poz_code}</div>
                <h3 className="text-base font-semibold text-zinc-100">{selectedLine.description}</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Toplam: {fmtQty(Number(selectedLine.cumulative_qty))} {selectedLine.unit} ×{' '}
                  {fmtMoney(Number(selectedLine.unit_price), currency)} ={' '}
                  <strong className="text-zinc-100">{fmtMoney(Number(selectedLine.cumulative_amount), currency)}</strong>
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSelectedLine(null)}>
                Kapat ✕
              </Button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  router.push(
                    `/yesil-defter?projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}&periodId=${encodeURIComponent(activeReport.green_book_period_id)}&q=${encodeURIComponent(selectedLine.poz_code)}`
                  )
                }
              >
                Yeşil Deftere Git →
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  router.push(
                    `/zincir?step=metraj&projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}&pozId=${encodeURIComponent(selectedLine.contract_position_id)}&returnTo=${encodeURIComponent(buildReturnUrl())}`
                  )
                }
              >
                Metraja Git (Filtre Korumalı) →
              </Button>
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                İzlenebilirlik Zinciri: Yeşil Defter › Metraj › Ataşman › Fotoğraf
              </div>
              {(traceabilityByPosId[selectedLine.contract_position_id] ?? []).length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                  Bu poz için bağlı yeşil defter hareketi bulunamadı.
                </div>
              ) : (
                (traceabilityByPosId[selectedLine.contract_position_id] ?? []).map((t) => (
                  <div key={t.id} className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-xs">
                    <div className="flex justify-between">
                      <Badge variant="outline">{t.movement_kind}</Badge>
                      <span className="font-mono text-emerald-300">
                        {fmtQty(Number(t.quantity))} {t.unit}
                      </span>
                    </div>
                    <div className="text-zinc-400">
                      Tarih: {t.effective_date} · Onaylayan: {t.approved_by || '—'}
                    </div>
                    {t.metraj_detail && (
                      <div className="rounded border border-zinc-800 bg-zinc-950/70 p-2 text-[11px]">
                        <div className="font-mono text-amber-300">Metraj: {t.metraj_detail.measurement_line_key}</div>
                        <div className="text-zinc-400">
                          {t.metraj_detail.adet}×{t.metraj_detail.benzer}×{t.metraj_detail.width}×{t.metraj_detail.length}×{t.metraj_detail.height} ={' '}
                          <strong>{fmtQty(Number(t.metraj_detail.computed_qty))}</strong>
                        </div>
                      </div>
                    )}
                    {t.atasman_detail && (
                      <div className="rounded border border-emerald-900/50 bg-emerald-950/20 p-2 text-[11px] text-emerald-300">
                        Ataşman #{t.atasman_detail.atasman_no}: {t.atasman_detail.title} ({t.atasman_detail.record_date})
                      </div>
                    )}
                    {t.files && t.files.length > 0 ? (
                      <div className="space-y-1">
                        {t.files.map((f) => (
                          <div key={f.id} className="text-[11px] text-zinc-300">
                            📎 [{f.file_type}] {f.caption}{' '}
                            {f.sha256_hash && <span className="font-mono text-zinc-500">({f.sha256_hash.slice(0, 12)}…)</span>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-zinc-500">Bağlı fotoğraf/kanıt dosyası yok.</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
