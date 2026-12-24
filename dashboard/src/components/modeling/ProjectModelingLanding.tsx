'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Widget } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DynamicProjectModelingHub } from './DynamicProjectModelingHub';
import {
  validateProjectWizard,
  type DefaultUnitSystem,
  type ProjectCardHealth,
  type ProjectTypeOption,
  type ProjectWizardBlockSpec,
  type ProjectWizardInput,
} from '@/lib/projectModelingWizard';

interface ProjectCardItem {
  id: string;
  code: string;
  name: string;
  location: string;
  project_type: string;
  default_unit_system: string;
  updated_at: string;
  block_count: number;
  floor_count: number;
  space_count: number;
  contract_count: number;
  locked_hakedis_count: number;
  health: ProjectCardHealth;
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

const INITIAL_WIZARD: ProjectWizardInput = {
  project_code: '',
  project_name: '',
  project_type: 'konut',
  city: 'İstanbul',
  district: '',
  start_date: new Date().toISOString().slice(0, 10),
  end_date: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
  source_project_id: null,
  blocks: [{ name: 'A Blok', basement_floors: 1, normal_floors: 5, has_roof_floor: true, units_per_floor: 4 }],
  default_unit_system: 'm²',
  import_file: null,
  linked_contract_id: null,
  work_days: [1, 2, 3, 4, 5],
  shift_hours: 9,
};

export function ProjectModelingLanding({ initialProjectId = null }: { initialProjectId?: string | null }) {
  const [cards, setCards] = useState<ProjectCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState<'all' | 'missing' | 'locked'>('all');
  const [openProjectId, setOpenProjectId] = useState<string | null>(initialProjectId);

  // 3-Step "+ Yeni Proje Ekle" Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizard, setWizard] = useState<ProjectWizardInput>(INITIAL_WIZARD);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/modeling/projects', { headers });
      const json = await res.json();
      if (json.ok) {
        setCards((json.cards ?? []) as ProjectCardItem[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const existingCodes = useMemo(() => new Set(cards.map((c) => c.code.toUpperCase())), [cards]);
  const validation = useMemo(() => validateProjectWizard(wizard, existingCodes), [wizard, existingCodes]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (healthFilter === 'missing' && c.health.missing_definition_count === 0) return false;
      if (healthFilter === 'locked' && !c.health.is_structure_locked) return false;
      if (q && !c.code.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cards, search, healthFilter]);

  const updateBlock = (idx: number, patch: Partial<ProjectWizardBlockSpec>) => {
    setWizard((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  };

  const handleSubmitWizard = async () => {
    if (!validation.ok) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/modeling/projects', {
        method: 'POST',
        headers,
        body: JSON.stringify(wizard),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setNotice({ type: 'err', text: json.error || 'Proje oluşturulamadı.' });
        return;
      }
      setWizardOpen(false);
      setWizard(INITIAL_WIZARD);
      setWizardStep(1);
      setNotice({
        type: 'ok',
        text: `${json.project.code} oluşturuldu (${json.skeleton.blocks} blok, ${json.skeleton.floors} kat, ${json.skeleton.units} mahal — Rev. 0).`,
      });
      await loadCards();
      setOpenProjectId(String(json.project.id));
    } finally {
      setSubmitting(false);
    }
  };

  if (openProjectId) {
    const activeCard = cards.find((c) => c.id === openProjectId);
    return (
      <div className="space-y-4">
        <Widget className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpenProjectId(null)}>
              ← Proje Kartlarına Dön
            </Button>
            {activeCard && (
              <>
                <span className="font-mono text-xs font-semibold text-amber-400">{activeCard.code}</span>
                <span className="text-sm font-semibold text-zinc-100">{activeCard.name}</span>
                <Badge variant="outline">{activeCard.health.revision_label}</Badge>
                {activeCard.health.is_structure_locked && (
                  <Badge variant="destructive">Kilitli Kırılım (Hakediş Bağlı — Silinemez)</Badge>
                )}
              </>
            )}
          </div>
          <Button size="sm" onClick={() => { setOpenProjectId(null); setWizardOpen(true); }}>
            + Yeni Proje Ekle
          </Button>
        </Widget>
        <DynamicProjectModelingHub projectId={openProjectId} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ÜST BAR */}
      <Widget className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Proje kodu veya adı ara..."
            className="w-60 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          />
          <select
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value as 'all' | 'missing' | 'locked')}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
          >
            <option value="all">Tüm Projeler ({cards.length})</option>
            <option value="missing">Eksik Tanım Olanlar</option>
            <option value="locked">Kilitli Kırılım (Onaylı Hakediş)</option>
          </select>
        </div>
        <Button onClick={() => { setWizardOpen(true); setWizardStep(1); }}>
          + Yeni Proje Ekle
        </Button>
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
          <button onClick={() => setNotice(null)} className="text-xs opacity-75">Kapat</button>
        </div>
      )}

