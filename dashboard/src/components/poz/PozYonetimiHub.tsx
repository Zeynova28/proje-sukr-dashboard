'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Link2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import {
  CHANGE_TYPE_LABELS,
  POZ_SUBMENUS,
  SOURCE_STATUS_LABELS,
  type ImportJobRecord,
  type ImportStagingRow,
  type PositionChangeLogRecord,
  type PositionMappingRecord,
  type PositionSource,
  type PozSubMenu,
  type SmartPosition,
} from '@/lib/smartPozTypes';
import { runPozDetective } from '@/lib/smartPozEngine';
import { fmtCurrencyTR, fmtDateTR } from '@/lib/sozlesmePozCalc';
import { POSITION_GROUPS } from '@/lib/sozlesmePozTypes';
import {
  PozAutoPullPanel,
  PozImportPanel,
  PozManualWizardPanel,
  PozSourceManagerPanel,
} from './PozPanels';

interface PozYonetimiHubProps {
  projectId?: string;
  projectName?: string;
}

export function PozYonetimiHub({ projectId, projectName }: PozYonetimiHubProps) {
  const [subMenu, setSubMenu] = useState<PozSubMenu>('ana-kutuphane');
  const [positions, setPositions] = useState<SmartPosition[]>([]);
  const [sources, setSources] = useState<PositionSource[]>([]);
  const [jobs, setJobs] = useState<ImportJobRecord[]>([]);
  const [staging, setStaging] = useState<ImportStagingRow[]>([]);
  const [mappings, setMappings] = useState<PositionMappingRecord[]>([]);
  const [logs, setLogs] = useState<PositionChangeLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('RaumOps Kullanıcı');
  const [notice, setNotice] = useState<string | null>(null);
  const [importDefaultSourceId, setImportDefaultSourceId] = useState<string | undefined>(undefined);

  // Arama & Poz Dedektifi
  const [search, setSearch] = useState('');
  const [detectiveMode, setDetectiveMode] = useState(false);
  const [expectedUnit, setExpectedUnit] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [classFilter, setClassFilter] = useState<'all' | 'resmi' | 'ozel' | 'sirket_ortak'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Detay modalı
  const [detailPos, setDetailPos] = useState<SmartPosition | null>(null);
  const [detailTab, setDetailTab] = useState<'genel' | 'analiz' | 'fiyat' | 'tarif' | 'belge' | 'kullanim'>('genel');
  const [detailPriceVersions, setDetailPriceVersions] = useState<Array<{ id: string; price_year: number; effective_date: string; unit_price: number; source_note: string }>>([]);
  const [detailUsage, setDetailUsage] = useState<Array<{ id: string; project_name: string; budget_version_label: string; used_qty: number; used_unit_price: number; used_date: string; approval_status: string }>>([]);

  // Eşleştirme modal/seçim
  const [mapCustomId, setMapCustomId] = useState('');
  const [mapOfficialId, setMapOfficialId] = useState('');

  // Güncelleme Merkezi seçim
  const [selectedStagingIds, setSelectedStagingIds] = useState<string[]>([]);

  const notify = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (userRes.user?.email) setUserName(userRes.user.email);

      const [pRes, sRes, jRes, stRes, mRes, lRes] = await Promise.all([
        supabase.from('position_library').select('*').order('poz_no').limit(600),
        supabase.from('position_sources').select('*').order('source_type').order('name'),
        supabase.from('source_import_jobs').select('*').order('started_at', { ascending: false }).limit(50),
        supabase.from('position_import_staging').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('position_mappings').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('position_change_logs').select('*').order('created_at', { ascending: false }).limit(150),
      ]);

      setPositions((pRes.data ?? []) as SmartPosition[]);
      setSources((sRes.data ?? []) as PositionSource[]);
      setJobs((jRes.data ?? []) as ImportJobRecord[]);
      setStaging((stRes.data ?? []) as ImportStagingRow[]);
      setMappings((mRes.data ?? []) as PositionMappingRecord[]);
      setLogs((lRes.data ?? []) as PositionChangeLogRecord[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activePositions = useMemo(() => positions.filter((p) => !p.is_archived), [positions]);
  const archivedPositions = useMemo(() => positions.filter((p) => p.is_archived), [positions]);
  const officialPositions = useMemo(
    () => activePositions.filter((p) => (p.classification || (p.poz_type === 'ozel' ? 'ozel' : 'resmi')) === 'resmi'),
    [activePositions]
  );
  const customPositions = useMemo(
    () => activePositions.filter((p) => (p.classification || (p.poz_type === 'ozel' ? 'ozel' : 'resmi')) !== 'resmi'),
    [activePositions]
  );
  const pendingUpdates = useMemo(
    () => staging.filter((s) => s.review_status === 'bekliyor' && s.change_type !== 'degismedi'),
    [staging]
  );
  const newPublishedCount = useMemo(
    () => staging.filter((s) => s.change_type === 'yeni' && s.review_status === 'bekliyor').length,
    [staging]
  );
  const lastCheckTime = useMemo(() => {
    const times = sources.map((s) => s.last_checked_at).filter(Boolean) as string[];
    if (times.length === 0) return 'Henüz yok';
    return new Date(times.sort().reverse()[0]).toLocaleString('tr-TR');
  }, [sources]);

  const filteredPositions = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return activePositions.filter((p) => {
      if (groupFilter !== 'all' && p.main_group !== groupFilter) return false;
      const cls = p.classification || (p.poz_type === 'ozel' ? 'ozel' : 'resmi');
      if (classFilter !== 'all' && cls !== classFilter) return false;
      if (!q) return true;
      return (
        p.poz_no.toLocaleLowerCase('tr-TR').includes(q) ||
        p.name.toLocaleLowerCase('tr-TR').includes(q) ||
        (p.technical_spec || '').toLocaleLowerCase('tr-TR').includes(q) ||
        (p.materials_info || '').toLocaleLowerCase('tr-TR').includes(q) ||
        (p.source_institution || '').toLocaleLowerCase('tr-TR').includes(q) ||
        String(p.source_year).includes(q) ||
        p.unit.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [activePositions, search, groupFilter, classFilter]);

  const detectiveResults = useMemo(() => {
    if (!detectiveMode || !search.trim()) return [];
    return runPozDetective(search, activePositions, { expectedUnit: expectedUnit || undefined });
  }, [detectiveMode, search, activePositions, expectedUnit]);

  const openDetail = async (pos: SmartPosition) => {
    setDetailPos(pos);
    setDetailTab('genel');
    const [{ data: pv }, { data: us }] = await Promise.all([
      supabase.from('position_price_versions').select('id,price_year,effective_date,unit_price,source_note').eq('position_id', pos.id).order('price_year', { ascending: false }),
      supabase.from('position_usage_history').select('id,project_name,budget_version_label,used_qty,used_unit_price,used_date,approval_status').eq('position_id', pos.id).order('used_date', { ascending: false }),
    ]);
    setDetailPriceVersions((pv ?? []) as typeof detailPriceVersions);
    setDetailUsage((us ?? []) as typeof detailUsage);
  };

  const archivePosition = async (pos: SmartPosition) => {
    await supabase.from('position_library').update({ is_archived: true, status: 'arsiv' }).eq('id', pos.id);
    await supabase.from('position_change_logs').insert({
      position_id: pos.id,
      poz_no: pos.poz_no,
      action: 'archived',
      change_summary: 'Poz silinmek yerine arşivlendi.',
      changed_by: userName,
    });
    notify(`${pos.poz_no} arşivlendi.`);
    void loadAll();
  };

  const restorePosition = async (pos: SmartPosition) => {
    await supabase.from('position_library').update({ is_archived: false, status: 'aktif' }).eq('id', pos.id);
    await supabase.from('position_change_logs').insert({
      position_id: pos.id,
      poz_no: pos.poz_no,
      action: 'restored',
      change_summary: 'Poz arşivden geri alındı.',
      changed_by: userName,
    });
    notify(`${pos.poz_no} arşivden geri alındı.`);
    void loadAll();
  };

  const handleBulkArchive = async () => {
    if (selectedIds.length === 0) return;
    await supabase.from('position_library').update({ is_archived: true, status: 'arsiv' }).in('id', selectedIds);
    notify(`${selectedIds.length} poz arşivlendi.`);
    setSelectedIds([]);
    void loadAll();
  };

  // Poz Güncelleme Merkezi: Seçili satırları uygula (eski fiyatlar position_price_versions içinde korunur, onaylı bütçelere DOKUNULMAZ!)
  const applyStagingRows = async (rows: ImportStagingRow[]) => {
    let applied = 0;
    for (const r of rows) {
      if (r.review_status === 'uygulandi') continue;

      if (r.change_type === 'yeni') {
        const { data: created } = await supabase
          .from('position_library')
          .insert({
            poz_no: r.poz_no,
            name: r.new_name,
            main_group: r.work_group || 'İnşaat',
            unit: r.new_unit || 'adet',
            poz_type: 'standart',
            classification: 'resmi',
            status: 'aktif',
            price_method: 'resmi_kaynak',
            source_id: r.source_id,
            source_year: r.publication_year,
            publication_period: r.publication_period,
            unit_price: Number(r.new_price || 0),
            unit_cost: Number(r.new_price || 0),
            technical_spec: r.technical_spec || '',
            created_by: userName,
          })
          .select()
          .single();

        if (created) {
          await supabase.from('position_price_versions').insert({
            position_id: created.id,
            source_id: r.source_id,
            price_year: r.publication_year,
            publication_period: r.publication_period,
            effective_date: new Date().toISOString().slice(0, 10),
            unit_price: Number(r.new_price || 0),
            change_type: 'yeni',
            source_note: 'Güncelleme Merkezi',
            created_by: userName,
          });
        }
      } else if (r.existing_position_id && (r.change_type === 'fiyat_degisti' || r.change_type === 'aciklama_degisti' || r.change_type === 'birim_degisti')) {
        // Önce yeni yıl/dönem versiyonunu kaydet (eski fiyatlar silinmez)
        await supabase.from('position_price_versions').insert({
          position_id: r.existing_position_id,
          source_id: r.source_id,
          price_year: r.publication_year,
          publication_period: r.publication_period,
          effective_date: new Date().toISOString().slice(0, 10),
          previous_price: r.old_price,
          unit_price: Number(r.new_price || 0),
          change_type: r.change_type,
          source_note: 'Güncelleme Merkezi Onayı',
          created_by: userName,
        });

        await supabase
          .from('position_library')
          .update({
            name: r.new_name || r.old_name,
            unit: r.new_unit || r.old_unit,
            unit_price: Number(r.new_price || 0),
            source_year: r.publication_year,
            publication_period: r.publication_period,
            updated_at: new Date().toISOString(),
          })
          .eq('id', r.existing_position_id);

        // Eşleşen özel pozlara bildirim işareti bırak (özel poz analizini DEĞİŞTİRME)
        await supabase
          .from('position_mappings')
          .update({
            has_source_change_alert: true,
            source_change_note: `${r.poz_no}: ${CHANGE_TYPE_LABELS[r.change_type]} (${fmtCurrencyTR(r.old_price || 0)} → ${fmtCurrencyTR(r.new_price || 0)})`,
          })
          .eq('official_position_id', r.existing_position_id);
      }

      await supabase.from('position_import_staging').update({ review_status: 'uygulandi' }).eq('id', r.id);
      await supabase.from('position_change_logs').insert({
        position_id: r.existing_position_id,
        source_id: r.source_id,
        poz_no: r.poz_no,
        action: `staging_${r.change_type}`,
        change_summary: `${CHANGE_TYPE_LABELS[r.change_type]} onaylandı (onaylı proje bütçeleri değiştirilmedi).`,
        old_value: { name: r.old_name, unit: r.old_unit, price: r.old_price },
        new_value: { name: r.new_name, unit: r.new_unit, price: r.new_price },
        changed_by: userName,
      });
      applied += 1;
    }

    notify(`${applied} poz güncellemesi uygulandı. Eski fiyatlar versiyonlarda korundu; onaylı bütçeler değiştirilmedi.`);
    setSelectedStagingIds([]);
    void loadAll();
  };

  const handleCreateMapping = async () => {
    if (!mapCustomId || !mapOfficialId) return;
    const { error } = await supabase.from('position_mappings').insert({
      custom_position_id: mapCustomId,
      official_position_id: mapOfficialId,
      match_type: 'manuel',
      workflow_status: 'teknik_kontrol',
      checked_by: userName,
    });
    if (error) {
      notify(`Eşleştirme hatası: ${error.message}`);
      return;
    }
    notify('Poz eşleştirmesi teknik kontrole gönderildi.');
    setMapCustomId('');
    setMapOfficialId('');
    void loadAll();
  };

  const advanceMapping = async (m: PositionMappingRecord, nextStatus: PositionMappingRecord['workflow_status']) => {
    await supabase
      .from('position_mappings')
      .update({
        workflow_status: nextStatus,
        approved_by: nextStatus === 'onaylandi' ? userName : m.approved_by,
        approved_at: nextStatus === 'onaylandi' ? new Date().toISOString() : m.approved_at,
        has_source_change_alert: nextStatus === 'onaylandi' ? false : m.has_source_change_alert,
      })
      .eq('id', m.id);
    notify(`Eşleştirme durumu: ${nextStatus}`);
    void loadAll();
  };

  const posMap = useMemo(() => new Map(positions.map((p) => [p.id, p])), [positions]);

  return (
    <div className="space-y-4">
      {/* KPI Özet Şeridi */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[10px] text-zinc-500">Toplam Poz</div>
          <div className="text-xl font-bold">{activePositions.length}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[10px] text-zinc-500">Resmî Poz</div>
          <div className="text-xl font-bold text-sky-500">{officialPositions.length}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[10px] text-zinc-500">Özel Poz</div>
          <div className="text-xl font-bold text-amber-500">{customPositions.length}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[10px] text-zinc-500">Güncelleme Bekleyen</div>
          <div className="text-xl font-bold text-rose-500">{pendingUpdates.length}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[10px] text-zinc-500">Yeni Yayımlanan</div>
          <div className="text-xl font-bold text-emerald-500">{newPublishedCount}</div>
        </Card>
        <Card className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[10px] text-zinc-500">Son Kontrol</div>
          <div className="text-[11px] font-semibold mt-1 truncate">{lastCheckTime}</div>
          <div className="text-[10px] text-zinc-500">{sources.length} kaynak</div>
        </Card>
      </div>

      {/* 11 Alt Menü */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-2">
        {POZ_SUBMENUS.map((m) => (
          <button
            key={m.id}
            onClick={() => setSubMenu(m.id)}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              subMenu === m.id
                ? 'bg-amber-400 text-zinc-950 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {m.shortLabel}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* 1. ANA POZ KÜTÜPHANESİ + POZ DEDEKTİFİ */}
      {(subMenu === 'ana-kutuphane' || subMenu === 'ozel-pozlarim') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={detectiveMode ? 'Poz Dedektifi: "C30 hazır beton dökülmesi"...' : 'Poz kodu, açıklama, malzeme, kurum, yıl, birim...'}
                  className="h-8 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent pl-8 pr-3 text-xs"
                />
              </div>
              <Button
                variant={detectiveMode ? 'default' : 'outline'}
                size="sm"
                onClick={() => setDetectiveMode((v) => !v)}
                className={`h-8 text-xs gap-1.5 ${detectiveMode ? 'bg-amber-500 text-zinc-950 font-semibold' : ''}`}
              >
                <Sparkles className="h-3.5 w-3.5" /> Poz Dedektifi
              </Button>
              {detectiveMode && (
                <input
                  value={expectedUnit}
                  onChange={(e) => setExpectedUnit(e.target.value)}
                  placeholder="Hedef birim (m³)"
                  className="h-8 w-28 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 text-xs"
                />
              )}
              <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="h-8 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs">
                <option value="all">Tüm Gruplar</option>
                {POSITION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              {subMenu === 'ana-kutuphane' && (
                <select value={classFilter} onChange={(e) => setClassFilter(e.target.value as typeof classFilter)} className="h-8 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs">
                  <option value="all">Resmî + Özel</option>
                  <option value="resmi">Resmî Kurum</option>
                  <option value="ozel">Özel Poz</option>
                  <option value="sirket_ortak">Şirket Ortak</option>
                </select>
              )}
            </div>
            {selectedIds.length > 0 && (
              <Button variant="outline" size="sm" onClick={handleBulkArchive} className="h-8 text-xs gap-1 text-rose-500 border-rose-500/40">
                <Archive className="h-3.5 w-3.5" /> Seçilenleri Arşivle ({selectedIds.length})
              </Button>
            )}
          </div>

          {detectiveMode && search.trim() ? (
            <div className="space-y-2">
              <div className="text-[11px] text-amber-500 font-medium px-1">
                Poz Dedektifi: {detectiveResults.length} benzer poz bulundu. Yapay zekâ/benzerlik önerileri otomatik kesin eşleşme değildir; kapsam uyuşmazlıklarını kontrol edin.
              </div>
              {detectiveResults.map((res) => (
                <Card key={res.position.id} className="p-3 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button onClick={() => void openDetail(res.position)} className="font-mono font-bold text-amber-500 hover:underline mr-2">
                        {res.position.poz_no}
                      </button>
                      <span className="font-medium">{res.position.name}</span>
                      <div className="text-[10px] text-zinc-500 mt-0.5">
                        {res.position.source_institution} • {res.position.source_year} • {res.position.unit}
                      </div>
                    </div>
                    <div className="text-right">
                      <Badge variant={res.totalScore >= 75 ? 'success' : 'warning'}>Uyum %{res.totalScore}</Badge>
                      <div className="font-mono font-bold mt-1">{fmtCurrencyTR(res.position.unit_price, res.position.currency)}</div>
                    </div>
                  </div>
                  {res.scopeMismatches.length > 0 && (
                    <div className="rounded bg-rose-500/10 px-2 py-1 text-[10px] text-rose-400">
                      <AlertTriangle className="inline h-3 w-3 mr-1" />
                      {res.scopeMismatches.join(' • ')}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 w-8"><input type="checkbox" onChange={(e) => setSelectedIds(e.target.checked ? filteredPositions.map((p) => p.id) : [])} /></th>
                    <th className="px-3 py-2">Poz Kodu</th>
                    <th className="px-3 py-2">Açıklama / Grup</th>
                    <th className="px-3 py-2">Kaynak / Yıl</th>
                    <th className="px-3 py-2">Birim</th>
                    <th className="px-3 py-2">Sınıf</th>
                    <th className="px-3 py-2 text-right">Birim Fiyat</th>
                    <th className="px-3 py-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {loading ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-500">Yükleniyor...</td></tr>
                  ) : (subMenu === 'ozel-pozlarim' ? customPositions : filteredPositions).length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-500">Poz kaydı bulunamadı.</td></tr>
                  ) : (
                    (subMenu === 'ozel-pozlarim' ? customPositions : filteredPositions).slice(0, 100).map((p) => {
                      const cls = p.classification || (p.poz_type === 'ozel' ? 'ozel' : 'resmi');
                      return (
                        <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                          <td className="px-3 py-2"><input type="checkbox" checked={selectedIds.includes(p.id)} onChange={() => setSelectedIds((prev) => prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id])} /></td>
                          <td className="px-3 py-2 font-mono font-semibold text-amber-500">
                            <button onClick={() => void openDetail(p)} className="hover:underline">{p.poz_no}</button>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{p.name}</div>
                            <div className="text-[10px] text-zinc-500">{p.main_group}{p.sub_group ? ` / ${p.sub_group}` : ''}</div>
                          </td>
                          <td className="px-3 py-2 text-[11px]">{p.source_institution} • {p.source_year}</td>
                          <td className="px-3 py-2">{p.unit}</td>
                          <td className="px-3 py-2"><Badge variant={cls === 'resmi' ? 'outline' : 'warning'}>{cls}</Badge></td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">{fmtCurrencyTR(p.unit_price, p.currency)}</td>
                          <td className="px-3 py-2 text-right">
                            <button title="Arşivle" onClick={() => void archivePosition(p)} className="text-rose-500 hover:underline text-[11px]">Arşivle</button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subMenu === 'otomatik-cekme' && (
        <PozAutoPullPanel
          sources={sources}
          jobs={jobs}
          onRefresh={() => void loadAll()}
          onNotify={notify}
          onOpenImport={(srcId) => { setImportDefaultSourceId(srcId); setSubMenu('excel-pdf-aktarma'); }}
        />
      )}

      {subMenu === 'kaynak-kurumlar' && (
        <PozSourceManagerPanel sources={sources} onRefresh={() => void loadAll()} onNotify={notify} />
      )}

      {subMenu === 'yeni-poz' && (
        <PozManualWizardPanel
          existingCount={positions.length}
          sources={sources}
          userName={userName}
          onCreated={() => { void loadAll(); setSubMenu('ana-kutuphane'); }}
          onNotify={notify}
        />
      )}

      {subMenu === 'poz-analizleri' && (
        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs space-y-2">
          <div className="font-bold">Detaylı Birim Fiyat Analizleri</div>
          <p className="text-zinc-500">
            Mevcut pozların malzeme, işçilik, makine, nakliye ve fire oranlı analizleri Sözleşme & Hakediş → Poz Analizleri modülü ve Bütçe → Poz Analizi ekranı üzerinden ortak `position_analyses` / `position_analysis_resources` tablolarında tutulur.
          </p>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 pt-2">
            {activePositions.slice(0, 8).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg border border-zinc-800 p-2.5">
                <div>
                  <span className="font-mono font-bold text-amber-500 mr-2">{p.poz_no}</span>
                  <span>{p.name}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => void openDetail(p)} className="h-7 text-[11px]">Detay</Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {subMenu === 'poz-eslestirme' && (
        <div className="space-y-4 text-xs">
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 space-y-3">
            <div className="font-bold flex items-center gap-1.5"><Link2 className="h-4 w-4 text-amber-500" /> Özel Poz ↔ Resmî Poz Eşleştirme</div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <select value={mapCustomId} onChange={(e) => setMapCustomId(e.target.value)} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
                <option value="">Özel poz seçin...</option>
                {customPositions.map((p) => <option key={p.id} value={p.id}>{p.poz_no} — {p.name}</option>)}
              </select>
              <select value={mapOfficialId} onChange={(e) => setMapOfficialId(e.target.value)} className="h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2">
                <option value="">Resmî poz seçin...</option>
                {officialPositions.map((p) => <option key={p.id} value={p.id}>{p.poz_no} — {p.name}</option>)}
              </select>
              <Button size="sm" onClick={() => void handleCreateMapping()} className="h-8 bg-amber-500 text-zinc-950 font-semibold">Eşleştirme Oluştur</Button>
            </div>
          </Card>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
                <tr>
                  <th className="px-3 py-2">Özel Poz</th>
                  <th className="px-3 py-2">Resmî Poz</th>
                  <th className="px-3 py-2">Durum</th>
                  <th className="px-3 py-2">Değişiklik Uyarısı</th>
                  <th className="px-3 py-2 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {mappings.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">Henüz poz eşleştirmesi oluşturulmadı.</td></tr>
                ) : (
                  mappings.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-mono text-amber-500">{posMap.get(m.custom_position_id)?.poz_no || m.custom_position_id}</td>
                      <td className="px-3 py-2 font-mono text-sky-400">{posMap.get(m.official_position_id)?.poz_no || m.official_position_id}</td>
                      <td className="px-3 py-2"><Badge variant="outline">{m.workflow_status}</Badge></td>
                      <td className="px-3 py-2 text-rose-400">{m.has_source_change_alert ? m.source_change_note : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        {m.workflow_status !== 'onaylandi' && (
                          <Button size="sm" onClick={() => void advanceMapping(m, 'onaylandi')} className="h-7 text-[11px] bg-emerald-600 text-white">Onayla</Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subMenu === 'guncelleme-merkezi' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
            <div>
              <div className="font-bold">Poz Güncelleme Merkezi ({pendingUpdates.length} bekleyen değişiklik)</div>
              <div className="text-[11px] text-zinc-500">Eski fiyatlar korunur; onaylı proje bütçeleri otomatik değiştirilmez.</div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={selectedStagingIds.length === 0} onClick={() => void applyStagingRows(staging.filter((s) => selectedStagingIds.includes(s.id)))} className="h-8 text-xs gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Seçilenleri Onayla ({selectedStagingIds.length})
              </Button>
              <Button size="sm" disabled={pendingUpdates.length === 0} onClick={() => void applyStagingRows(pendingUpdates)} className="h-8 text-xs bg-emerald-600 text-white font-semibold">
                Tüm Bekleyenleri Uygula
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
                <tr>
                  <th className="px-2 py-2 w-8"><input type="checkbox" onChange={(e) => setSelectedStagingIds(e.target.checked ? pendingUpdates.map((s) => s.id) : [])} /></th>
                  <th className="px-2 py-2">Poz Kodu</th>
                  <th className="px-2 py-2">Eski → Yeni Açıklama</th>
                  <th className="px-2 py-2">Birim</th>
                  <th className="px-2 py-2 text-right">Eski Fiyat</th>
                  <th className="px-2 py-2 text-right">Yeni Fiyat</th>
                  <th className="px-2 py-2 text-right">Fark</th>
                  <th className="px-2 py-2">Değişiklik</th>
                  <th className="px-2 py-2">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {staging.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-zinc-500">Önizleme bekleyen güncelleme bulunmuyor.</td></tr>
                ) : (
                  staging.map((r) => (
                    <tr key={r.id}>
                      <td className="px-2 py-2"><input type="checkbox" checked={selectedStagingIds.includes(r.id)} onChange={() => setSelectedStagingIds((prev) => prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id])} /></td>
                      <td className="px-2 py-2 font-mono text-amber-500">{r.poz_no}</td>
                      <td className="px-2 py-2 max-w-xs truncate">{r.old_name ? `${r.old_name} → ` : ''}{r.new_name}</td>
                      <td className="px-2 py-2">{r.old_unit && r.old_unit !== r.new_unit ? `${r.old_unit} → ${r.new_unit}` : r.new_unit}</td>
                      <td className="px-2 py-2 text-right font-mono">{r.old_price !== null ? fmtCurrencyTR(r.old_price) : '-'}</td>
                      <td className="px-2 py-2 text-right font-mono font-semibold">{r.new_price !== null ? fmtCurrencyTR(r.new_price) : '-'}</td>
                      <td className="px-2 py-2 text-right font-mono">{r.price_diff !== null ? fmtCurrencyTR(r.price_diff) : '-'}</td>
                      <td className="px-2 py-2"><Badge variant="warning">{CHANGE_TYPE_LABELS[r.change_type]}</Badge></td>
                      <td className="px-2 py-2"><Badge variant="outline">{r.review_status}</Badge></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subMenu === 'excel-pdf-aktarma' && (
        <PozImportPanel
          sources={sources}
          positions={positions}
          defaultSourceId={importDefaultSourceId}
          userName={userName}
          onImported={() => { void loadAll(); setSubMenu('guncelleme-merkezi'); }}
          onNotify={notify}
        />
      )}

      {subMenu === 'degisiklik-gecmisi' && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
              <tr>
                <th className="px-3 py-2">Tarih</th>
                <th className="px-3 py-2">Poz No</th>
                <th className="px-3 py-2">İşlem</th>
                <th className="px-3 py-2">Özet</th>
                <th className="px-3 py-2">Kullanıcı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {logs.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">Henüz değişiklik kaydı yok.</td></tr>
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
      )}

      {subMenu === 'poz-arsivi' && (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
              <tr>
                <th className="px-3 py-2">Poz Kodu</th>
                <th className="px-3 py-2">Açıklama</th>
                <th className="px-3 py-2">Kaynak / Yıl</th>
                <th className="px-3 py-2 text-right">Fiyat</th>
                <th className="px-3 py-2 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {archivedPositions.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">Arşivde poz bulunmuyor.</td></tr>
              ) : (
                archivedPositions.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono text-zinc-400">{p.poz_no}</td>
                    <td className="px-3 py-2">{p.name}</td>
                    <td className="px-3 py-2">{p.source_institution} • {p.source_year}</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtCurrencyTR(p.unit_price, p.currency)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="outline" size="sm" onClick={() => void restorePosition(p)} className="h-7 text-[11px] gap-1">
                        <RotateCcw className="h-3 w-3" /> Geri Al
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Poz Detay Modalı */}
      {detailPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <h3 className="text-sm font-bold text-amber-400">{detailPos.poz_no} — {detailPos.name}</h3>
              <button onClick={() => setDetailPos(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['genel', 'Genel Bilgiler'],
                ['analiz', 'Analiz'],
                ['fiyat', `Fiyat Geçmişi (${detailPriceVersions.length})`],
                ['tarif', 'Teknik Tarif'],
                ['belge', 'Belgeler'],
                ['kullanim', `Projelerde Kullanım (${detailUsage.length})`],
              ] as const).map(([k, label]) => (
                <button key={k} onClick={() => setDetailTab(k)} className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${detailTab === k ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                  {label}
                </button>
              ))}
            </div>
            {detailTab === 'genel' && (
              <div className="grid grid-cols-2 gap-2">
                <div>Kaynak: <strong>{detailPos.source_institution}</strong></div>
                <div>Yıl / Dönem: <strong>{detailPos.source_year} / {detailPos.publication_period || 'yillik'}</strong></div>
                <div>Grup: <strong>{detailPos.main_group}</strong></div>
                <div>Birim: <strong>{detailPos.unit}</strong></div>
                <div>Birim Fiyat: <strong className="font-mono text-emerald-400">{fmtCurrencyTR(detailPos.unit_price, detailPos.currency)}</strong></div>
                <div>Proje Bağlamı: <strong>{projectName || projectId || '-'}</strong></div>
              </div>
            )}
            {detailTab === 'tarif' && <div className="rounded bg-zinc-950 p-3 text-zinc-300">{detailPos.technical_spec || 'Teknik tarif girilmemiş.'}</div>}
            {detailTab === 'analiz' && (
              <div className="grid grid-cols-2 gap-2">
                <div>Malzeme: {detailPos.materials_info || '-'}</div>
                <div>İşçilik: {detailPos.labor_info || '-'}</div>
                <div>Makine: {detailPos.machinery_info || '-'}</div>
                <div>Nakliye: {detailPos.transport_info || '-'}</div>
              </div>
            )}
            {detailTab === 'fiyat' && (
              <div className="max-h-48 overflow-y-auto divide-y divide-zinc-800">
                {detailPriceVersions.length === 0 ? <div className="py-4 text-zinc-500">Versiyon kaydı yok.</div> : detailPriceVersions.map((v) => (
                  <div key={v.id} className="flex justify-between py-2">
                    <span>{v.price_year} ({fmtDateTR(v.effective_date)}) — {v.source_note}</span>
                    <span className="font-mono font-semibold">{fmtCurrencyTR(v.unit_price)}</span>
                  </div>
                ))}
              </div>
            )}
            {detailTab === 'belge' && <div className="py-4 text-zinc-500">{detailPos.source_document || 'Ekli doküman yok.'}</div>}
            {detailTab === 'kullanim' && (
              <div className="max-h-48 overflow-y-auto divide-y divide-zinc-800">
                {detailUsage.length === 0 ? <div className="py-4 text-zinc-500">Kullanım geçmişi kaydı yok.</div> : detailUsage.map((u) => (
                  <div key={u.id} className="flex justify-between py-2">
                    <span>{u.project_name} ({u.budget_version_label})</span>
                    <span className="font-mono">{u.used_qty} × {fmtCurrencyTR(u.used_unit_price)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end pt-2"><Button variant="outline" size="sm" onClick={() => setDetailPos(null)}>Kapat</Button></div>
          </div>
        </div>
      )}

      {/* Kaynak Durum Şeridi */}
      <div className="flex flex-wrap gap-2 pt-1">
        {sources.map((s) => (
          <div key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 px-2.5 py-1 text-[10px]">
            <span className={`h-1.5 w-1.5 rounded-full ${s.connection_status === 'son_kontrol_basarili' || s.connection_status === 'bagli' ? 'bg-emerald-500' : s.connection_status === 'lisans_gerekiyor' ? 'bg-rose-500' : s.connection_status === 'yeni_yayin_bulundu' ? 'bg-amber-400' : 'bg-zinc-500'}`} />
            <span className="font-semibold">{s.short_name || s.code}:</span>
            <span className="text-zinc-400">{SOURCE_STATUS_LABELS[s.connection_status]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
