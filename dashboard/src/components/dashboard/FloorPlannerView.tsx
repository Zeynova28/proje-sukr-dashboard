'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  DoorOpen,
  Download,
  Grid,
  Minus,
  MousePointer2,
  Plus,
  RectangleHorizontal,
  RotateCw,
  Save,
  Square,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  supabase,
  type FloorElementType,
  type FloorPlan,
  type FloorPlanElement,
} from '@/lib/supabase';

interface FloorPlannerViewProps {
  projectId: string | null;
}

const PX_PER_METER = 32;

const TOOL_ITEMS: {
  id: FloorElementType | 'select';
  label: string;
  icon: typeof MousePointer2;
}[] = [
  { id: 'select', label: 'Seç / Taşı', icon: MousePointer2 },
  { id: 'room', label: 'Oda / Mahal', icon: Square },
  { id: 'wall', label: 'Duvar', icon: Minus },
  { id: 'door', label: 'Kapı', icon: DoorOpen },
  { id: 'window', label: 'Pencere', icon: RectangleHorizontal },
  { id: 'column', label: 'Kolon', icon: Grid },
  { id: 'label', label: 'Not / Ölçü', icon: Type },
];

const ROOM_COLORS = [
  '#dbeafe',
  '#dcfce7',
  '#fef3c7',
  '#f3e8ff',
  '#ffe4e6',
  '#f1f5f9',
];

function snap(val: number, step = 0.5): number {
  return Math.round(val / step) * step;
}

const DEFAULT_ELEMENTS: FloorPlanElement[] = [
  { id: 'r1', type: 'room', label: 'Salon', x: 1, y: 1, width: 7, height: 5.5, color: '#dbeafe' },
  { id: 'r2', type: 'room', label: 'Mutfak', x: 8, y: 1, width: 4.5, height: 4, color: '#fef3c7' },
  { id: 'r3', type: 'room', label: 'Yatak Odası', x: 1, y: 6.5, width: 5.5, height: 4.5, color: '#dcfce7' },
  { id: 'r4', type: 'room', label: 'Banyo', x: 6.5, y: 6.5, width: 3, height: 3, color: '#f3e8ff' },
  { id: 'c1', type: 'column', label: 'K1', x: 1, y: 1, width: 0.6, height: 0.6, color: '#334155' },
  { id: 'c2', type: 'column', label: 'K2', x: 12, y: 1, width: 0.6, height: 0.6, color: '#334155' },
  { id: 'd1', type: 'door', label: 'Kapı', x: 7.5, y: 3, width: 1, height: 0.3, color: '#b45309' },
  { id: 'w1', type: 'window', label: 'Pencere', x: 3.5, y: 0.9, width: 2.2, height: 0.25, color: '#0284c7' },
];

