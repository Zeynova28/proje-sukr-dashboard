'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2, Upload, Plus, FileSpreadsheet, CheckCircle2, Clock, Layers, HardHat,
  Download, RefreshCw, Trash2, CalendarDays, ClipboardList,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  supabase, fetchAll, Project, Block, WorkItem, ProgressEntry, Contract, BlockNote, WeeklySnapshot,
} from '@/lib/supabase';
import { parseConstructionExcel } from '@/lib/excelParser';
import { importProject, splitProjects } from '@/lib/importProject';

type Tab = 'overview' | 'matrix' | 'weekly' | 'contracts';

const pct = (v: number) => `%${(v * 100).toFixed(1)}`;

export default function ConstructionDashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [notes, setNotes] = useState<BlockNote[]>([]);
  const [snapshots, setSnapshots] = useState<WeeklySnapshot[]>([]);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchProjects = useCallback(async (selectId?: string) => {
    const { data, error } = await supabase.from('projects').select('*').order('created_at', { ascending: true });
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    setProjects(data ?? []);
    setProjectId((cur) => selectId ?? (cur && data?.some((p) => p.id === cur) ? cur : data?.[0]?.id ?? null));
  }, []);

  const fetchDetails = useCallback(async (pid: string) => {
    setLoading(true);
    try {
      const [b, w, e, c, n, s] = await Promise.all([
        fetchAll<Block>('blocks', pid, 'sort_order'),
        fetchAll<WorkItem>('work_items', pid, 'sort_order'),
        fetchAll<ProgressEntry>('progress_entries', pid),
        fetchAll<Contract>('contracts', pid, 'created_at'),
        fetchAll<BlockNote>('block_notes', pid, 'created_at'),
        fetchAll<WeeklySnapshot>('weekly_snapshots', pid, 'snapshot_date'),
      ]);
      setBlocks(b);
      setWorkItems(w);
      setEntries(e);
      setContracts(c);
      setNotes(n);
      setSnapshots(s);
      setBlockId(b[0]?.id ?? null);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchProjects(); }, [fetchProjects]);
  useEffect(() => { if (projectId) fetchDetails(projectId); }, [projectId, fetchDetails]);

  // ---------- Excel içe aktarma ----------
  const handleExcelUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setStatusMsg('Excel dosyası analiz ediliyor...');
    try {
      const parsed = parseConstructionExcel(await file.arrayBuffer(), file.name);
      let lastId = '';
      for (const p of splitProjects(parsed)) lastId = await importProject(supabase, p.name, p, setStatusMsg);
      setStatusMsg(`Başarılı! "${parsed.projectName}" aktarıldı (${parsed.blocks.length} blok/alan, ${parsed.contracts.length} sözleşme).`);
      await fetchProjects(lastId);
    } catch (err) {
      const e = err as { message?: string };
      console.error('Excel yükleme hatası:', e);
      setStatusMsg(`Hata: ${e?.message ?? JSON.stringify(err)}`);
    } finally {
      setLoading(false);
      ev.target.value = '';
    }
  };

  const handleCreateTemplateProject = async () => {
    const name = prompt('Yeni İnşaat Projesi Adı:');
    if (!name) return;
    setLoading(true);
    const floors = ['BODRUM KAT', 'ZEMİN KAT', '1.KAT', '2.KAT', 'ÇATI KATI'];
    const items = ['TUĞLA DUVAR', 'CEPHE KARA SIVA', 'MANTOLAMA', 'ELEKTRİK DAİRE İÇİ BORULAMA', 'MEKANİK TESİSAT', 'ŞAP', 'SATEN ALÇI', 'BOYA'];
    try {
      const id = await importProject(supabase, name, {
        blocks: ['A BLOK', 'B BLOK'].map((bn) => ({
          name: bn, floors,
          items: items.map((it) => ({ name: it, category: null, weight: 1, floorRates: Object.fromEntries(floors.map((f) => [f, 0])) })),
        })),
        contracts: [], notes: [], snapshots: [],
      });
      await fetchProjects(id);
    } catch (err) {
      setStatusMsg(`Hata: ${(err as Error).message}`);
    }
    setLoading(false);
  };

  const handleDeleteProject = async () => {
    const p = projects.find((x) => x.id === projectId);
    if (!p || !confirm(`"${p.name}" projesi ve tüm verileri silinsin mi?`)) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) return setStatusMsg(`Hata: ${error.message}`);
    setStatusMsg(`"${p.name}" silindi.`);
    setProjectId(null);
    fetchProjects();
  };

  // ---------- Hücre güncelleme (0 → %50 → %100 → 0) ----------
  const toggleCell = async (entry: ProgressEntry | undefined, bId: string, wiId: string, floor: string) => {
    if (!projectId) return;
    const cur = entry ? Number(entry.completion_rate) : 0;
    const next = cur === 0 ? 0.5 : cur < 1 ? 1 : 0;
    if (entry) {
      setEntries((prev) => prev.map((p) => (p.id === entry.id ? { ...p, completion_rate: next } : p)));
      const { error } = await supabase.from('progress_entries').update({ completion_rate: next }).eq('id', entry.id);
      if (error) setStatusMsg(`Hata: ${error.message}`);
    } else {
      const wi = workItems.find((w) => w.id === wiId);
      const { data, error } = await supabase
        .from('progress_entries')
        .insert({ project_id: projectId, block_id: bId, work_item_id: wiId, floor_name: floor, completion_rate: next, weight: wi?.weight ?? 1 })
        .select().single();
      if (error) setStatusMsg(`Hata: ${error.message}`);
      if (data) setEntries((prev) => [...prev, data]);
    }
  };

  // ---------- Hesaplamalar (Excel ile aynı: ağırlıklı ortalama) ----------
  const entryIndex = useMemo(() => {
    const m = new Map<string, ProgressEntry>();
    entries.forEach((e) => m.set(`${e.block_id}|${e.work_item_id}|${e.floor_name}`, e));
    return m;
  }, [entries]);

  const blockStats = useMemo(() => {
    return blocks.map((b) => {
      let done = 0, total = 0;
      entries.forEach((e) => {
        if (e.block_id !== b.id) return;
        const w = Number(e.weight ?? 1);
        total += w;
        done += w * Number(e.completion_rate);
      });
      return { ...b, progress: total ? done / total : 0, total };
    });
  }, [blocks, entries]);

  const overall = useMemo(() => {
    const t = blockStats.reduce((s, b) => s + b.total, 0);
    return t ? blockStats.reduce((s, b) => s + b.progress * b.total, 0) / t : 0;
  }, [blockStats]);

  const selectedBlock = blocks.find((b) => b.id === blockId);
  const blockItems = useMemo(() => {
    if (!selectedBlock) return [];
    const ids = new Set(entries.filter((e) => e.block_id === selectedBlock.id).map((e) => e.work_item_id));
    return workItems.filter((w) => ids.has(w.id));
  }, [selectedBlock, entries, workItems]);

  // ---------- Excel dışa aktarma ----------
  const handleExportExcel = () => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    const wb = XLSX.utils.book_new();
    const summary = [['BLOK / ALAN', 'İLERLEME (%)'], ...blockStats.map((b) => [b.name, +(b.progress * 100).toFixed(1)]), ['GENEL', +(overall * 100).toFixed(1)]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'ÖZET');
    blocks.forEach((b) => {
      const ids = new Set(entries.filter((e) => e.block_id === b.id).map((e) => e.work_item_id));
      const rows = workItems.filter((w) => ids.has(w.id)).map((wi) => {
        const rates = b.floors.map((fl) => Number(entryIndex.get(`${b.id}|${wi.id}|${fl}`)?.completion_rate ?? 0));
        const w = Number(entryIndex.get(`${b.id}|${wi.id}|${b.floors[0]}`)?.weight ?? wi.weight);
        return [wi.category ?? '', wi.name, w, ...rates.map((r) => r * 100), +((rates.reduce((a, c) => a + c, 0) / rates.length) * 100).toFixed(1)];
      });
      const ws = XLSX.utils.aoa_to_sheet([['GRUP', 'İMALAT AÇIKLAMASI', 'AĞIRLIK', ...b.floors, 'İLERLEME (%)'], ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, b.name.slice(0, 31));
    });
    XLSX.writeFile(wb, `${project.name}_Standart_Rapor.xlsx`);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Blok Bazlı İlerleme' },
    { id: 'matrix', label: 'Blok × Kat İmalat Matrisi' },
    { id: 'weekly', label: 'Haftalık Karşılaştırma' },
    { id: 'contracts', label: 'Sözleşmeler & Taşeronlar' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white border-b border-slate-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <HardHat className="w-7 h-7 text-amber-400" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">Şantiye & Proje Yönetim Paneli</h1>
              <p className="text-xs text-slate-400">Çok Projeli Standart İmalat ve İlerleme Sistemi</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={projectId ?? ''}
              onChange={(e) => setProjectId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-sm rounded-lg px-3 py-2 text-white max-w-[260px]"
            >
              {projects.length === 0 && <option value="">Henüz proje yok</option>}
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {projectId && (
              <button onClick={handleDeleteProject} title="Projeyi sil" className="p-2 rounded-lg bg-slate-800 border border-slate-700 hover:bg-red-900">
                <Trash2 className="w-4 h-4 text-red-300" />
              </button>
            )}
            <button onClick={handleCreateTemplateProject} className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-sm px-3 py-2 rounded-lg border border-slate-700">
              <Plus className="w-4 h-4 text-amber-400" /> Yeni Proje
            </button>
            <label className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-sm px-3.5 py-2 rounded-lg cursor-pointer">
              <Upload className="w-4 h-4" /> Excel Yükle
              <input type="file" accept=".xlsm,.xlsx,.xls" onChange={handleExcelUpload} className="hidden" />
            </label>
            {projectId && (
              <button onClick={handleExportExcel} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm px-3 py-2 rounded-lg">
                <Download className="w-4 h-4" /> Excel İndir
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {statusMsg && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-lg text-sm flex items-center justify-between gap-4">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="text-xs underline shrink-0">Kapat</button>
          </div>
        )}
        {loading && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin" /> Veriler işleniyor...
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Kpi title="Genel İlerleme (ağırlıklı)" icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />} value={pct(overall)}>
            <div className="mt-2 w-full bg-slate-100 h-2 rounded-full overflow-hidden">
              <div className="bg-emerald-500 h-full" style={{ width: `${overall * 100}%` }} />
            </div>
          </Kpi>
          <Kpi title="Blok / Alan" icon={<Building2 className="w-4 h-4 text-blue-500" />} value={String(blocks.length)} sub="Aktif takip edilen alan" />
          <Kpi title="İmalat Kalemi" icon={<Layers className="w-4 h-4 text-amber-500" />} value={String(workItems.length)} sub={`${entries.length} ilerleme kaydı`} />
          <Kpi title="Sözleşmeler" icon={<FileSpreadsheet className="w-4 h-4 text-purple-500" />} value={String(contracts.length)}
            sub={`${contracts.filter((c) => c.status === 'completed').length} yapılan / ${contracts.filter((c) => c.status === 'remaining').length} kalan`} />
        </div>

        <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${tab === t.id ? 'border-amber-500 text-amber-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {blockStats.length === 0 ? (
              <div className="col-span-full bg-white p-10 rounded-xl border border-dashed border-slate-300 text-center text-slate-500">
                Henüz veri yok. Sağ üstten <strong>Excel Yükle</strong> ile dosyanızı yükleyin veya <strong>Yeni Proje</strong> oluşturun.
              </div>
            ) : (
              blockStats.map((b) => {
                const bn = notes.filter((n) => n.block_id === b.id);
                const color = b.progress >= 0.75 ? 'bg-emerald-500' : b.progress >= 0.4 ? 'bg-amber-500' : 'bg-rose-500';
                return (
                  <div key={b.id} onClick={() => { setBlockId(b.id); setTab('matrix'); }}
                    className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-amber-400 cursor-pointer">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-slate-800">{b.name}</h3>
                      <span className="text-sm font-bold text-slate-700">{pct(b.progress)}</span>
                    </div>
                    <div className="mt-3 w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                      <div className={`${color} h-full`} style={{ width: `${b.progress * 100}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{b.floors.length} kat / bölüm</p>
                    {bn.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-1">
                        {bn.filter((n) => n.note_type === 'ongoing').slice(0, 3).map((n) => (
                          <div key={n.id} className="text-emerald-700">● {n.content}</div>
                        ))}
                        {bn.filter((n) => n.note_type === 'planned').slice(0, 3).map((n) => (
                          <div key={n.id} className="text-slate-500">○ Planlanan: {n.content}</div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'matrix' && selectedBlock && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-slate-600">Blok:</span>
                <select value={blockId ?? ''} onChange={(e) => setBlockId(e.target.value)} className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm">
                  {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <span className="text-sm font-semibold text-amber-600">{pct(blockStats.find((b) => b.id === blockId)?.progress ?? 0)}</span>
              </div>
              <span className="text-xs text-slate-500">Hücreye tıklayın: %0 → %50 → %100</span>
            </div>
            <div className="overflow-x-auto max-h-[70vh]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 sticky left-0 bg-slate-100 min-w-[240px]">İmalat Kalemi</th>
                    <th className="px-2 py-3 text-center">Ağırlık</th>
                    {selectedBlock.floors.map((fl) => <th key={fl} className="px-3 py-3 text-center min-w-[90px]">{fl}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {blockItems.map((wi, i) => {
                    const showCat = wi.category && wi.category !== blockItems[i - 1]?.category;
                    const w = entryIndex.get(`${selectedBlock.id}|${wi.id}|${selectedBlock.floors[0]}`)?.weight ?? wi.weight;
                    return (
                      <React.Fragment key={wi.id}>
                        {showCat && (
                          <tr className="bg-slate-50"><td colSpan={selectedBlock.floors.length + 2} className="px-4 py-2 font-bold text-slate-600">{wi.category}</td></tr>
                        )}
                        <tr className="hover:bg-slate-50">
                          <td className="px-4 py-2 font-medium text-slate-800 sticky left-0 bg-white border-r border-slate-100">{wi.name}</td>
                          <td className="px-2 py-2 text-center text-slate-500">{Number(w)}</td>
                          {selectedBlock.floors.map((fl) => {
                            const e = entryIndex.get(`${selectedBlock.id}|${wi.id}|${fl}`);
                            const p = Math.round(Number(e?.completion_rate ?? 0) * 100);
                            const cls = p === 100 ? 'bg-emerald-100 text-emerald-800' : p > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400';
                            return (
                              <td key={fl} className="px-2 py-1.5 text-center">
                                <button onClick={() => toggleCell(e, selectedBlock.id, wi.id, fl)} className={`w-full py-1 rounded font-semibold ${cls}`}>%{p}</button>
                              </td>
                            );
                          })}
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'weekly' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2 text-sm font-medium text-slate-700">
              <CalendarDays className="w-4 h-4" /> Haftalık İlerleme Karşılaştırması (Excel kayıtları + güncel durum)
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Blok / Alan</th>
                  {snapshots.map((s) => <th key={s.id} className="px-4 py-3 text-right">{new Date(s.snapshot_date).toLocaleDateString('tr-TR')}</th>)}
                  <th className="px-4 py-3 text-right">Güncel</th>
                  <th className="px-4 py-3 text-right">Fark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {blockStats.map((b) => {
                  const last = [...snapshots].sort((a, c) => a.snapshot_date.localeCompare(c.snapshot_date)).at(-1);
                  const prev = last?.block_breakdown[b.name];
                  const diff = prev !== undefined ? b.progress - prev : null;
                  return (
                    <tr key={b.id}>
                      <td className="px-4 py-2 font-medium">{b.name}</td>
                      {snapshots.map((s) => <td key={s.id} className="px-4 py-2 text-right text-slate-500">{s.block_breakdown[b.name] !== undefined ? pct(s.block_breakdown[b.name]) : '—'}</td>)}
                      <td className="px-4 py-2 text-right font-semibold">{pct(b.progress)}</td>
                      <td className={`px-4 py-2 text-right ${diff === null ? 'text-slate-300' : diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {diff === null ? '—' : `${diff >= 0 ? '+' : ''}${(diff * 100).toFixed(1)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {snapshots.length === 0 && <p className="p-6 text-center text-slate-400 text-sm">Bu projede haftalık kayıt yok.</p>}
          </div>
        )}

        {tab === 'contracts' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
                <tr><th className="px-4 py-3">Firma / Taşeron</th><th className="px-4 py-3">Sözleşme Kapsamı</th><th className="px-4 py-3">Durum</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contracts.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-400"><ClipboardList className="w-5 h-5 inline mr-1" />Kayıtlı sözleşme yok.</td></tr>
                ) : contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800">{c.contractor_name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.scope}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${c.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {c.status === 'completed' ? <><CheckCircle2 className="w-3 h-3" /> Yapılan</> : <><Clock className="w-3 h-3" /> Kalan</>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

function Kpi({ title, icon, value, sub, children }: { title: string; icon: React.ReactNode; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase"><span>{title}</span>{icon}</div>
      <div className="mt-2 text-3xl font-bold text-slate-900">{value}</div>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
      {children}
    </div>
  );
}
