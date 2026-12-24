'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Copy,
  FileSignature,
  Link2,
  Plus,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DraftStatusBadge,
  FieldError,
  ReadOnlyBanner,
  SearchableSelect,
  useUnsavedChangesGuard,
  type DraftState,
} from '@/components/ui/interactive-form';
import {
  buildContractVersionDiff,
  collectContractExpiryAlerts,
  computeContractCurrentState,
  isContractDirectlyEditable,
  resolveYigsRuleVersion,
  validateContractCore,
  type ApprovedAmendmentSummary,
  type ContractCore,
  type ContractDirection,
  type ContractGuardItem,
  type ContractPriceType,
  type ContractSector,
  type CurrencyCode,
} from '@/lib/contractsEngine';
import { fmtCurrencyTR } from '@/lib/sozlesmePozCalc';
import {
  canChangeContractProfile,
  DEFAULT_KAMU_PROFILE_V1_DRAFT,
  DEFAULT_OZEL_PROFILE_V1,
  runRuleShield,
  simulateWhatIf,
} from '@/lib/ruleProfileEngine';
import { ContractPositionsHub } from './ContractPositionsHub';

const DRAFT_KEY = 'raumops_contract_wizard_draft_v1';

interface ContractManagementHubProps {
  projectId: string | null;
}