export function FloorPlannerView({ projectId }: FloorPlannerViewProps) {
  const [plans, setPlans] = useState<FloorPlan[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [elements, setElements] = useState<FloorPlanElement[]>([]);
  const [planName, setPlanName] = useState('Zemin Kat Planı');
  const [floorName, setFloorName] = useState('ZEMİN KAT');
  const [tool, setTool] = useState<FloorElementType | 'select'>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const loadPlans = useCallback(async (pid: string) => {
    const { data, error } = await supabase
      .from('floor_plans')
      .select('*')
      .eq('project_id', pid)
      .order('created_at', { ascending: true });
    if (error) return;
    const list = (data ?? []) as FloorPlan[];
    if (list.length === 0) {
      // İlk girişte örnek bir kat planı oluştur
      const { data: created } = await supabase
        .from('floor_plans')
        .insert({
          project_id: pid,
          name: 'Zemin Kat Planı',
          floor_name: 'ZEMİN KAT',
          width_m: 20,
          height_m: 14,
          elements: DEFAULT_ELEMENTS,
        })
        .select()
        .single();
      if (created) {
        const p = created as FloorPlan;
        setPlans([p]);
        setActivePlanId(p.id);
        setPlanName(p.name);
        setFloorName(p.floor_name);
        setElements(p.elements ?? []);
      }
      return;
    }
    setPlans(list);
    const first = list[0];
    setActivePlanId(first.id);
    setPlanName(first.name);
    setFloorName(first.floor_name);
    setElements(first.elements ?? []);
  }, []);

  useEffect(() => {
    if (!projectId) {
      setPlans([]);
      setActivePlanId(null);
      setElements([]);
      return;
    }
    void loadPlans(projectId);
  }, [projectId, loadPlans]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === activePlanId) ?? null,
    [plans, activePlanId]
  );

  const selectedEl = useMemo(
    () => elements.find((e) => e.id === selectedId) ?? null,
    [elements, selectedId]
  );

  const totalArea = useMemo(
    () =>
      elements
        .filter((e) => e.type === 'room')
        .reduce((acc, r) => acc + Number(r.width) * Number(r.height), 0),
    [elements]
  );

  const handleSelectPlan = (id: string) => {
    const p = plans.find((x) => x.id === id);
    if (!p) return;
    setActivePlanId(p.id);
    setPlanName(p.name);
    setFloorName(p.floor_name);
    setElements(p.elements ?? []);
    setSelectedId(null);
  };

  const handleCreatePlan = async () => {
    if (!projectId) return;
    const name = prompt('Yeni kat planı adı:', `${plans.length + 1}. Kat Planı`);
    if (!name?.trim()) return;
    const { data, error } = await supabase
      .from('floor_plans')
      .insert({
        project_id: projectId,
        name: name.trim(),
        floor_name: `${plans.length}. KAT`,
        width_m: 20,
        height_m: 14,
        elements: [],
      })
      .select()
      .single();
    if (!error && data) {
      const p = data as FloorPlan;
      setPlans((prev) => [...prev, p]);
      handleSelectPlan(p.id);
    }
  };

  const handleSavePlan = async () => {
    if (!activePlanId) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('floor_plans')
        .update({ name: planName, floor_name: floorName, elements })
        .eq('id', activePlanId);
      if (!error) {
        setPlans((prev) =>
          prev.map((p) =>
            p.id === activePlanId ? { ...p, name: planName, floor_name: floorName, elements } : p
          )
        );
        setSaveNote('Plan kaydedildi');
        setTimeout(() => setSaveNote(null), 2000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool === 'select') {
      if (e.target === svgRef.current) setSelectedId(null);
      return;
    }
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mx = snap((e.clientX - rect.left) / (PX_PER_METER * zoom));
    const my = snap((e.clientY - rect.top) / (PX_PER_METER * zoom));

    const defaults: Record<FloorElementType, Omit<FloorPlanElement, 'id'>> = {
      room: { type: 'room', label: 'Yeni Mahal', x: mx, y: my, width: 4, height: 3.5, color: '#dbeafe' },
      wall: { type: 'wall', label: 'Duvar', x: mx, y: my, width: 4, height: 0.25, color: '#1e293b' },
      door: { type: 'door', label: 'Kapı', x: mx, y: my, width: 1, height: 0.3, color: '#b45309' },
      window: { type: 'window', label: 'Pencere', x: mx, y: my, width: 1.8, height: 0.25, color: '#0284c7' },
      column: { type: 'column', label: 'K', x: mx, y: my, width: 0.6, height: 0.6, color: '#334155' },
      label: { type: 'label', label: 'Not', x: mx, y: my, width: 2.5, height: 0.8, color: '#475569' },
    };

    const newEl: FloorPlanElement = {
      id: crypto.randomUUID(),
      ...defaults[tool],
    };
    setElements((prev) => [...prev, newEl]);
    setSelectedId(newEl.id);
    setTool('select');
  };

  const handleElementMouseDown = (e: React.MouseEvent, el: FloorPlanElement) => {
    e.stopPropagation();
    setSelectedId(el.id);
    if (tool !== 'select') return;
    dragRef.current = {
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current) return;
    const { id, startClientX, startClientY, origX, origY } = dragRef.current;
    const dx = (e.clientX - startClientX) / (PX_PER_METER * zoom);
    const dy = (e.clientY - startClientY) / (PX_PER_METER * zoom);
    setElements((prev) =>
      prev.map((el) =>
        el.id === id ? { ...el, x: Math.max(0, snap(origX + dx)), y: Math.max(0, snap(origY + dy)) } : el
      )
    );
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  const updateSelected = (patch: Partial<FloorPlanElement>) => {
    if (!selectedId) return;
    setElements((prev) => prev.map((el) => (el.id === selectedId ? { ...el, ...patch } : el)));
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${planName.replace(/\s+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!projectId) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-slate-500">
        Plan editörünü kullanmak için bir proje seçin.
      </div>
    );
  }

  const widthM = Number(activePlan?.width_m ?? 20);
  const heightM = Number(activePlan?.height_m ?? 14);
  const svgW = widthM * PX_PER_METER * zoom;
  const svgH = heightM * PX_PER_METER * zoom;

  return (
    <div className="space-y-4">
      {/* Üst Başlık */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
                2D Kat Planı Editörü
              </h1>
              {saveNote && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {saveNote}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Mahal, duvar, kapı, pencere ve kolonları yerleştirin; m² metrajını otomatik hesaplayın.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activePlanId ?? ''}
            onChange={(e) => handleSelectPlan(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs font-semibold"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreatePlan}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs font-medium cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni Kat
          </button>

          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs font-medium cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            SVG İndir
          </button>

          <button
            type="button"
            onClick={handleSavePlan}
            disabled={saving}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>

      {/* Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
        <div className="flex flex-wrap items-center gap-1">
          {TOOL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="rounded-md bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 font-semibold text-blue-700 dark:text-blue-300">
            Toplam Net Alan: {totalArea.toFixed(1)} m²
          </span>
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`h-8 rounded-lg border px-2.5 text-xs font-medium cursor-pointer ${
              showGrid
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-slate-200 dark:border-zinc-700'
            }`}
          >
            Izgara
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(1))))}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Editör Tuvali + Özellikler Paneli */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-9 overflow-auto rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-950 p-4">
          <svg
            ref={svgRef}
            width={svgW}
            height={svgH}
            onClick={handleCanvasClick}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`rounded-lg border border-slate-300 dark:border-zinc-700 bg-white shadow-sm ${
              tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          >
            <defs>
              <pattern
                id="floor-grid"
                width={PX_PER_METER * zoom}
                height={PX_PER_METER * zoom}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${PX_PER_METER * zoom} 0 L 0 0 0 ${PX_PER_METER * zoom}`}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {showGrid && <rect width={svgW} height={svgH} fill="url(#floor-grid)" />}

            {elements.map((el) => {
              const x = el.x * PX_PER_METER * zoom;
              const y = el.y * PX_PER_METER * zoom;
              const w = el.width * PX_PER_METER * zoom;
              const h = el.height * PX_PER_METER * zoom;
              const isSelected = el.id === selectedId;
              const area = (el.width * el.height).toFixed(1);

              return (
                <g
                  key={el.id}
                  transform={`rotate(${el.rotation ?? 0} ${x + w / 2} ${y + h / 2})`}
                  onMouseDown={(e) => handleElementMouseDown(e, el)}
                  className="cursor-move"
                >
                  {el.type === 'label' ? (
                    <text
                      x={x + 4}
                      y={y + 16}
                      fontSize={12 * zoom}
                      fontWeight={600}
                      fill={el.color}
                    >
                      {el.label}
                    </text>
                  ) : (
                    <rect
                      x={x}
                      y={y}
                      width={Math.max(8, w)}
                      height={Math.max(6, h)}
                      rx={el.type === 'room' ? 2 : 0}
                      fill={el.color}
                      fillOpacity={el.type === 'room' ? 0.8 : 1}
                      stroke={isSelected ? '#2563eb' : el.type === 'room' ? '#475569' : '#0f172a'}
                      strokeWidth={isSelected ? 2.5 : el.type === 'room' ? 1.5 : 1}
                    />
                  )}

                  {el.type === 'room' && (
                    <>
                      <text
                        x={x + w / 2}
                        y={y + h / 2 - 4}
                        textAnchor="middle"
                        fontSize={12 * zoom}
                        fontWeight={700}
                        fill="#0f172a"
                      >
                        {el.label}
                      </text>
                      <text
                        x={x + w / 2}
                        y={y + h / 2 + 12 * zoom}
                        textAnchor="middle"
                        fontSize={10 * zoom}
                        fill="#475569"
                      >
                        {el.width}×{el.height}m ({area} m²)
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Sağ Özellikler Paneli */}
        <div className="lg:col-span-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4">
          <div className="border-b border-slate-100 dark:border-zinc-800 pb-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              {selectedEl ? 'Seçili Eleman' : 'Plan Özellikleri'}
            </h2>
          </div>

          {selectedEl ? (
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Etiket</label>
                <input
                  value={selectedEl.label}
                  onChange={(e) => updateSelected({ label: e.target.value })}
                  className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Genişlik (m)
                  </label>
                  <input
                    type="number"
                    step={0.25}
                    min={0.2}
                    value={selectedEl.width}
                    onChange={(e) => updateSelected({ width: Math.max(0.2, Number(e.target.value) || 0.2) })}
                    className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Yükseklik (m)
                  </label>
                  <input
                    type="number"
                    step={0.25}
                    min={0.2}
                    value={selectedEl.height}
                    onChange={(e) => updateSelected({ height: Math.max(0.2, Number(e.target.value) || 0.2) })}
                    className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2"
                  />
                </div>
              </div>

              {selectedEl.type === 'room' && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Renk</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ROOM_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateSelected({ color: c })}
                        className={`h-6 w-6 rounded-md border cursor-pointer ${
                          selectedEl.color === c ? 'ring-2 ring-blue-600' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    updateSelected({ rotation: ((selectedEl.rotation ?? 0) + 90) % 360 })
                  }
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-medium cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  90° Döndür
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) => prev.filter((x) => x.id !== selectedEl.id));
                    setSelectedId(null);
                  }}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-rose-50 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Sil
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Plan Adı
                </label>
                <input
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Kat</label>
                <input
                  value={floorName}
                  onChange={(e) => setFloorName(e.target.value)}
                  className="h-8 w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-2.5"
                />
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-zinc-800 p-2.5 text-[11px] text-slate-500 space-y-1">
                <div>• Üstten araç seçip tuvale tıklayarak eleman ekleyin.</div>
                <div>• Elemanları sürükleyerek taşıyabilirsiniz.</div>
                <div>• Değişiklikleri kalıcı yapmak için &ldquo;Kaydet&rdquo; butonuna basın.</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
