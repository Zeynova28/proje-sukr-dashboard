'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, type Project } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DraftStatusBadge, type DraftState } from '@/components/ui/interactive-form';
import { computeMetrajLineQty, type MeasurementType } from '@/lib/metrajAtasmanEngine';
import { fmtCurrencyTR, roundMoney } from '@/lib/sozlesmePozCalc';

type ChainStep = 'proje' | 'sozlesme' | 'poz' | 'mahal' | 'metraj' | 'onay';

interface PartyItem {
  id: string;
  party_code: string;
  name: string;
  party_type: string;
}

interface ContractItem {
  id: string;
  project_id: string;
  party_id: string;
  contract_no: string;
  name: string;
  contract_direction: string;
  sector_type: string;
  contract_type: string;
  currency: string;
  initial_amount: number;
  status: string;
}

interface PositionItem {
  id: string;
  contract_id: string;
  poz_no: string;
  name: string;
  unit: string;
  contract_qty: number;
  unit_price: number;
  total_amount: number;
}

interface SpaceItem {
  id: string;
  project_id: string;
  code: string;
  name: string;
  space_type: string;
  area_m2: number;
}

interface MetrajItem {
  id: string;
  contract_id: string;
  contract_position_id: string;
  space_id: string;
  measurement_line_key: string;
  measurement_type: MeasurementType;
  description: string;
  adet: number;
  benzer: number;
  width: number;
  length: number;
  height: number;
  is_deduction: boolean;
  computed_qty: number;
  unit: string;
  approval_status: 'taslak' | 'kontrol_edildi' | 'onaylandi' | 'reddedildi' | 'iptal';
}

interface Props {
  initialProjectId?: string | null;
}

