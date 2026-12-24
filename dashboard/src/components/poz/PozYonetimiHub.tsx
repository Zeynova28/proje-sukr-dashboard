'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpDown,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { supabase, type Profile } from '@/lib/supabase';
import {
  POZ_SUBMENUS,
  SOURCE_STATUS_LABELS,
  type PositionChangeLogRecord,
  type PositionSource,
  type PozSubMenu,
  type SmartPosition,
} from '@/lib/smartPozTypes';
import {
  canPerformPozAction,
  hasPozSubscriptionAccess,
  type PozPermissionKey,
} from '@/lib/pozPermissions';
import { fmtCurrencyTR, fmtDateTR } from '@/lib/sozlesmePozCalc';
import { POSITION_GROUPS, POSITION_UNITS } from '@/lib/sozlesmePozTypes';
import { PozExcelImportView } from './PozExcelImportView';
import { CustomPozWizardPanel, PozDetectiveSearchPanel } from './PozCustomAndDetectivePanels';

interface PozYonetimiHubProps {
  projectId?: string;
  projectName?: string;
}

const ACTIVE_SUBMENUS = new Set<PozSubMenu>([
  'ana-kutuphane',
  'yeni-poz',
  'ozel-pozlarim',
  'excel-pdf-aktarma',
  'kaynak-kurumlar',
  'degisiklik-gecmisi',
]);

const SUBMENU_PERMISSIONS: Partial<Record<PozSubMenu, PozPermissionKey>> = {
  'ana-kutuphane': 'poz:view',
  'yeni-poz': 'poz:create_custom',
  'ozel-pozlarim': 'poz:view',
  'excel-pdf-aktarma': 'poz:import_staging',
  'kaynak-kurumlar': 'poz:view',
  'degisiklik-gecmisi': 'poz:view',
};

type SortColumn = 'poz_no' | 'name' | 'unit_price' | 'source_year';