export function ContractManagementHub({ projectId }: ContractManagementHubProps) {
  const [view, setView] = useState<'ozet' | 'sihirbaz' | 'kesif'>('ozet');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftState, setDraftState] = useState<DraftState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const [form, setForm] = useState<Partial<ContractCore>>({
    project_id: projectId || '',
    party_id: 'DEMO-CARI-1',
    contract_no: 'SZL-2026-001',
    name: '',
    contract_direction: 'gider',
    sector_type: 'ozel',
    contract_type: 'birim_fiyat',
    currency: 'TRY',
    fx_exemption_reason: '',
    fx_rate_source: 'TCMB',
    fx_rate_type: 'forex_buying',
    fx_rate_date_rule: 'hakedis_tarihi',
    initial_amount: 0,
    contract_date: new Date().toISOString().slice(0, 10),
    site_delivery_date: new Date().toISOString().slice(0, 10),
    duration_days: 180,
    delay_penalty_daily_rate: 0.0006,
    delay_penalty_cap_rate: 10,
    work_increase_limit: 20,
    status: 'taslak',
    row_version: 1,
  });

  // Örnek ek protokol ve teminat/sigorta listesi (canlı özet & sürüm diff için)
  const [amendments] = useState<ApprovedAmendmentSummary[]>([
    { id: 'am-1', amendment_no: 'EK-01', status: 'onaylandi', amount_diff: 250000, extra_days: 30 },
  ]);
  const [guards, setGuards] = useState<ContractGuardItem[]>([
    {
      id: 'b1',
      kind: 'teminat',
      label: 'Kesin Teminat Mektubu',
      issuer: 'Örnek Banka A.Ş.',
      amount: 150000,
      expiry_date: '2027-01-15',
      remind_before_days: 30,
      status: 'aktif',
    },
  ]);

  useUnsavedChangesGuard(dirty);

  // Taslak yükle
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ContractCore>;
        setForm((prev) => ({ ...prev, ...parsed }));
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
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
        setDraftState('saved');
        setLastSavedAt(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
      } catch {
        setDraftState('dirty');
      }
    }, 350);
    return () => window.clearTimeout(id);
  }, [form, dirty]);

  const updateForm = (patch: Partial<ContractCore>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const errors = useMemo(() => validateContractCore(form), [form]);
  const hasErrors = Object.keys(errors).length > 0;
  const locked = !isContractDirectlyEditable((form.status || 'taslak') as ContractCore['status']);
  const yigsVersion = resolveYigsRuleVersion((form.sector_type || 'ozel') as ContractSector, form.tender_announcement_date);

  const liveState = useMemo(
    () =>
      computeContractCurrentState(
        {
          initial_amount: Number(form.initial_amount || 0),
          contract_date: form.contract_date,
          site_delivery_date: form.site_delivery_date,
          duration_days: Number(form.duration_days || 0),
          planned_end_date: form.planned_end_date,
        },
        amendments
      ),
    [form.initial_amount, form.contract_date, form.site_delivery_date, form.duration_days, form.planned_end_date, amendments]
  );

  const versionDiff = useMemo(
    () =>
      buildContractVersionDiff(
        {
          amount: liveState.initialAmount,
          endDate: liveState.initialEndDate,
          durationDays: Number(form.duration_days || 0),
        },
        {
          amount: liveState.currentAmount,
          endDate: liveState.currentEndDate,
          extraDays: liveState.approvedExtraDays,
        }
      ),
    [liveState, form.duration_days]
  );

  const [whatIfDelta, setWhatIfDelta] = useState<number>(100000);
  const [whatIfFeePct, setWhatIfFeePct] = useState<number>(12);

  const activeProfile = form.sector_type === 'kamu' ? DEFAULT_KAMU_PROFILE_V1_DRAFT : DEFAULT_OZEL_PROFILE_V1;
  const profileLocked = !canChangeContractProfile(form.status || 'taslak');

  const ruleShield = useMemo(
    () =>
      runRuleShield({
        profile: activeProfile,
        contractStatus: form.status || 'taslak',
        contractType: (form.contract_type || 'birim_fiyat') as 'birim_fiyat' | 'goturu_bedel' | 'maliyet_arti_kar' | 'karma',
        currency: (form.currency || 'TRY') as 'TRY' | 'USD' | 'EUR',
        fxExemptionReason: form.fx_exemption_reason,
        initialAmount: liveState.initialAmount,
        proposedCurrentAmount: liveState.currentAmount,
        costPlusFeeRate: form.cost_plus_fee_rate ?? null,
        paymentTermDays: null,
        delayPenaltyDailyRate: form.delay_penalty_daily_rate ?? null,
        workIncreaseLimitPct: form.work_increase_limit ?? null,
      }),
    [activeProfile, form, liveState]
  );

  const whatIfResult = useMemo(
    () =>
      simulateWhatIf({
        baseShieldInput: {
          profile: activeProfile,
          contractStatus: form.status || 'taslak',
          contractType: (form.contract_type || 'birim_fiyat') as 'birim_fiyat' | 'goturu_bedel' | 'maliyet_arti_kar' | 'karma',
          currency: (form.currency || 'TRY') as 'TRY' | 'USD' | 'EUR',
          fxExemptionReason: form.fx_exemption_reason,
          initialAmount: liveState.initialAmount,
          proposedCurrentAmount: liveState.currentAmount,
          costPlusFeeRate: form.cost_plus_fee_rate ?? 0.1,
          delayPenaltyDailyRate: form.delay_penalty_daily_rate ?? null,
          workIncreaseLimitPct: form.work_increase_limit ?? null,
        },
        directCostAmount: liveState.initialAmount || 500000,
        hypotheticalDeltaAmount: whatIfDelta,
        hypotheticalFeeRate: whatIfFeePct / 100,
      }),
    [activeProfile, form, liveState, whatIfDelta, whatIfFeePct]
  );

  const expiryAlerts = useMemo(() => collectContractExpiryAlerts(guards), [guards]);

  return (
    <div className="space-y-4">
      {/* Üst Sekme ve Durum Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setView('ozet')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              view === 'ozet' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            Tek Bakışta Sözleşme Özeti
          </button>
          <button
            type="button"
            onClick={() => setView('sihirbaz')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              view === 'sihirbaz' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            Adımlı Sözleşme Sihirbazı
          </button>
          <button
            type="button"
            onClick={() => setView('kesif')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              view === 'kesif' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            Keşif Cetveli & İlave İşler
          </button>
        </div>
        <div className="flex items-center gap-2">
          <DraftStatusBadge state={draftState} lastSavedAt={lastSavedAt} />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              updateForm({
                contract_no: `${form.contract_no || 'SZL'}-KOPYA`,
                name: `${form.name || 'Sözleşme'} (Kopya)`,
                status: 'taslak',
                row_version: 1,
              });
              setView('sihirbaz');
            }}
            className="gap-1 text-xs"
          >
            <Copy className="h-3.5 w-3.5" /> Benzer Sözleşmeden Kopyala
          </Button>
        </div>
      </div>

      {locked && (
        <ReadOnlyBanner message="Yürürlükteki veya kapalı sözleşme doğrudan düzenlenemez. Bedel ve süre değişiklikleri yalnızca onaylı Ek Protokol ile yapılır." />
      )}

      {/* 1. TEK BAKIŞTA ÖZET SAYFA */}
      {view === 'ozet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Güncel Bedel (İlk + Onaylı Ek)</div>
              <div className="mt-1 text-lg font-bold text-amber-500">
                {fmtCurrencyTR(liveState.currentAmount, form.currency || 'TRY')}
              </div>
              <div className="text-[10px] text-zinc-500">İlk: {fmtCurrencyTR(liveState.initialAmount, form.currency || 'TRY')}</div>
            </Card>
            <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Kalan Gün / Bitiş</div>
              <div className="mt-1 text-lg font-bold">
                {liveState.remainingDays !== null ? `${liveState.remainingDays} gün` : '—'}
              </div>
              <div className="text-[10px] text-zinc-500">Bitiş: {liveState.currentEndDate || 'Tarih girilmedi'}</div>
            </Card>
            <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Teminat & Sigorta Uyarıları</div>
              <div className="mt-1 text-lg font-bold text-rose-500">{expiryAlerts.length} uyarı</div>
              <div className="text-[10px] text-zinc-500">{guards.length} aktif teminat/sigorta</div>
            </Card>
            <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Durum & Sıradaki İşlem</div>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge variant="secondary">{(form.status || 'taslak').toUpperCase()}</Badge>
              </div>
              <div className="mt-1 text-[10px] text-zinc-500">
                {form.status === 'taslak' ? 'Onaya gönder' : 'Ek protokol / hakediş takibi'}
              </div>
            </Card>
          </div>

          {/* Sürüm Karşılaştırma (İlk Hal vs Güncel Hal) */}
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <FileSignature className="h-4 w-4 text-amber-500" />
              Sürüm Karşılaştırma (İlk Sözleşme v1 vs Güncel)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                  <tr>
                    <th className="py-2">Alan</th>
                    <th className="py-2">İlk Hal (v1)</th>
                    <th className="py-2">Güncel (Onaylı Eklerle)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {versionDiff.map((row) => (
                    <tr key={row.field}>
                      <td className="py-2 font-medium">{row.field}</td>
                      <td className="py-2 font-mono text-zinc-500">{row.initialValue}</td>
                      <td className={`py-2 font-mono ${row.changed ? 'font-bold text-amber-500' : ''}`}>
                        {row.currentValue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Çift Profil Kural Kalkanı + "Ne Olur Denemesi" + "Bu Neden?" */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-500" /> Kural Kalkanı ({activeProfile.versionLabel})
                </div>
                <Badge variant={ruleShield.canApprove ? 'secondary' : 'outline'}>
                  {ruleShield.canApprove ? 'Onaya Uygun' : `${ruleShield.blockers.length} Engel`}
                </Badge>
              </div>
              <div className="text-[11px] text-zinc-500">{activeProfile.legalBasisSummary}</div>
              {ruleShield.blockers.map((b) => (
                <div key={b.code} className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-rose-400">
                  <strong>ENGEL:</strong> {b.message}
                </div>
              ))}
              {ruleShield.warnings.map((w) => (
                <div key={w.code} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-amber-300">
                  <strong>UYARI ({w.legalRef || 'Kural'}):</strong> {w.message}
                </div>
              ))}
            </Card>

            <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5 text-xs">
              <div className="font-bold flex items-center justify-between">
                <span>Ne Olur Denemesi & &quot;Bu Neden?&quot; İzi</span>
                <Badge variant="outline">Kayıt Değişmez</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Varsayımsal Fark (TL)</span>
                  <input type="number" value={whatIfDelta} onChange={(e) => setWhatIfDelta(Number(e.target.value))} className="w-full rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-500">Maliyet+Kâr Oranı (%)</span>
                  <input type="number" value={whatIfFeePct} onChange={(e) => setWhatIfFeePct(Number(e.target.value))} className="w-full rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                </label>
              </div>
              <div className="rounded-lg bg-zinc-100 dark:bg-zinc-950 p-2.5 space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Simüle Edilen Bedel:</span>
                  <strong className="font-mono text-emerald-500">{fmtCurrencyTR(whatIfResult.simulatedTotal, form.currency || 'TRY')} ({whatIfResult.deltaPct >= 0 ? '+' : ''}%{whatIfResult.deltaPct})</strong>
                </div>
                {whatIfResult.explanations[0] && (
                  <div className="text-[11px] text-zinc-400 border-t border-zinc-200 dark:border-zinc-800 pt-1.5 mt-1">
                    <strong>Bu neden?</strong> Dayanak: {whatIfResult.explanations[0].basis} • Sürüm: <code>{whatIfResult.explanations[0].ruleProfileVersion}</code> • Matrah: {fmtCurrencyTR(whatIfResult.explanations[0].matrah, form.currency || 'TRY')} • Formül: <code>{whatIfResult.explanations[0].formula}</code>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Bağlantı Noktaları: Adım 7 (Poz Kütüphanesi) & Adım 8 (Sözleşme Pozları) */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="p-4 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/40 flex items-center justify-between">
              <div className="text-xs">
                <div className="font-bold flex items-center gap-1.5"><Link2 className="h-3.5 w-3.5" /> Poz Kütüphanesi Bağlantısı</div>
                <div className="text-[11px] text-zinc-500">Adım 7’de sözleşmeye bağlanacak.</div>
              </div>
              <Link href="/maliyet"><Button size="sm" variant="outline" className="text-[11px]">Pozlara Git</Button></Link>
            </Card>
            <Card className="p-4 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/40 flex items-center justify-between">
              <div className="text-xs">
                <div className="font-bold flex items-center gap-1.5"><Link2 className="h-3.5 w-3.5" /> Sözleşme Pozları & İlave İşler</div>
                <div className="text-[11px] text-zinc-500">Adım 8’de bu sözleşme ID’sine bağlanacak.</div>
              </div>
              <Badge variant="outline">Adım 8 Bağlantı Noktası</Badge>
            </Card>
          </div>
        </div>
      )}

      {/* 2. ADIMLI SÖZLEŞME SİHİRBAZI */}
      {view === 'sihirbaz' && (
        <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
          <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-3">
            {[
              { n: 1 as const, label: '1. Temel & Taraflar' },
              { n: 2 as const, label: '2. Ticari Şartlar & Döviz' },
              { n: 3 as const, label: '3. Teminat & Sigorta' },
              { n: 4 as const, label: '4. Kontrol & Kayıt' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setWizardStep(s.n)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  wizardStep === s.n ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {wizardStep === 1 && (
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Sözleşme No *</label>
                <input disabled={locked} value={form.contract_no || ''} onChange={(e) => updateForm({ contract_no: e.target.value })} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
                <FieldError error={errors.contract_no?.error} hint={errors.contract_no?.hint} />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Sözleşme Adı *</label>
                <input disabled={locked} value={form.name || ''} onChange={(e) => updateForm({ name: e.target.value })} placeholder="Örn: A Blok Kaba Yapı Taşeron Sözleşmesi" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
                <FieldError error={errors.name?.error} />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Sözleşme Yönü</label>
                <select disabled={locked} value={form.contract_direction} onChange={(e) => updateForm({ contract_direction: e.target.value as ContractDirection })} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5">
                  <option value="gelir">İşveren Sözleşmesi (Gelir)</option>
                  <option value="gider">Taşeron Sözleşmesi (Gider)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Kural Profili & Sözleşme Tipi</label>
                <div className="grid grid-cols-2 gap-2">
                  <select disabled={locked || profileLocked} value={form.sector_type} onChange={(e) => updateForm({ sector_type: e.target.value as ContractSector })} className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5">
                    <option value="ozel">ÖZEL (OZEL-v1.0 — Hazır)</option>
                    <option value="kamu">KAMU (DOĞRULANMADI — Taslak)</option>
                  </select>
                  <select disabled={locked} value={form.contract_type} onChange={(e) => updateForm({ contract_type: e.target.value as ContractPriceType })} className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5">
                    <option value="birim_fiyat">Birim Fiyat</option>
                    <option value="goturu_bedel">Götürü Bedel</option>
                    <option value="maliyet_arti_kar">Maliyet + Kâr</option>
                    <option value="karma">Karma</option>
                  </select>
                </div>
              </div>

              {form.contract_type === 'maliyet_arti_kar' && (
                <div className="sm:col-span-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1">
                  <label className="block text-[11px] font-semibold">Maliyet + Kâr Hizmet Oranı (0 – 1 arası, örn. 0.12 = %12) *</label>
                  <input type="number" step="0.01" min={0} max={1} disabled={locked} value={form.cost_plus_fee_rate ?? ''} onChange={(e) => updateForm({ cost_plus_fee_rate: e.target.value === '' ? null : Number(e.target.value) })} className="w-48 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1 font-mono" />
                </div>
              )}

              {/* Koşullu Alan: Kamu seçilince YİGŞ ihale ilan tarihi */}
              {form.sector_type === 'kamu' && (
                <div className="sm:col-span-2 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 space-y-1">
                  <label className="block text-[11px] font-semibold">İhale İlan Tarihi (YİGŞ 30.07.2025 / 01.09.2025 Kural Ayrımı)</label>
                  <input type="date" disabled={locked} value={form.tender_announcement_date || ''} onChange={(e) => updateForm({ tender_announcement_date: e.target.value })} className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1" />
                  <p className="text-[10px] text-zinc-500">Seçili YİGŞ sürümü: <strong>{yigsVersion}</strong></p>
                </div>
              )}

              {/* Koşullu Alan: Taşeron seçilince bağlı işveren sözleşmesi */}
              {form.contract_direction === 'gider' && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-zinc-500 mb-1">Bağlı İşveren Sözleşmesi (Taşeron Bağı)</label>
                  <input disabled={locked} value={form.subcontracted_from_contract_id || ''} onChange={(e) => updateForm({ subcontracted_from_contract_id: e.target.value || null })} placeholder="İşveren sözleşme ID (tevkifat önerisi ve miktar aşımı kontrolü için)" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
                </div>
              )}
            </div>
          )}

          {wizardStep === 2 && (
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Sözleşme Bedeli *</label>
                <input type="number" disabled={locked} value={form.initial_amount || 0} onChange={(e) => updateForm({ initial_amount: Number(e.target.value) })} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
                <FieldError error={errors.initial_amount?.error} />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Para Birimi</label>
                <SearchableSelect
                  disabled={locked}
                  value={form.currency || 'TRY'}
                  onChange={(v) => updateForm({ currency: v as CurrencyCode })}
                  options={[
                    { value: 'TRY', label: 'TRY — Türk Lirası (Varsayılan)' },
                    { value: 'USD', label: 'USD — ABD Doları' },
                    { value: 'EUR', label: 'EUR — Euro' },
                  ]}
                />
              </div>

              {/* Koşullu Alan: Dövizli sözleşmede 32 sayılı Karar zorunlu */}
              {form.currency && form.currency !== 'TRY' && (
                <div className="sm:col-span-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="h-4 w-4" /> 32 Sayılı Karar İstisna ve Kur Kuralları (Zorunlu)
                  </div>
                  <input disabled={locked} value={form.fx_exemption_reason || ''} onChange={(e) => updateForm({ fx_exemption_reason: e.target.value })} placeholder="32 sayılı Karar istisna gerekçesi (en az 5 karakter)" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
                  <FieldError error={errors.fx_exemption_reason?.error} hint={errors.fx_exemption_reason?.hint} />
                  <div className="grid grid-cols-2 gap-2">
                    <select disabled={locked} value={form.fx_rate_type || 'forex_buying'} onChange={(e) => updateForm({ fx_rate_type: e.target.value })} className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5">
                      <option value="forex_buying">TCMB Döviz Alış (Varsayılan)</option>
                      <option value="forex_selling">TCMB Döviz Satış</option>
                      <option value="banknote_buying">TCMB Efektif Alış</option>
                      <option value="banknote_selling">TCMB Efektif Satış</option>
                    </select>
                    <select disabled={locked} value={form.fx_rate_date_rule || 'hakedis_tarihi'} onChange={(e) => updateForm({ fx_rate_date_rule: e.target.value })} className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5">
                      <option value="hakedis_tarihi">Hakediş Tarihi Kuru</option>
                      <option value="fatura_tarihi">Fatura Tarihi Kuru</option>
                      <option value="odeme_tarihi">Ödeme Tarihi Kuru</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Yer Teslimi Tarihi</label>
                <input type="date" disabled={locked} value={form.site_delivery_date || ''} onChange={(e) => updateForm({ site_delivery_date: e.target.value })} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5" />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">İşin Süresi (Gün) — Canlı Bitiş: {liveState.initialEndDate || '—'}</label>
                <input type="number" disabled={locked} value={form.duration_days || 0} onChange={(e) => updateForm({ duration_days: Number(e.target.value) })} className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-1.5 font-mono" />
              </div>
            </div>
          )}

          {wizardStep === 3 && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-semibold flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-amber-500" /> Teminat ve Sigorta Vadeleri (Ayarlanabilir Hatırlatma)
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={locked}
                  onClick={() =>
                    setGuards((g) => [
                      ...g,
                      {
                        id: `g-${Date.now()}`,
                        kind: 'sigorta',
                        label: 'All-Risk İnşaat Sigortası',
                        issuer: '',
                        amount: 0,
                        expiry_date: '',
                        remind_before_days: 30,
                        status: 'aktif',
                      },
                    ])
                  }
                  className="gap-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Teminat / Sigorta Ekle
                </Button>
              </div>
              {guards.map((g, idx) => (
                <div key={g.id} className="grid gap-2 sm:grid-cols-4 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
                  <input value={g.label} onChange={(e) => { const n = [...guards]; n[idx] = { ...g, label: e.target.value }; setGuards(n); }} placeholder="Belge/Teminat adı" className="rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1" />
                  <input type="date" value={g.expiry_date || ''} onChange={(e) => { const n = [...guards]; n[idx] = { ...g, expiry_date: e.target.value }; setGuards(n); }} className="rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1" />
                  <input type="number" value={g.amount} onChange={(e) => { const n = [...guards]; n[idx] = { ...g, amount: Number(e.target.value) }; setGuards(n); }} placeholder="Tutar" className="rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-zinc-500 shrink-0">Kaç gün kala uyar?</span>
                    <input type="number" min={0} value={g.remind_before_days} onChange={(e) => { const n = [...guards]; n[idx] = { ...g, remind_before_days: Number(e.target.value) }; setGuards(n); }} className="w-16 rounded border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 py-1 font-mono" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {wizardStep === 4 && (
            <div className="space-y-3 text-xs">
              {hasErrors ? (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-500 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Kaydetmeden önce eksik/hatalı alanları tamamlayın ({Object.keys(errors).length} uyarı).</span>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Tüm zorunlu sözleşme kuralları doğrulandı. Kaydetmeye hazır.</span>
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" disabled={locked || hasErrors} onClick={() => { setDirty(false); setView('ozet'); }} className="gap-1.5">
                  <Save className="h-3.5 w-3.5" /> Taslak Olarak Kaydet
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
      {/* 3. KEŞİF CETVELİ & İLAVE İŞLER (ADIM 8) */}
      {view === 'kesif' && (
        <ContractPositionsHub
          contractId={form.contract_no || 'SZL-2026-001'}
          contractAmount={Number(form.initial_amount || 660000)}
          contractType={(form.contract_type || 'birim_fiyat') as 'birim_fiyat' | 'goturu_bedel' | 'karma'}
          sector={(form.sector_type || 'ozel') as 'kamu' | 'ozel'}
        />
      )}
    </div>
  );
}
