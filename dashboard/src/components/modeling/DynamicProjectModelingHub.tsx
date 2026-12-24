'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ProjectTemplatesLibrary } from '@/components/templates/ProjectTemplatesLibrary';
import {
  buildStructureTree,
  DEFAULT_PROJECT_TEMPLATES,
  DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE,
  DEFAULT_STRUCTURE_NODE_TYPES,
  detectStructureCycle,
  exportStructureTsv,
  type StructureNode,
  type StructureTreeNode,
} from '@/lib/projectModelingEngine';
import {
  DEFAULT_WORK_CATALOG_ITEMS,
  DEFAULT_WORK_CATEGORIES,
  DEFAULT_WORK_UNITS,
  type TrackingMethod,
  type WeightMethod,
  type WorkPackage,
} from '@/lib/workBreakdownEngine';
import type { WorkPackageLocation } from '@/lib/mappingEngine';
import {
  buildBlockFloorMatrixView,
  computeProjectWeightedProgress,
  exportProgressMatrixCsv,
  type WorkProgressEntry,
} from '@/lib/progressControlEngine';

type HubTab = 'templates' | 'tree' | 'catalog' | 'mapping' | 'map' | 'field';
type MapViewMode = 'matrix' | 'hierarchy' | 'mahal' | 'metraj' | 'calendar';