export function PozYonetimiHub({ projectId, projectName }: PozYonetimiHubProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [subMenu, setSubMenu] = useState<PozSubMenu>('ana-kutuphane');

  // KPI & kaynaklar
  const [totalPozCount, setTotalPozCount] = useState(0);
  const [officialPozCount, setOfficialPozCount] = useState(0);
  const [newPublishedCount, setNewPublishedCount] = useState(0);
  const [sources, setSources] = useState<PositionSource[]>([]);
  const [logs, setLogs] = useState<PositionChangeLogRecord[]>([]);

  // Sunucu taraflı liste + filtre + sıralama + sayfalama
  const [rows, setRows] = useState<SmartPosition[]>([]);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [queryMs, setQueryMs] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('aktif');
  const [sortCol, setSortCol] = useState<SortColumn>('poz_no');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Detay modalı
  const [detailPos, setDetailPos] = useState<SmartPosition | null>(null);
  const [detailTab, setDetailTab] = useState<'genel' | 'fiyat' | 'analiz' | 'belge'>('genel');
  const [detailPrices, setDetailPrices] = useState<Array<{ id: string; price_year: number; publication_period?: string; effective_date: string; unit_price: number; source_note: string }>>([]);
  const [detailAnalysis, setDetailAnalysis] = useState<Array<{ id: string; resource_type: string; resource_code: string; resource_name: string; unit: string; quantity: number; unit_price: number; total_amount: number }>>([]);
  const [detailDocs, setDetailDocs] = useState<Array<{ id: string; title: string; file_name: string; file_url: string; created_at: string }>>([]);

  useEffect(() => {
    (async () => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) {
          setAuthLoading(false);
          return;
        }
        const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userData.user.id)
          .single();
        setProfile((prof as Profile) ?? null);
      } finally {
        setAuthLoading(false);
      }
    })();
  }, []);

  const loadSummary = useCallback(async () => {
    const [totRes, offRes, pubRes, srcRes, logRes] = await Promise.all([
      supabase.from('position_library').select('id', { count: 'exact', head: true }).eq('is_archived', false),
      supabase.from('position_library').select('id', { count: 'exact', head: true }).eq('is_archived', false).eq('classification', 'resmi'),
      supabase.from('position_import_staging').select('id', { count: 'exact', head: true }).eq('change_type', 'yeni').eq('review_status', 'uygulandi'),
      supabase.from('position_sources').select('*').order('source_type').order('name'),
      supabase.from('position_change_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    setTotalPozCount(totRes.count ?? 0);
    setOfficialPozCount(offRes.count ?? 0);
    setNewPublishedCount(pubRes.count ?? 0);
    setSources((srcRes.data ?? []) as PositionSource[]);
    setLogs((logRes.data ?? []) as PositionChangeLogRecord[]);
  }, []);

  const loadPositions = useCallback(async () => {
    setListLoading(true);
    setErrorMsg(null);
    const t0 = performance.now();
    try {
      let query = supabase
        .from('position_library')
        .select('*', { count: 'exact' });

      if (statusFilter === 'arsiv') {
        query = query.eq('is_archived', true);
      } else {
        query = query.eq('is_archived', false);
        if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      }
      if (sourceFilter !== 'all') query = query.eq('source_id', sourceFilter);
      if (yearFilter !== 'all') query = query.eq('source_year', Number(yearFilter));
      if (periodFilter !== 'all') query = query.eq('publication_period', periodFilter);
      if (unitFilter !== 'all') query = query.eq('unit', unitFilter);
      if (groupFilter !== 'all') query = query.eq('main_group', groupFilter);

      const q = search.trim();
      if (q) {
        query = query.or(`poz_no.ilike.%${q}%,name.ilike.%${q}%,normalize_kod.ilike.%${q}%`);
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const { data, count, error } = await query
        .order(sortCol, { ascending: sortAsc })
        .range(from, to);

      if (error) throw error;
      setRows((data ?? []) as SmartPosition[]);
      setFilteredTotal(count ?? 0);
      setQueryMs(Math.round(performance.now() - t0));
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      setListLoading(false);
    }
  }, [search, sourceFilter, yearFilter, periodFilter, unitFilter, groupFilter, statusFilter, sortCol, sortAsc, page]);

  useEffect(() => {
    if (!authLoading && hasPozSubscriptionAccess(profile)) {
      void loadSummary();
    }
  }, [authLoading, profile, loadSummary]);

  useEffect(() => {
    if (!authLoading && hasPozSubscriptionAccess(profile) && subMenu === 'ana-kutuphane') {
      void loadPositions();
    }
  }, [authLoading, profile, subMenu, loadPositions]);

  const openDetail = async (pos: SmartPosition) => {
    setDetailPos(pos);
    setDetailTab('genel');
    const [{ data: pv }, { data: an }, { data: docs }] = await Promise.all([
      supabase.from('position_price_versions').select('id,price_year,publication_period,effective_date,unit_price,source_note').eq('position_id', pos.id).order('price_year', { ascending: false }),
      supabase.from('position_analyses').select('id').eq('position_id', pos.id).eq('is_current', true).limit(1).maybeSingle().then(async ({ data: a }) => {
        if (!a) return { data: [] };
        return supabase.from('position_analysis_resources').select('id,resource_type,resource_code,resource_name,unit,quantity,unit_price,total_amount').eq('analysis_id', a.id).order('sort_order');
      }),
      supabase.from('position_documents').select('id,title,file_name,file_url,created_at').eq('position_id', pos.id).order('created_at', { ascending: false }),
    ]);
    setDetailPrices((pv ?? []) as typeof detailPrices);
    setDetailAnalysis((an ?? []) as typeof detailAnalysis);
    setDetailDocs((docs ?? []) as typeof detailDocs);
  };

  const toggleSort = (col: SortColumn) => {
    if (sortCol === col) setSortAsc((v) => !v);
    else {
      setSortCol(col);
      setSortAsc(true);
    }
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const lastCheckAt = useMemo(() => {
    const ts = sources.map((s) => s.last_checked_at).filter(Boolean) as string[];
    return ts.length > 0 ? new Date(ts.sort().reverse()[0]).toLocaleString('tr-TR') : 'Henüz yapılmadı';
  }, [sources]);

  // 1) Yükleniyor
  if (authLoading) {
    return (
      <Card className="p-8 text-center text-xs text-zinc-500 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        Yetki ve abonelik planı doğrulanıyor...
      </Card>
    );
  }

  // 2) Abonelik planı kapısı (plan dışı kullanıcıya yükseltme mesajı)
  if (!hasPozSubscriptionAccess(profile)) {
    return (
      <Card className="p-8 text-center space-y-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
          <Sparkles className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold">Ücretli Plan Gerekli</h3>
        <p className="text-xs text-zinc-500 max-w-md mx-auto">
          Poz Yönetimi modülü aktif <strong>Pro</strong> veya <strong>Kurumsal</strong> abonelik planına sahip kullanıcılar için açıktır.
        </p>
        <Link href="/planlar">
          <Button size="sm" className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs">
            Planları İncele / Yükselt
          </Button>
        </Link>
      </Card>
    );
  }

  const canApproveImport = canPerformPozAction(profile, 'poz:approve_import');

  return (
    <div className="space-y-4">
      {/* KPI Özet Şeridi */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Toplam Poz</div>
          <div className="mt-1 text-2xl font-bold">{totalPozCount.toLocaleString('tr-TR')}</div>
        </Card>
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Resmî Poz</div>
          <div className="mt-1 text-2xl font-bold text-sky-500">{officialPozCount.toLocaleString('tr-TR')}</div>
        </Card>
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Yeni Yayımlanan</div>
          <div className="mt-1 text-2xl font-bold text-emerald-500">{newPublishedCount.toLocaleString('tr-TR')}</div>
        </Card>
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="text-[11px] text-zinc-500">Son Kaynak Kontrolü</div>
          <div className="mt-1 text-xs font-semibold truncate">{lastCheckAt}</div>
          <div className="text-[10px] text-zinc-500">{sources.length} kayıtlı kaynak</div>
        </Card>
      </div>

      {/* Alt Menü: 4 Aktif | 7 Yakında (Pasif) | Yetkisiz Gizli */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
        {POZ_SUBMENUS.map((m) => {
          const isBuilt = ACTIVE_SUBMENUS.has(m.id);
          const reqPerm = SUBMENU_PERMISSIONS[m.id];
          if (isBuilt && reqPerm && !canPerformPozAction(profile, reqPerm)) {
            return null; // Yetkisiz öğe görünmez
          }
          const active = subMenu === m.id && isBuilt;
          return (
            <button
              key={m.id}
              type="button"
              disabled={!isBuilt}
              title={!isBuilt ? 'Bu alt modül sonraki fazda eklenecektir' : m.description}
              onClick={() => isBuilt && setSubMenu(m.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                !isBuilt
                  ? 'text-zinc-400 opacity-55 cursor-not-allowed'
                  : active
                    ? 'bg-amber-400 text-zinc-950 shadow-xs cursor-pointer'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer'
              }`}
            >
              <span>{m.shortLabel}</span>
              {!isBuilt && <span className="rounded bg-zinc-200 dark:bg-zinc-800 px-1 py-0.5 text-[9px] font-medium">Yakında</span>}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
          {errorMsg}
        </div>
      )}

      {/* 1. ANA POZ KÜTÜPHANESİ (Sunucu taraflı sayfalama + filtre + çok sütunlu sıralama) */}
      {subMenu === 'ana-kutuphane' && (
        <div className="space-y-3">
          <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Poz kodu veya açıklama ara..."
                  className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent pl-8 pr-3 text-xs"
                />
              </div>
              <select value={sourceFilter} onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2">
                <option value="all">Tüm Kurumlar</option>
                {sources.map((s) => <option key={s.id} value={s.id}>{s.short_name || s.name}</option>)}
              </select>
              <select value={yearFilter} onChange={(e) => { setYearFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2">
                <option value="all">Tüm Yıllar</option>
                {[2026, 2025, 2024, 2023].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select value={periodFilter} onChange={(e) => { setPeriodFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2">
                <option value="all">Tüm Dönemler</option>
                <option value="yillik">Yıllık</option>
                <option value="aylik">Aylık</option>
                <option value="revizyon">Revizyon</option>
              </select>
              <select value={unitFilter} onChange={(e) => { setUnitFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2">
                <option value="all">Tüm Birimler</option>
                {POSITION_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
              <select value={groupFilter} onChange={(e) => { setGroupFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2">
                <option value="all">Tüm İş Grupları</option>
                {POSITION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2">
                <option value="aktif">Aktif</option>
                <option value="arsiv">Arşiv</option>
                <option value="all">Tümü</option>
              </select>
            </div>
          </Card>

          <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
                  <tr>
                    <th className="px-3 py-2.5 w-8">
                      <input
                        type="checkbox"
                        checked={rows.length > 0 && selectedIds.length === rows.length}
                        onChange={(e) => setSelectedIds(e.target.checked ? rows.map((r) => r.id) : [])}
                      />
                    </th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('poz_no')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer">
                        Poz Kodu <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer">
                        Açıklama / Grup <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">Birim</th>
                    <th className="px-3 py-2.5">
                      <button type="button" onClick={() => toggleSort('source_year')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer">
                        Yıl / Kaynak <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => toggleSort('unit_price')} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer">
                        Birim Fiyat <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {listLoading ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">Yükleniyor...</td></tr>
                  ) : rows.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">Kriterlere uyan poz kaydı bulunamadı.</td></tr>
                  ) : (
                    rows.map((p) => (
                      <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={() => setSelectedIds((prev) => prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id])}
                          />
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-amber-500">
                          <button type="button" onClick={() => void openDetail(p)} className="hover:underline cursor-pointer">
                            {p.poz_no}
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium">{p.name}</div>
                          <div className="text-[10px] text-zinc-500">{p.main_group}</div>
                        </td>
                        <td className="px-3 py-2.5">{p.unit}</td>
                        <td className="px-3 py-2.5 text-[11px]">{p.source_year} • {p.source_institution || '-'}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold">{fmtCurrencyTR(p.unit_price, p.currency)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs">
              <span className="text-zinc-500">
                Toplam {filteredTotal.toLocaleString('tr-TR')} poz • Sayfa {page} / {totalPages}
                {selectedIds.length > 0 ? ` • ${selectedIds.length} seçili` : ''}
                {queryMs !== null ? ` • Sorgu: ${queryMs} ms` : ''}
              </span>
              <div className="flex gap-1.5">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 text-xs">Önceki</Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 text-xs">Sonraki</Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 2. EXCEL / PDF İÇE AKTARMA */}
      {subMenu === 'excel-pdf-aktarma' && (
        <PozExcelImportView
          sources={sources}
          canApproveImport={canApproveImport}
          onPublished={() => {
            void loadSummary();
            setSubMenu('ana-kutuphane');
          }}
        />
      )}

      {/* 3. KAYNAK KURUM YÖNETİMİ (Salt Okunur + Dış Bağlantı Pasif) */}
      {subMenu === 'kaynak-kurumlar' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {sources.map((s) => (
            <Card key={s.id} className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">{s.name}</div>
                  <div className="font-mono text-[10px] text-zinc-500">{s.code} • Adaptör: {s.adapter_type}</div>
                </div>
                <Badge variant={s.connection_status === 'lisans_gerekiyor' ? 'destructive' : s.connection_status === 'son_kontrol_basarili' ? 'success' : 'outline'}>
                  {SOURCE_STATUS_LABELS[s.connection_status]}
                </Badge>
              </div>
              {s.license_note && <div className="text-[11px] text-zinc-500">{s.license_note}</div>}
              <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 pt-2">
                <span className="text-[10px] text-zinc-500">
                  Son kontrol: {s.last_checked_at ? new Date(s.last_checked_at).toLocaleString('tr-TR') : 'Henüz yapılmadı'}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled
                  title="Dış kaynak adaptörü henüz etkin değil (yalnızca Excel/CSV dosya aktarımı aktif)"
                  className="h-7 text-[11px] gap-1 opacity-60 cursor-not-allowed"
                >
                  <Lock className="h-3 w-3" /> <RefreshCw className="h-3 w-3" /> Şimdi kontrol et
                </Button>
              </div>
              <div className="text-[10px] text-zinc-400">
                Dış kaynak bağlantısı henüz aktif değil; güncel listeler &quot;Excel / PDF İçe Aktarma&quot; sekmesinden yüklenebilir.
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* 4. POZ DEĞİŞİKLİK GEÇMİŞİ */}
      {subMenu === 'degisiklik-gecmisi' && (
        <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
                <tr>
                  <th className="px-3 py-2.5">Tarih</th>
                  <th className="px-3 py-2.5">Poz No</th>
                  <th className="px-3 py-2.5">İşlem</th>
                  <th className="px-3 py-2.5">Özet</th>
                  <th className="px-3 py-2.5">Kullanıcı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {logs.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">Henüz denetim kaydı bulunmuyor.</td></tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 text-[11px]">{new Date(l.created_at).toLocaleString('tr-TR')}</td>
                      <td className="px-3 py-2 font-mono text-amber-500">{l.poz_no || '-'}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{l.action}</td>
                      <td className="px-3 py-2">{l.change_summary}</td>
                      <td className="px-3 py-2 text-[11px] text-zinc-500">{l.changed_by}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 5. YENİ ÖZEL POZ (5 ADIMLI SİHİRBAZ) */}
      {subMenu === 'yeni-poz' && (
        <CustomPozWizardPanel
          onCreated={() => {
            void loadSummary();
            void loadPositions();
          }}
        />
      )}

      {/* 6. ÖZEL POZLAR & POZ DEDEKTİFİ */}
      {subMenu === 'ozel-pozlarim' && <PozDetectiveSearchPanel />}

      {/* POZ DETAY MODALI: Genel | Fiyat Geçmişi | Analiz | Belgeler | Kullanım (Yakında) */}
      {detailPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-sm font-bold text-amber-500">{detailPos.poz_no} — {detailPos.name}</h3>
              <button type="button" onClick={() => setDetailPos(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['genel', 'Genel Bilgiler'],
                ['fiyat', `Fiyat Geçmişi (${detailPrices.length})`],
                ['analiz', `Analiz (${detailAnalysis.length})`],
                ['belge', `Belgeler (${detailDocs.length})`],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDetailTab(k)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    detailTab === k ? 'bg-amber-400 text-zinc-950 font-semibold' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                disabled
                className="rounded-lg px-2.5 py-1 text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-400 opacity-60 cursor-not-allowed"
              >
                Kullanım <span className="ml-1 text-[9px]">(Yakında)</span>
              </button>
            </div>

            {detailTab === 'genel' && (
              <div className="grid grid-cols-2 gap-2.5 py-1">
                <div>Kaynak: <strong>{detailPos.source_institution || '-'}</strong></div>
                <div>Yıl / Dönem: <strong>{detailPos.source_year} / {detailPos.publication_period || 'yillik'}</strong></div>
                <div>İş Grubu: <strong>{detailPos.main_group}</strong></div>
                <div>Birim: <strong>{detailPos.unit}</strong></div>
                <div>Birim Fiyat: <strong className="font-mono text-emerald-500">{fmtCurrencyTR(detailPos.unit_price, detailPos.currency)}</strong></div>
                <div>Proje Bağlamı: <strong>{projectName || projectId || '-'}</strong></div>
                <div className="col-span-2 rounded bg-zinc-50 dark:bg-zinc-950 p-2.5 text-zinc-500">
                  {detailPos.technical_spec || 'Teknik tarif girilmemiş.'}
                </div>
              </div>
            )}

            {detailTab === 'fiyat' && (
              <div className="max-h-56 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
                {detailPrices.length === 0 ? (
                  <div className="py-6 text-center text-zinc-500">Fiyat versiyonu kaydı yok.</div>
                ) : (
                  detailPrices.map((v) => (
                    <div key={v.id} className="flex justify-between py-2">
                      <span>{v.price_year} ({v.publication_period || 'yillik'}) · {fmtDateTR(v.effective_date)} — {v.source_note || '-'}</span>
                      <span className="font-mono font-semibold">{fmtCurrencyTR(v.unit_price)}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'analiz' && (
              <div className="max-h-56 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
                {detailAnalysis.length === 0 ? (
                  <div className="py-6 text-center text-zinc-500">Bu poz için kayıtlı analiz satırı bulunmuyor.</div>
                ) : (
                  detailAnalysis.map((a) => (
                    <div key={a.id} className="flex justify-between py-2">
                      <span>{a.resource_code} {a.resource_name} ({a.quantity} {a.unit})</span>
                      <span className="font-mono font-semibold">{fmtCurrencyTR(a.total_amount)}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'belge' && (
              <div className="max-h-56 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
                {detailDocs.length === 0 ? (
                  <div className="py-6 text-center text-zinc-500">Ekli belge bulunmuyor.</div>
                ) : (
                  detailDocs.map((d) => (
                    <div key={d.id} className="flex justify-between py-2">
                      <span>{d.title} ({d.file_name})</span>
                      {d.file_url ? (
                        <a href={d.file_url} target="_blank" rel="noreferrer" className="text-amber-500 hover:underline">Aç</a>
                      ) : (
                        <span className="text-zinc-400">Bağlantı yok</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <Button variant="outline" size="sm" onClick={() => setDetailPos(null)}>Kapat</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