      {/* KART IZGARASI + KESİKLİ ÇERÇEVELİ "+ YENİ PROJE EKLE" KARTI */}
      {loading ? (
        <Widget className="p-8 text-center text-sm text-zinc-400">Proje modelleri yükleniyor...</Widget>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCards.map((c, idx) => (
            <Widget key={c.id} className="flex flex-col justify-between space-y-4 p-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-400">{c.code}</span>
                      <Badge variant="outline">{c.health.revision_label}</Badge>
                      {c.health.is_structure_locked && (
                        <Badge variant="destructive">🔒 Kilitli</Badge>
                      )}
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-zinc-100">
                      {idx + 1}. {c.name}
                    </h3>
                    <p className="text-xs text-zinc-400">{c.location || 'Lokasyon tanımlanmadı'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-center text-xs">
                  <div>
                    <div className="text-zinc-500">Blok</div>
                    <div className="font-mono font-bold text-zinc-100">{c.block_count}</div>
                  </div>
                  <div>
                    <div className="text-zinc-500">Kat</div>
                    <div className="font-mono font-bold text-zinc-100">{c.floor_count}</div>
                  </div>
                  <div>
                    <div className="text-zinc-500">Mahal</div>
                    <div className="font-mono font-bold text-zinc-100">{c.space_count}</div>
                  </div>
                </div>

                {/* KART SAĞLIĞI: EKSİK TANIM SAYISI */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {c.health.missing_definition_count > 0 ? (
                    <Badge variant="secondary">
                      ⚠ {c.health.missing_definition_count} Eksik Tanım ({c.health.missing_reasons[0]})
                    </Badge>
                  ) : (
                    <Badge variant="outline">✓ Tanımlar Tam</Badge>
                  )}
                  <span className="text-[11px] text-zinc-500">
                    {c.updated_at ? new Date(c.updated_at).toLocaleDateString('tr-TR') : '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-zinc-800 pt-3">
                <Button size="sm" className="flex-1" onClick={() => setOpenProjectId(c.id)}>
                  Modellemeyi Aç
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!c.health.can_delete_or_split}
                  title={
                    c.health.can_delete_or_split
                      ? 'Yapı kırılımını düzenle'
                      : 'Onaylı/kilitli hakediş bağlı olduğu için silme/bölme kısıtlıdır'
                  }
                  onClick={() => setOpenProjectId(c.id)}
                >
                  {c.health.can_delete_or_split ? 'Düzenle' : 'Kısıtlı 🔒'}
                </Button>
              </div>
            </Widget>
          ))}

          {/* KESİKLİ ÇERÇEVELİ + YENİ PROJE EKLE KARTI */}
          <button
            type="button"
            onClick={() => { setWizardOpen(true); setWizardStep(1); }}
            className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-700 bg-zinc-900/40 p-6 text-center transition hover:border-amber-500 hover:bg-amber-500/5 cursor-pointer"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-2xl text-amber-400">
              +
            </span>
            <span className="mt-3 text-sm font-semibold text-zinc-100">+ Yeni Proje Ekle</span>
            <span className="mt-1 text-xs text-zinc-400">
              3 adımlı sihirbaz: Sabit kimlikler, blok/kat iskeleti ve Rev. 0 kaydı
            </span>
          </button>
        </div>
      )}

      {/* 3 ADIMLI "+ YENİ PROJE EKLE" SİHİRBAZI */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-zinc-100">Yeni Proje Modelleme Sihirbazı (Adım {wizardStep}/3)</h2>
                <p className="text-xs text-zinc-400">Sabit varlık kimlikleri ve Rev. 0 sürümü ile oluşturulur</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setWizardOpen(false)}>✕</Button>
            </div>

            <div className="mt-3 flex gap-2 text-xs">
              {[
                { s: 1 as const, label: '1. Temel Bilgiler' },
                { s: 2 as const, label: '2. Blok, Kat & Mahal İskeleti' },
                { s: 3 as const, label: '3. Sözleşme, Takvim & Özet' },
              ].map((st) => (
                <button
                  key={st.s}
                  type="button"
                  onClick={() => setWizardStep(st.s)}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 font-medium ${
                    wizardStep === st.s ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* ADIM 1 */}
            {wizardStep === 1 && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div>
                  <label className="mb-1 block text-zinc-400">Proje Kodu * (^[A-Z0-9-]&#123;3,15&#125;$)</label>
                  <input
                    value={wizard.project_code}
                    onChange={(e) => setWizard((w) => ({ ...w, project_code: e.target.value.toUpperCase() }))}
                    placeholder="PRJ-01"
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  />
                  {validation.stepErrors.step1.project_code && (
                    <p className="mt-1 text-[11px] text-red-400">{validation.stepErrors.step1.project_code}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Proje Adı * (3–100 karakter)</label>
                  <input
                    value={wizard.project_name}
                    onChange={(e) => setWizard((w) => ({ ...w, project_name: e.target.value }))}
                    placeholder="Örn: Vadi Konutları 2. Etap"
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  />
                  {validation.stepErrors.step1.project_name && (
                    <p className="mt-1 text-[11px] text-red-400">{validation.stepErrors.step1.project_name}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Proje Türü *</label>
                  <select
                    value={wizard.project_type}
                    onChange={(e) => setWizard((w) => ({ ...w, project_type: e.target.value as ProjectTypeOption }))}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  >
                    <option value="konut">Konut</option>
                    <option value="ticari">Ticari / Ofis</option>
                    <option value="karma">Karma Proje</option>
                    <option value="endustriyel">Fabrika / Endüstriyel</option>
                    <option value="otel">Otel / Turizm</option>
                    <option value="hastane">Hastane</option>
                    <option value="villa">Villa</option>
                    <option value="altyapi">Altyapı</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">İskelet Kopyala (Opsiyonel — Yalnızca Yapı)</label>
                  <select
                    value={wizard.source_project_id || ''}
                    onChange={(e) => setWizard((w) => ({ ...w, source_project_id: e.target.value || null }))}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  >
                    <option value="">Sıfırdan oluştur</option>
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">İl *</label>
                  <input
                    value={wizard.city}
                    onChange={(e) => setWizard((w) => ({ ...w, city: e.target.value }))}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">İlçe *</label>
                  <input
                    value={wizard.district}
                    onChange={(e) => setWizard((w) => ({ ...w, district: e.target.value }))}
                    placeholder="Örn: Beşiktaş"
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  />
                  {validation.stepErrors.step1.location && (
                    <p className="mt-1 text-[11px] text-red-400">{validation.stepErrors.step1.location}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Başlangıç Tarihi *</label>
                  <input
                    type="date"
                    value={wizard.start_date}
                    onChange={(e) => setWizard((w) => ({ ...w, start_date: e.target.value }))}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Bitiş Tarihi *</label>
                  <input
                    type="date"
                    value={wizard.end_date}
                    onChange={(e) => setWizard((w) => ({ ...w, end_date: e.target.value }))}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  />
                  {validation.stepErrors.step1.dates && (
                    <p className="mt-1 text-[11px] text-red-400">{validation.stepErrors.step1.dates}</p>
                  )}
                </div>
              </div>
            )}

            {/* ADIM 2 */}
            {wizardStep === 2 && (
              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-300">Bloklar (Bağımsız Kat &amp; Bölüm Kurulumu)</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setWizard((w) => ({
                        ...w,
                        blocks: [
                          ...w.blocks,
                          {
                            name: `${String.fromCharCode(65 + w.blocks.length)} Blok`,
                            basement_floors: 1,
                            normal_floors: 5,
                            has_roof_floor: false,
                            units_per_floor: 4,
                          },
                        ],
                      }))
                    }
                  >
                    + Blok Ekle
                  </Button>
                </div>

                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {wizard.blocks.map((b, i) => (
                    <div key={i} className="grid grid-cols-5 items-end gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5">
                      <div>
                        <label className="block text-[10px] text-zinc-400">Blok Adı</label>
                        <input
                          value={b.name}
                          onChange={(e) => updateBlock(i, { name: e.target.value })}
                          className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-400">Bodrum (0-10)</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={b.basement_floors}
                          onChange={(e) => updateBlock(i, { basement_floors: Number(e.target.value) })}
                          className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-400">Normal (1-100)</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={b.normal_floors}
                          onChange={(e) => updateBlock(i, { normal_floors: Number(e.target.value) })}
                          className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-400">Bölüm/Kat (1-50)</label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={b.units_per_floor}
                          onChange={(e) => updateBlock(i, { units_per_floor: Number(e.target.value) })}
                          className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                        />
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                        <input
                          type="checkbox"
                          checked={b.has_roof_floor}
                          onChange={(e) => updateBlock(i, { has_roof_floor: e.target.checked })}
                        />
                        Çatı
                      </label>
                    </div>
                  ))}
                </div>
                {validation.stepErrors.step2.blocks && (
                  <p className="text-[11px] text-red-400">{validation.stepErrors.step2.blocks}</p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-zinc-400">Varsayılan Birim Sistemi *</label>
                    <select
                      value={wizard.default_unit_system}
                      onChange={(e) => setWizard((w) => ({ ...w, default_unit_system: e.target.value as DefaultUnitSystem }))}
                      className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                    >
                      <option value="m²">m²</option>
                      <option value="m³">m³</option>
                      <option value="mtül">mtül</option>
                      <option value="adet">adet</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-zinc-400">İskelet Dosyası (Opsiyonel .csv/.xlsx, max 5 MB)</label>
                    <input
                      type="file"
                      accept=".csv,.xlsx"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        setWizard((w) => ({
                          ...w,
                          import_file: f ? { name: f.name, size_bytes: f.size } : null,
                        }));
                      }}
                      className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-300"
                    />
                    {validation.stepErrors.step2.import_file && (
                      <p className="mt-1 text-[11px] text-red-400">{validation.stepErrors.step2.import_file}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ADIM 3 */}
            {wizardStep === 3 && (
              <div className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-center">
                  <div>
                    <div className="text-zinc-400">Üretilecek Blok</div>
                    <div className="font-mono text-lg font-bold text-amber-400">{validation.summary.total_blocks}</div>
                  </div>
                  <div>
                    <div className="text-zinc-400">Üretilecek Kat</div>
                    <div className="font-mono text-lg font-bold text-zinc-100">{validation.summary.total_floors}</div>
                  </div>
                  <div>
                    <div className="text-zinc-400">Üretilecek Mahal</div>
                    <div className="font-mono text-lg font-bold text-emerald-300">{validation.summary.total_units}</div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-zinc-400">SLA Günlük Vardiya Süresi (Saat)</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={wizard.shift_hours}
                    onChange={(e) => setWizard((w) => ({ ...w, shift_hours: Number(e.target.value) }))}
                    className="w-32 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-100"
                  />
                </div>

                {validation.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-700/60 bg-amber-950/25 p-3 text-amber-200">
                    {validation.warnings.map((w, i) => (
                      <div key={i}>⚠ {w}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-zinc-800 pt-3">
              <Button
                size="sm"
                variant="outline"
                disabled={wizardStep === 1}
                onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
              >
                ← Geri
              </Button>
              <div className="flex gap-2">
                {wizardStep < 3 ? (
                  <Button
                    size="sm"
                    onClick={() => setWizardStep((s) => ((s + 1) as 1 | 2 | 3))}
                  >
                    İleri →
                  </Button>
                ) : (
                  <Button size="sm" disabled={!validation.ok || submitting} onClick={handleSubmitWizard}>
                    {submitting ? 'Kaydediliyor...' : 'Kaydet ve Modeli Aç'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
