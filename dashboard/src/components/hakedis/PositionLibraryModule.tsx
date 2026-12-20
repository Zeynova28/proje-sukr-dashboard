'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  Calculator,
  Columns3,
  Copy,
  Download,
  Edit3,
  FileDown,
  History,
  Plus,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import { downloadPdfReport } from '@/lib/pdfExport';
import {
  POSITION_GROUPS,
  POSITION_SOURCES,
  POSITION_UNITS,
  type ErpContract,
  type HakedisSubModule,
  type PositionLibraryItem,
  type PositionPriceVersion,
  type RolePermissions,
} from '@/lib/sozlesmePozTypes';
import {
  fmtCurrencyTR,
  fmtDateTR,
  generateCustomPozNo,
  roundMoney,
} from '@/lib/sozlesmePozCalc';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface PositionLibraryModuleProps {
  projectId: string;
  profile: Profile;
  permissions: RolePermissions;
  contracts: ErpContract[];
  onNavigate: (sub: HakedisSubModule, contractId?: string, positionId?: string) => void;
}

const emptyPoz = (pozType: 'standart' | 'ozel' = 'standart', mainGroup = 'İnşaat', count = 0): Partial<PositionLibraryItem> => ({
  poz_no: pozType === 'ozel' ? generateCustomPozNo(mainGroup, count) : '',
  name: '',
  short_name: '',
  main_group: mainGroup,
  sub_group: '',
  unit: 'm²',
  poz_type: pozType,
  source_institution: pozType === 'ozel' ? 'Firma Özel' : 'Çevre, Şehircilik ve İklim Değişikliği Bakanlığı',
  source_year: new Date().getFullYear(),
  source_document: '',
  unit_price: 0,
  unit_cost: 0,
  overhead_rate: 10,
  profit_rate: 15,
  waste_rate: 0,
  currency: 'TRY',
  kdv_rate: 20,
  technical_spec: '',
  execution_terms: '',
  included_works: '',
  excluded_works: '',
  materials_info: '',
  labor_info: '',
  machinery_info: '',
  transport_info: '',
  valid_from: new Date().toISOString().slice(0, 10),
  is_active: true,
  is_archived: false,
});

