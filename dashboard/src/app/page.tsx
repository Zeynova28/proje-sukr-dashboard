'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  Building2,
  Upload,
  Plus,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  Layers,
  HardHat,
  Download,
  RefreshCw,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase, Project, Block, WorkItem, ProgressEntry, Contract } from '@/lib/supabase';
import { parseConstructionExcel } from '@/lib/excelParser';

export default function ConstructionDashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [progressEntries, setProgressEntries] = useState<ProgressEntry[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'matrix' | 'contracts'>('overview');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Projeleri yükle
  const fetchProjects = async () => {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      setProjects(data);
      if (data.length > 0 && !selectedProjectId) {
        setSelectedProjectId(data[0].id);
      }
    }
  };

  // Seçili projenin detaylarını yükle
  const fetchProjectDetails = async (projectId: string) => {
    setLoading(true);
    const [bRes, wRes, pRes, cRes] = await Promise.all([
      supabase.from('blocks').select('*').eq('project_id', projectId).order('sort_order'),
      supabase.from('work_items').select('*').eq('project_id', projectId).order('sort_order'),
      supabase.from('progress_entries').select('*').eq('project_id', projectId),
      supabase.from('contracts').select('*').eq('project_id', projectId),
    ]);

    if (bRes.data) {
      setBlocks(bRes.data);
      if (bRes.data.length > 0) setSelectedBlockId(bRes.data[0].id);
    }
    if (wRes.data) setWorkItems(wRes.data);
    if (pRes.data) setProgressEntries(pRes.data);
    if (cRes.data) setContracts(cRes.data);
    setLoading(false);
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      fetchProjectDetails(selectedProjectId);
    }
  }, [selectedProjectId]);

  // Excel (.xlsm / .xlsx) Yükleme ve Supabase'e Kaydetme
  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setStatusMsg('Excel dosyası analiz ediliyor ve veritabanına aktarılıyor...');

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseConstructionExcel(buffer, file.name);

      // 1. Proje oluştur
      const { data: projData, error: projErr } = await supabase
        .from('projects')
        .insert({ name: parsed.projectName, status: 'active' })
        .select()
        .single();

      if (projErr || !projData) throw projErr;
      const projectId = projData.id;

      // 2. İmalat kalemlerini ekle
      const workItemMap = new Map<string, string>();
      if (parsed.workItemNames.length > 0) {
        const wiPayload = parsed.workItemNames.map((name, idx) => ({
          project_id: projectId,
          name,
          sort_order: idx,
        }));
        const { data: wiData } = await supabase.from('work_items').insert(wiPayload).select();
        wiData?.forEach((wi) => workItemMap.set(wi.name, wi.id));
      }

      // 3. Blokları ekle ve ilerlemeleri kaydet
      for (let bIdx = 0; bIdx < parsed.blocks.length; bIdx++) {
        const b = parsed.blocks[bIdx];
        const { data: bData } = await supabase
          .from('blocks')
          .insert({
            project_id: projectId,
            name: b.name,
            floors: b.floors,
            sort_order: bIdx,
          })
          .select()
          .single();

        if (bData) {
          const entries: any[] = [];
          for (const item of b.items) {
            const wiId = workItemMap.get(item.name);
            if (!wiId) continue;
            for (const [floorName, rate] of Object.entries(item.floorRates)) {
              entries.push({
                project_id: projectId,
                block_id: bData.id,
                work_item_id: wiId,
                floor_name: floorName,
                completion_rate: rate,
              });
            }
          }
          if (entries.length > 0) {
            await supabase.from('progress_entries').insert(entries);
          }
        }
      }

      // 4. Sözleşmeleri ekle
      if (parsed.contracts.length > 0) {
        await supabase.from('contracts').insert(
          parsed.contracts.map((c) => ({
            project_id: projectId,
            contractor_name: c.contractor_name,
            scope: c.scope,
            status: c.status,
          }))
        );
      }

      setStatusMsg(
        `Başarılı! "${parsed.projectName}" projesi (${parsed.blocks.length} blok, ${parsed.workItemNames.length} imalat kalemi, ${parsed.contracts.length} sözleşme) aktarıldı.`
      );
      await fetchProjects();
      setSelectedProjectId(projectId);
    } catch (err: any) {
      const msg = err?.message || err?.error_description || (typeof err === 'object' ? JSON.stringify(err) : String(err));
      console.error('Excel yükleme hatası:', msg, err);
      setStatusMsg(`Hata: ${msg || 'Excel yüklenemedi.'}`);
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  // Yeni Standart Proje Şablonu Oluştur
  const handleCreateTemplateProject = async () => {
    const name = prompt('Yeni İnşaat Projesi Adı:');
    if (!name) return;
    setLoading(true);
    const { data: proj } = await supabase.from('projects').insert({ name }).select().single();
    if (proj) {
      await supabase.from('blocks').insert([
        { project_id: proj.id, name: 'A BLOK', floors: ['BODRUM', 'ZEMİN', '1.KAT', '2.KAT', 'ÇATI'], sort_order: 0 },
        { project_id: proj.id, name: 'B BLOK', floors: ['BODRUM', 'ZEMİN', '1.KAT', '2.KAT', 'ÇATI'], sort_order: 1 },
      ]);
      await supabase.from('work_items').insert([
        { project_id: proj.id, name: 'TUĞLA DUVAR', sort_order: 0 },
        { project_id: proj.id, name: 'CEPHE KARA SIVA', sort_order: 1 },
        { project_id: proj.id, name: 'MANTOLAMA', sort_order: 2 },
        { project_id: proj.id, name: 'ELEKTRİK DAİRE İÇİ BORULAMA', sort_order: 3 },
      ]);
      await fetchProjects();
      setSelectedProjectId(proj.id);
    }
    setLoading(false);
  };

  // Hücre ilerleme oranını güncelle (0 -> 0.5 -> 1 -> 0)
  const toggleProgressCell = async (blockId: string, workItemId: string, floorName: string, currentRate: number) => {
    if (!selectedProjectId) return;
    const nextRate = currentRate === 0 ? 0.5 : currentRate < 1 ? 1 : 0;

    const existing = progressEntries.find(
      (p) => p.block_id === blockId && p.work_item_id === workItemId && p.floor_name === floorName
    );

    if (existing) {
      await supabase
        .from('progress_entries')
        .update({ completion_rate: nextRate })
        .eq('id', existing.id);
      setProgressEntries((prev) =>
        prev.map((p) => (p.id === existing.id ? { ...p, completion_rate: nextRate } : p))
      );
    } else {
      const { data } = await supabase
        .from('progress_entries')
        .insert({
          project_id: selectedProjectId,
          block_id: blockId,
          work_item_id: workItemId,
          floor_name: floorName,
          completion_rate: nextRate,
        })
        .select()
        .single();
      if (data) setProgressEntries((prev) => [...prev, data]);
    }
  };

  // Standart Excel Dışa Aktar
  const handleExportExcel = () => {
    const project = projects.find((p) => p.id === selectedProjectId);
    if (!project) return;
    const wb = XLSX.utils.book_new();

    blocks.forEach((b) => {
      const header = ['İMALAT AÇIKLAMASI', ...b.floors, 'ORTALAMA İLERLEME'];
      const rows = workItems.map((wi) => {
        const rates = b.floors.map((fl) => {
          const entry = progressEntries.find(
            (p) => p.block_id === b.id && p.work_item_id === wi.id && p.floor_name === fl
          );
          return entry ? entry.completion_rate : 0;
        });
        const avg = rates.length ? rates.reduce((a, c) => a + c, 0) / rates.length : 0;
        return [wi.name, ...rates, Number((avg * 100).toFixed(1)) + '%'];
      });
      const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
      XLSX.utils.book_append_sheet(wb, ws, b.name.slice(0, 31));
    });

    XLSX.writeFile(wb, `${project.name}_Standart_Rapor.xlsx`);
  };

  // Hesaplamalar
  const blockStats = useMemo(() => {
    return blocks.map((b) => {
      const entries = progressEntries.filter((p) => p.block_id === b.id);
      const avg = entries.length
        ? entries.reduce((sum, e) => sum + Number(e.completion_rate), 0) / entries.length
        : 0;
      return { ...b, progress: Math.round(avg * 100) };
    });
  }, [blocks, progressEntries]);

  const overallProgress = useMemo(() => {
    if (blockStats.length === 0) return 0;
    return Math.round(blockStats.reduce((sum, b) => sum + b.progress, 0) / blockStats.length);
  }, [blockStats]);

  const selectedBlock = blocks.find((b) => b.id === selectedBlockId);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Üst Başlık */}
      <header className="bg-slate-900 text-white border-b border-slate-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <HardHat className="w-7 h-7 text-amber-400" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">Şantiye & Proje Yönetim Paneli</h1>
              <p className="text-xs text-slate-400">Çok Projeli Standart İmalat ve İlerleme Sistemi</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedProjectId || ''}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-sm rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {projects.length === 0 && <option value="">Henüz proje yok</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              onClick={handleCreateTemplateProject}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-sm px-3 py-2 rounded-lg border border-slate-700 transition"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              Yeni Proje
            </button>

            <label className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-sm px-3.5 py-2 rounded-lg cursor-pointer transition">
              <Upload className="w-4 h-4" />
              Excel Yükle (.xlsm/.xlsx)
              <input type="file" accept=".xlsm,.xlsx,.xls" onChange={handleExcelUpload} className="hidden" />
            </label>

            {selectedProjectId && (
              <button
                onClick={handleExportExcel}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm px-3 py-2 rounded-lg transition"
              >
                <Download className="w-4 h-4" />
                Excel İndir
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {statusMsg && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-lg text-sm flex items-center justify-between">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="text-xs underline">
              Kapat
            </button>
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin" />
            Veriler işleniyor...
          </div>
        )}

        {/* KPI Kartları */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
              <span>Genel İlerleme</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">%{overallProgress}</div>
            <div className="mt-2 w-full bg-slate-100 h-2 rounded-full overflow-hidden">
              <div className="bg-emerald-500 h-full transition-all" style={{ width: `${overallProgress}%` }} />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
              <span>Blok / Alan Sayısı</span>
              <Building2 className="w-4 h-4 text-blue-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{blocks.length}</div>
            <p className="mt-1 text-xs text-slate-400">Aktif takip edilen alan</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
              <span>İmalat Kalemi</span>
              <Layers className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{workItems.length}</div>
            <p className="mt-1 text-xs text-slate-400">Standart iş kalemi</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
              <span>Sözleşmeler</span>
              <FileSpreadsheet className="w-4 h-4 text-purple-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{contracts.length}</div>
            <p className="mt-1 text-xs text-slate-400">
              {contracts.filter((c) => c.status === 'completed').length} yapılan /{' '}
              {contracts.filter((c) => c.status === 'remaining').length} kalan
            </p>
          </div>
        </div>

        {/* Sekmeler */}
        <div className="flex gap-2 border-b border-slate-200">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              activeTab === 'overview'
                ? 'border-amber-500 text-amber-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Blok Bazlı İlerleme
          </button>
          <button
            onClick={() => setActiveTab('matrix')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              activeTab === 'matrix'
                ? 'border-amber-500 text-amber-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Blok × Kat İmalat Matrisi
          </button>
          <button
            onClick={() => setActiveTab('contracts')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              activeTab === 'contracts'
                ? 'border-amber-500 text-amber-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Sözleşmeler & Taşeronlar
          </button>
        </div>

        {/* Sekme İçerikleri */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {blockStats.length === 0 ? (
              <div className="col-span-full bg-white p-10 rounded-xl border border-dashed border-slate-300 text-center text-slate-500">
                Başlamak için sağ üstten <strong>Excel Yükle (.xlsm/.xlsx)</strong> butonuna tıklayarak{' '}
                <code>PROJE-Yönetim+Programı.xlsm</code> dosyanızı yükleyin veya <strong>Yeni Proje</strong> oluşturun.
              </div>
            ) : (
              blockStats.map((b) => (
                <div
                  key={b.id}
                  onClick={() => {
                    setSelectedBlockId(b.id);
                    setActiveTab('matrix');
                  }}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-amber-400 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-slate-800">{b.name}</h3>
                    <span className="text-sm font-bold text-amber-600">%{b.progress}</span>
                  </div>
                  <div className="mt-3 w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                    <div className="bg-amber-500 h-full transition-all" style={{ width: `${b.progress}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-slate-400">{b.floors.length} kat / bölüm</p>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'matrix' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-slate-600">Blok Seçin:</span>
                <select
                  value={selectedBlockId || ''}
                  onChange={(e) => setSelectedBlockId(e.target.value)}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                >
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs text-slate-500">
                İpucu: Hücrelere tıklayarak ilerleme durumunu (%0 → %50 → %100) güncelleyebilirsiniz.
              </span>
            </div>

            {selectedBlock && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-semibold sticky left-0 bg-slate-100 min-w-[220px]">
                        İmalat Kalemi
                      </th>
                      {selectedBlock.floors.map((fl) => (
                        <th key={fl} className="px-3 py-3 text-center font-semibold min-w-[90px]">
                          {fl}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workItems.map((wi) => (
                      <tr key={wi.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-800 sticky left-0 bg-white border-r border-slate-100">
                          {wi.name}
                        </td>
                        {selectedBlock.floors.map((fl) => {
                          const entry = progressEntries.find(
                            (p) =>
                              p.block_id === selectedBlock.id &&
                              p.work_item_id === wi.id &&
                              p.floor_name === fl
                          );
                          const rate = entry ? Number(entry.completion_rate) : 0;
                          const pct = Math.round(rate * 100);
                          const bgClass =
                            pct === 100
                              ? 'bg-emerald-100 text-emerald-800'
                              : pct > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-400';
                          return (
                            <td key={fl} className="px-2 py-2 text-center">
                              <button
                                onClick={() => toggleProgressCell(selectedBlock.id, wi.id, fl, rate)}
                                className={`w-full py-1 rounded font-semibold transition ${bgClass}`}
                              >
                                %{pct}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'contracts' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Firma / Taşeron</th>
                  <th className="px-4 py-3">Sözleşme Kapsamı</th>
                  <th className="px-4 py-3">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contracts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                      Bu projede kayıtlı sözleşme bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  contracts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-800">{c.contractor_name}</td>
                      <td className="px-4 py-3 text-slate-600">{c.scope}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            c.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {c.status === 'completed' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Yapılan
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" /> Kalan
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