const DRAFT_KEY = 'raumops_unified_chain_draft_v1';

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function UnifiedChainWorkspace({ initialProjectId = null }: Props) {
  const [step, setStep] = useState<ChainStep>('proje');
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>(initialProjectId || '');
  const [parties, setParties] = useState<PartyItem[]>([]);
  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [contractId, setContractId] = useState<string>('');
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [spaces, setSpaces] = useState<SpaceItem[]>([]);
  const [metrajRows, setMetrajRows] = useState<MetrajItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [draftState, setDraftState] = useState<DraftState>('idle');
  const [returnToUrl, setReturnToUrl] = useState<string | null>(null);

  // 1. Yeni Proje Formu
  const [projForm, setProjForm] = useState({ name: '', code: '', location: '' });

  // 2. Yeni Sözleşme + Hızlı Cari Formu
  const [contractForm, setContractForm] = useState({
    contract_no: '',
    name: '',
    party_id: '',
    contract_direction: 'gider',
    sector_type: 'ozel',
    contract_type: 'birim_fiyat',
    initial_amount: '',
  });
  const [quickPartyName, setQuickPartyName] = useState('');

  // 3. Yeni Poz Satır İçi + Excel TSV Formu
  const [pozForm, setPozForm] = useState({ poz_no: '', name: '', unit: 'm²', contract_qty: '100', unit_price: '500' });
  const [pozTsv, setPozTsv] = useState('');

  // 4. Yeni Mahal Satır İçi + Excel TSV Formu
  const [mahalForm, setMahalForm] = useState({ code: '', name: '', space_type: 'mahal', area_m2: '25' });
  const [mahalTsv, setMahalTsv] = useState('');

  // 5. Yeni Metraj Satır İçi Formu (Poz & Mahal listeden seçilir)
  const [metrajForm, setMetrajForm] = useState({
    contract_position_id: '',
    space_id: '',
    measurement_line_key: '',
    measurement_type: 'alan' as MeasurementType,
    description: '',
    adet: '1',
    benzer: '1',
    width: '4',
    length: '5',
    height: '1',
    is_deduction: false,
  });

  // URL bağlam parametrelerini (Yeşil Defter'den filtreli geçiş + geri dönüş) ve otomatik taslağı yükle
  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const qStep = qs.get('step') as ChainStep | null;
      const qProj = qs.get('projectId');
      const qCont = qs.get('contractId');
      const qPoz = qs.get('pozId');
      const qRet = qs.get('returnTo');
      if (qStep && ['proje', 'sozlesme', 'poz', 'mahal', 'metraj', 'onay'].includes(qStep)) setStep(qStep);
      if (qProj) setProjectId(qProj);
      if (qCont) setContractId(qCont);
      if (qPoz) setMetrajForm((f) => ({ ...f, contract_position_id: qPoz }));
      if (qRet && qRet.startsWith('/')) setReturnToUrl(qRet);

      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw && !qProj && !qCont) {
        const d = JSON.parse(raw);
        if (d.projectId && !initialProjectId) setProjectId(d.projectId);
        if (d.contractId) setContractId(d.contractId);
      }
    } catch {
      // ignore
    }
  }, [initialProjectId]);

  useEffect(() => {
    if (!projectId && !contractId) return;
    setDraftState('saving');
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ projectId, contractId }));
        setDraftState('saved');
      } catch {
        setDraftState('dirty');
      }
    }, 250);
    return () => clearTimeout(t);
  }, [projectId, contractId]);

  // 1) Projeleri ve Carileri yükle
  const loadProjectsAndParties = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await authHeaders();
      const [{ data: projData }, partyRes] = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        fetch('/api/parties', { headers }),
      ]);
      const projList = (projData ?? []) as Project[];
      setProjects(projList);
      if (!projectId && projList[0]?.id) setProjectId(projList[0].id);

      const partyJson = await partyRes.json();
      if (partyJson.ok) {
        const pList = (partyJson.items ?? []) as PartyItem[];
        setParties(pList);
        if (!contractForm.party_id && pList[0]?.id) {
          setContractForm((f) => ({ ...f, party_id: pList[0].id }));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, contractForm.party_id]);

  // 2) Seçili projeye bağlı Sözleşmeleri ve Mahalleri yükle (sayfa yenilemeden)
  const loadProjectScopedData = useCallback(async (pid: string) => {
    if (!pid) {
      setContracts([]);
      setSpaces([]);
      return;
    }
    const headers = await authHeaders();
    const [cRes, sRes] = await Promise.all([
      fetch(`/api/contracts?projectId=${encodeURIComponent(pid)}`, { headers }),
      fetch(`/api/spaces?projectId=${encodeURIComponent(pid)}`, { headers }),
    ]);
    const [cJson, sJson] = await Promise.all([cRes.json(), sRes.json()]);
    const cList = cJson.ok ? ((cJson.items ?? []) as ContractItem[]) : [];
    const sList = sJson.ok ? ((sJson.items ?? []) as SpaceItem[]) : [];
    setContracts(cList);
    setSpaces(sList);
    if (cList.length > 0 && !cList.some((c) => c.id === contractId)) {
      setContractId(cList[0].id);
    } else if (cList.length === 0) {
      setContractId('');
    }
  }, [contractId]);

  // 3) Seçili sözleşmeye bağlı Pozları ve Metrajları yükle (sayfa yenilemeden)
  const loadContractScopedData = useCallback(async (cid: string) => {
    if (!cid) {
      setPositions([]);
      setMetrajRows([]);
      return;
    }
    const headers = await authHeaders();
    const [pRes, mRes] = await Promise.all([
      fetch(`/api/contracts/positions?contractId=${encodeURIComponent(cid)}`, { headers }),
      fetch(`/api/metraj?contractId=${encodeURIComponent(cid)}`, { headers }),
    ]);
    const [pJson, mJson] = await Promise.all([pRes.json(), mRes.json()]);
    setPositions(pJson.ok ? ((pJson.items ?? []) as PositionItem[]) : []);
    setMetrajRows(mJson.ok ? ((mJson.items ?? []) as MetrajItem[]) : []);
  }, []);

  useEffect(() => {
    loadProjectsAndParties();
  }, [loadProjectsAndParties]);

  useEffect(() => {
    if (projectId) loadProjectScopedData(projectId);
  }, [projectId, loadProjectScopedData]);

  useEffect(() => {
    if (contractId) loadContractScopedData(contractId);
    else {
      setPositions([]);
      setMetrajRows([]);
    }
  }, [contractId, loadContractScopedData]);

  const activeContract = useMemo(() => contracts.find((c) => c.id === contractId) ?? null, [contracts, contractId]);
  const positionsTotal = useMemo(() => roundMoney(positions.reduce((s, p) => s + Number(p.total_amount || 0), 0)), [positions]);
  const spacesTotalArea = useMemo(() => roundMoney(spaces.reduce((s, sp) => s + Number(sp.area_m2 || 0), 0)), [spaces]);

  const liveMetrajQty = useMemo(
    () =>
      computeMetrajLineQty({
        measurement_type: metrajForm.measurement_type,
        adet: Number(metrajForm.adet || 0),
        benzer: Number(metrajForm.benzer || 1),
        width: Number(metrajForm.width || 0),
        length: Number(metrajForm.length || 0),
        height: Number(metrajForm.height || 0),
        manual_qty: null,
        is_deduction: metrajForm.is_deduction,
      }),
    [metrajForm]
  );

  // --- AKSİYONLAR (Tamamı Gerçek DB) ---

  const handleCreateProject = async () => {
    if (!projForm.name.trim()) return setNotice({ type: 'err', text: 'Proje adı zorunludur.' });
    const code = projForm.code.trim() || String(Math.floor(100000 + Math.random() * 899999));
    const { data, error } = await supabase
      .from('projects')
      .insert({ code, name: projForm.name.trim(), location: projForm.location.trim(), status: 'active' })
      .select()
      .single();
    if (error) return setNotice({ type: 'err', text: `Proje eklenemedi: ${error.message}` });
    setNotice({ type: 'ok', text: `Proje oluşturuldu: ${data.name} (${data.code})` });
    setProjForm({ name: '', code: '', location: '' });
    await loadProjectsAndParties();
    setProjectId(data.id);
    setStep('sozlesme');
  };

  const handleQuickCreateParty = async () => {
    if (!quickPartyName.trim()) return;
    const res = await fetch('/api/parties', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        party_code: `CR-${Date.now().toString(36).slice(-4).toUpperCase()}`,
        party_type: 'taseron',
        name: quickPartyName.trim(),
        buyer_tax_category: 'kdv_mukellefi',
      }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error || 'Cari eklenemedi.' });
    setQuickPartyName('');
    setNotice({ type: 'ok', text: `Cari eklendi: ${json.item.name}` });
    await loadProjectsAndParties();
    setContractForm((f) => ({ ...f, party_id: json.item.id }));
  };

  const handleCreateContract = async () => {
    if (!projectId) return setNotice({ type: 'err', text: 'Önce üstten bir proje seçin.' });
    if (!contractForm.contract_no.trim() || !contractForm.name.trim() || !contractForm.party_id) {
      return setNotice({ type: 'err', text: 'Sözleşme no, ad ve cari seçimi zorunludur.' });
    }
    const res = await fetch('/api/contracts', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        project_id: projectId,
        party_id: contractForm.party_id,
        contract_no: contractForm.contract_no.trim(),
        name: contractForm.name.trim(),
        contract_direction: contractForm.contract_direction,
        sector_type: contractForm.sector_type,
        contract_type: contractForm.contract_type,
        currency: 'TRY',
        initial_amount: Number(contractForm.initial_amount || 0),
      }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error || 'Sözleşme kaydedilemedi.' });
    setNotice({ type: 'ok', text: `Sözleşme kaydedildi: ${json.item.contract_no}` });
    setContractForm((f) => ({ ...f, contract_no: '', name: '', initial_amount: '' }));
    await loadProjectScopedData(projectId);
    setContractId(json.item.id);
    setStep('poz');
  };

  const handleAddPosition = async () => {
    if (!projectId || !contractId) return setNotice({ type: 'err', text: 'Önce sözleşme seçin.' });
    if (!pozForm.poz_no.trim() || !pozForm.name.trim()) return setNotice({ type: 'err', text: 'Poz no ve açıklama zorunludur.' });
    const res = await fetch('/api/contracts/positions', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        project_id: projectId,
        contract_id: contractId,
        poz_no: pozForm.poz_no.trim(),
        name: pozForm.name.trim(),
        unit: pozForm.unit.trim() || 'm²',
        contract_qty: Number(pozForm.contract_qty || 0),
        unit_price: Number(pozForm.unit_price || 0),
      }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error || 'Poz eklenemedi.' });
    setPozForm({ poz_no: '', name: '', unit: 'm²', contract_qty: '100', unit_price: '500' });
    setNotice({ type: 'ok', text: `Poz eklendi: ${json.item.poz_no}` });
    await loadContractScopedData(contractId);
  };

  const handlePastePositions = async () => {
    if (!projectId || !contractId || !pozTsv.trim()) return;
    const lines = pozTsv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let added = 0;
    for (const line of lines) {
      const [poz_no, name, unit, qty, up] = line.split(/\t|;/).map((s) => s.trim());
      if (!poz_no || !name) continue;
      const res = await fetch('/api/contracts/positions', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          project_id: projectId,
          contract_id: contractId,
          poz_no,
          name,
          unit: unit || 'm²',
          contract_qty: Number((qty || '1').replace(',', '.')),
          unit_price: Number((up || '0').replace(',', '.')),
        }),
      });
      if ((await res.json()).ok) added++;
    }
    setPozTsv('');
    setNotice({ type: 'ok', text: `Excel'den ${added} sözleşme pozu eklendi.` });
    await loadContractScopedData(contractId);
  };

  const handleCancelPosition = async (id: string) => {
    await fetch('/api/contracts/positions', {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({ id, is_cancelled: true }),
    });
    await loadContractScopedData(contractId);
  };

  const handleAddMahal = async () => {
    if (!projectId || !mahalForm.code.trim() || !mahalForm.name.trim()) {
      return setNotice({ type: 'err', text: 'Proje, mahal kodu ve adı zorunludur.' });
    }
    const res = await fetch('/api/spaces', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        project_id: projectId,
        rows: [{ code: mahalForm.code.trim(), name: mahalForm.name.trim(), space_type: mahalForm.space_type, area_m2: Number(mahalForm.area_m2 || 0) }],
      }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error || 'Mahal eklenemedi.' });
    setMahalForm({ code: '', name: '', space_type: 'mahal', area_m2: '25' });
    setNotice({ type: 'ok', text: 'Mahal gerçek veritabanına kaydedildi.' });
    await loadProjectScopedData(projectId);
  };

  const handlePasteMahals = async () => {
    if (!projectId || !mahalTsv.trim()) return;
    const rows = mahalTsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [code, name, space_type, area] = l.split(/\t|;/).map((s) => s.trim());
        return { code: code || '', name: name || '', space_type: space_type || 'mahal', area_m2: Number((area || '0').replace(',', '.')) };
      })
      .filter((r) => r.code && r.name);
    if (rows.length === 0) return;
    const res = await fetch('/api/spaces', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ project_id: projectId, rows }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error });
    setMahalTsv('');
    setNotice({ type: 'ok', text: `Excel'den ${json.items?.length ?? 0} mahal eklendi.` });
    await loadProjectScopedData(projectId);
  };

  const handleCancelMahal = async (id: string) => {
    await fetch('/api/spaces', {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({ id, is_cancelled: true }),
    });
    await loadProjectScopedData(projectId);
  };

  const handleAddMetraj = async () => {
    if (!projectId || !contractId || !metrajForm.contract_position_id || !metrajForm.space_id || !metrajForm.measurement_line_key.trim()) {
      return setNotice({ type: 'err', text: 'Sözleşme pozu, mahal ve ölçü satırı anahtarı zorunludur.' });
    }
    const pos = positions.find((p) => p.id === metrajForm.contract_position_id);
    const res = await fetch('/api/metraj', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        project_id: projectId,
        contract_id: contractId,
        contract_position_id: metrajForm.contract_position_id,
        space_id: metrajForm.space_id,
        measurement_line_key: metrajForm.measurement_line_key.trim(),
        measurement_type: metrajForm.measurement_type,
        description: metrajForm.description.trim() || pos?.name || 'Metraj satırı',
        adet: Number(metrajForm.adet || 1),
        benzer: Number(metrajForm.benzer || 1),
        width: Number(metrajForm.width || 1),
        length: Number(metrajForm.length || 1),
        height: Number(metrajForm.height || 1),
        is_deduction: metrajForm.is_deduction,
        unit: pos?.unit || 'm²',
      }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error || 'Metraj kaydedilemedi.' });
    setMetrajForm((f) => ({ ...f, measurement_line_key: '', description: '' }));
    setNotice({ type: 'ok', text: `Metraj kaydedildi (${json.item.computed_qty} ${json.item.unit}).` });
    await loadContractScopedData(contractId);
  };

  const handleMetrajApproval = async (id: string, approval_status: 'onaylandi' | 'reddedildi', is_cancelled = false) => {
    const res = await fetch('/api/metraj', {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({ id, approval_status, is_cancelled }),
    });
    const json = await res.json();
    if (!json.ok) return setNotice({ type: 'err', text: json.error || 'Onay güncellenemedi.' });
    setNotice({ type: 'ok', text: is_cancelled ? 'Metraj satırı iptal edildi.' : approval_status === 'onaylandi' ? 'Metraj onaylandı ve salt okunur kilitlendi.' : 'Metraj reddedildi.' });
    if (approval_status === 'onaylandi' && typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('raumops_green_book_sync');
        bc.postMessage({ type: 'metraj_approved', contractId });
        bc.close();
      } catch {
        // ignore
      }
    }
    await loadContractScopedData(contractId);
  };

  return (
    <div className="space-y-4">
      {/* ORTAK ÜST BAĞLAM ÇUBUĞU (Tüm sekmelerde korunur) */}
      <Widget>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2">
              <span className="font-semibold text-zinc-500">Aktif Proje:</span>
              <select
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 font-medium"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">Proje Seçin…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="font-semibold text-zinc-500">Aktif Sözleşme:</span>
              <select
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 font-medium"
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                disabled={contracts.length === 0}
              >
                <option value="">{contracts.length === 0 ? 'Bu projede sözleşme yok' : 'Sözleşme Seçin…'}</option>
                {contracts.map((c) => <option key={c.id} value={c.id}>{c.contract_no} — {c.name}</option>)}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            {returnToUrl && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  window.location.href = returnToUrl;
                }}
              >
                ← Yeşil Deftere Dön (Aynı Filtreyle)
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const qs = new URLSearchParams();
                if (projectId) qs.set('projectId', projectId);
                if (contractId) qs.set('contractId', contractId);
                window.location.href = `/yesil-defter?${qs.toString()}`;
              }}
            >
              7. Yeşil Defter →
            </Button>
            <DraftStatusBadge state={draftState} />
          </div>
        </div>

        {/* 6 Adımlı Zincir Navigasyonu */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-200 dark:border-zinc-800 pt-3">
          {([
            ['proje', `1. Proje (${projects.length})`],
            ['sozlesme', `2. Sözleşme (${contracts.length})`],
            ['poz', `3. Sözleşme Pozu (${positions.length})`],
            ['mahal', `4. Mahal (${spaces.length})`],
            ['metraj', `5. Metraj (${metrajRows.length})`],
            ['onay', `6. Onay (${metrajRows.filter((m) => m.approval_status === 'onaylandi').length}/${metrajRows.length})`],
          ] as Array<[ChainStep, string]>).map(([id, label]) => (
            <Button key={id} size="sm" variant={step === id ? 'default' : 'outline'} onClick={() => setStep(id)}>
              {label}
            </Button>
          ))}
        </div>
      </Widget>

      {notice && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${notice.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-rose-500/40 bg-rose-500/10 text-rose-400'}`}>
          {notice.text}
        </div>
      )}
      {loading && <div className="text-xs text-zinc-500">Veriler yükleniyor…</div>}

      {/* ADIM 1: PROJE */}
      {step === 'proje' && (
        <Widget>
          <WidgetHeader title="1. Proje Oluştur veya Seç" />
          <div className="mt-3 space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input placeholder="Proje Adı *" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" value={projForm.name} onChange={(e) => setProjForm({ ...projForm, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()} />
              <input placeholder="Kod (boş=otomatik)" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" value={projForm.code} onChange={(e) => setProjForm({ ...projForm, code: e.target.value })} />
              <input placeholder="Lokasyon" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" value={projForm.location} onChange={(e) => setProjForm({ ...projForm, location: e.target.value })} />
              <Button size="sm" onClick={handleCreateProject}>+ Yeni Proje Oluştur</Button>
            </div>
            <div className="flex justify-end">
              <Button size="sm" variant="outline" disabled={!projectId} onClick={() => setStep('sozlesme')}>
                Sonraki Adım: Sözleşme →
              </Button>
            </div>
          </div>
        </Widget>
      )}

      {/* ADIM 2: SÖZLEŞME */}
      {step === 'sozlesme' && (
        <Widget>
          <WidgetHeader title="2. Sözleşme Yönetimi (Gerçek DB)" />
          <div className="mt-3 space-y-4 text-xs">
            {!projectId ? (
              <div className="text-zinc-400">Önce bir proje oluşturun. <Button size="sm" className="ml-2" onClick={() => setStep('proje')}>Proje Oluştur</Button></div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input placeholder="Sözleşme No * (örn. SZL-01)" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" value={contractForm.contract_no} onChange={(e) => setContractForm({ ...contractForm, contract_no: e.target.value })} />
                  <input placeholder="Sözleşme Adı *" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" value={contractForm.name} onChange={(e) => setContractForm({ ...contractForm, name: e.target.value })} />
                  <input type="number" placeholder="Sözleşme Bedeli (TL) *" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" value={contractForm.initial_amount} onChange={(e) => setContractForm({ ...contractForm, initial_amount: e.target.value })} />
                  <select className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5" value={contractForm.party_id} onChange={(e) => setContractForm({ ...contractForm, party_id: e.target.value })}>
                    <option value="">Cari Seçin *</option>
                    {parties.map((p) => <option key={p.id} value={p.id}>{p.party_code} — {p.name}</option>)}
                  </select>
                  <select className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5" value={contractForm.contract_type} onChange={(e) => setContractForm({ ...contractForm, contract_type: e.target.value })}>
                    <option value="birim_fiyat">Birim Fiyat</option>
                    <option value="goturu_bedel">Götürü Bedel</option>
                    <option value="maliyet_arti_kar">Maliyet + Kâr</option>
                    <option value="karma">Karma</option>
                  </select>
                  <Button size="sm" onClick={handleCreateContract}>Sözleşmeyi Kaydet</Button>
                </div>

                {/* Hızlı Cari Ekleme (Listeden çıkmadan) */}
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-2">
                  <span className="text-zinc-500">Cari listede yok mu?</span>
                  <input placeholder="Yeni cari unvanı" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" value={quickPartyName} onChange={(e) => setQuickPartyName(e.target.value)} />
                  <Button size="sm" variant="outline" onClick={handleQuickCreateParty}>+ Hızlı Cari Ekle</Button>
                </div>

                {contracts.length === 0 ? (
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-4 text-center text-zinc-500">
                    Bu projede henüz sözleşme yok. Yukarıdaki formdan ilk sözleşmenizi kaydedin.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {contracts.map((c) => (
                      <div key={c.id} className={`flex items-center justify-between rounded-lg border px-3 py-2 ${c.id === contractId ? 'border-blue-500 bg-blue-500/5' : 'border-zinc-200 dark:border-zinc-800'}`}>
                        <div>
                          <span className="font-mono font-semibold mr-2">{c.contract_no}</span>
                          <span>{c.name}</span>
                          <span className="ml-2 text-zinc-500">({fmtCurrencyTR(c.initial_amount, c.currency || 'TRY')})</span>
                        </div>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant={c.id === contractId ? 'default' : 'outline'} onClick={() => setContractId(c.id)}>Seç</Button>
                          <Button size="sm" variant="outline" onClick={() => { setContractId(c.id); setStep('poz'); }}>Pozlara Git →</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </Widget>
      )}

      {/* ADIM 3: SÖZLEŞME POZLARI */}
      {step === 'poz' && (
        <Widget>
          <WidgetHeader title={`3. Sözleşme Pozları — ${activeContract ? activeContract.contract_no : 'Sözleşme Seçilmedi'}`} />
          <div className="mt-3 space-y-3 text-xs">
            {!contractId ? (
              <div className="text-zinc-400">Önce bir sözleşme oluşturup seçin. <Button size="sm" className="ml-2" onClick={() => setStep('sozlesme')}>Sözleşmeye Git</Button></div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                  <input placeholder="Poz No *" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={pozForm.poz_no} onChange={(e) => setPozForm({ ...pozForm, poz_no: e.target.value })} />
                  <input placeholder="Poz Açıklaması *" className="sm:col-span-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5" value={pozForm.name} onChange={(e) => setPozForm({ ...pozForm, name: e.target.value })} />
                  <input placeholder="Birim" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5" value={pozForm.unit} onChange={(e) => setPozForm({ ...pozForm, unit: e.target.value })} />
                  <input type="number" placeholder="Miktar" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={pozForm.contract_qty} onChange={(e) => setPozForm({ ...pozForm, contract_qty: e.target.value })} />
                  <input type="number" placeholder="Birim Fiyat" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={pozForm.unit_price} onChange={(e) => setPozForm({ ...pozForm, unit_price: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && handleAddPosition()} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button size="sm" onClick={handleAddPosition}>+ Poz Ekle (Enter)</Button>
                  <div className="font-mono">Keşif Toplamı: <strong>{fmtCurrencyTR(positionsTotal, 'TRY')}</strong></div>
                </div>
                <div className="flex gap-2">
                  <textarea rows={2} placeholder="Excel'den yapıştır: POZ_NO&#9;ACIKLAMA&#9;BIRIM&#9;MIKTAR&#9;BIRIM_FIYAT" className="flex-1 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent p-2 font-mono text-[11px]" value={pozTsv} onChange={(e) => setPozTsv(e.target.value)} />
                  <Button size="sm" variant="outline" onClick={handlePastePositions}>Excel Aktar</Button>
                </div>
                {positions.length === 0 ? (
                  <div className="rounded border border-zinc-200 dark:border-zinc-800 p-4 text-center text-zinc-500">Bu sözleşmede henüz poz yok. Yukarıdan ekleyin veya Excel'den yapıştırın.</div>
                ) : (
                  <div className="space-y-1">
                    {positions.map((p) => (
                      <div key={p.id} className="flex items-center justify-between rounded border border-zinc-200 dark:border-zinc-800 px-3 py-1.5">
                        <div><span className="font-mono font-semibold mr-2">{p.poz_no}</span><span>{p.name}</span> <span className="text-zinc-500">({p.contract_qty} {p.unit} × {p.unit_price} = {fmtCurrencyTR(p.total_amount, 'TRY')})</span></div>
                        <Button size="sm" variant="outline" onClick={() => handleCancelPosition(p.id)}>İptal</Button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setStep('mahal')}>Sonraki Adım: Mahaller →</Button></div>
              </>
            )}
          </div>
        </Widget>
      )}

      {/* ADIM 4: MAHALLER */}
      {step === 'mahal' && (
        <Widget>
          <WidgetHeader title="4. Mahaller (Gerçek DB)" />
          <div className="mt-3 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <input placeholder="Mahal Kodu * (M-101)" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={mahalForm.code} onChange={(e) => setMahalForm({ ...mahalForm, code: e.target.value })} />
              <input placeholder="Mahal Adı * (Salon)" className="sm:col-span-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5" value={mahalForm.name} onChange={(e) => setMahalForm({ ...mahalForm, name: e.target.value })} />
              <input type="number" placeholder="Alan m²" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={mahalForm.area_m2} onChange={(e) => setMahalForm({ ...mahalForm, area_m2: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && handleAddMahal()} />
              <Button size="sm" onClick={handleAddMahal}>+ Mahal Ekle</Button>
            </div>
            <div className="flex gap-2">
              <textarea rows={2} placeholder="Excel'den yapıştır: KOD&#9;MAHAL_ADI&#9;TUR&#9;ALAN_M2" className="flex-1 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent p-2 font-mono text-[11px]" value={mahalTsv} onChange={(e) => setMahalTsv(e.target.value)} />
              <Button size="sm" variant="outline" onClick={handlePasteMahals}>Excel Aktar</Button>
            </div>
            <div className="font-mono text-zinc-500">Toplam Mahal Alanı: <strong>{spacesTotalArea} m²</strong></div>
            {spaces.length === 0 ? (
              <div className="rounded border border-zinc-200 dark:border-zinc-800 p-4 text-center text-zinc-500">Bu projede henüz mahal yok. Yukarıdan ekleyin.</div>
            ) : (
              <div className="space-y-1">
                {spaces.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded border border-zinc-200 dark:border-zinc-800 px-3 py-1.5">
                    <div><span className="font-mono font-semibold mr-2">{s.code}</span><span>{s.name}</span> <span className="text-zinc-500">({s.area_m2} m²)</span></div>
                    <Button size="sm" variant="outline" onClick={() => handleCancelMahal(s.id)}>İptal</Button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setStep('metraj')}>Sonraki Adım: Metraj →</Button></div>
          </div>
        </Widget>
      )}

      {/* ADIM 5: METRAJ */}
      {step === 'metraj' && (
        <Widget>
          <WidgetHeader title="5. Metraj Girişi (Poz & Mahal Listeden Seçilir)" />
          <div className="mt-3 space-y-3 text-xs">
            {positions.length === 0 || spaces.length === 0 ? (
              <div className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-amber-300 flex flex-wrap items-center gap-2">
                <span>Metraj girmek için en az 1 sözleşme pozu ve 1 mahal gereklidir.</span>
                {positions.length === 0 && <Button size="sm" onClick={() => setStep('poz')}>Poz Ekle</Button>}
                {spaces.length === 0 && <Button size="sm" onClick={() => setStep('mahal')}>Mahal Ekle</Button>}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <select className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5" value={metrajForm.contract_position_id} onChange={(e) => setMetrajForm({ ...metrajForm, contract_position_id: e.target.value })}>
                    <option value="">Sözleşme Pozu Seçin *</option>
                    {positions.map((p) => <option key={p.id} value={p.id}>{p.poz_no} — {p.name} ({p.unit})</option>)}
                  </select>
                  <select className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5" value={metrajForm.space_id} onChange={(e) => setMetrajForm({ ...metrajForm, space_id: e.target.value })}>
                    <option value="">Mahal Seçin *</option>
                    {spaces.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                  </select>
                  <input placeholder="Ölçü Satır Kodu * (S-01)" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={metrajForm.measurement_line_key} onChange={(e) => setMetrajForm({ ...metrajForm, measurement_line_key: e.target.value })} />
                  <select className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1.5" value={metrajForm.measurement_type} onChange={(e) => setMetrajForm({ ...metrajForm, measurement_type: e.target.value as MeasurementType })}>
                    <option value="alan">Alan (En × Boy)</option>
                    <option value="hacim">Hacim (En × Boy × Yük.)</option>
                    <option value="uzunluk">Uzunluk (Boy)</option>
                    <option value="adet">Adet</option>
                  </select>
                  <input type="number" placeholder="Adet" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={metrajForm.adet} onChange={(e) => setMetrajForm({ ...metrajForm, adet: e.target.value })} />
                  <input type="number" placeholder="En" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={metrajForm.width} onChange={(e) => setMetrajForm({ ...metrajForm, width: e.target.value })} />
                  <input type="number" placeholder="Boy" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={metrajForm.length} onChange={(e) => setMetrajForm({ ...metrajForm, length: e.target.value })} />
                  <input type="number" placeholder="Yükseklik" className="rounded border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1.5 font-mono" value={metrajForm.height} onChange={(e) => setMetrajForm({ ...metrajForm, height: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && handleAddMetraj()} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={metrajForm.is_deduction} onChange={(e) => setMetrajForm({ ...metrajForm, is_deduction: e.target.checked })} /> Minha (Eksi Düşüm)</label>
                  <div className="flex items-center gap-3">
                    <span className="font-mono">Canlı Miktar: <strong className="text-emerald-500">{liveMetrajQty}</strong></span>
                    <Button size="sm" onClick={handleAddMetraj}>+ Metrajı Kaydet</Button>
                  </div>
                </div>
                <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setStep('onay')}>Sonraki Adım: Onay →</Button></div>
              </>
            )}
          </div>
        </Widget>
      )}

      {/* ADIM 6: ONAY */}
      {step === 'onay' && (
        <Widget>
          <WidgetHeader title="6. Metraj Onayı ve Kilit (Gerçek DB)" />
          <div className="mt-3 space-y-2 text-xs">
            {metrajRows.length === 0 ? (
              <div className="rounded border border-zinc-200 dark:border-zinc-800 p-4 text-center text-zinc-500">
                Onay bekleyen metraj yok. <Button size="sm" className="ml-2" onClick={() => setStep('metraj')}>Metraj Gir</Button>
              </div>
            ) : metrajRows.map((m) => {
              const pos = positions.find((p) => p.id === m.contract_position_id);
              const sp = spaces.find((s) => s.id === m.space_id);
              const isLocked = m.approval_status === 'onaylandi';
              return (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2">
                  <div>
                    <span className="font-mono font-semibold mr-2">{m.measurement_line_key}</span>
                    <span>{pos?.poz_no || 'Poz'} @ {sp?.name || 'Mahal'}</span>
                    <span className="ml-2 font-mono text-emerald-500">{m.computed_qty} {m.unit}</span>
                    <Badge variant="outline" className="ml-2">{m.approval_status}</Badge>
                  </div>
                  <div className="flex gap-1.5">
                    {!isLocked ? (
                      <>
                        <Button size="sm" onClick={() => handleMetrajApproval(m.id, 'onaylandi')}>Onayla</Button>
                        <Button size="sm" variant="outline" onClick={() => handleMetrajApproval(m.id, 'reddedildi', true)}>İptal</Button>
                      </>
                    ) : (
                      <Badge variant="secondary">Onaylı (Salt Okunur)</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Widget>
      )}
    </div>
  );
}