export function PositionLibraryModule({
  projectId,
  profile,
  permissions,
  contracts,
  onNavigate,
}: PositionLibraryModuleProps) {
  const [items, setItems] = useState<PositionLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'standart' | 'ozel'>('all');
  const [msg, setMsg] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Partial<PositionLibraryItem>>({});
  const [saving, setSaving] = useState(false);

  // Price history modal
  const [historyPoz, setHistoryPoz] = useState<PositionLibraryItem | null>(null);
  const [priceVersions, setPriceVersions] = useState<PositionPriceVersion[]>([]);
  const [newVerYear, setNewVerYear] = useState(new Date().getFullYear());
  const [newVerPrice, setNewVerPrice] = useState(0);
  const [newVerNote, setNewVerNote] = useState('');

  // Add to contract modal
  const [assignPoz, setAssignPoz] = useState<PositionLibraryItem | null>(null);
  const [targetContractId, setTargetContractId] = useState('');
  const [assignQty, setAssignQty] = useState(1);

  // Excel column mapping & preview modal
  const [excelOpen, setExcelOpen] = useState(false);
  const [excelHeaders, setExcelHeaders] = useState<string[]>([]);
  const [excelRows, setExcelRows] = useState<Array<Record<string, unknown>>>([]);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    group: true,
    unit: true,
    source: true,
    year: true,
    price: true,
  });
  const [colMap, setColMap] = useState({
    poz_no: '',
    name: '',
    main_group: '',
    unit: '',
    unit_price: '',
    source_institution: '',
    source_year: '',
  });

  const loadPositions = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('position_library')
      .select('*')
      .eq('is_archived', false)
      .order('poz_no', { ascending: true });
    if (!error) setItems((data ?? []) as PositionLibraryItem[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPositions();
  }, [loadPositions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      if (groupFilter !== 'all' && p.main_group !== groupFilter) return false;
      if (sourceFilter !== 'all' && p.source_institution !== sourceFilter) return false;
      if (typeFilter !== 'all' && p.poz_type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.poz_no.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.technical_spec || '').toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q)
      );
    });
  }, [items, search, groupFilter, sourceFilter, typeFilter]);

  const similarPositions = useMemo(() => {
    if (!modalOpen || !form.name || form.name.trim().length < 3 || form.id) return [];
    const q = form.name.trim().toLowerCase();
    return items.filter((i) => i.name.toLowerCase().includes(q) || q.includes(i.name.toLowerCase())).slice(0, 3);
  }, [modalOpen, form.name, form.id, items]);

  const kpis = useMemo(() => {
    const total = items.length;
    const std = items.filter((p) => p.poz_type === 'standart').length;
    const custom = items.filter((p) => p.poz_type === 'ozel').length;
    const active = items.filter((p) => p.is_active).length;
    const passive = items.filter((p) => !p.is_active).length;
    const currentYear = new Date().getFullYear();
    const outdated = items.filter((p) => p.source_year < currentYear).length;
    return { total, std, custom, active, passive, outdated };
  }, [items]);

  const handleSave = async () => {
    if (!form.poz_no?.trim() || !form.name?.trim()) {
      setMsg('Poz numarası ve poz adı zorunludur.');
      return;
    }
    setSaving(true);
    setMsg(null);
    const payload = {
      ...form,
      project_id: form.poz_type === 'ozel' ? projectId : form.project_id ?? null,
      unit_price: roundMoney(Number(form.unit_price || 0)),
      unit_cost: roundMoney(Number(form.unit_cost || 0)),
      source_year: Number(form.source_year || new Date().getFullYear()),
      created_by: form.created_by || profile.full_name || profile.email,
      updated_at: new Date().toISOString(),
    };
    try {
      if (form.id) {
        const { error } = await supabase.from('position_library').update(payload).eq('id', form.id);
        if (error) throw error;
        setMsg('Poz güncellendi.');
      } else {
        const { data, error } = await supabase.from('position_library').insert(payload).select().single();
        if (error) throw error;
        if (data) {
          await supabase.from('position_price_versions').insert({
            position_id: data.id,
            price_year: payload.source_year,
            effective_date: new Date().toISOString().slice(0, 10),
            unit_price: payload.unit_price,
            currency: payload.currency || 'TRY',
            source_note: payload.source_institution || 'İlk kayıt',
            created_by: profile.full_name || profile.email,
          });
        }
        setMsg('Yeni poz eklendi.');
      }
      setModalOpen(false);
      loadPositions();
    } catch (e: unknown) {
      setMsg(`Hata: ${e instanceof Error ? e.message : 'Kayıt başarısız (mükerrer poz no olabilir)'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (p: PositionLibraryItem) => {
    if (!confirm(`${p.poz_no} pozunu arşivlemek istiyor musunuz?`)) return;
    await supabase.from('position_library').update({ is_archived: true, is_active: false }).eq('id', p.id);
    setMsg('Poz arşivlendi.');
    loadPositions();
  };

  const handleCopy = (p: PositionLibraryItem) => {
    setForm({
      ...p,
      id: undefined,
      poz_no: `${p.poz_no}-KPY`,
      name: `${p.name} (Kopya)`,
      poz_type: 'ozel',
    });
    setModalOpen(true);
  };

  const openPriceHistory = async (p: PositionLibraryItem) => {
    setHistoryPoz(p);
    setNewVerPrice(p.unit_price);
    setNewVerYear(new Date().getFullYear());
    const { data } = await supabase
      .from('position_price_versions')
      .select('*')
      .eq('position_id', p.id)
      .order('price_year', { ascending: false });
    setPriceVersions((data ?? []) as PositionPriceVersion[]);
  };

  const handleAddPriceVersion = async () => {
    if (!historyPoz) return;
    const { data, error } = await supabase
      .from('position_price_versions')
      .insert({
        position_id: historyPoz.id,
        price_year: Number(newVerYear),
        effective_date: new Date().toISOString().slice(0, 10),
        unit_price: roundMoney(Number(newVerPrice)),
        currency: historyPoz.currency,
        source_note: newVerNote || 'Fiyat güncellemesi',
        created_by: profile.full_name || profile.email,
      })
      .select()
      .single();
    if (!error && data) {
      setPriceVersions((prev) => [data as PositionPriceVersion, ...prev]);
      setNewVerNote('');
      setMsg('Yeni fiyat versiyonu eklendi.');
    }
  };

  const handleAssignToContract = async () => {
    if (!assignPoz || !targetContractId) return;
    const qty = Number(assignQty || 0);
    const total = roundMoney(qty * Number(assignPoz.unit_price || 0));
    const { data: existing } = await supabase
      .from('contract_positions')
      .select('id')
      .eq('contract_id', targetContractId);
    const rowNo = (existing?.length || 0) + 1;

    const { error } = await supabase.from('contract_positions').insert({
      contract_id: targetContractId,
      project_id: projectId,
      position_id: assignPoz.id,
      row_no: rowNo,
      poz_no: assignPoz.poz_no,
      name: assignPoz.name,
      work_group: assignPoz.main_group,
      unit: assignPoz.unit,
      contract_qty: qty,
      unit_price: assignPoz.unit_price,
      total_amount: total,
      technical_spec: assignPoz.technical_spec,
    });
    if (!error) {
      setMsg(`${assignPoz.poz_no} seçilen sözleşmeye aktarıldı.`);
      setAssignPoz(null);
      setAssignQty(1);
    } else {
      setMsg(`Hata: ${error.message}`);
    }
  };

  const handleExportPdf = () => {
    downloadPdfReport({
      filename: `Poz_Kutuphanesi_${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Poz Kutuphanesi Listesi',
      orientation: 'landscape',
      meta: [
        { label: 'Toplam Poz', value: String(filtered.length) },
        { label: 'Grup Filtresi', value: groupFilter === 'all' ? 'Tumu' : groupFilter },
      ],
      columns: [
        { header: 'Poz No', widthRatio: 0.14 },
        { header: 'Poz Adi', widthRatio: 0.34 },
        { header: 'Grup', widthRatio: 0.14 },
        { header: 'Birim', widthRatio: 0.07 },
        { header: 'Tur', widthRatio: 0.09 },
        { header: 'Yil', widthRatio: 0.07 },
        { header: 'Birim Fiyat', widthRatio: 0.15, align: 'right' },
      ],
      rows: filtered.map((p) => [
        p.poz_no,
        p.name,
        p.main_group,
        p.unit,
        p.poz_type === 'ozel' ? 'Ozel' : 'Standart',
        String(p.source_year),
        fmtCurrencyTR(p.unit_price, p.currency),
      ]),
    });
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedItems = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page]
  );

  const handleExportExcel = () => {
    const rows = filtered.map((p) => ({
      'Poz No': p.poz_no,
      'Poz Adı': p.name,
      'Grup': p.main_group,
      'Alt Grup': p.sub_group,
      'Birim': p.unit,
      'Tür': p.poz_type === 'ozel' ? 'Özel Poz' : 'Standart Poz',
      'Kaynak Kurum': p.source_institution,
      'Yıl': p.source_year,
      'Birim Fiyat': p.unit_price,
      'Para Birimi': p.currency,
      'KDV %': p.kdv_rate,
      'Durum': p.is_active ? 'Aktif' : 'Pasif',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Poz Kütüphanesi');
    XLSX.writeFile(wb, `Poz_Kutuphanesi_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);
      if (rows.length === 0) {
        setMsg('Excel dosyası boş görünüyor.');
        return;
      }
      const headers = Object.keys(rows[0]);
      const guess = (keys: string[]) =>
        headers.find((h) => keys.some((k) => h.toLowerCase().includes(k))) || '';
      setExcelHeaders(headers);
      setExcelRows(rows);
      setColMap({
        poz_no: guess(['poz no', 'poz_no', 'kod']),
        name: guess(['poz adı', 'name', 'tanım', 'açıklama']),
        main_group: guess(['grup', 'group']),
        unit: guess(['birim', 'unit']),
        unit_price: guess(['fiyat', 'price']),
        source_institution: guess(['kaynak', 'kurum', 'source']),
        source_year: guess(['yıl', 'year']),
      });
      setExcelOpen(true);
    } catch {
      setMsg('Excel dosyası okunamadı. Lütfen geçerli bir .xlsx/.xls/.csv dosyası seçin.');
    }
    e.target.value = '';
  };

  const handleConfirmExcelImport = async () => {
    if (!colMap.poz_no || !colMap.name) {
      setMsg('Poz No ve Poz Adı sütunlarını eşleştirmeniz zorunludur.');
      return;
    }
    let imported = 0;
    let skipped = 0;
    for (const r of excelRows) {
      const pozNo = String(r[colMap.poz_no] ?? '').trim();
      const name = String(r[colMap.name] ?? '').trim();
      if (!pozNo || !name) {
        skipped++;
        continue;
      }
      const { error } = await supabase.from('position_library').upsert(
        {
          poz_no: pozNo,
          name,
          main_group: colMap.main_group ? String(r[colMap.main_group] || 'İnşaat') : 'İnşaat',
          unit: colMap.unit ? String(r[colMap.unit] || 'm²') : 'm²',
          poz_type: 'standart',
          source_institution: colMap.source_institution
            ? String(r[colMap.source_institution] || 'Firma Özel')
            : 'Firma Özel',
          source_year: colMap.source_year
            ? Number(r[colMap.source_year] || new Date().getFullYear())
            : new Date().getFullYear(),
          unit_price: colMap.unit_price ? Number(r[colMap.unit_price] || 0) : 0,
          currency: 'TRY',
          created_by: profile.full_name || profile.email,
        },
        { onConflict: 'poz_no,source_year' }
      );
      if (!error) imported++;
      else skipped++;
    }
    setExcelOpen(false);
    setMsg(`Excel aktarımı tamamlandı: ${imported} poz aktarıldı, ${skipped} satır atlandı.`);
    loadPositions();
  };

  return (
    <div className="space-y-4">
      {/* KPI Kartları */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Toplam Poz" value={kpis.total} />
        <KpiCard label="Standart Poz" value={kpis.std} color="text-sky-600 dark:text-sky-400" />
        <KpiCard label="Özel Poz" value={kpis.custom} color="text-amber-600 dark:text-amber-400" />
        <KpiCard label="Aktif Poz" value={kpis.active} color="text-emerald-600 dark:text-emerald-400" />
        <KpiCard label="Pasif Poz" value={kpis.passive} color="text-zinc-500" />
        <KpiCard label="Güncellenecek" value={kpis.outdated} color="text-rose-500" />
      </div>

      {/* Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Poz no, ad, tarif, birim ara..."
              className="h-8 w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent pl-8 pr-3 text-xs outline-none focus:border-amber-500"
            />
          </div>
          <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs">
            <option value="all">Tüm İş Grupları</option>
            {POSITION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs">
            <option value="all">Tüm Kaynaklar</option>
            {POSITION_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all' | 'standart' | 'ozel')} className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs">
            <option value="all">Tümü</option>
            <option value="standart">Standart</option>
            <option value="ozel">Özel Poz</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canCreate && (
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <Upload className="h-3.5 w-3.5" /> Excel İçe Aktar
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
            </label>
          )}
          {permissions.canExport && (
            <>
              <Button variant="outline" size="sm" onClick={handleExportPdf} className="h-8 text-xs gap-1.5">
                <FileDown className="h-3.5 w-3.5" /> PDF Liste
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-8 text-xs gap-1.5">
                <Download className="h-3.5 w-3.5" /> Excel&apos;e Aktar
              </Button>
            </>
          )}
          <div className="relative">
            <Button variant="outline" size="sm" onClick={() => setColMenuOpen((v) => !v)} className="h-8 text-xs gap-1.5">
              <Columns3 className="h-3.5 w-3.5" /> Sütunlar
            </Button>
            {colMenuOpen && (
              <div className="absolute right-0 top-9 z-30 w-40 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 shadow-xl text-xs space-y-1">
                {([
                  ['group', 'Grup'],
                  ['unit', 'Birim'],
                  ['source', 'Tür / Kaynak'],
                  ['year', 'Yıl'],
                  ['price', 'Birim Fiyat'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer px-1 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800">
                    <input
                      type="checkbox"
                      checked={visibleCols[key]}
                      onChange={(e) => setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          {permissions.canCreate && (
            <>
              <Button variant="outline" size="sm" onClick={() => { setForm(emptyPoz('ozel', 'İnşaat', items.filter((i) => i.poz_type === 'ozel').length)); setModalOpen(true); }} className="h-8 text-xs gap-1.5 border-amber-500/40 text-amber-600 dark:text-amber-400">
                <Sparkles className="h-3.5 w-3.5" /> Özel Poz Oluştur
              </Button>
              <Button size="sm" onClick={() => { setForm(emptyPoz('standart')); setModalOpen(true); }} className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold">
                <Plus className="h-3.5 w-3.5" /> Yeni Poz
              </Button>
            </>
          )}
        </div>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Tablo */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2.5">Poz No</th>
              <th className="px-3 py-2.5">Poz Adı</th>
              {visibleCols.group && <th className="px-3 py-2.5">Grup</th>}
              {visibleCols.unit && <th className="px-3 py-2.5">Birim</th>}
              {visibleCols.source && <th className="px-3 py-2.5">Tür / Kaynak</th>}
              {visibleCols.year && <th className="px-3 py-2.5">Yıl</th>}
              {visibleCols.price && <th className="px-3 py-2.5 text-right">Birim Fiyat</th>}
              <th className="px-3 py-2.5 text-right">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-500">Yükleniyor...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-zinc-500">Poz kaydı bulunamadı. Yeni poz ekleyebilir veya Excel&apos;den içe aktarabilirsiniz.</td></tr>
            ) : (
              pagedItems.map((p) => (
                <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <td className="px-3 py-2.5 font-mono font-semibold text-amber-600 dark:text-amber-400">{p.poz_no}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{p.name}</div>
                    {p.sub_group && <div className="text-[10px] text-zinc-500">{p.sub_group}</div>}
                  </td>
                  {visibleCols.group && <td className="px-3 py-2.5">{p.main_group}</td>}
                  {visibleCols.unit && <td className="px-3 py-2.5">{p.unit}</td>}
                  {visibleCols.source && (
                    <td className="px-3 py-2.5">
                      <Badge variant={p.poz_type === 'ozel' ? 'warning' : 'outline'} className="text-[10px]">
                        {p.poz_type === 'ozel' ? 'Özel' : 'Standart'}
                      </Badge>
                      <div className="text-[10px] text-zinc-500 mt-0.5 truncate max-w-[160px]">{p.source_institution}</div>
                    </td>
                  )}
                  {visibleCols.year && <td className="px-3 py-2.5 font-mono">{p.source_year}</td>}
                  {visibleCols.price && (
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">
                      {fmtCurrencyTR(p.unit_price, p.currency)}
                    </td>
                  )}
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button title="Birim Fiyat Analizi" onClick={() => onNavigate('poz-analizleri', undefined, p.id)} className="rounded p-1 text-sky-600 hover:bg-sky-500/10"><Calculator className="h-3.5 w-3.5" /></button>
                      <button title="Fiyat Geçmişi" onClick={() => openPriceHistory(p)} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><History className="h-3.5 w-3.5" /></button>
                      <button title="Sözleşmeye Ekle" onClick={() => { setAssignPoz(p); setTargetContractId(contracts[0]?.id || ''); }} className="rounded px-1.5 py-0.5 text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25">+ Sözleşme</button>
                      {permissions.canEdit && (
                        <button title="Düzenle" onClick={() => { setForm(p); setModalOpen(true); }} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><Edit3 className="h-3.5 w-3.5" /></button>
                      )}
                      <button title="Kopyala" onClick={() => handleCopy(p)} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><Copy className="h-3.5 w-3.5" /></button>
                      {permissions.canDelete && (
                        <button title="Arşivle" onClick={() => handleArchive(p)} className="rounded p-1 text-rose-500 hover:bg-rose-500/10"><Archive className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {filtered.length > pageSize && (
          <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs">
            <span className="text-zinc-500">
              Toplam {filtered.length} poz — Sayfa {page} / {totalPages}
            </span>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 text-xs">Önceki</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 text-xs">Sonraki</Button>
            </div>
          </div>
        )}
      </div>

      {/* Yeni / Düzenle Poz Modalı */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-bold">{form.id ? 'Poz Düzenle' : form.poz_type === 'ozel' ? 'Özel Poz Oluştur' : 'Yeni Poz Ekle'}</h3>
              <button onClick={() => setModalOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 text-xs space-y-3">
              {similarPositions.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                  <div className="font-semibold">Benzer pozlar tespit edildi (Mükerrer kayıt kontrolü):</div>
                  <ul className="mt-1 list-disc pl-4">
                    {similarPositions.map((s) => (
                      <li key={s.id}>{s.poz_no} — {s.name} ({fmtCurrencyTR(s.unit_price, s.currency)})</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-zinc-500">Poz No *</span>
                  <input value={form.poz_no || ''} onChange={(e) => setForm({ ...form, poz_no: e.target.value })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" />
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="text-[11px] text-zinc-500">Poz Adı *</span>
                  <input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-zinc-500">Ana İş Grubu</span>
                  <select value={form.main_group || 'İnşaat'} onChange={(e) => setForm({ ...form, main_group: e.target.value })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    {POSITION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-zinc-500">Birim</span>
                  <select value={form.unit || 'm²'} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    {POSITION_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-zinc-500">Kaynak Yılı</span>
                  <input type="number" value={form.source_year ?? new Date().getFullYear()} onChange={(e) => setForm({ ...form, source_year: Number(e.target.value) })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" />
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="text-[11px] text-zinc-500">Kaynak Kurum</span>
                  <select value={form.source_institution || 'Firma Özel'} onChange={(e) => setForm({ ...form, source_institution: e.target.value })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    {POSITION_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-zinc-500">Birim Fiyat</span>
                  <input type="number" step="0.01" value={form.unit_price ?? 0} onChange={(e) => setForm({ ...form, unit_price: Number(e.target.value) })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" />
                </label>
                <label className="flex flex-col gap-1 md:col-span-3">
                  <span className="text-[11px] text-zinc-500">Teknik Tarif / Yapım Şartları</span>
                  <textarea rows={3} value={form.technical_spec || ''} onChange={(e) => setForm({ ...form, technical_spec: e.target.value })} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5" />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Vazgeç</Button>
              <Button size="sm" disabled={saving} onClick={handleSave} className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold">
                {saving ? 'Kaydediliyor...' : 'Pozu Kaydet'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Fiyat Geçmişi Modalı */}
      {historyPoz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h3 className="text-sm font-bold">Fiyat Geçmişi — {historyPoz.poz_no}</h3>
              <button onClick={() => setHistoryPoz(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 flex gap-2 text-xs">
              <input type="number" value={newVerYear} onChange={(e) => setNewVerYear(Number(e.target.value))} className="w-20 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" placeholder="Yıl" />
              <input type="number" step="0.01" value={newVerPrice} onChange={(e) => setNewVerPrice(Number(e.target.value))} className="w-28 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" placeholder="Fiyat" />
              <input value={newVerNote} onChange={(e) => setNewVerNote(e.target.value)} className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 py-1" placeholder="Kaynak notu" />
              <Button size="sm" onClick={handleAddPriceVersion} className="bg-amber-500 text-zinc-950 text-xs">Ekle</Button>
            </div>
            <div className="mt-3 max-h-60 divide-y divide-zinc-200 dark:divide-zinc-800 overflow-y-auto text-xs">
              {priceVersions.map((v) => (
                <div key={v.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-semibold">{v.price_year} — {v.source_note}</div>
                    <div className="text-[10px] text-zinc-500">{fmtDateTR(v.effective_date)}</div>
                  </div>
                  <div className="font-mono font-bold text-emerald-600">{fmtCurrencyTR(v.unit_price, v.currency)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Excel Sütun Eşleştirme & Önizleme Modalı */}
      {excelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-sm font-bold">Excel Sütun Eşleştirme ve Önizleme ({excelRows.length} satır)</h3>
              <button onClick={() => setExcelOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {(
                [
                  { key: 'poz_no', label: 'Poz No *' },
                  { key: 'name', label: 'Poz Adı *' },
                  { key: 'main_group', label: 'İş Grubu' },
                  { key: 'unit', label: 'Birim' },
                  { key: 'unit_price', label: 'Birim Fiyat' },
                  { key: 'source_institution', label: 'Kaynak Kurum' },
                  { key: 'source_year', label: 'Yıl' },
                ] as const
              ).map((f) => (
                <label key={f.key} className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-500">{f.label}</span>
                  <select
                    value={colMap[f.key]}
                    onChange={(e) => setColMap({ ...colMap, [f.key]: e.target.value })}
                    className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                  >
                    <option value="">— Seçilmedi —</option>
                    {excelHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="flex-1 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-zinc-50 dark:bg-zinc-950/60">
                  <tr>
                    <th className="p-2">Poz No</th>
                    <th className="p-2">Poz Adı</th>
                    <th className="p-2">Birim</th>
                    <th className="p-2 text-right">Fiyat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {excelRows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      <td className="p-2 font-mono">{colMap.poz_no ? String(r[colMap.poz_no] ?? '') : '—'}</td>
                      <td className="p-2">{colMap.name ? String(r[colMap.name] ?? '') : '—'}</td>
                      <td className="p-2">{colMap.unit ? String(r[colMap.unit] ?? '') : 'm²'}</td>
                      <td className="p-2 text-right font-mono">{colMap.unit_price ? String(r[colMap.unit_price] ?? 0) : '0'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setExcelOpen(false)}>Vazgeç</Button>
              <Button size="sm" onClick={handleConfirmExcelImport} className="bg-amber-500 text-zinc-950 font-semibold">
                Önizlemeyi Onayla ve Aktar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Sözleşmeye Aktar Modalı */}
      {assignPoz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <h3 className="text-sm font-bold">Pozu Sözleşmeye Ekle</h3>
              <button onClick={() => setAssignPoz(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 p-2.5">
              <div className="font-mono font-semibold text-amber-500">{assignPoz.poz_no}</div>
              <div>{assignPoz.name}</div>
              <div className="text-zinc-500">Birim Fiyat: {fmtCurrencyTR(assignPoz.unit_price, assignPoz.currency)} / {assignPoz.unit}</div>
            </div>
            <label className="flex flex-col gap-1">
              <span>Hedef Sözleşme</span>
              <select value={targetContractId} onChange={(e) => setTargetContractId(e.target.value)} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>{c.contract_no} — {c.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>Sözleşme Miktarı ({assignPoz.unit})</span>
              <input type="number" step="0.01" value={assignQty} onChange={(e) => setAssignQty(Number(e.target.value))} className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1.5 font-mono" />
            </label>
            <div className="text-right font-semibold">
              Toplam: {fmtCurrencyTR(assignQty * assignPoz.unit_price, assignPoz.currency)}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setAssignPoz(null)}>Vazgeç</Button>
              <Button size="sm" disabled={!targetContractId} onClick={handleAssignToContract} className="bg-amber-500 text-zinc-950 font-semibold">Sözleşmeye Aktar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, color = '' }: { label: string; value: number; color?: string }) {
  return (
    <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${color}`}>{value}</div>
    </Card>
  );
}