interface Props {
  projectId: string | null;
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function DynamicProjectModelingHub({ projectId }: Props) {
  const [activeTab, setActiveTab] = useState<HubTab>('templates');
  const [mapView, setMapView] = useState<MapViewMode>('matrix');
  const [templateSectorFilter, setTemplateSectorFilter] = useState<string>('tumu');
  const [templateSearch, setTemplateSearch] = useState<string>('');
  const [autoModelingCode, setAutoModelingCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [nodes, setNodes] = useState<StructureNode[]>([]);
  const [packages, setPackages] = useState<WorkPackage[]>([]);
  const [locations, setLocations] = useState<WorkPackageLocation[]>([]);
  const [entries, setEntries] = useState<WorkProgressEntry[]>([]);
  const [weightMode, setWeightMode] = useState<WeightMethod>('quantity');
  const [selectedMahalId, setSelectedMahalId] = useState<string>('');
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);

  // Blok/Kat Üreteci Formu
  const [blockForm, setBlockForm] = useState({
    blockName: 'A Blok',
    blockCode: 'A',
    basementCount: 2,
    hasGroundFloor: true,
    normalFloorCount: 5,
    hasMezzanine: false,
    hasTechnicalFloor: false,
    hasRoofFloor: true,
    unitsPerFloor: 2,
    includeDefaultMahals: true,
  });

  // Tekil Yapı / Özel Tür Formu
  const [newNodeForm, setNewNodeForm] = useState({
    parent_id: '',
    node_type_code: 'mahal',
    code: '',
    name: '',
    area_m2: '20',
    mahal_type: 'yasam',
  });
  const [tsvInput, setTsvInput] = useState('');

  // İş Paketi Formu
  const [pkgForm, setPkgForm] = useState({
    category_code: 'betonarme',
    code: 'WP-BET-01',
    name: 'C30 Betonarme İmalatı',
    unit: 'm³',
    tracking_method: 'quantity' as TrackingMethod,
    weight_method: 'quantity' as WeightMethod,
    budget_amount: '500000',
    photo_required: false,
  });

  // Eşleştirme Formu
  const [mapForm, setMapForm] = useState({
    work_package_id: '',
    scope_mode: 'all_project' as 'all_project' | 'subtree',
    root_node_id: '',
    target_node_type: 'mahal',
    target_mahal_type: '',
    exclude_node_id: '',
    default_planned_qty: '25',
    use_node_area: true,
  });
  const [mapPreview, setMapPreview] = useState<{
    affectedCount: number;
    excludedCount: number;
    alreadyMappedCount: number;
    newMappingCount: number;
  } | null>(null);

  // Mobil / Saha Gerçekleşme Formu
  const [fieldForm, setFieldForm] = useState({
    work_package_id: '',
    structure_node_id: '',
    quantity: '10',
    percentage: '50',
    description: '',
    photo_url: '',
  });

  const loadAll = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const headers = await authHeaders();
      const [nRes, cRes, mRes, pRes] = await Promise.all([
        fetch(`/api/modeling/nodes?projectId=${encodeURIComponent(projectId)}`, { headers }),
        fetch(`/api/modeling/catalog?projectId=${encodeURIComponent(projectId)}`, { headers }),
        fetch(`/api/modeling/mappings?projectId=${encodeURIComponent(projectId)}`, { headers }),
        fetch(`/api/modeling/progress?projectId=${encodeURIComponent(projectId)}&weightMode=${weightMode}`, { headers }),
      ]);
      const [nJson, cJson, mJson, pJson] = await Promise.all([nRes.json(), cRes.json(), mRes.json(), pRes.json()]);
      if (nJson.ok) setNodes(nJson.nodes ?? []);
      if (cJson.ok) setPackages(cJson.workPackages ?? []);
      if (mJson.ok) setLocations(mJson.locations ?? []);
      if (pJson.ok) setEntries(pJson.entries ?? []);
    } catch {
      setMessage({ type: 'err', text: 'Modelleme verileri yüklenemedi.' });
    } finally {
      setLoading(false);
    }
  }, [projectId, weightMode]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const tree = useMemo(() => buildStructureTree(nodes), [nodes]);
  const weighted = useMemo(
    () => computeProjectWeightedProgress({ packages, locations, entries, weightMode }),
    [packages, locations, entries, weightMode]
  );
  const matrixRows = useMemo(
    () => buildBlockFloorMatrixView({ nodes, packages, locationSummaries: weighted.locationSummaries }),
    [nodes, packages, weighted.locationSummaries]
  );

  const mahalNodes = useMemo(
    () => nodes.filter((n) => n.node_type_code === 'mahal' || n.node_type_code === 'ortak_alan'),
    [nodes]
  );

  const handleAutoModelTemplate = async (tpl: (typeof DEFAULT_PROJECT_TEMPLATES)[number]) => {
    if (!projectId) return;
    setAutoModelingCode(tpl.code);
    setMessage(null);
    try {
      const headers = await authHeaders();
      let totalCreated = 0;

      if (tpl.suggestedBlocks.length > 0) {
        for (let i = 0; i < tpl.suggestedBlocks.length; i++) {
          const b = tpl.suggestedBlocks[i];
          const res = await fetch('/api/modeling/nodes', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              mode: 'generate_block',
              project_id: projectId,
              sort_order: i + 1,
              block: {
                ...b,
                mahalTemplate: b.mahalTemplate ?? DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE,
              },
            }),
          });
          const json = await res.json();
          if (json.ok) totalCreated += Number(json.createdCount ?? 0);
        }
      } else if (tpl.code === 'yol' || tpl.code === 'altyapi' || tpl.code === 'kopru_sanat') {
        const rootType = tpl.code === 'yol' ? 'guzergah' : tpl.code === 'kopru_sanat' ? 'kopru' : 'altyapi_hatti';
        const res = await fetch('/api/modeling/nodes', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            mode: 'single',
            project_id: projectId,
            parent_id: null,
            node_type_code: rootType,
            code: tpl.code.toUpperCase().slice(0, 6) + '-01',
            name: `${tpl.name} — Ana Hat 1`,
          }),
        });
        const json = await res.json();
        if (json.ok) totalCreated += 1;
      }

      setMessage({
        type: 'ok',
        text: `"${tpl.name}" otomatik modellendi (${totalCreated} yapı öğesi gerçek veritabanına kaydedildi). Tüm alanları Yapı Ağacı'ndan düzenleyebilirsiniz.`,
      });
      await loadAll();
      setActiveTab('tree');
    } catch {
      setMessage({ type: 'err', text: 'Otomatik modelleme sırasında hata oluştu.' });
    } finally {
      setAutoModelingCode(null);
    }
  };

  const handleGenerateBlock = async () => {
    if (!projectId) return;
    setMessage(null);
    const res = await fetch('/api/modeling/nodes', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        mode: 'generate_block',
        project_id: projectId,
        block: {
          blockName: blockForm.blockName,
          blockCode: blockForm.blockCode,
          basementCount: Number(blockForm.basementCount),
          hasGroundFloor: blockForm.hasGroundFloor,
          normalFloorCount: Number(blockForm.normalFloorCount),
          hasMezzanine: blockForm.hasMezzanine,
          hasTechnicalFloor: blockForm.hasTechnicalFloor,
          hasRoofFloor: blockForm.hasRoofFloor,
          unitsPerFloor: Number(blockForm.unitsPerFloor),
          mahalTemplate: blockForm.includeDefaultMahals ? DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE : [],
        },
      }),
    });
    const json = await res.json();
    if (!json.ok) {
      setMessage({ type: 'err', text: json.error || 'Blok oluşturulamadı.' });
      return;
    }
    setMessage({ type: 'ok', text: `${blockForm.blockName} başarıyla oluşturuldu (${json.createdCount} yapı öğesi).` });
    await loadAll();
  };

  const handleAddSingleNode = async () => {
    if (!projectId || !newNodeForm.code.trim() || !newNodeForm.name.trim()) return;
    const res = await fetch('/api/modeling/nodes', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        mode: 'single',
        project_id: projectId,
        parent_id: newNodeForm.parent_id || null,
        node_type_code: newNodeForm.node_type_code,
        code: newNodeForm.code,
        name: newNodeForm.name,
        metadata: { area_m2: Number(newNodeForm.area_m2 || 0), mahal_type: newNodeForm.mahal_type },
      }),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    setMessage({ type: 'ok', text: `${newNodeForm.name} yapı ağacına eklendi.` });
    setNewNodeForm((f) => ({ ...f, code: '', name: '' }));
    await loadAll();
  };

  const handleCloneNode = async (node: StructureNode) => {
    if (!projectId) return;
    const res = await fetch('/api/modeling/nodes', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        mode: 'clone_subtree',
        project_id: projectId,
        source_node_id: node.id,
        target_parent_id: node.parent_id,
        name: `${node.name} (Kopya)`,
        code: `${node.code}_K`,
        copy_work_mappings: false,
        copy_progress_history: false,
      }),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    setMessage({ type: 'ok', text: `${node.name} çoğaltıldı (${json.createdCount} öğe; gerçekleşme geçmişi korundu).` });
    await loadAll();
  };

  const handleSafeDelete = async (node: StructureNode) => {
    const res = await fetch(`/api/modeling/nodes?id=${encodeURIComponent(node.id)}&mode=check`, {
      method: 'DELETE',
      headers: await authHeaders(),
    });
    const json = await res.json();
    if (res.status === 409) {
      const archiveOk = window.confirm(
        `${json.error}\n\nNedenler:\n- ${(json.safety?.reasons || []).join('\n- ')}\n\nSilmek yerine ARŞİVLEMEK ister misiniz?`
      );
      if (archiveOk) {
        await fetch(`/api/modeling/nodes?id=${encodeURIComponent(node.id)}&mode=archive`, {
          method: 'DELETE',
          headers: await authHeaders(),
        });
        setMessage({ type: 'ok', text: `${node.name} güvenle arşivlendi.` });
        await loadAll();
      }
      return;
    }
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    setMessage({ type: 'ok', text: `${node.name} iptal edildi.` });
    await loadAll();
  };

  const handleImportTsv = async () => {
    if (!projectId || !tsvInput.trim()) return;
    const res = await fetch('/api/modeling/nodes', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ mode: 'import_tsv', project_id: projectId, tsv_text: tsvInput }),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error || 'TSV aktarımı başarısız.' });
    setMessage({ type: 'ok', text: `Excel/TSV ile ${json.createdCount} yapı öğesi eklendi.` });
    setTsvInput('');
    await loadAll();
  };

  const handleCreatePackage = async (preset?: (typeof DEFAULT_WORK_CATALOG_ITEMS)[number]) => {
    if (!projectId) return;
    const payload = preset
      ? {
          kind: 'work_package',
          project_id: projectId,
          category_code: preset.categoryCode,
          code: preset.code,
          name: preset.name,
          unit: preset.unit,
          tracking_method: preset.defaultTrackingMethod,
          weight_method: 'quantity',
          manual_weight: preset.defaultWeight,
          photo_required: preset.photoRequired,
          approval_required: preset.inspectionRequired,
        }
      : {
          kind: 'work_package',
          project_id: projectId,
          category_code: pkgForm.category_code,
          code: pkgForm.code,
          name: pkgForm.name,
          unit: pkgForm.unit,
          tracking_method: pkgForm.tracking_method,
          weight_method: pkgForm.weight_method,
          budget_amount: Number(pkgForm.budget_amount || 0),
          photo_required: pkgForm.photo_required,
        };
    const res = await fetch('/api/modeling/catalog', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    setMessage({ type: 'ok', text: `İş paketi eklendi: ${json.item.code} — ${json.item.name}` });
    await loadAll();
  };

  const handleMapping = async (mode: 'preview' | 'apply') => {
    if (!projectId || !mapForm.work_package_id) return;
    const res = await fetch('/api/modeling/mappings', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        mode,
        project_id: projectId,
        work_package_id: mapForm.work_package_id,
        scope_mode: mapForm.scope_mode,
        root_node_id: mapForm.root_node_id || null,
        target_node_type_codes: mapForm.target_node_type ? [mapForm.target_node_type] : undefined,
        target_mahal_types: mapForm.target_mahal_type ? [mapForm.target_mahal_type] : undefined,
        exclude_node_ids: mapForm.exclude_node_id ? [mapForm.exclude_node_id] : undefined,
        default_planned_qty: Number(mapForm.default_planned_qty || 1),
        use_node_area: mapForm.use_node_area,
      }),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    if (mode === 'preview') {
      setMapPreview(json);
    } else {
      setMapPreview(null);
      setMessage({ type: 'ok', text: `${json.createdCount} yeni imalat-konum eşleştirmesi oluşturuldu (hariç: ${json.excludedCount}, mevcut: ${json.alreadyMappedCount}).` });
      await loadAll();
    }
  };

  const handleSubmitProgress = async () => {
    if (!projectId || !fieldForm.work_package_id || !fieldForm.structure_node_id) return;
    const res = await fetch('/api/modeling/progress', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        project_id: projectId,
        work_package_id: fieldForm.work_package_id,
        structure_node_id: fieldForm.structure_node_id,
        quantity: Number(fieldForm.quantity || 0),
        percentage: Number(fieldForm.percentage || 0),
        description: fieldForm.description,
        photo_urls: fieldForm.photo_url.trim() ? [fieldForm.photo_url.trim()] : [],
        status: 'kontrol_bekliyor',
      }),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    setMessage({ type: 'ok', text: 'Gerçekleşme kaydı kontrol kuyruğuna gönderildi (onaylanana kadar proje ilerlemesine eklenmez).' });
    setFieldForm((f) => ({ ...f, description: '' }));
    await loadAll();
  };

  const handleApprovalDecision = async (entryId: string, decision: 'onaylandi' | 'revizyon_gerekli') => {
    const res = await fetch('/api/modeling/progress', {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({ progress_entry_id: entryId, decision }),
    });
    const json = await res.json();
    if (!json.ok) return setMessage({ type: 'err', text: json.error });
    setMessage({ type: 'ok', text: decision === 'onaylandi' ? 'Gerçekleşme onaylandı ve ilerlemeye yansıtıldı.' : 'Revizyon talep edildi.' });
    await loadAll();
  };

  const handleDropOnNode = async (targetNode: StructureNode) => {
    if (!draggedNodeId || draggedNodeId === targetNode.id) return;
    if (detectStructureCycle(nodes, draggedNodeId, targetNode.id)) {
      setMessage({ type: 'err', text: 'Döngüsel taşıma engellendi: Bir yapı kendi alt öğesinin içine taşınamaz.' });
      setDraggedNodeId(null);
      return;
    }
    const res = await fetch('/api/modeling/nodes', {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({ id: draggedNodeId, parent_id: targetNode.id }),
    });
    const json = await res.json();
    setDraggedNodeId(null);
    if (!json.ok) return setMessage({ type: 'err', text: json.error || 'Taşıma başarısız.' });
    setMessage({ type: 'ok', text: `Yapı öğesi "${targetNode.name}" altına taşındı.` });
    await loadAll();
  };

  const handleExportPdf = () => {
    const win = window.open('', '_blank', 'width=1024,height=768');
    if (!win) return;
    const rowsHtml = matrixRows
      .map(
        (r) =>
          `<tr><td>${r.blockName} — ${r.floorName}</td>${packages
            .map((p) => `<td style="text-align:center">%${r.cells[p.id]?.approvedPct ?? 0}</td>`)
            .join('')}</tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>RaumOps İmalat İlerleme Raporu</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;color:#111}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ccc;padding:6px 8px;font-size:12px}th{background:#f3f4f6;text-align:left}</style></head>
      <body><h2>RaumOps — Dinamik Proje İmalat İlerleme Raporu</h2>
      <p><strong>Onaylı Genel İlerleme:</strong> %${weighted.overallApprovedPct} | <strong>Yapı Öğesi:</strong> ${nodes.length} | <strong>İş Paketi:</strong> ${packages.length} | <strong>Tarih:</strong> ${new Date().toLocaleDateString('tr-TR')}</p>
      <table><thead><tr><th>Blok / Kat</th>${packages.map((p) => `<th>${p.code} ${p.name}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script></body></html>`);
    win.document.close();
  };

  const renderTree = (items: StructureTreeNode[]) => (
    <div className="space-y-1">
      {items.map((node) => (
        <div
          key={node.id}
          style={{ paddingLeft: `${Math.min(node.depth * 16, 96)}px` }}
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            setDraggedNodeId(node.id);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleDropOnNode(node);
          }}
        >
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-grab ${draggedNodeId === node.id ? 'border-blue-500 bg-blue-500/10' : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60'}`}>
            <div className="flex items-center gap-2">
              <span className="text-zinc-500 select-none" title="Sürükleyip başka bir yapı altına taşıyın">⋮⋮</span>
              <Badge variant="outline">{node.node_type_code}</Badge>
              <span className="font-mono text-zinc-500">{node.code}</span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{node.name}</span>
              {node.metadata?.area_m2 ? (
                <span className="text-[11px] text-zinc-500">{String(node.metadata.area_m2)} m²</span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={() => handleCloneNode(node)}>
                Çoğalt
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleSafeDelete(node)}>
                Sil / Arşivle
              </Button>
            </div>
          </div>
          {node.children.length > 0 && <div className="mt-1">{renderTree(node.children)}</div>}
        </div>
      ))}
    </div>
  );

  if (!projectId) {
    return (
      <Widget>
        <div className="p-6 text-center text-sm text-zinc-500">
          Dinamik Proje Modelleme için üst menüden bir proje seçin.
        </div>
      </Widget>
    );
  }

  return (
    <div className="space-y-4">
      {/* Üst KPI Özeti */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Widget><div className="p-3"><div className="text-[11px] text-zinc-500">Yapı Öğesi</div><div className="text-xl font-semibold">{nodes.length}</div></div></Widget>
        <Widget><div className="p-3"><div className="text-[11px] text-zinc-500">İş Paketi</div><div className="text-xl font-semibold">{packages.length}</div></div></Widget>
        <Widget><div className="p-3"><div className="text-[11px] text-zinc-500">İmalat-Konum Eşleşmesi</div><div className="text-xl font-semibold">{locations.length}</div></div></Widget>
        <Widget><div className="p-3"><div className="text-[11px] text-zinc-500">Onaylı Genel İlerleme</div><div className="text-xl font-semibold text-emerald-500">%{weighted.overallApprovedPct}</div></div></Widget>
        <Widget><div className="p-3"><div className="text-[11px] text-zinc-500">Kontrol Bekleyen</div><div className="text-xl font-semibold text-amber-500">{entries.filter((e) => e.status === 'kontrol_bekliyor').length}</div></div></Widget>
      </div>

      {/* Sekme Çubuğu */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        {([
          ['templates', '1. Proje Şablonları (14+1)'],
          ['tree', '2. Dinamik Yapı Ağacı & Blok Üreteci'],
          ['catalog', '3. İmalat Kataloğu (30 Kat.)'],
          ['mapping', '4. İmalat-Konum Eşleştirme'],
          ['map', '5. İmalat Takip Haritası (5 Görünüm)'],
          ['field', '6. Saha Girişi & Onay'],
        ] as Array<[HubTab, string]>).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={activeTab === id ? 'default' : 'outline'}
            onClick={() => setActiveTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      {message && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${message.type === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-300'}`}>
          {message.text}
        </div>
      )}

      {loading && <div className="text-xs text-zinc-500">Veriler senkronize ediliyor…</div>}

      {/* SEKME 1: 10 Kategorili Görsel Proje Şablonları Kütüphanesi */}
      {activeTab === 'templates' && <ProjectTemplatesLibrary />}

      {/* SEKME 2: Dinamik Yapı Ağacı & Bağımsız Blok/Kat Üreteci */}
      {activeTab === 'tree' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <Widget>
              <WidgetHeader title="Bağımsız Blok / Kat / Mahal Üreteci" />
              <div className="p-4 space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1"><span>Blok Adı</span><input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={blockForm.blockName} onChange={(e) => setBlockForm({ ...blockForm, blockName: e.target.value })} /></label>
                  <label className="space-y-1"><span>Blok Kodu</span><input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={blockForm.blockCode} onChange={(e) => setBlockForm({ ...blockForm, blockCode: e.target.value })} /></label>
                  <label className="space-y-1"><span>Bodrum Kat Sayısı</span><input type="number" min={0} className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={blockForm.basementCount} onChange={(e) => setBlockForm({ ...blockForm, basementCount: Number(e.target.value) })} /></label>
                  <label className="space-y-1"><span>Normal Kat Sayısı</span><input type="number" min={0} className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={blockForm.normalFloorCount} onChange={(e) => setBlockForm({ ...blockForm, normalFloorCount: Number(e.target.value) })} /></label>
                  <label className="space-y-1"><span>Kat Başına Bağımsız Bölüm</span><input type="number" min={0} className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={blockForm.unitsPerFloor} onChange={(e) => setBlockForm({ ...blockForm, unitsPerFloor: Number(e.target.value) })} /></label>
                </div>
                <div className="flex flex-wrap gap-3 pt-1">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={blockForm.hasGroundFloor} onChange={(e) => setBlockForm({ ...blockForm, hasGroundFloor: e.target.checked })} /> Zemin Kat</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={blockForm.hasMezzanine} onChange={(e) => setBlockForm({ ...blockForm, hasMezzanine: e.target.checked })} /> Asma Kat</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={blockForm.hasTechnicalFloor} onChange={(e) => setBlockForm({ ...blockForm, hasTechnicalFloor: e.target.checked })} /> Teknik Kat</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={blockForm.hasRoofFloor} onChange={(e) => setBlockForm({ ...blockForm, hasRoofFloor: e.target.checked })} /> Çatı Katı</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={blockForm.includeDefaultMahals} onChange={(e) => setBlockForm({ ...blockForm, includeDefaultMahals: e.target.checked })} /> Standart 7 Mahal Şablonu</label>
                </div>
                <Button size="sm" onClick={handleGenerateBlock}>Blok & Katları Oluştur</Button>
              </div>
            </Widget>

            <Widget>
              <WidgetHeader title="Sınırsız Derinlik — Tekil Yapı Öğesi Ekle" />
              <div className="p-4 space-y-2 text-xs">
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={newNodeForm.parent_id} onChange={(e) => setNewNodeForm({ ...newNodeForm, parent_id: e.target.value })}>
                  <option value="">(Kök Seviye — Üst Öğe Yok)</option>
                  {nodes.map((n) => <option key={n.id} value={n.id}>{n.code} — {n.name} ({n.node_type_code})</option>)}
                </select>
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={newNodeForm.node_type_code} onChange={(e) => setNewNodeForm({ ...newNodeForm, node_type_code: e.target.value })}>
                  {DEFAULT_STRUCTURE_NODE_TYPES.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Kod (örn. HAVUZ-1)" className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={newNodeForm.code} onChange={(e) => setNewNodeForm({ ...newNodeForm, code: e.target.value })} />
                  <input placeholder="Ad (örn. Açık Havuz)" className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={newNodeForm.name} onChange={(e) => setNewNodeForm({ ...newNodeForm, name: e.target.value })} />
                </div>
                <Button size="sm" onClick={handleAddSingleNode}>Yapı Öğesi Ekle</Button>
              </div>
            </Widget>

            <Widget>
              <WidgetHeader title="Excel / TSV Toplu Yapı İçe & Dışa Aktarım" />
              <div className="p-4 space-y-2 text-xs">
                <textarea rows={3} placeholder="UST_KOD&#9;YAPI_TURU&#9;KOD&#9;AD&#9;ALAN_M2" className="w-full rounded border border-zinc-700 bg-zinc-900 p-2 font-mono text-[11px]" value={tsvInput} onChange={(e) => setTsvInput(e.target.value)} />
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleImportTsv}>TSV Aktar</Button>
                  <Button size="sm" variant="outline" onClick={() => {
                    const blob = new Blob([exportStructureTsv(nodes)], { type: 'text/tab-separated-values;charset=utf-8;' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = 'raumops-yapi-agaci.tsv';
                    a.click();
                  }}>Şablonu Dışa Aktar</Button>
                </div>
              </div>
            </Widget>
          </div>

          <div className="lg:col-span-7">
            <Widget>
              <WidgetHeader title={`Dinamik Yapı Ağacı (${nodes.length} Öğe)`} />
              <div className="p-4 max-h-[680px] overflow-auto">
                {tree.length === 0 ? (
                  <div className="text-xs text-zinc-500">Henüz yapı öğesi yok. Soldan bağımsız blok oluşturun veya tekil öğe ekleyin.</div>
                ) : renderTree(tree)}
              </div>
            </Widget>
          </div>
        </div>
      )}

      {/* SEKME 3: İmalat Kataloğu & İş Paketleri */}
      {activeTab === 'catalog' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Widget>
              <WidgetHeader title="Yeni İş Paketi Oluştur" />
              <div className="p-4 space-y-2 text-xs">
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={pkgForm.category_code} onChange={(e) => setPkgForm({ ...pkgForm, category_code: e.target.value })}>
                  {DEFAULT_WORK_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Kod" className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={pkgForm.code} onChange={(e) => setPkgForm({ ...pkgForm, code: e.target.value })} />
                  <input placeholder="İmalat Adı" className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={pkgForm.name} onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={pkgForm.unit} onChange={(e) => setPkgForm({ ...pkgForm, unit: e.target.value })}>
                    {DEFAULT_WORK_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={pkgForm.tracking_method} onChange={(e) => setPkgForm({ ...pkgForm, tracking_method: e.target.value as TrackingMethod })}>
                    <option value="quantity">Metraj Bazlı</option>
                    <option value="percentage">Yüzde Bazlı</option>
                    <option value="checklist">Kontrol Listesi</option>
                    <option value="milestone">Kilometre Taşı</option>
                  </select>
                  <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={pkgForm.weight_method} onChange={(e) => setPkgForm({ ...pkgForm, weight_method: e.target.value as WeightMethod })}>
                    <option value="quantity">Metraj Ağırlığı</option>
                    <option value="budget">Bütçe Ağırlığı</option>
                    <option value="manual">Manuel Ağırlık</option>
                  </select>
                </div>
                <label className="flex items-center gap-1"><input type="checkbox" checked={pkgForm.photo_required} onChange={(e) => setPkgForm({ ...pkgForm, photo_required: e.target.checked })} /> Saha Fotoğrafı Zorunlu</label>
                <Button size="sm" onClick={() => handleCreatePackage()}>İş Paketi Ekle</Button>
              </div>
            </Widget>
          </div>
          <div className="lg:col-span-7 space-y-4">
            <Widget>
              <WidgetHeader title="Hazır İmalat Kataloğundan Hızlı Ekle (Global Katalog Bağımsız)" />
              <div className="p-4 flex flex-wrap gap-2">
                {DEFAULT_WORK_CATALOG_ITEMS.map((item) => (
                  <Button key={item.id} size="sm" variant="outline" onClick={() => handleCreatePackage(item)}>
                    + {item.name} ({item.unit})
                  </Button>
                ))}
              </div>
            </Widget>
            <Widget>
              <WidgetHeader title={`Proje İş Paketleri (${packages.length})`} />
              <div className="p-4 space-y-1 text-xs">
                {packages.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded border border-zinc-800 px-3 py-2">
                    <div><span className="font-mono text-zinc-400 mr-2">{p.code}</span><span className="font-medium">{p.name}</span></div>
                    <div className="flex items-center gap-2"><Badge variant="outline">{p.unit}</Badge><Badge variant="outline">{p.tracking_method}</Badge></div>
                  </div>
                ))}
              </div>
            </Widget>
          </div>
        </div>
      )}

      {/* SEKME 4: İmalat-Konum Eşleştirme Motoru */}
      {activeTab === 'mapping' && (
        <Widget>
          <WidgetHeader title="İmalat-Konum Eşleştirme Motoru (Önizleme + Hariç Tutma + Atomik Uygulama)" />
          <div className="p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="space-y-1">
                <span>İş Paketi</span>
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={mapForm.work_package_id} onChange={(e) => setMapForm({ ...mapForm, work_package_id: e.target.value })}>
                  <option value="">Seçiniz…</option>
                  {packages.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span>Hedef Yapı Seviyesi</span>
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={mapForm.target_node_type} onChange={(e) => setMapForm({ ...mapForm, target_node_type: e.target.value })}>
                  <option value="">Tümü</option>
                  <option value="mahal">Mahaller</option>
                  <option value="daire">Daireler</option>
                  <option value="kat">Normal Katlar</option>
                  <option value="blok">Bloklar</option>
                  <option value="ortak_alan">Ortak Alanlar</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Mahal Türü Filtresi (Örn. Seramik → Islak Hacim)</span>
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={mapForm.target_mahal_type} onChange={(e) => setMapForm({ ...mapForm, target_mahal_type: e.target.value })}>
                  <option value="">Tüm Mahaller</option>
                  <option value="islak_hacim">Islak Hacim (Banyo / Mutfak)</option>
                  <option value="yasam">Yaşam Alanı</option>
                  <option value="oda">Odalar</option>
                  <option value="dis_alan">Balkon / Dış Alan</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Hariç Tutulacak Öğe (Alt Ağaçla Birlikte)</span>
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={mapForm.exclude_node_id} onChange={(e) => setMapForm({ ...mapForm, exclude_node_id: e.target.value })}>
                  <option value="">Yok</option>
                  {nodes.map((n) => <option key={n.id} value={n.id}>{n.code} — {n.name}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span>Varsayılan Planlanan Miktar</span>
                <input type="number" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={mapForm.default_planned_qty} onChange={(e) => setMapForm({ ...mapForm, default_planned_qty: e.target.value })} />
              </label>
              <label className="flex items-center gap-2 pt-5">
                <input type="checkbox" checked={mapForm.use_node_area} onChange={(e) => setMapForm({ ...mapForm, use_node_area: e.target.checked })} />
                Mahal m² bilgisini planlanan miktar olarak kullan
              </label>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => handleMapping('preview')}>Etkilenecek Konumları Önizle</Button>
              <Button size="sm" onClick={() => handleMapping('apply')}>Eşleştirmeyi Atomik Uygula</Button>
            </div>
            {mapPreview && (
              <div className="rounded-lg border border-blue-500/40 bg-blue-500/10 p-3 text-blue-200">
                Önizleme: <strong>{mapPreview.newMappingCount}</strong> yeni eşleştirme oluşturulacak • Hariç tutulan: {mapPreview.excludedCount} • Zaten eşleşmiş (mükerrer engelli): {mapPreview.alreadyMappedCount}.
              </div>
            )}
          </div>
        </Widget>
      )}

      {/* SEKME 5: 5 Görünümlü Dinamik İmalat Takip Haritası */}
      {activeTab === 'map' && (
        <Widget>
          <WidgetHeader title="Dinamik İmalat Takip Haritası (Tek Veri Kaynağı — 5 Görünüm)" />
          <div className="p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {([
                  ['matrix', 'A. Blok × Kat Matrisi'],
                  ['hierarchy', 'B. Hiyerarşik Ağaç'],
                  ['mahal', 'C. Mahal Görünümü'],
                  ['metraj', 'D. Metraj Tablosu'],
                  ['calendar', 'E. Takvim'],
                ] as Array<[MapViewMode, string]>).map(([m, lbl]) => (
                  <Button key={m} size="sm" variant={mapView === m ? 'default' : 'outline'} onClick={() => setMapView(m)}>{lbl}</Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={weightMode} onChange={(e) => setWeightMode(e.target.value as WeightMethod)}>
                  <option value="quantity">Ağırlık: Metraj</option>
                  <option value="budget">Ağırlık: Bütçe</option>
                  <option value="manual">Ağırlık: Manuel</option>
                </select>
                <Button size="sm" variant="outline" onClick={() => {
                  const csv = exportProgressMatrixCsv(matrixRows, packages);
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = 'raumops-imalat-raporu.csv';
                  a.click();
                }}>Excel (CSV) İndir</Button>
                <Button size="sm" variant="outline" onClick={handleExportPdf}>PDF Rapor Yazdır</Button>
              </div>
            </div>

            {mapView === 'matrix' && (
              <div className="overflow-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400">
                      <th className="p-2">Blok / Kat</th>
                      {packages.map((p) => <th key={p.id} className="p-2">{p.code}<div className="font-normal text-[10px]">{p.name}</div></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixRows.map((r) => (
                      <tr key={r.floorId} className="border-b border-zinc-800/60">
                        <td className="p-2 font-medium">{r.blockName} — {r.floorName}</td>
                        {packages.map((p) => {
                          const cell = r.cells[p.id];
                          const pct = cell?.approvedPct ?? 0;
                          const color = pct >= 100 ? 'bg-emerald-500/20 text-emerald-300' : pct > 0 ? 'bg-blue-500/20 text-blue-300' : cell?.pendingPct ? 'bg-amber-500/20 text-amber-300' : 'bg-zinc-800/40 text-zinc-500';
                          return (
                            <td key={p.id} className="p-1.5">
                              <div className={`rounded px-2 py-1 text-center font-mono ${color}`}>
                                %{pct}{cell?.pendingPct ? ` (+%${cell.pendingPct})` : ''}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {mapView === 'hierarchy' && renderTree(tree)}

            {mapView === 'mahal' && (
              <div className="space-y-2">
                <select className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1" value={selectedMahalId} onChange={(e) => setSelectedMahalId(e.target.value)}>
                  <option value="">Mahal Seçin…</option>
                  {mahalNodes.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name}</option>)}
                </select>
                <div className="space-y-1">
                  {weighted.locationSummaries.filter((s) => !selectedMahalId || s.structureNodeId === selectedMahalId).map((s) => {
                    const pkg = packages.find((p) => p.id === s.workPackageId);
                    const node = nodes.find((n) => n.id === s.structureNodeId);
                    return (
                      <div key={s.locationId} className="flex items-center justify-between rounded border border-zinc-800 px-3 py-2">
                        <div><strong>{node?.name}</strong> → {pkg?.name}</div>
                        <div className="font-mono">Onaylı: {s.approvedQty} / {s.plannedQty} ({s.approvedProgressPct}%)</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {mapView === 'metraj' && (
              <div className="overflow-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-800 text-zinc-400">
                      <th className="p-2">İş Paketi</th>
                      <th className="p-2">Planlanan</th>
                      <th className="p-2">Onaylanan</th>
                      <th className="p-2">Bekleyen</th>
                      <th className="p-2">Kalan</th>
                      <th className="p-2">İlerleme</th>
                    </tr>
                  </thead>
                  <tbody>
                    {packages.map((p) => {
                      const st = weighted.byPackage[p.id];
                      return (
                        <tr key={p.id} className="border-b border-zinc-800/60">
                          <td className="p-2 font-medium">{p.code} — {p.name}</td>
                          <td className="p-2 font-mono">{st?.plannedQty ?? 0} {p.unit}</td>
                          <td className="p-2 font-mono text-emerald-400">{st?.approvedQty ?? 0}</td>
                          <td className="p-2 font-mono text-amber-400">{st?.pendingQty ?? 0}</td>
                          <td className="p-2 font-mono">{Math.max(0, (st?.plannedQty ?? 0) - (st?.approvedQty ?? 0))}</td>
                          <td className="p-2 font-mono">%{st?.approvedPct ?? 0}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {mapView === 'calendar' && (
              <div className="space-y-1.5">
                {packages.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between rounded border border-zinc-800 px-3 py-2">
                    <span className="font-medium">{p.code} — {p.name}</span>
                    <span className="text-zinc-400">Plan: {p.planned_start || 'Belirtilmedi'} → {p.planned_end || 'Belirtilmedi'} | Durum: %{weighted.byPackage[p.id]?.approvedPct ?? 0}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Widget>
      )}

      {/* SEKME 6: Mobil Uyumlu Saha Girişi & Şantiye Şefi Onayı */}
      {activeTab === 'field' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Widget>
              <WidgetHeader title="Saha Gerçekleşme Bildirimi (Mobil Uyumlu)" />
              <div className="p-4 space-y-2.5 text-xs">
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-2" value={fieldForm.work_package_id} onChange={(e) => setFieldForm({ ...fieldForm, work_package_id: e.target.value })}>
                  <option value="">İş Paketi Seçin…</option>
                  {packages.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                </select>
                <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-2" value={fieldForm.structure_node_id} onChange={(e) => setFieldForm({ ...fieldForm, structure_node_id: e.target.value })}>
                  <option value="">Konum / Mahal Seçin…</option>
                  {nodes.map((n) => <option key={n.id} value={n.id}>{n.code} — {n.name} ({n.node_type_code})</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1"><span>Gerçekleşen Miktar</span><input type="number" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-2" value={fieldForm.quantity} onChange={(e) => setFieldForm({ ...fieldForm, quantity: e.target.value })} /></label>
                  <label className="space-y-1"><span>Yüzde (%)</span><input type="number" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-2" value={fieldForm.percentage} onChange={(e) => setFieldForm({ ...fieldForm, percentage: e.target.value })} /></label>
                </div>
                <input placeholder="Saha fotoğraf URL (zorunlu paketlerde gerekli)" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-2" value={fieldForm.photo_url} onChange={(e) => setFieldForm({ ...fieldForm, photo_url: e.target.value })} />
                <textarea rows={2} placeholder="Saha notu / açıklama" className="w-full rounded border border-zinc-700 bg-zinc-900 p-2" value={fieldForm.description} onChange={(e) => setFieldForm({ ...fieldForm, description: e.target.value })} />
                <Button size="sm" onClick={handleSubmitProgress}>Gerçekleşme Bildir (Kontrole Gönder)</Button>
              </div>
            </Widget>
          </div>
          <div className="lg:col-span-7">
            <Widget>
              <WidgetHeader title="Saha Kontrol & Şantiye Şefi Kabul Kuyruğu" />
              <div className="p-4 space-y-2 text-xs">
                {entries.length === 0 ? (
                  <div className="text-zinc-500">Henüz gerçekleşme kaydı yok.</div>
                ) : entries.map((e) => {
                  const pkg = packages.find((p) => p.id === e.work_package_id);
                  const node = nodes.find((n) => n.id === e.structure_node_id);
                  return (
                    <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-800 px-3 py-2">
                      <div>
                        <div className="font-medium">{pkg?.name || 'Paket'} @ {node?.name || 'Konum'}</div>
                        <div className="text-zinc-400">Miktar: {e.quantity} • %{e.percentage} • Durum: <Badge variant="outline">{e.status}</Badge></div>
                      </div>
                      {e.status === 'kontrol_bekliyor' && (
                        <div className="flex gap-1.5">
                          <Button size="sm" onClick={() => handleApprovalDecision(e.id, 'onaylandi')}>Kabul / Onayla</Button>
                          <Button size="sm" variant="outline" onClick={() => handleApprovalDecision(e.id, 'revizyon_gerekli')}>Revizyon İste</Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Widget>
          </div>
        </div>
      )}
    </div>
  );
}
