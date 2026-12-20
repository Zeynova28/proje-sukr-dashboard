'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon,
  Cancel01Icon,
  CheckmarkBadge01Icon,
  Layers01Icon,
} from '@hugeicons/core-free-icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  BUDGET_COST_TYPE_LABELS,
  FINANCIAL_STAGE_LABELS,
  OVERHEAD_DEFAULT_CODES,
  OVERHEAD_METHOD_LABELS,
  SOURCE_MODULE_LABELS,
  WORK_GROUPS,
  type BudgetCostType,
  type BudgetPosition,
  type FinancialStage,
  type OverheadAllocationMethod,
  type SourceModule,
} from '@/lib/budgetPozTypes';
import { calcPriceOverrunRate, formatTRY, shouldRecognizeCost } from '@/lib/budgetPozCalc';
import type { ErpContractOption, LibraryPositionOption } from '@/lib/budgetPozApi';

function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-2xl',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-zinc-950/60 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className={`relative z-10 w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl ring-1 ring-zinc-200 dark:ring-zinc-800`}
          >
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-zinc-200/80 pb-3 dark:border-zinc-800">
              <div>
                <h3 className="text-base font-bold text-zinc-950 dark:text-zinc-50">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

const inputCls =
  'w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:focus:border-blue-400';
const labelCls = 'mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300';

