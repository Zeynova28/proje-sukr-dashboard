'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase, type Project } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DraftStatusBadge, type DraftState } from '@/components/ui/interactive-form';
import {
  isPeriodClosed,
  type GreenBookMovement,
  type GreenBookMovementKind,
  type GreenBookPeriod,
  type GreenBookPeriodStatus,
  type GreenBookSummaryResult,
  type GreenBookSummaryRow,
  type LedgerDirection,
} from '@/lib/greenBookEngine';
import {
  buildGreenBookCsv,
  buildGreenBookPrintHtml,
  buildGreenBookXlsxBuffer,
} from '@/lib/greenBookExport';

type GreenBookTab = 'poz_icmali' | 'mahal' | 'ihzarat' | 'bekleyen_metraj' | 'gecmis';

interface ContractListItem {
  id: string;
  project_id: string;
  contract_no: string;
  name: string;
  contract_direction: string;
  contract_type: string;
  status: string;
}

interface PendingMetrajRow {
  id: string;
  contract_position_id: string;
  space_id: string | null;
  space_name?: string;
  measurement_line_key: string;
  description: string;
  computed_qty: number;
  unit: string;
  approved_by: string;
  created_at: string;
}

interface EnrichedMovement extends GreenBookMovement {
  metraj_detail: {
    id: string;
    measurement_line_key: string;
    description: string;
    adet: number;
    benzer: number;
    width: number;
    length: number;
    height: number;
    computed_qty: number;
    approval_status: string;
    approved_by: string;
    photos: Array<{
      url: string;
      caption: string;
      file_type?: string;
      sha256_hash?: string;
      gps_lat?: number | null;
      gps_lng?: number | null;
    }>;
  } | null;
  atasman_detail: {
    id: string;
    atasman_no: string;
    title: string;
    record_date: string;
    status: string;
  } | null;
}

interface Props {
  initialProjectId?: string | null;
}

const DRAFT_KEY = 'raumops_green_book_draft_v1';
const SYNC_CHANNEL = 'raumops_green_book_sync';

const STATUS_LABELS: Record<GreenBookPeriodStatus, string> = {
  acik: 'Açık',
  kontrolde: 'Kontrolde',
  onayli: 'Onaylı (Kapalı)',
  hakediste: 'Hakedişte',
  kilitli: 'Kilitli',
};

const MOVEMENT_KIND_LABELS: Record<GreenBookMovementKind, string> = {
  imalat: 'İmalat (Metraj)',
  ihzarat_gelen: 'İhzarat Gelen',
  ihzarat_odenen: 'İhzarat Ödenen',
  ihzarat_ise_giren: 'İhzarat İşe Giren',
  duzeltme: 'Düzeltme (+/-)',
};

