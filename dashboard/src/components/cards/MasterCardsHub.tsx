'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, Copy, Layers, Plus, RotateCcw, Save, Trash2, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DraftStatusBadge,
  FieldError,
  SearchableSelect,
  StateGate,
  useUnsavedChangesGuard,
  type DraftState,
} from '@/components/ui/interactive-form';
import {
  parseSpacesFromClipboard,
  sumSpaceAreas,
  validatePartyInput,
  validateTurkishTaxId,
  type BuyerTaxCategory,
  type PartyInput,
  type PartyType,
  type SpaceRowInput,
} from '@/lib/masterCards';
import { supabase } from '@/lib/supabase';

const SPACE_DRAFT_KEY = 'raumops_spaces_draft_v1';

interface PartyRow extends PartyInput {
  id: string;
}

export function MasterCardsHub() {
  const [tab, setTab] = useState<'firma' | 'cari' | 'mahal'>('cari');

  // 1) Firma Kartı
  const [companyCode, setCompanyCode] = useState('ANA-SIRKET');
  const [companyName, setCompanyName] = useState('');
  const [companyTaxNo, setCompanyTaxNo] = useState('');
  const [companyTaxOffice, setCompanyTaxOffice] = useState('');
  const [companyCurrency, setCompanyCurrency] = useState<'TRY' | 'USD' | 'EUR'>('TRY');
  const [companyMsg, setCompanyMsg] = useState<string | null>(null);

  // 2) Cari Kartlar
  const [parties, setParties] = useState<PartyRow[]>([]);
  const [partiesLoading, setPartiesLoading] = useState(true);
  const [partySearch, setPartySearch] = useState('');
  const [partyForm, setPartyForm] = useState<PartyInput>({
    party_code: '',
    party_type: 'taseron',
    name: '',
    tax_no: '',
    tax_office: '',
    buyer_tax_category: 'kdv_mukellefi',
    iban: '',
    email: '',
    payment_term_days: 30,
  });
  const [partyMsg, setPartyMsg] = useState<string | null>(null);

  // 3) Mahal Satır Izgarası (Klavye + Excel Yapıştır + Geri Al + Otomatik Taslak)
  const [spaceRows, setSpaceRows] = useState<SpaceRowInput[]>([
    { code: 'M-101', name: 'Daire 1 Salon', space_type: 'daire', area_m2: 32.5 },
  ]);
  const [history, setHistory] = useState<SpaceRowInput[][]>([]);
  const [pasteBox, setPasteBox] = useState('');
  const [pasteErrors, setPasteErrors] = useState<string[]>([]);
  const [draftState, setDraftState] = useState<DraftState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesGuard(dirty);

  // Taslak yükle
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SPACE_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SpaceRowInput[];
        if (Array.isArray(parsed) && parsed.length > 0) setSpaceRows(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  // Otomatik taslak kaydı
  useEffect(() => {
    if (!dirty) return;
    setDraftState('saving');
    const id = window.setTimeout(() => {
      try {
        window.localStorage.setItem(SPACE_DRAFT_KEY, JSON.stringify(spaceRows));
        setDraftState('saved');
        setLastSavedAt(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
      } catch {
        setDraftState('dirty');
      }
    }, 350);
    return () => window.clearTimeout(id);
  }, [spaceRows, dirty]);

  // Carileri yükle
  useEffect(() => {
    (async () => {
      setPartiesLoading(true);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) {
          setParties([]);
          return;
        }
        const res = await fetch('/api/parties', { headers: { Authorization: `Bearer ${token}` } });
        const json = (await res.json()) as { ok?: boolean; items?: PartyRow[] };
        setParties(json.items ?? []);
      } finally {
        setPartiesLoading(false);
      }
    })();
  }, []);

  const companyTaxValidation = useMemo(() => validateTurkishTaxId(companyTaxNo), [companyTaxNo]);
  const partyErrors = useMemo(() => validatePartyInput(partyForm), [partyForm]);
  const partyHasErrors = Object.keys(partyErrors).length > 0;
  const showBuyerTaxCategory =
    partyForm.party_type === 'isveren' ||
    partyForm.party_type === 'kamu' ||
    partyForm.party_type === 'musteri';

  const totalSpaceArea = useMemo(() => sumSpaceAreas(spaceRows), [spaceRows]);

  const pushSpaceUpdate = (next: SpaceRowInput[]) => {
    setHistory((h) => [...h.slice(-19), spaceRows]);
    setSpaceRows(next);
    setDirty(true);
  };

  const handleUndoSpaces = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setSpaceRows(prev);
  };

  const handlePasteSpaces = () => {
    const { rows, errors } = parseSpacesFromClipboard(pasteBox);
    setPasteErrors(errors);
    if (rows.length > 0) {
      pushSpaceUpdate([...spaceRows, ...rows]);
      setPasteBox('');
    }
  };

  const handleSaveCompany = async () => {
    if (!companyName.trim() || !companyTaxValidation.valid) return;
    setCompanyMsg(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const res = await fetch('/api/companies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        code: companyCode,
        name: companyName,
        tax_no: companyTaxNo,
        tax_office: companyTaxOffice,
        default_currency: companyCurrency,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    setCompanyMsg(json.ok ? 'Firma kartı kaydedildi.' : `Hata: ${json.error || 'Kaydedilemedi'}`);
  };

  const handleCreateParty = async () => {
    if (partyHasErrors) return;
    setPartyMsg(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const res = await fetch('/api/parties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(partyForm),
    });
    const json = (await res.json()) as { ok?: boolean; item?: PartyRow; error?: string };
    if (!res.ok || !json.ok) {
      setPartyMsg(`Hata: ${json.error || 'Cari eklenemedi.'}`);
      return;
    }
    if (json.item) setParties((p) => [json.item!, ...p]);
    setPartyForm({
      party_code: '',
      party_type: 'taseron',
      name: '',
      tax_no: '',
      tax_office: '',
      buyer_tax_category: 'kdv_mukellefi',
      iban: '',
      email: '',
      payment_term_days: 30,
    });
    setPartyMsg('Cari kart oluşturuldu ve denetim kaydına yazıldı.');
  };

  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.party_code.toLowerCase().includes(q) ||
        (p.tax_no || '').includes(q)
    );
  }, [parties, partySearch]);

  return (
    <div className="space-y-4">
      {/* Sekmeler */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'cari' as const, label: 'Cari Kartlar (İşveren / Taşeron)', icon: Users },
            { id: 'firma' as const, label: 'Firma Kartı', icon: Building2 },
            { id: 'mahal' as const, label: 'Mahal Ağacı (Proje > Blok > Kat > Mahal)', icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === t.id
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <DraftStatusBadge state={draftState} lastSavedAt={lastSavedAt} />
      </div>

      {/* 1. CARİ KARTLAR */}
      {tab === 'cari' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
            <h3 className="text-xs font-bold">Yeni Cari Kart Ekle</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Cari Kodu *</label>
                <input
                  value={partyForm.party_code}
                  onChange={(e) => setPartyForm((f) => ({ ...f, party_code: e.target.value }))}
                  placeholder="CARI-001"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 py-1.5"
                />
                <FieldError error={partyForm.party_code ? partyErrors.party_code?.error : null} hint={partyErrors.party_code?.hint} />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Cari Türü *</label>
                <select
                  value={partyForm.party_type}
                  onChange={(e) => setPartyForm((f) => ({ ...f, party_type: e.target.value as PartyType }))}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5"
                >
                  <option value="isveren">İşveren</option>
                  <option value="kamu">Kamu İdaresi</option>
                  <option value="taseron">Taşeron</option>
                  <option value="tedarikci">Tedarikçi</option>
                  <option value="musteri">Müşteri</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[11px] text-zinc-500 mb-1">Unvan / Firma Adı *</label>
              <input
                value={partyForm.name}
                onChange={(e) => setPartyForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Örn: Rasas İnşaat Taahhüt A.Ş."
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 py-1.5"
              />
              <FieldError error={partyForm.name ? partyErrors.name?.error : null} hint={partyErrors.name?.hint} />
            </div>

            {/* Koşullu alan: Alıcı vergi kategorisi yalnızca işveren/kamu/müşteri için gösterilir */}
            {showBuyerTaxCategory && (
              <div className="text-xs">
                <label className="block text-[11px] text-zinc-500 mb-1">Alıcı Vergi Kategorisi (KDV Tevkifatı)</label>
                <select
                  value={partyForm.buyer_tax_category}
                  onChange={(e) => setPartyForm((f) => ({ ...f, buyer_tax_category: e.target.value as BuyerTaxCategory }))}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5"
                >
                  <option value="belirlenmis_alici">Belirlenmiş Alıcı (Kamu / Banka / Borsa vb.)</option>
                  <option value="kdv_mukellefi">KDV Mükellefi (5M TL eşik tabi)</option>
                  <option value="diger">Diğer</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">VKN / TCKN</label>
                <input
                  value={partyForm.tax_no || ''}
                  onChange={(e) => setPartyForm((f) => ({ ...f, tax_no: e.target.value }))}
                  placeholder="10 veya 11 hane"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono"
                />
                <FieldError error={partyErrors.tax_no?.error} hint={partyErrors.tax_no?.hint} />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Vade (Gün)</label>
                <input
                  type="number"
                  value={partyForm.payment_term_days ?? 30}
                  onChange={(e) => setPartyForm((f) => ({ ...f, payment_term_days: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono"
                />
                <FieldError error={partyErrors.payment_term_days?.error} hint={partyErrors.payment_term_days?.hint} />
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[11px] text-zinc-500 mb-1">IBAN</label>
              <input
                value={partyForm.iban || ''}
                onChange={(e) => setPartyForm((f) => ({ ...f, iban: e.target.value }))}
                placeholder="TR00 0000 0000 0000 0000 0000 00"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono"
              />
              <FieldError error={partyErrors.iban?.error} hint={partyErrors.iban?.hint} />
            </div>

            <Button size="sm" disabled={partyHasErrors} onClick={handleCreateParty} className="w-full gap-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Cari Kartı Kaydet
            </Button>
            {partyMsg && <p className="text-[11px] text-amber-500">{partyMsg}</p>}
          </Card>

          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 lg:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold">Kayıtlı Cari Kartlar ({filteredParties.length})</h3>
              <input
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder="Kod, unvan veya VKN ara..."
                className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1 text-xs"
              />
            </div>
            <StateGate
              loading={partiesLoading}
              empty={filteredParties.length === 0}
              emptyMessage="Henüz cari kart eklenmemiş. Sol panelden işveren veya taşeron ekleyin."
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                    <tr>
                      <th className="py-2 pr-2">Kod</th>
                      <th className="py-2 pr-2">Unvan</th>
                      <th className="py-2 pr-2">Tür</th>
                      <th className="py-2 pr-2">VKN</th>
                      <th className="py-2">Vade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredParties.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-2 font-mono">{p.party_code}</td>
                        <td className="py-2 pr-2 font-medium">{p.name}</td>
                        <td className="py-2 pr-2"><Badge variant="outline">{p.party_type}</Badge></td>
                        <td className="py-2 pr-2 font-mono">{p.tax_no || '—'}</td>
                        <td className="py-2">{p.payment_term_days ?? 30} gün</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </StateGate>
          </Card>
        </div>
      )}

      {/* 2. FİRMA KARTI */}
      {tab === 'firma' && (
        <Card className="p-5 max-w-xl border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 text-xs">
          <h3 className="text-sm font-bold">Ana Firma Kartı</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Firma Kodu *</label>
              <input value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Varsayılan Para Birimi</label>
              <SearchableSelect
                value={companyCurrency}
                onChange={(v) => setCompanyCurrency(v as 'TRY' | 'USD' | 'EUR')}
                options={[
                  { value: 'TRY', label: 'TRY — Türk Lirası (Varsayılan)' },
                  { value: 'USD', label: 'USD — ABD Doları (32 sayılı Karar istisnası)' },
                  { value: 'EUR', label: 'EUR — Euro (32 sayılı Karar istisnası)' },
                ]}
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-zinc-500 mb-1">Firma Unvanı *</label>
            <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Örn: RaumOps İnşaat A.Ş." className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">VKN / TCKN</label>
              <input value={companyTaxNo} onChange={(e) => setCompanyTaxNo(e.target.value)} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
              <FieldError error={companyTaxValidation.error} hint={companyTaxValidation.hint} />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Vergi Dairesi</label>
              <input value={companyTaxOffice} onChange={(e) => setCompanyTaxOffice(e.target.value)} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
            </div>
          </div>
          <Button size="sm" disabled={!companyName.trim() || !companyTaxValidation.valid} onClick={handleSaveCompany} className="gap-1.5">
            <Save className="h-3.5 w-3.5" /> Firma Kartını Kaydet
          </Button>
          {companyMsg && <p className="text-[11px] text-amber-500">{companyMsg}</p>}
        </Card>
      )}

      {/* 3. MAHAL AĞACI & EXCEL YAPIŞTIRMA IZGARASI */}
      {tab === 'mahal' && (
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold">Mahal Satır Girişi (Toplam Alan: {totalSpaceArea.toLocaleString('tr-TR')} m²)</h3>
              <p className="text-[11px] text-zinc-500">Excel&apos;den kopyalayıp yapıştırabilir, satır kopyalayabilir ve geri alabilirsiniz.</p>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => pushSpaceUpdate([...spaceRows, { code: `M-${spaceRows.length + 101}`, name: '', space_type: 'mahal', area_m2: 0 }])}
                className="gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Satır Ekle
              </Button>
              <Button size="sm" variant="outline" disabled={history.length === 0} onClick={handleUndoSpaces} className="gap-1 text-xs">
                <RotateCcw className="h-3.5 w-3.5" /> Geri Al ({history.length})
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                <tr>
                  <th className="py-2 pr-2">Mahal Kodu</th>
                  <th className="py-2 pr-2">Mahal Adı</th>
                  <th className="py-2 pr-2">Tür</th>
                  <th className="py-2 pr-2 text-right">Alan (m²)</th>
                  <th className="py-2 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {spaceRows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5 pr-2">
                      <input
                        value={row.code}
                        onChange={(e) => {
                          const next = [...spaceRows];
                          next[idx] = { ...row, code: e.target.value };
                          pushSpaceUpdate(next);
                        }}
                        className="w-28 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono"
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input
                        value={row.name}
                        onChange={(e) => {
                          const next = [...spaceRows];
                          next[idx] = { ...row, name: e.target.value };
                          pushSpaceUpdate(next);
                        }}
                        className="w-full min-w-[160px] rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1"
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input
                        value={row.space_type}
                        onChange={(e) => {
                          const next = [...spaceRows];
                          next[idx] = { ...row, space_type: e.target.value };
                          pushSpaceUpdate(next);
                        }}
                        className="w-24 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1"
                      />
                    </td>
                    <td className="py-1.5 pr-2 text-right">
                      <input
                        type="number"
                        step="0.01"
                        value={row.area_m2}
                        onChange={(e) => {
                          const next = [...spaceRows];
                          next[idx] = { ...row, area_m2: Number(e.target.value) };
                          pushSpaceUpdate(next);
                        }}
                        className="w-24 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 text-right font-mono"
                      />
                    </td>
                    <td className="py-1.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        title="Satırı Kopyala"
                        onClick={() => pushSpaceUpdate([...spaceRows, { ...row, code: `${row.code}-K` }])}
                        className="p-1 text-zinc-500 hover:text-amber-500 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Satırı Kaldır"
                        onClick={() => pushSpaceUpdate(spaceRows.filter((_, i) => i !== idx))}
                        className="p-1 text-zinc-500 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-3">
            <label className="block text-[11px] font-semibold">Excel&apos;den Toplu Yapıştır (Kod [TAB] Ad [TAB] Tür [TAB] Alan)</label>
            <textarea
              rows={3}
              value={pasteBox}
              onChange={(e) => setPasteBox(e.target.value)}
              placeholder={'M-102\tDaire 1 Mutfak\tdaire\t14,5\nM-103\tDaire 1 Banyo\tislak_hacim\t6,2'}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent p-2 font-mono text-xs"
            />
            {pasteErrors.map((err, i) => (
              <FieldError key={i} error={err} />
            ))}
            <Button size="sm" variant="outline" disabled={!pasteBox.trim()} onClick={handlePasteSpaces} className="text-xs">
              Yapıştırılan Satırları Ekle
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