// 1. POZ EKLE / DÜZENLE MODALI
export function PositionModal({
  open,
  onClose,
  editing,
  defaultOverhead = false,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  editing: BudgetPosition | null;
  defaultOverhead?: boolean;
  onSave: (payload: Partial<BudgetPosition> & { poz_code: string; poz_name: string }) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [pozCode, setPozCode] = useState('');
  const [pozName, setPozName] = useState('');
  const [workGroup, setWorkGroup] = useState<string>('Kaba İnşaat');
  const [unit, setUnit] = useState('m³');
  const [isOverhead, setIsOverhead] = useState(false);
  const [overheadMethod, setOverheadMethod] = useState<OverheadAllocationMethod>('imalat_tutari');
  const [discoveryQty, setDiscoveryQty] = useState('0');
  const [contractQty, setContractQty] = useState('0');
  const [initialQty, setInitialQty] = useState('0');
  const [revisedQty, setRevisedQty] = useState('0');
  const [completedQty, setCompletedQty] = useState('0');
  const [initialUnitCost, setInitialUnitCost] = useState('0');
  const [revisedUnitCost, setRevisedUnitCost] = useState('0');
  const [remainingEst, setRemainingEst] = useState('');
  const [revenueUnitPrice, setRevenueUnitPrice] = useState('0');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setPozCode(editing.poz_code);
      setPozName(editing.poz_name);
      setWorkGroup(editing.work_group);
      setUnit(editing.unit);
      setIsOverhead(editing.is_overhead);
      setOverheadMethod(editing.overhead_method || 'imalat_tutari');
      setDiscoveryQty(String(editing.discovery_qty ?? 0));
      setContractQty(String(editing.contract_qty ?? 0));
      setInitialQty(String(editing.initial_qty ?? 0));
      setRevisedQty(String(editing.revised_qty ?? 0));
      setCompletedQty(String(editing.completed_qty ?? 0));
      setInitialUnitCost(String(editing.initial_unit_cost ?? 0));
      setRevisedUnitCost(String(editing.revised_unit_cost ?? 0));
      setRemainingEst(editing.remaining_unit_estimate !== null && editing.remaining_unit_estimate !== undefined ? String(editing.remaining_unit_estimate) : '');
      setRevenueUnitPrice(String(editing.revenue_unit_price ?? 0));
      setNotes(editing.notes ?? '');
    } else {
      setPozCode(defaultOverhead ? 'GG.001' : '01.001');
      setPozName('');
      setWorkGroup(defaultOverhead ? 'Genel Gider' : 'Kaba İnşaat');
      setUnit(defaultOverhead ? 'ay' : 'm³');
      setIsOverhead(defaultOverhead);
      setOverheadMethod('imalat_tutari');
      setDiscoveryQty('0');
      setContractQty('0');
      setInitialQty('0');
      setRevisedQty('0');
      setCompletedQty('0');
      setInitialUnitCost('0');
      setRevisedUnitCost('0');
      setRemainingEst('');
      setRevenueUnitPrice('0');
      setNotes('');
    }
  }, [open, editing, defaultOverhead]);

  const toNum = (v: string) => Number(String(v).replace(',', '.')) || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pozCode.trim() || !pozName.trim()) return;
    setSaving(true);
    try {
      const iQty = toNum(initialQty);
      const rQty = toNum(revisedQty) || iQty;
      const iCost = toNum(initialUnitCost);
      const rCost = toNum(revisedUnitCost) || iCost;
      await onSave({
        poz_code: pozCode.trim(),
        poz_name: pozName.trim(),
        work_group: isOverhead ? 'Genel Gider' : workGroup,
        unit: unit.trim() || 'adet',
        is_overhead: isOverhead,
        overhead_method: overheadMethod,
        discovery_qty: toNum(discoveryQty),
        contract_qty: toNum(contractQty),
        initial_qty: iQty,
        revised_qty: rQty,
        completed_qty: toNum(completedQty),
        initial_unit_cost: iCost,
        revised_unit_cost: rCost,
        remaining_unit_estimate: remainingEst.trim() ? toNum(remainingEst) : null,
        revenue_unit_price: isOverhead ? 0 : toNum(revenueUnitPrice),
        contract_revenue: isOverhead ? 0 : toNum(revenueUnitPrice) * (toNum(contractQty) || rQty),
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const previewBudget = (toNum(revisedQty) || toNum(initialQty)) * (toNum(revisedUnitCost) || toNum(initialUnitCost));

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={editing ? `Poz Düzenle: ${editing.poz_code}` : 'Yeni Poz Bütçesi Tanımla'}
      subtitle="Keşif, sözleşme, ilk bütçe ve revize miktarlar birbirinden ayrı saklanır."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200">
            <input
              type="checkbox"
              checked={isOverhead}
              onChange={(e) => {
                setIsOverhead(e.target.checked);
                if (e.target.checked) setWorkGroup('Genel Gider');
              }}
            />
            Genel Gider Maliyet Merkezi (GG.*)
          </label>
          {isOverhead && !editing && (
            <div className="flex flex-wrap gap-1">
              {OVERHEAD_DEFAULT_CODES.map((g) => (
                <button
                  key={g.code}
                  type="button"
                  onClick={() => {
                    setPozCode(g.code);
                    setPozName(g.name);
                    setUnit(g.unit);
                  }}
                  className="rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                >
                  {g.code}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Poz / Maliyet Kodu *</label>
            <input className={inputCls} value={pozCode} onChange={(e) => setPozCode(e.target.value)} required placeholder="01.001" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Poz Adı *</label>
            <input className={inputCls} value={pozName} onChange={(e) => setPozName(e.target.value)} required placeholder="C30 Hazır Beton Dökülmesi" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>İş Grubu</label>
            <select className={inputCls} value={workGroup} onChange={(e) => setWorkGroup(e.target.value)}>
              {WORK_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Birim</label>
            <input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="m³, ton, m², ay" />
          </div>
          {isOverhead ? (
            <div>
              <label className={labelCls}>Dağıtım Yöntemi</label>
              <select
                className={inputCls}
                value={overheadMethod}
                onChange={(e) => setOverheadMethod(e.target.value as OverheadAllocationMethod)}
              >
                {Object.entries(OVERHEAD_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className={labelCls}>Sözleşme Gelir Birim Fiyatı (₺)</label>
              <input className={inputCls} type="number" step="0.01" value={revenueUnitPrice} onChange={(e) => setRevenueUnitPrice(e.target.value)} />
            </div>
          )}
        </div>

        <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200/80 dark:bg-zinc-800/40 dark:ring-zinc-800">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">Miktar Ayrımı (Birbirine Karıştırılmaz)</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label className={labelCls}>Keşif Miktarı</label>
              <input className={inputCls} type="number" step="0.01" value={discoveryQty} onChange={(e) => setDiscoveryQty(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Sözleşme Mik.</label>
              <input className={inputCls} type="number" step="0.01" value={contractQty} onChange={(e) => setContractQty(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>İlk Bütçe Mik.</label>
              <input className={inputCls} type="number" step="0.01" value={initialQty} onChange={(e) => setInitialQty(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Revize Miktar</label>
              <input className={inputCls} type="number" step="0.01" value={revisedQty} onChange={(e) => setRevisedQty(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Gerçekleşen Mik.</label>
              <input className={inputCls} type="number" step="0.01" value={completedQty} onChange={(e) => setCompletedQty(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>İlk Birim Maliyet (₺)</label>
            <input className={inputCls} type="number" step="0.01" value={initialUnitCost} onChange={(e) => setInitialUnitCost(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Revize Birim Maliyet (₺)</label>
            <input className={inputCls} type="number" step="0.01" value={revisedUnitCost} onChange={(e) => setRevisedUnitCost(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Kalan İş Birim Tahmini (Ops.)</label>
            <input className={inputCls} type="number" step="0.01" value={remainingEst} onChange={(e) => setRemainingEst(e.target.value)} placeholder="Otomatik" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          <span>Hesaplanan Revize Poz Bütçesi</span>
          <span className="text-sm font-bold">{formatTRY(previewBudget)}</span>
        </div>

        <div>
          <label className={labelCls}>Açıklama / Not</label>
          <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Kaydediliyor...' : editing ? 'Pozu Güncelle' : 'Pozu Bütçeye Ekle'}</Button>
        </div>
      </form>
    </ModalShell>
  );
}

// 2. MALİYET / TAAHHÜT / DEPO / HAKEDİŞ / GELİR KAYDI MODALI
export function CostEntryModal({
  open,
  onClose,
  positions,
  contracts = [],
  defaultPositionId,
  defaultSourceModule = 'satinalma',
  defaultStage = 'taahhut',
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  positions: BudgetPosition[];
  contracts?: ErpContractOption[];
  defaultPositionId?: string;
  defaultSourceModule?: SourceModule;
  defaultStage?: FinancialStage;
  onSave: (payload: {
    budget_position_id: string;
    contract_id?: string | null;
    cost_type?: BudgetCostType;
    company_name?: string;
    source_module: SourceModule;
    financial_stage: FinancialStage;
    document_no: string;
    party_name: string;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    amount: number;
    over_budget_rate: number;
    block_name: string;
    floor_name: string;
    area_name: string;
    entry_date: string;
    approval_status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'reddedildi';
    notes: string;
  }) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [positionId, setPositionId] = useState('');
  const [contractId, setContractId] = useState('');
  const [costType, setCostType] = useState<BudgetCostType>('dogrudan');
  const [companyName, setCompanyName] = useState('');
  const [sourceModule, setSourceModule] = useState<SourceModule>(defaultSourceModule);
  const [stage, setStage] = useState<FinancialStage>(defaultStage);
  const [documentNo, setDocumentNo] = useState('');
  const [partyName, setPartyName] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('m³');
  const [unitPrice, setUnitPrice] = useState('0');
  const [blockName, setBlockName] = useState('');
  const [floorName, setFloorName] = useState('');
  const [areaName, setAreaName] = useState('');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [approvalStatus, setApprovalStatus] = useState<'taslak' | 'onay_bekliyor' | 'onaylandi'>('onaylandi');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    const pid = defaultPositionId || positions[0]?.id || '';
    setPositionId(pid);
    const pos = positions.find((p) => p.id === pid);
    setUnit(pos?.unit || 'm³');
    setContractId(pos?.contract_id || '');
    setCostType('dogrudan');
    setCompanyName('');
    setSourceModule(defaultSourceModule);
    setStage(defaultStage);
    setDocumentNo('');
    setPartyName('');
    setDescription('');
    setQuantity('1');
    setUnitPrice('0');
    setBlockName('');
    setFloorName('');
    setAreaName('');
    setEntryDate(new Date().toISOString().slice(0, 10));
    setApprovalStatus('onaylandi');
    setNotes('');
  }, [open, defaultPositionId, defaultSourceModule, defaultStage, positions]);

  const selectedPos = positions.find((p) => p.id === positionId);
  const qtyNum = Number(String(quantity).replace(',', '.')) || 0;
  const priceNum = Number(String(unitPrice).replace(',', '.')) || 0;
  const totalAmount = qtyNum * priceNum;
  const budgetRefPrice = Number(selectedPos?.revised_unit_cost || selectedPos?.initial_unit_cost || 0);
  const overrunRate =
    sourceModule === 'satinalma' || stage === 'taahhut' || stage === 'tuketim'
      ? calcPriceOverrunRate(budgetRefPrice, priceNum)
      : 0;
  const recognized = shouldRecognizeCost(sourceModule, stage);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!positionId || !description.trim()) return;
    setSaving(true);
    try {
      await onSave({
        budget_position_id: positionId,
        contract_id: contractId || null,
        cost_type: costType,
        company_name: companyName,
        source_module: sourceModule,
        financial_stage: stage,
        document_no: documentNo,
        party_name: partyName,
        description,
        quantity: qtyNum,
        unit,
        unit_price: priceNum,
        amount: totalAmount,
        over_budget_rate: overrunRate,
        block_name: blockName,
        floor_name: floorName,
        area_name: areaName,
        entry_date: entryDate,
        approval_status: overrunRate > 0 ? 'onay_bekliyor' : approvalStatus,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Yeni Poz Bağlantılı Hareket Kaydı"
      subtitle="Her maliyet, taahhüt, stok çıkışı, fatura ve ödeme bir poza bağlanır; çift sayım otomatik engellenir."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls}>İlgili Poz *</label>
            <select
              className={inputCls}
              value={positionId}
              onChange={(e) => {
                setPositionId(e.target.value);
                const p = positions.find((x) => x.id === e.target.value);
                if (p) setUnit(p.unit);
              }}
              required
            >
              {positions.length === 0 && <option value="">Önce poz ekleyin</option>}
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.poz_code} – {p.poz_name} ({formatTRY(p.revised_unit_cost || p.initial_unit_cost)} / {p.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Sözleşme (İlişkili)</label>
            <select className={inputCls} value={contractId} onChange={(e) => setContractId(e.target.value)}>
              <option value="">Sözleşme seçilmedi</option>
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>{c.contract_no} – {c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Maliyet Türü</label>
            <select className={inputCls} value={costType} onChange={(e) => setCostType(e.target.value as BudgetCostType)}>
              {Object.entries(BUDGET_COST_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Şirket / Birim</label>
            <input className={inputCls} value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Örn: Raumops İnşaat" />
          </div>
          <div>
            <label className={labelCls}>Kaynak ERP Modülü</label>
            <select
              className={inputCls}
              value={sourceModule}
              onChange={(e) => setSourceModule(e.target.value as SourceModule)}
            >
              {Object.entries(SOURCE_MODULE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Finansal Durum (Ayrı Takip)</label>
            <select
              className={inputCls}
              value={stage}
              onChange={(e) => setStage(e.target.value as FinancialStage)}
            >
              {Object.entries(FINANCIAL_STAGE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
        </div>

        <div
          className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold ${
            recognized
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <span>
            {recognized
              ? 'Bu kayıt Gerçekleşen Maliyet toplamına dahil edilir.'
              : 'Bu kayıt ayrı finansal durum olarak izlenir; gerçekleşen maliyete çift sayım olmaması için eklenmez.'}
          </span>
          <Badge variant={recognized ? 'success' : 'secondary'}>
            {recognized ? 'Maliyete Dahil' : 'Ayrı İzlenir'}
          </Badge>
        </div>

        {overrunRate > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-800">
            <HugeiconsIcon icon={Alert02Icon} size={16} />
            <span>
              <strong>Bütçe üstü satın alma!</strong> Bütçe birim maliyeti {formatTRY(budgetRefPrice)} iken girilen fiyat{' '}
              <strong>%{overrunRate}</strong> daha yüksek. Kayıt otomatik olarak <strong>Onay Bekliyor</strong> durumuna alınır.
            </span>
          </div>
        )}

        <div>
          <label className={labelCls}>Açıklama *</label>
          <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} required placeholder="Örn: A Blok temel C30 beton çıkışı" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Miktar</label>
            <input className={inputCls} type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Birim</label>
            <input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Birim Fiyat (₺)</label>
            <input className={inputCls} type="number" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Belge No (İrsaliye / Fatura)</label>
            <input className={inputCls} value={documentNo} onChange={(e) => setDocumentNo(e.target.value)} placeholder="IRS-2026-042" />
          </div>
          <div>
            <label className={labelCls}>Firma / Personel / Tedarikçi</label>
            <input className={inputCls} value={partyName} onChange={(e) => setPartyName(e.target.value)} placeholder="Akçansa Beton" />
          </div>
          <div>
            <label className={labelCls}>Tarih</label>
            <input className={inputCls} type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Blok</label>
            <input className={inputCls} value={blockName} onChange={(e) => setBlockName(e.target.value)} placeholder="A Blok" />
          </div>
          <div>
            <label className={labelCls}>Kat</label>
            <input className={inputCls} value={floorName} onChange={(e) => setFloorName(e.target.value)} placeholder="Zemin" />
          </div>
          <div>
            <label className={labelCls}>Mahal / Alan</label>
            <input className={inputCls} value={areaName} onChange={(e) => setAreaName(e.target.value)} placeholder="Radye Temel" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <span>Toplam Tutar (Miktar × Birim Fiyat)</span>
          <span className="text-sm font-bold">{formatTRY(totalAmount)}</span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" disabled={saving || !positionId}>
            {saving ? 'Kaydediliyor...' : 'Hareketi Kaydet'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}

// 3. BÜTÇE VERSİYONU MODALI
export function VersionModal({
  open,
  onClose,
  nextVersionNo,
  defaultContractAmount,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  nextVersionNo: number;
  defaultContractAmount: number;
  onSave: (payload: {
    version_no: number;
    version_label: string;
    employer_name: string;
    project_manager: string;
    start_date: string | null;
    end_date: string | null;
    contract_amount: number;
    currency: string;
    status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'arsiv';
    notes: string;
  }) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [label, setLabel] = useState('');
  const [employer, setEmployer] = useState('');
  const [manager, setManager] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [contractAmt, setContractAmt] = useState('');
  const [currency, setCurrency] = useState('TRY');
  const [status, setStatus] = useState<'taslak' | 'onay_bekliyor' | 'onaylandi'>('taslak');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setLabel(`v${nextVersionNo} - ${nextVersionNo === 1 ? 'İlk Proje Bütçesi' : 'Revize Bütçe'}`);
    setEmployer('');
    setManager('');
    setStartDate('');
    setEndDate('');
    setContractAmt(defaultContractAmount > 0 ? String(defaultContractAmount) : '');
    setCurrency('TRY');
    setStatus('taslak');
    setNotes('');
  }, [open, nextVersionNo, defaultContractAmount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        version_no: nextVersionNo,
        version_label: label.trim() || `v${nextVersionNo}`,
        employer_name: employer.trim(),
        project_manager: manager.trim(),
        start_date: startDate || null,
        end_date: endDate || null,
        contract_amount: Number(contractAmt) || 0,
        currency,
        status,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Yeni Proje Bütçe Versiyonu"
      subtitle="Onaylı bütçeler doğrudan değiştirilmez; her versiyon geçmişte saklanır."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className={labelCls}>Versiyon Başlığı *</label>
          <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} required />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>İşveren</label>
            <input className={inputCls} value={employer} onChange={(e) => setEmployer(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Proje Yöneticisi</label>
            <input className={inputCls} value={manager} onChange={(e) => setManager(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Başlangıç Tarihi</label>
            <input className={inputCls} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Bitiş Tarihi</label>
            <input className={inputCls} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Sözleşme Bedeli</label>
            <input className={inputCls} type="number" value={contractAmt} onChange={(e) => setContractAmt(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Para Birimi</label>
            <select className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="TRY">TRY (₺)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Onay Durumu</label>
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as 'taslak' | 'onay_bekliyor' | 'onaylandi')}>
            <option value="taslak">Taslak</option>
            <option value="onay_bekliyor">Onay Bekliyor</option>
            <option value="onaylandi">Onaylandı</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Notlar</label>
          <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Oluşturuluyor...' : 'Versiyon Oluştur'}</Button>
        </div>
      </form>
    </ModalShell>
  );
}

// 4. BÜTÇE REVİZYONU TALEBİ MODALI
export function RevisionModal({
  open,
  onClose,
  positions,
  defaultPositionId,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  positions: BudgetPosition[];
  defaultPositionId?: string;
  onSave: (
    pos: BudgetPosition,
    payload: {
      revision_type: 'miktar' | 'fiyat' | 'miktar_ve_fiyat' | 'yeni_poz' | 'kapsam_disi';
      new_qty: number;
      new_unit_cost: number;
      reason: string;
      requested_by: string;
    }
  ) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [positionId, setPositionId] = useState('');
  const [revType, setRevType] = useState<'miktar' | 'fiyat' | 'miktar_ve_fiyat' | 'yeni_poz' | 'kapsam_disi'>('miktar_ve_fiyat');
  const [newQty, setNewQty] = useState('');
  const [newUnitCost, setNewUnitCost] = useState('');
  const [reason, setReason] = useState('');
  const [requestedBy, setRequestedBy] = useState('Maliyet Uzmanı');

  useEffect(() => {
    if (!open) return;
    const pid = defaultPositionId || positions[0]?.id || '';
    setPositionId(pid);
    const p = positions.find((x) => x.id === pid);
    setNewQty(String(p?.revised_qty || p?.initial_qty || 0));
    setNewUnitCost(String(p?.revised_unit_cost || p?.initial_unit_cost || 0));
    setReason('');
  }, [open, defaultPositionId, positions]);

  const pos = positions.find((p) => p.id === positionId);
  const oldTotal = (pos?.revised_qty || pos?.initial_qty || 0) * (pos?.revised_unit_cost || pos?.initial_unit_cost || 0);
  const newTotal = (Number(newQty) || 0) * (Number(newUnitCost) || 0);
  const delta = newTotal - oldTotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pos || !reason.trim()) return;
    setSaving(true);
    try {
      await onSave(pos, {
        revision_type: revType,
        new_qty: Number(newQty) || 0,
        new_unit_cost: Number(newUnitCost) || 0,
        reason,
        requested_by: requestedBy,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Bütçe Revizyonu Talebi"
      subtitle="Onaylı bütçe sessizce değiştirilmez; talep onaylandığında revize bütçeye işlenir."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className={labelCls}>Poz Seçin *</label>
          <select
            className={inputCls}
            value={positionId}
            onChange={(e) => {
              setPositionId(e.target.value);
              const p = positions.find((x) => x.id === e.target.value);
              if (p) {
                setNewQty(String(p.revised_qty || p.initial_qty || 0));
                setNewUnitCost(String(p.revised_unit_cost || p.initial_unit_cost || 0));
              }
            }}
            required
          >
            {positions.map((p) => (
              <option key={p.id} value={p.id}>{p.poz_code} – {p.poz_name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Revizyon Türü</label>
            <select className={inputCls} value={revType} onChange={(e) => setRevType(e.target.value as typeof revType)}>
              <option value="miktar_ve_fiyat">Miktar ve Fiyat</option>
              <option value="miktar">Sadece Miktar</option>
              <option value="fiyat">Sadece Fiyat</option>
              <option value="yeni_poz">Yeni Keşif / Poz</option>
              <option value="kapsam_disi">Kapsam Dışı</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Talep Eden</label>
            <input className={inputCls} value={requestedBy} onChange={(e) => setRequestedBy(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Yeni Miktar</label>
            <input className={inputCls} type="number" step="0.01" value={newQty} onChange={(e) => setNewQty(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Yeni Birim Maliyet (₺)</label>
            <input className={inputCls} type="number" step="0.01" value={newUnitCost} onChange={(e) => setNewUnitCost(e.target.value)} />
          </div>
        </div>

        <div className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold ${delta > 0 ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'}`}>
          <span>Revizyon Bütçe Etkisi</span>
          <span className="font-bold">{delta >= 0 ? '+' : ''}{formatTRY(delta)}</span>
        </div>

        <div>
          <label className={labelCls}>Revizyon Gerekçesi *</label>
          <textarea className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="Örn: Zemin etüdü sonrası ek betonarme miktarı" />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" disabled={saving || !pos}>
            {saving ? 'Gönderiliyor...' : 'Onaya Gönder'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}

// 5. POZ KÜTÜPHANESİNDEN İÇE AKTARMA MODALI
export function LibraryImportModal({
  open,
  onClose,
  items,
  existingCodes,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  items: LibraryPositionOption[];
  existingCodes: Set<string>;
  onImport: (item: LibraryPositionOption) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [importingId, setImportingId] = useState<string | null>(null);

  const filtered = items.filter(
    (it) =>
      it.poz_no.toLowerCase().includes(search.toLowerCase()) ||
      it.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Ana Poz Kütüphanesinden İçe Aktar"
      subtitle="Poz kütüphanesindeki standart veya özel pozları tek tıkla proje bütçesine bağlayın."
    >
      <div className="space-y-3">
        <input
          className={inputCls}
          placeholder="Poz kodu veya adı ile ara..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="max-h-80 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">
              <HugeiconsIcon icon={Layers01Icon} size={24} className="mx-auto mb-2 opacity-40" />
              Poz kütüphanesinde eşleşen kayıt bulunamadı.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-zinc-50 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                <tr>
                  <th className="px-3 py-2 font-semibold">Poz No</th>
                  <th className="px-3 py-2 font-semibold">Poz Adı</th>
                  <th className="px-3 py-2 font-semibold">Birim</th>
                  <th className="px-3 py-2 font-semibold text-right">Birim Maliyet</th>
                  <th className="px-3 py-2 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filtered.map((it) => {
                  const exists = existingCodes.has(it.poz_no);
                  return (
                    <tr key={it.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                      <td className="px-3 py-2 font-mono font-semibold text-zinc-900 dark:text-zinc-100">{it.poz_no}</td>
                      <td className="px-3 py-2 text-zinc-700 dark:text-zinc-300">{it.name}</td>
                      <td className="px-3 py-2 text-zinc-500">{it.unit}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatTRY(it.unit_cost || it.unit_price)}</td>
                      <td className="px-3 py-2 text-right">
                        {exists ? (
                          <Badge variant="success">
                            <HugeiconsIcon icon={CheckmarkBadge01Icon} size={12} className="mr-1" /> Eklendi
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            disabled={importingId === it.id}
                            onClick={async () => {
                              setImportingId(it.id);
                              try {
                                await onImport(it);
                              } finally {
                                setImportingId(null);
                              }
                            }}
                          >
                            {importingId === it.id ? '...' : 'Ekle'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