function fmtQty(value: number, decimals: number): string {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function GreenBookWorkspace({ initialProjectId = null }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Context preserved across all 5 tabs and URL params
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>(
    searchParams.get('projectId') || initialProjectId || ''
  );
  const [contracts, setContracts] = useState<ContractListItem[]>([]);
  const [contractId, setContractId] = useState<string>(searchParams.get('contractId') || '');
  const [periods, setPeriods] = useState<GreenBookPeriod[]>([]);
  const [periodId, setPeriodId] = useState<string>(searchParams.get('periodId') || '');
  const [activeTab, setActiveTab] = useState<GreenBookTab>(
    (searchParams.get('tab') as GreenBookTab) || 'poz_icmali'
  );

  // Data from real DB API
  const [activePeriod, setActivePeriod] = useState<GreenBookPeriod | null>(null);
  const [summary, setSummary] = useState<GreenBookSummaryResult | null>(null);
  const [movements, setMovements] = useState<EnrichedMovement[]>([]);
  const [pendingMetraj, setPendingMetraj] = useState<PendingMetrajRow[]>([]);

  // UI state
  const [loading, setLoading] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters & keyboard navigation
  const [searchText, setSearchText] = useState(searchParams.get('q') || '');
  const [filterMode, setFilterMode] = useState<'all' | 'overrun' | 'active_period'>(
    (searchParams.get('filter') as 'all' | 'overrun' | 'active_period') || 'all'
  );
  const [focusedRowIdx, setFocusedRowIdx] = useState<number>(0);

  // Side drawer traceability
  const [selectedPosId, setSelectedPosId] = useState<string | null>(null);

  // Pending metraj multi-selection
  const [selectedPendingIds, setSelectedPendingIds] = useState<Set<string>>(new Set());

  // Inline forms (new period, ihzarat movement, +/- correction) with auto-draft + unsaved guard
  const [showNewPeriod, setShowNewPeriod] = useState(false);
  const [newPeriodForm, setNewPeriodForm] = useState({ period_no: '1', period_label: 'Dönem 1' });
  const [transitionDialog, setTransitionDialog] = useState<{
    target: GreenBookPeriodStatus;
    label: string;
    requireReason: boolean;
  } | null>(null);
  const [transitionReason, setTransitionReason] = useState('');

  const [ihzForm, setIhzForm] = useState({
    contract_position_id: '',
    movement_kind: 'ihzarat_gelen' as GreenBookMovementKind,
    quantity: '',
    reason: '',
  });
  const [corrForm, setCorrForm] = useState({
    contract_position_id: '',
    quantity: '',
    reason: '',
  });
  const [draftState, setDraftState] = useState<DraftState>('idle');
  const dirtyRef = useRef(false);

  // Restore auto-draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.ihzForm) setIhzForm(parsed.ihzForm);
        if (parsed.corrForm) setCorrForm(parsed.corrForm);
      }
    } catch {
      // ignore
    }
  }, []);

  // Auto-save draft & warn on unsaved unload
  useEffect(() => {
    const hasUnsaved =
      Boolean(ihzForm.quantity.trim() || ihzForm.reason.trim() || corrForm.quantity.trim() || corrForm.reason.trim());
    dirtyRef.current = hasUnsaved;
    if (!hasUnsaved) {
      setDraftState('idle');
      return;
    }
    setDraftState('saving');
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ihzForm, corrForm }));
        setDraftState('saved');
      } catch {
        setDraftState('idle');
      }
    }, 350);
    return () => clearTimeout(t);
  }, [ihzForm, corrForm]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Load projects
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
      const list = (data ?? []) as Project[];
      setProjects(list);
      if (!projectId && list[0]?.id) setProjectId(list[0].id);
    })();
  }, [projectId]);

  // Load contracts when project changes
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
      const list = (json.items ?? json.contracts ?? []) as ContractListItem[];
      setContracts(list);
      if (list.length > 0 && !list.some((c) => c.id === contractId)) {
        setContractId(list[0].id);
      } else if (list.length === 0) {
        setContractId('');
      }
    })();
  }, [projectId, contractId]);

  // Fetch Green Book payload from real DB
  const fetchGreenBook = useCallback(async (targetContractId: string, targetPeriodId?: string) => {
    if (!targetContractId) {
      setPeriods([]);
      setActivePeriod(null);
      setSummary(null);
      setMovements([]);
      setPendingMetraj([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setForbidden(false);
    try {
      const headers = await authHeaders();
      const qs = new URLSearchParams({ contractId: targetContractId });
      if (targetPeriodId) qs.set('periodId', targetPeriodId);
      const res = await fetch(`/api/green-book?${qs.toString()}`, { headers });
      if (res.status === 403) {
        setForbidden(true);
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'Yeşil defter verileri yüklenemedi.');
        setLoading(false);
        return;
      }
      const fetchedPeriods = (json.periods ?? []) as GreenBookPeriod[];
      setPeriods(fetchedPeriods);
      setActivePeriod((json.activePeriod ?? null) as GreenBookPeriod | null);
      if (json.activePeriod?.id) {
        setPeriodId(String(json.activePeriod.id));
      } else {
        setPeriodId('');
      }
      setSummary((json.summary ?? null) as GreenBookSummaryResult | null);
      setMovements((json.movements ?? []) as EnrichedMovement[]);
      setPendingMetraj((json.pendingMetraj ?? []) as PendingMetrajRow[]);
      setNewPeriodForm({
        period_no: String(fetchedPeriods.length + 1),
        period_label: `Dönem ${fetchedPeriods.length + 1}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ağ hatası oluştu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (contractId) {
      fetchGreenBook(contractId, periodId || undefined);
    }
  }, [contractId, periodId, fetchGreenBook]);

  // Live update without page reload: Supabase Realtime + BroadcastChannel
  useEffect(() => {
    if (!contractId) return;
    const channel = supabase
      .channel(`green_book_live_${contractId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'hakedis_metraj_rows', filter: `contract_id=eq.${contractId}` },
        () => fetchGreenBook(contractId, periodId || undefined)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'green_book_movements', filter: `contract_id=eq.${contractId}` },
        () => fetchGreenBook(contractId, periodId || undefined)
      )
      .subscribe();

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(SYNC_CHANNEL);
      bc.onmessage = (ev) => {
        if (ev.data?.contractId === contractId || ev.data?.type === 'metraj_approved') {
          fetchGreenBook(contractId, periodId || undefined);
        }
      };
    }

    return () => {
      supabase.removeChannel(channel);
      bc?.close();
    };
  }, [contractId, periodId, fetchGreenBook]);

  // Filtered Poz İcmali rows
  const filteredRows = useMemo<GreenBookSummaryRow[]>(() => {
    if (!summary) return [];
    const q = searchText.trim().toLowerCase();
    return summary.rows.filter((r) => {
      if (filterMode === 'overrun' && r.warnings.length === 0) return false;
      if (filterMode === 'active_period' && r.current_qty === 0) return false;
      if (q && !r.poz_code.toLowerCase().includes(q) && !r.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [summary, searchText, filterMode]);

  // Keyboard navigation in Poz İcmali
  const handleTableKeyDown = (e: React.KeyboardEvent) => {
    if (filteredRows.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedRowIdx((idx) => Math.min(filteredRows.length - 1, idx + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedRowIdx((idx) => Math.max(0, idx - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = filteredRows[focusedRowIdx];
      if (row) setSelectedPosId(row.contract_position_id);
    }
  };

  const activeContract = useMemo(
    () => contracts.find((c) => c.id === contractId) || null,
    [contracts, contractId]
  );

  const periodReadOnly = activePeriod ? isPeriodClosed(activePeriod.status) : false;

  // Build return-preserved Metraj URL
  const buildMetrajLink = (pozId?: string) => {
    const returnQs = new URLSearchParams();
    if (projectId) returnQs.set('projectId', projectId);
    if (contractId) returnQs.set('contractId', contractId);
    if (periodId) returnQs.set('periodId', periodId);
    returnQs.set('tab', activeTab);
    if (searchText) returnQs.set('q', searchText);
    if (filterMode !== 'all') returnQs.set('filter', filterMode);
    const returnTo = `/yesil-defter?${returnQs.toString()}`;

    const targetQs = new URLSearchParams({
      step: 'metraj',
      projectId,
      contractId,
      returnTo,
    });
    if (pozId) targetQs.set('pozId', pozId);
    return `/zincir?${targetQs.toString()}`;
  };

  // Actions
  const handleCreatePeriod = async () => {
    const pNo = Number(newPeriodForm.period_no);
    if (!projectId || !contractId || !Number.isInteger(pNo) || pNo < 1) {
      setNotice({ type: 'err', text: 'Geçerli bir dönem numarası girin (1, 2, ...).' });
      return;
    }
    const dir: LedgerDirection =
      activeContract?.contract_direction === 'gider' || activeContract?.contract_direction === 'taseron'
        ? 'taseron'
        : 'isveren';

    const headers = await authHeaders();
    const res = await fetch('/api/green-book', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'create_period',
        project_id: projectId,
        contract_id: contractId,
        period_no: pNo,
        period_label: newPeriodForm.period_label.trim() || `Dönem ${pNo}`,
        ledger_direction: dir,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Dönem oluşturulamadı.' });
      return;
    }
    setShowNewPeriod(false);
    setNotice({ type: 'ok', text: `${json.period.period_label} açıldı.` });
    setPeriodId(String(json.period.id));
    await fetchGreenBook(contractId, String(json.period.id));
  };

  const handleTransferPending = async (ids: string[]) => {
    if (!activePeriod || ids.length === 0) return;
    const headers = await authHeaders();
    const res = await fetch('/api/green-book', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'transfer_metraj',
        project_id: projectId,
        contract_id: contractId,
        period_id: activePeriod.id,
        metraj_row_ids: ids,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Metraj aktarımı başarısız.' });
      return;
    }
    setSelectedPendingIds(new Set());
    setNotice({ type: 'ok', text: `${json.movements?.length ?? ids.length} onaylı metraj satırı Yeşil Defter'e aktarıldı.` });
    await fetchGreenBook(contractId, activePeriod.id);
  };

  const handleAddIhzarat = async () => {
    if (!activePeriod) return;
    const qty = Number(ihzForm.quantity.replace(',', '.'));
    if (!ihzForm.contract_position_id || !Number.isFinite(qty) || qty <= 0) {
      setNotice({ type: 'err', text: 'Poz seçin ve sıfırdan büyük geçerli bir miktar girin.' });
      return;
    }
    const pos = summary?.rows.find((r) => r.contract_position_id === ihzForm.contract_position_id);
    const headers = await authHeaders();
    const res = await fetch('/api/green-book', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'add_ihzarat',
        project_id: projectId,
        contract_id: contractId,
        period_id: activePeriod.id,
        contract_position_id: ihzForm.contract_position_id,
        movement_kind: ihzForm.movement_kind,
        quantity: qty,
        unit: pos?.unit || 'm²',
        reason: ihzForm.reason.trim(),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'İhzarat hareketi kaydedilemedi.' });
      return;
    }
    setIhzForm({ contract_position_id: '', movement_kind: 'ihzarat_gelen', quantity: '', reason: '' });
    localStorage.removeItem(DRAFT_KEY);
    setNotice({ type: 'ok', text: 'İhzarat hareketi kaydedildi.' });
    await fetchGreenBook(contractId, activePeriod.id);
  };

  const handleAddCorrection = async () => {
    if (!activePeriod) return;
    const qty = Number(corrForm.quantity.replace(',', '.'));
    if (!corrForm.contract_position_id || !Number.isFinite(qty) || qty === 0) {
      setNotice({ type: 'err', text: 'Poz seçin ve sıfırdan farklı (+/-) bir düzeltme miktarı girin.' });
      return;
    }
    if (corrForm.reason.trim().length < 5) {
      setNotice({ type: 'err', text: 'Düzeltme hareketi için en az 5 karakter gerekçe zorunludur.' });
      return;
    }
    const pos = summary?.rows.find((r) => r.contract_position_id === corrForm.contract_position_id);
    const headers = await authHeaders();
    const res = await fetch('/api/green-book', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'add_correction',
        project_id: projectId,
        contract_id: contractId,
        period_id: activePeriod.id,
        contract_position_id: corrForm.contract_position_id,
        quantity: qty,
        unit: pos?.unit || 'm²',
        reason: corrForm.reason.trim(),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Düzeltme hareketi kaydedilemedi.' });
      return;
    }
    setCorrForm({ contract_position_id: '', quantity: '', reason: '' });
    localStorage.removeItem(DRAFT_KEY);
    setNotice({ type: 'ok', text: 'Açık döneme +/- düzeltme hareketi kaydedildi.' });
    await fetchGreenBook(contractId, activePeriod.id);
  };

  const handlePeriodTransition = async (target: GreenBookPeriodStatus, reason = '') => {
    if (!activePeriod) return;
    const headers = await authHeaders();
    const res = await fetch('/api/green-book', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        period_id: activePeriod.id,
        target_status: target,
        reason: reason.trim() || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setNotice({ type: 'err', text: json.error || 'Dönem durumu güncellenemedi.' });
      return;
    }
    setTransitionDialog(null);
    setTransitionReason('');
    setNotice({ type: 'ok', text: `Dönem durumu "${STATUS_LABELS[target]}" olarak güncellendi.` });
    await fetchGreenBook(contractId, activePeriod.id);
  };

  const activeProject = useMemo(
    () => projects.find((p) => p.id === projectId) || null,
    [projects, projectId]
  );

  const buildExportCtx = () => {
    if (!activePeriod || !summary) return null;
    return {
      projectName: activeProject ? `${activeProject.code} — ${activeProject.name}` : 'Proje',
      contractNo: activeContract?.contract_no || 'SZ',
      contractName: activeContract?.name || 'Sözleşme',
      period: activePeriod,
      summary,
    };
  };

  const handleExportXlsx = () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    const bytes = buildGreenBookXlsxBuffer(ctx);
    const blob = new Blob([bytes as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yesil-defter-${ctx.contractNo}-donem-${ctx.period.period_no}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    const csv = buildGreenBookCsv(ctx);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yesil-defter-${ctx.contractNo}-donem-${ctx.period.period_no}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const ctx = buildExportCtx();
    if (!ctx) return;
    const html = buildGreenBookPrintHtml(ctx);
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

  const selectedPosRow = useMemo(
    () => summary?.rows.find((r) => r.contract_position_id === selectedPosId) || null,
    [summary, selectedPosId]
  );

  const selectedPosMovements = useMemo(
    () => movements.filter((m) => m.contract_position_id === selectedPosId),
    [movements, selectedPosId]
  );

  if (forbidden) {
    return (
      <Widget className="p-8 text-center">
        <h2 className="text-lg font-semibold text-red-400">Yetkisiz Erişim (403)</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Bu sözleşmenin Yeşil Defter kayıtlarını görüntüleme yetkiniz bulunmuyor. Taşeron rolü yalnızca kendi sözleşmelerini görebilir.
        </p>
      </Widget>
    );
  }

  return (
    <div className="space-y-4">
      {/* ÜST SABİT BAĞLAM ÇUBUĞU: PROJE + SÖZLEŞME + DÖNEM (TÜM SEKMELERDE KORUNUR) */}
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
                  setPeriodId('');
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
                  setPeriodId('');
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
              <label className="mb-1 block text-xs font-medium text-zinc-400">Yeşil Defter Dönemi</label>
              <div className="flex gap-2">
                <select
                  value={periodId}
                  onChange={(e) => setPeriodId(e.target.value)}
                  disabled={periods.length === 0}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
                >
                  {periods.length === 0 && <option value="">Dönem yok</option>}
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.period_no} {p.period_label} [{STATUS_LABELS[p.status]}]
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!contractId}
                  onClick={() => setShowNewPeriod((v) => !v)}
                >
                  + Dönem
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activePeriod && (
              <>
                <Badge variant={activePeriod.ledger_direction === 'taseron' ? 'secondary' : 'default'}>
                  {activePeriod.ledger_direction === 'taseron' ? 'Taşeron Defteri' : 'İşveren Defteri'}
                </Badge>
                <Badge variant={periodReadOnly ? 'destructive' : 'outline'}>
                  {STATUS_LABELS[activePeriod.status]}
                </Badge>
              </>
            )}
            <DraftStatusBadge state={draftState} />
            <Button size="sm" variant="outline" onClick={() => router.push(buildMetrajLink())}>
              Metraja Git →
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                router.push(
                  `/hakedis-hesabi?projectId=${encodeURIComponent(projectId)}&contractId=${encodeURIComponent(contractId)}`
                )
              }
            >
              8. Hakediş Hesabı →
            </Button>
          </div>
        </div>

        {/* YENİ DÖNEM SATIR İÇİ FORM */}
        {showNewPeriod && (
          <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Dönem No</label>
              <input
                type="number"
                min={1}
                value={newPeriodForm.period_no}
                onChange={(e) => setNewPeriodForm((f) => ({ ...f, period_no: e.target.value }))}
                className="w-24 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="mb-1 block text-xs text-zinc-400">Dönem Etiketi</label>
              <input
                type="text"
                value={newPeriodForm.period_label}
                onChange={(e) => setNewPeriodForm((f) => ({ ...f, period_label: e.target.value }))}
                placeholder="Örn: Aralık 2026 — 2. Dönem"
                className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100"
              />
            </div>
            <Button size="sm" onClick={handleCreatePeriod}>
              Dönemi Aç
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowNewPeriod(false)}>
              Vazgeç
            </Button>
          </div>
        )}

        {/* 10D: DÖNEM KAPATMA, GERİ AÇMA VE EXCEL/CSV/PDF ÇIKTI ÇUBUĞU */}
        {activePeriod && summary && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {activePeriod.status === 'acik' && (
                <Button size="sm" onClick={() => handlePeriodTransition('kontrolde')}>
                  Kontrole Gönder →
                </Button>
              )}
              {activePeriod.status === 'kontrolde' && (
                <>
                  <Button size="sm" onClick={() => handlePeriodTransition('onayli')}>
                    Dönemi Onayla ve Kapat ✓
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setTransitionDialog({
                        target: 'acik',
                        label: 'Dönemi Açık Duruma İade Et',
                        requireReason: true,
                      })
                    }
                  >
                    İade Et (Gerekçeli)
                  </Button>
                </>
              )}
              {activePeriod.status === 'onayli' && (
                <>
                  <Badge variant="outline">Adım 11 Hakediş Verisine Hazır</Badge>
                  <Button size="sm" variant="outline" onClick={() => handlePeriodTransition('hakediste')}>
                    Hakedişe Bağlandı İşaretle
                  </Button>
                </>
              )}
              {activePeriod.status === 'hakediste' && (
                <>
                  <Button size="sm" onClick={() => handlePeriodTransition('kilitli')}>
                    Kesin Kilitle 🔒
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setTransitionDialog({
                        target: 'onayli',
                        label: 'Hakediş İptali — Dönemi Geri Aç',
                        requireReason: true,
                      })
                    }
                  >
                    Hakediş İptali Geri Dönüşü
                  </Button>
                </>
              )}
              {activePeriod.status === 'kilitli' && (
                <span className="text-xs text-zinc-400">
                  Dönem kesin kilitli. Düzeltmeler yalnızca yeni açık döneme +/- hareketle yapılır.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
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
                placeholder="Örn: 2 no'lu hakediş iptal edildiği için dönem geri açıldı"
                className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              />
            </div>
            <Button
              size="sm"
              disabled={transitionDialog.requireReason && transitionReason.trim().length < 5}
              onClick={() => handlePeriodTransition(transitionDialog.target, transitionReason)}
            >
              Onayla
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTransitionDialog(null);
                setTransitionReason('');
              }}
            >
              İptal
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

      {/* 5 SEKME ÇUBUĞU */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 pb-2">
        {(
          [
            { key: 'poz_icmali', label: `Poz İcmali (${summary?.rows.length ?? 0})` },
            { key: 'mahal', label: `Mahal (${summary?.space_rows.length ?? 0})` },
            { key: 'ihzarat', label: `İhzarat (${summary?.ihzarat_rows.length ?? 0})` },
            { key: 'bekleyen_metraj', label: `Bekleyen Metraj (${pendingMetraj.length})` },
            { key: 'gecmis', label: `Geçmiş (${movements.length})` },
          ] as Array<{ key: GreenBookTab; label: string }>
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

      {/* YÜKLENİYOR / BOŞ DURUM */}
      {loading && (
        <Widget className="p-8 text-center text-sm text-zinc-400">
          Yeşil Defter hareketleri ve icmal hesaplanıyor...
        </Widget>
      )}

      {!loading && !activePeriod && (
        <Widget className="p-8 text-center">
          <p className="text-sm text-zinc-300">
            {!contractId
              ? 'Yeşil Defter görüntülemek için önce bir proje ve sözleşme seçin.'
              : 'Bu sözleşme için henüz Yeşil Defter dönemi açılmamış.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {contractId ? (
              <Button onClick={() => setShowNewPeriod(true)}>+ İlk Yeşil Defter Dönemini Aç</Button>
            ) : (
              <Button onClick={() => router.push('/zincir')}>Proje ve Sözleşme Oluştur →</Button>
            )}
          </div>
        </Widget>
      )}

      {/* SEKME 1: POZ İCMALİ */}
      {!loading && activePeriod && summary && activeTab === 'poz_icmali' && (
        <Widget className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Poz kodu veya tanım ara..."
                className="w-64 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100"
              />
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as 'all' | 'overrun' | 'active_period')}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100"
              >
                <option value="all">Tüm Pozlar</option>
                <option value="active_period">Bu Dönemde Hareketli</option>
                <option value="overrun">Sadece Aşım / Uyarılılar</option>
              </select>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span>Poz: <strong className="text-zinc-100">{filteredRows.length}</strong></span>
              <span>Aşım: <strong className="text-amber-400">{summary.totals.overrun_count}</strong></span>
              <span>Hareket: <strong className="text-zinc-100">{summary.totals.total_movements}</strong></span>
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center">
              <p className="text-sm text-zinc-400">Gösterilecek poz satırı bulunamadı.</p>
              <div className="mt-3 flex justify-center gap-2">
                {pendingMetraj.length > 0 ? (
                  <Button size="sm" onClick={() => setActiveTab('bekleyen_metraj')}>
                    Onaylı Metrajları Aktar ({pendingMetraj.length})
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => router.push(buildMetrajLink())}>
                    Metraj Girişine Git →
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* MASAÜSTÜ TABLO (SABİT BAŞLIK + KLAVYE) */}
              <div
                tabIndex={0}
                onKeyDown={handleTableKeyDown}
                className="hidden max-h-[540px] overflow-auto rounded-lg border border-zinc-800 md:block focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-zinc-900 text-zinc-400">
                    <tr className="border-b border-zinc-800">
                      <th className="px-3 py-2.5">Poz</th>
                      <th className="px-3 py-2.5">Tanım</th>
                      <th className="px-3 py-2.5">Birim</th>
                      <th className="px-3 py-2.5 text-right">Sözleşme</th>
                      <th className="px-3 py-2.5 text-right">Önceki</th>
                      <th className="px-3 py-2.5 text-right">Bu Dönem</th>
                      <th className="px-3 py-2.5 text-right">Toplam</th>
                      <th className="px-3 py-2.5 text-right">Kalan</th>
                      <th className="px-3 py-2.5 text-right">%</th>
                      <th className="px-3 py-2.5">Uyarı</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredRows.map((row, idx) => (
                      <tr
                        key={row.contract_position_id}
                        onClick={() => {
                          setFocusedRowIdx(idx);
                          setSelectedPosId(row.contract_position_id);
                        }}
                        className={`cursor-pointer transition hover:bg-zinc-800/60 ${
                          focusedRowIdx === idx ? 'bg-amber-500/10' : ''
                        }`}
                      >
                        <td className="px-3 py-2 font-mono font-medium text-amber-300">{row.poz_code}</td>
                        <td className="px-3 py-2 text-zinc-200">{row.description}</td>
                        <td className="px-3 py-2 text-zinc-400">{row.unit}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtQty(row.contract_qty, row.decimals)}</td>
                        <td className="px-3 py-2 text-right font-mono text-zinc-400">{fmtQty(row.prev_qty, row.decimals)}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-300">
                          {fmtQty(row.current_qty, row.decimals)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-zinc-100">
                          {fmtQty(row.cumulative_qty, row.decimals)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-zinc-300">
                          {fmtQty(row.remaining_qty, row.decimals)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          %{row.completion_pct.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                        </td>
                        <td className="px-3 py-2">
                          {row.warnings.length > 0 ? (
                            <Badge variant="destructive">{row.warnings[0]}</Badge>
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 bg-zinc-900/95 font-semibold text-zinc-200">
                    <tr className="border-t border-zinc-700">
                      <td colSpan={3} className="px-3 py-2">
                        Grup Toplamı ({filteredRows.length} poz)
                      </td>
                      <td colSpan={7} className="px-3 py-2 text-right text-xs text-zinc-400">
                        Satıra tıklayın veya ↑↓ + Enter ile kaynak metraj / ataşman / fotoğraf panelini açın
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* MOBİL KART GÖRÜNÜMÜ */}
              <div className="space-y-2.5 md:hidden">
                {filteredRows.map((row) => (
                  <div
                    key={row.contract_position_id}
                    onClick={() => setSelectedPosId(row.contract_position_id)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-amber-300">{row.poz_code}</span>
                      <span className="font-mono text-zinc-300">%{row.completion_pct}</span>
                    </div>
                    <p className="mt-1 text-zinc-200">{row.description}</p>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                      <div>Önceki: <strong>{fmtQty(row.prev_qty, row.decimals)}</strong></div>
                      <div className="text-emerald-300">Bu Dönem: <strong>{fmtQty(row.current_qty, row.decimals)}</strong></div>
                      <div>Toplam: <strong>{fmtQty(row.cumulative_qty, row.decimals)}</strong></div>
                    </div>
                    {row.warnings.length > 0 && (
                      <div className="mt-2 text-red-400">{row.warnings[0]}</div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </Widget>
      )}

      {/* SEKME 2: MAHAL İCMALİ */}
      {!loading && activePeriod && summary && activeTab === 'mahal' && (
        <Widget className="p-4">
          <WidgetHeader title="Mahal Bazlı Yeşil Defter İcmali" />
          {summary.space_rows.length === 0 ? (
            <div className="p-6 text-center text-sm text-zinc-400">
              Henüz mahal bağlı onaylı metraj hareketi aktarılmadı.
            </div>
          ) : (
            <div className="overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-900 text-zinc-400">
                  <tr className="border-b border-zinc-800">
                    <th className="px-3 py-2">Mahal</th>
                    <th className="px-3 py-2">Poz</th>
                    <th className="px-3 py-2">Birim</th>
                    <th className="px-3 py-2 text-right">Önceki</th>
                    <th className="px-3 py-2 text-right">Bu Dönem</th>
                    <th className="px-3 py-2 text-right">Toplam</th>
                    <th className="px-3 py-2 text-right">Hareket</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {summary.space_rows.map((s) => (
                    <tr
                      key={`${s.space_id}_${s.contract_position_id}`}
                      onClick={() => setSelectedPosId(s.contract_position_id)}
                      className="cursor-pointer hover:bg-zinc-800/50"
                    >
                      <td className="px-3 py-2 text-zinc-200">{s.space_name}</td>
                      <td className="px-3 py-2 font-mono text-amber-300">{s.poz_code}</td>
                      <td className="px-3 py-2 text-zinc-400">{s.unit}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtQty(s.prev_qty, 3)}</td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-300">{fmtQty(s.current_qty, 3)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">{fmtQty(s.cumulative_qty, 3)}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.movement_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Widget>
      )}

      {/* SEKME 3: İHZARAT (GELEN / ÖDENEN / İŞE GİREN / KALAN) */}
      {!loading && activePeriod && summary && activeTab === 'ihzarat' && (
        <Widget className="space-y-4 p-4">
          <WidgetHeader title="İhzarat İzleme (Gelen · Ödenen · İşe Giren · Kalan)" />

          {!periodReadOnly && (
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3 sm:grid-cols-5">
              <select
                value={ihzForm.contract_position_id}
                onChange={(e) => setIhzForm((f) => ({ ...f, contract_position_id: e.target.value }))}
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="">Poz seçin...</option>
                {summary.rows.map((r) => (
                  <option key={r.contract_position_id} value={r.contract_position_id}>
                    {r.poz_code} — {r.description}
                  </option>
                ))}
              </select>
              <select
                value={ihzForm.movement_kind}
                onChange={(e) => setIhzForm((f) => ({ ...f, movement_kind: e.target.value as GreenBookMovementKind }))}
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="ihzarat_gelen">Gelen (Şantiyeye Teslim)</option>
                <option value="ihzarat_odenen">Ödenen (Hakedişte)</option>
                <option value="ihzarat_ise_giren">İşe Giren (İmalata Düşüm)</option>
              </select>
              <input
                type="text"
                value={ihzForm.quantity}
                onChange={(e) => setIhzForm((f) => ({ ...f, quantity: e.target.value }))}
                placeholder="Miktar (örn: 25,500)"
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={ihzForm.reason}
                onChange={(e) => setIhzForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="İrsaliye / açıklama"
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <Button size="sm" onClick={handleAddIhzarat}>
                + İhzarat Kaydet
              </Button>
            </div>
          )}

          {summary.ihzarat_rows.length === 0 ? (
            <p className="p-4 text-center text-sm text-zinc-400">Bu sözleşmede henüz ihzarat hareketi yok.</p>
          ) : (
            <div className="overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-900 text-zinc-400">
                  <tr className="border-b border-zinc-800">
                    <th className="px-3 py-2">Poz</th>
                    <th className="px-3 py-2">Tanım</th>
                    <th className="px-3 py-2">Birim</th>
                    <th className="px-3 py-2 text-right">Gelen</th>
                    <th className="px-3 py-2 text-right">Ödenen</th>
                    <th className="px-3 py-2 text-right">İşe Giren</th>
                    <th className="px-3 py-2 text-right">Kalan (Stok)</th>
                    <th className="px-3 py-2">Uyarı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {summary.ihzarat_rows.map((ihz) => (
                    <tr key={ihz.contract_position_id}>
                      <td className="px-3 py-2 font-mono text-amber-300">{ihz.poz_code}</td>
                      <td className="px-3 py-2 text-zinc-200">{ihz.description}</td>
                      <td className="px-3 py-2 text-zinc-400">{ihz.unit}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtQty(ihz.gelen, 3)}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtQty(ihz.odenen, 3)}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtQty(ihz.ise_giren, 3)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-300">{fmtQty(ihz.kalan, 3)}</td>
                      <td className="px-3 py-2 text-red-400">{ihz.warnings.join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Widget>
      )}

      {/* SEKME 4: BEKLEYEN ONAYLI METRAJLAR (CANLI GÜNCELLEME) */}
      {!loading && activePeriod && activeTab === 'bekleyen_metraj' && (
        <Widget className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Aktarım Bekleyen Onaylı Metrajlar</h3>
              <p className="text-xs text-zinc-400">
                Yalnızca onaylanmış metraj satırları görünür; her satır yalnızca bir kez aktarılabilir.
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={periodReadOnly || selectedPendingIds.size === 0}
                onClick={() => handleTransferPending(Array.from(selectedPendingIds))}
              >
                Seçilenleri Aktar ({selectedPendingIds.size})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={periodReadOnly || pendingMetraj.length === 0}
                onClick={() => handleTransferPending(pendingMetraj.map((m) => m.id))}
              >
                Tümünü Aktar ({pendingMetraj.length})
              </Button>
            </div>
          </div>

          {periodReadOnly && (
            <div className="rounded-md border border-amber-700/60 bg-amber-950/30 p-2.5 text-xs text-amber-300">
              Bu dönem kapalı ({STATUS_LABELS[activePeriod.status]}). Bekleyen metrajları aktarmak için yeni açık dönem açın.
            </div>
          )}

          {pendingMetraj.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center">
              <p className="text-sm text-zinc-400">Aktarım bekleyen onaylı metraj satırı yok.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => router.push(buildMetrajLink())}>
                Metraj Girişine Git →
              </Button>
            </div>
          ) : (
            <div className="overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-900 text-zinc-400">
                  <tr className="border-b border-zinc-800">
                    <th className="px-3 py-2 w-8">Seç</th>
                    <th className="px-3 py-2">Ölçü Anahtarı</th>
                    <th className="px-3 py-2">Mahal</th>
                    <th className="px-3 py-2">Açıklama</th>
                    <th className="px-3 py-2 text-right">Miktar</th>
                    <th className="px-3 py-2">Onaylayan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {pendingMetraj.map((m) => {
                    const checked = selectedPendingIds.has(m.id);
                    return (
                      <tr key={m.id} className="hover:bg-zinc-800/50">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            disabled={periodReadOnly}
                            checked={checked}
                            onChange={(e) => {
                              const next = new Set(selectedPendingIds);
                              if (e.target.checked) next.add(m.id);
                              else next.delete(m.id);
                              setSelectedPendingIds(next);
                            }}
                          />
                        </td>
                        <td className="px-3 py-2 font-mono text-amber-300">{m.measurement_line_key}</td>
                        <td className="px-3 py-2 text-zinc-300">{m.space_name || '—'}</td>
                        <td className="px-3 py-2 text-zinc-200">{m.description || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-300">
                          {fmtQty(Number(m.computed_qty), 3)} {m.unit}
                        </td>
                        <td className="px-3 py-2 text-zinc-400">{m.approved_by || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Widget>
      )}

      {/* SEKME 5: HAREKET GEÇMİŞİ VE AÇIK DÖNEM +/- DÜZELTME */}
      {!loading && activePeriod && summary && activeTab === 'gecmis' && (
        <Widget className="space-y-4 p-4">
          <WidgetHeader title="Hareket Geçmişi & Açık Dönem (+/-) Düzeltme" />

          {!periodReadOnly ? (
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3 sm:grid-cols-4">
              <select
                value={corrForm.contract_position_id}
                onChange={(e) => setCorrForm((f) => ({ ...f, contract_position_id: e.target.value }))}
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="">Düzeltilecek poz...</option>
                {summary.rows.map((r) => (
                  <option key={r.contract_position_id} value={r.contract_position_id}>
                    {r.poz_code} — {r.description}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={corrForm.quantity}
                onChange={(e) => setCorrForm((f) => ({ ...f, quantity: e.target.value }))}
                placeholder="+/- Miktar (örn: -5,500)"
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={corrForm.reason}
                onChange={(e) => setCorrForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Gerekçe (en az 5 karakter zorunlu)"
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <Button size="sm" onClick={handleAddCorrection}>
                +/- Düzeltme Ekle
              </Button>
            </div>
          ) : (
            <div className="rounded-md border border-zinc-800 bg-zinc-900/60 p-2.5 text-xs text-zinc-400">
              Kapalı dönem salt okunurdur. Düzeltme yapmak için yeni bir açık döneme +/- düzeltme hareketi girin.
            </div>
          )}

          <div className="overflow-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="px-3 py-2">Tarih</th>
                  <th className="px-3 py-2">Tür</th>
                  <th className="px-3 py-2">Mahal</th>
                  <th className="px-3 py-2 text-right">Miktar</th>
                  <th className="px-3 py-2">Onaylayan</th>
                  <th className="px-3 py-2">Gerekçe / Kaynak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-zinc-500">
                      Henüz hareket kaydı yok.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-mono text-zinc-400">{m.effective_date}</td>
                      <td className="px-3 py-2">
                        <Badge variant={m.movement_kind === 'duzeltme' ? 'destructive' : 'outline'}>
                          {MOVEMENT_KIND_LABELS[m.movement_kind]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-zinc-300">{m.space_name || '—'}</td>
                      <td className={`px-3 py-2 text-right font-mono font-semibold ${m.quantity < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
                        {fmtQty(m.quantity, 3)} {m.unit}
                      </td>
                      <td className="px-3 py-2 text-zinc-400">{m.approved_by || '—'}</td>
                      <td className="px-3 py-2 text-zinc-300">
                        {m.reason || (m.metraj_detail ? `Metraj: ${m.metraj_detail.measurement_line_key}` : '—')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Widget>
      )}

      {/* SATIR DETAY YAN PANELİ: KAYNAK METRAJ > ATAŞMAN > FOTOĞRAF + METRAJA GİT */}
      {selectedPosRow && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
              <div>
                <div className="font-mono text-xs text-amber-400">{selectedPosRow.poz_code}</div>
                <h3 className="text-base font-semibold text-zinc-100">{selectedPosRow.description}</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Sözleşme: {fmtQty(selectedPosRow.contract_qty, selectedPosRow.decimals)} · Toplam:{' '}
                  {fmtQty(selectedPosRow.cumulative_qty, selectedPosRow.decimals)} {selectedPosRow.unit} (%
                  {selectedPosRow.completion_pct})
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSelectedPosId(null)}>
                Kapat ✕
              </Button>
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  Kaynak Hareketler › Metraj › Ataşman › Fotoğraf ({selectedPosMovements.length})
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push(buildMetrajLink(selectedPosRow.contract_position_id))}
                >
                  Metraja Git (Filtreli) →
                </Button>
              </div>

              {selectedPosMovements.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                  Bu poz için henüz yeşil defter hareketi yok.
                </div>
              ) : (
                selectedPosMovements.map((m) => (
                  <div key={m.id} className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">{MOVEMENT_KIND_LABELS[m.movement_kind]}</Badge>
                      <span className="font-mono font-semibold text-emerald-300">
                        {fmtQty(m.quantity, selectedPosRow.decimals)} {m.unit}
                      </span>
                    </div>
                    <div className="text-zinc-400">
                      Tarih: {m.effective_date} · Mahal: {m.space_name || '—'} · Onaylayan: {m.approved_by || '—'}
                    </div>

                    {m.metraj_detail && (
                      <div className="rounded border border-zinc-800 bg-zinc-950/70 p-2 text-[11px]">
                        <div className="font-semibold text-zinc-200">
                          Kaynak Metraj: <span className="font-mono text-amber-300">{m.metraj_detail.measurement_line_key}</span>
                        </div>
                        <div className="mt-0.5 text-zinc-400">
                          Ölçü: {m.metraj_detail.adet} × {m.metraj_detail.benzer} × {m.metraj_detail.width} ×{' '}
                          {m.metraj_detail.length} × {m.metraj_detail.height} ={' '}
                          <strong className="text-zinc-100">{fmtQty(m.metraj_detail.computed_qty, 3)}</strong>
                        </div>
                        {m.metraj_detail.description && (
                          <div className="mt-0.5 text-zinc-400">{m.metraj_detail.description}</div>
                        )}
                      </div>
                    )}

                    {m.atasman_detail ? (
                      <div className="rounded border border-emerald-900/50 bg-emerald-950/20 p-2 text-[11px]">
                        <strong className="text-emerald-300">Ataşman #{m.atasman_detail.atasman_no}:</strong>{' '}
                        {m.atasman_detail.title} ({m.atasman_detail.record_date})
                      </div>
                    ) : (
                      <div className="text-[11px] text-zinc-500">Bağlı ataşman kaydı yok.</div>
                    )}

                    {m.metraj_detail && m.metraj_detail.photos.length > 0 ? (
                      <div className="space-y-1.5">
                        {m.metraj_detail.photos.map((ph, idx) => (
                          <div key={idx} className="flex items-center gap-2 rounded border border-zinc-800 bg-zinc-950/70 p-1.5 text-[11px]">
                            {ph.file_type === 'PHOTO' || !ph.file_type ? (
                              <img
                                src={ph.url}
                                alt={ph.caption}
                                className="h-12 w-16 rounded border border-zinc-700 object-cover"
                              />
                            ) : (
                              <Badge variant="outline">{ph.file_type}</Badge>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-zinc-200">{ph.caption}</div>
                              {ph.sha256_hash && (
                                <div className="truncate font-mono text-[10px] text-zinc-500">
                                  SHA-256: {ph.sha256_hash.slice(0, 16)}…
                                </div>
                              )}
                              {ph.gps_lat != null && ph.gps_lng != null && (
                                <div className="text-[10px] text-zinc-500">
                                  GPS: {ph.gps_lat}, {ph.gps_lng}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-zinc-500">Bağlı saha fotoğrafı / kanıt dosyası yok.</div>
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
