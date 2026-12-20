'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  History,
  Layers,
  Lock,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { supabase, type Profile, type Project } from '@/lib/supabase';
import { downloadPdfReport } from '@/lib/pdfExport';
import {
  APPROVAL_STATUS_LABELS,
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  type ContractAuditLog,
  type ContractDeductionRule,
  type ContractDocument,
  type ContractStatus,
  type ContractType,
  type ErpContract,
  type HakedisSubModule,
  type RolePermissions,
} from '@/lib/sozlesmePozTypes';
import {
  fmtCurrencyTR,
  fmtDateTR,
  generateContractNo,
  roundMoney,
} from '@/lib/sozlesmePozCalc';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface ContractsModuleProps {
  projectId: string;
  project?: Project;
  profile: Profile;
  permissions: RolePermissions;
  onNavigate: (sub: HakedisSubModule, contractId?: string) => void;
  onContractsChanged?: () => void;
}

const DEFAULT_DEDUCTION_RULES: ContractDeductionRule[] = [
  { deduction_type: 'kdv_tevkifat', name: 'KDV Tevkifatı (4/10)', calc_method: 'oran', rate: 40, fixed_amount: 0, basis: 'kdv_tutari', calc_order: 1, valid_from: null, valid_to: null, is_active: true },
  { deduction_type: 'teminat', name: 'Nakit Teminat Kesintisi', calc_method: 'oran', rate: 5, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 2, valid_from: null, valid_to: null, is_active: true },
  { deduction_type: 'avans', name: 'Avans Mahsubu', calc_method: 'oran', rate: 0, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 3, valid_from: null, valid_to: null, is_active: false },
  { deduction_type: 'stopaj', name: 'Gelir Vergisi Stopajı', calc_method: 'oran', rate: 0, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 4, valid_from: null, valid_to: null, is_active: false },
  { deduction_type: 'damga', name: 'Damga Vergisi', calc_method: 'oran', rate: 0.948, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 5, valid_from: null, valid_to: null, is_active: false },
  { deduction_type: 'sgk', name: 'SGK Prim Kesintisi', calc_method: 'oran', rate: 0, fixed_amount: 0, basis: 'hakedis_tutari', calc_order: 6, valid_from: null, valid_to: null, is_active: false },
];

const emptyContractForm = (projectId: string, project?: Project, count = 0): Partial<ErpContract> => ({
  project_id: projectId,
  contract_no: generateContractNo(project?.code, count),
  name: '',
  site_name: project?.location || '',
  employer_name: '',
  contractor_name: '',
  subcontractor_name: '',
  tax_no: '',
  tax_office: '',
  authorized_person: '',
  phone: '',
  email: '',
  contract_type: 'birim_fiyat',
  sector_type: 'ozel',
  currency: 'TRY',
  initial_amount: 0,
  current_amount: 0,
  kdv_included: false,
  kdv_rate: 20,
  hakedis_period: 'Aylık',
  payment_term_days: 30,
  payment_method: 'Havale / EFT',
  hakedis_day: 25,
  approval_days: 10,
  payment_days: 15,
  work_increase_limit: 20,
  work_decrease_limit: 20,
  price_adjustment_enabled: false,
  price_adjustment_method: 'Kamu Pn Endeks',
  contract_date: new Date().toISOString().slice(0, 10),
  site_delivery_date: null,
  start_date: new Date().toISOString().slice(0, 10),
  planned_end_date: null,
  actual_end_date: null,
  subject: '',
  scope: '',
  contract_manager: '',
  technical_office_manager: '',
  project_manager: '',
  description: '',
  status: 'taslak',
  approval_status: 'taslak',
  current_version: 1,
  advance_enabled: false,
  advance_amount: 0,
  advance_rate: 0,
  advance_payment_date: null,
  advance_deduction_method: 'oransal',
  advance_deduction_rate: 0,
  advance_remaining: 0,
  cash_bond_rate: 5,
  performance_bond_rate: 6,
  bond_amount: 0,
  bond_type: 'Teminat Mektubu',
  bond_letter_no: '',
  bond_bank_name: '',
  bond_start_date: null,
  bond_end_date: null,
  bond_return_terms: 'Geçici kabul sonrası %50, kesin kabul sonrası %50 iade',
  bond_return_date: null,
  price_diff_config: {
    base_date: new Date().toISOString().slice(0, 10),
    index_source: 'TÜİK',
    weight_material: 0.5,
    weight_labor: 0.3,
    weight_machinery: 0.15,
    weight_other: 0.05,
    period: 'Aylık',
  },
  work_schedule: [],
  approvals: {},
});

const FORM_TABS = [
  { id: 1, label: '1. Genel Bilgiler' },
  { id: 2, label: '2. Ticari Şartlar' },
  { id: 3, label: '3. Avans & Teminat' },
  { id: 4, label: '4. Vergi & Kesintiler' },
  { id: 5, label: '5. Fiyat Farkı' },
  { id: 6, label: '6. İş Programı' },
  { id: 7, label: '7. Belgeler' },
  { id: 8, label: '8. Onay & Yetkiler' },
];

export function ContractsModule({
  projectId,
  project,
  profile,
  permissions,
  onNavigate,
  onContractsChanged,
}: ContractsModuleProps) {
  const [contracts, setContracts] = useState<ErpContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [msg, setMsg] = useState<string | null>(null);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [viewOnly, setViewOnly] = useState(false);
  const [activeTab, setActiveTab] = useState(1);
  const [form, setForm] = useState<Partial<ErpContract>>({});
  const [deductions, setDeductions] = useState<ContractDeductionRule[]>(DEFAULT_DEDUCTION_RULES);
  const [docs, setDocs] = useState<ContractDocument[]>([]);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState('sozlesme');
  const [saving, setSaving] = useState(false);

  // History Drawer
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLogs, setHistoryLogs] = useState<ContractAuditLog[]>([]);
  const [historyTitle, setHistoryTitle] = useState('');

  const loadContracts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('erp_contracts')
      .select('*')
      .eq('project_id', projectId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (!error) setContracts((data ?? []) as ErpContract[]);
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    loadContracts();
  }, [loadContracts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (typeFilter !== 'all' && c.contract_type !== typeFilter) return false;
      if (!q) return true;
      return (
        c.contract_no.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.contractor_name.toLowerCase().includes(q) ||
        c.employer_name.toLowerCase().includes(q)
      );
    });
  }, [contracts, search, statusFilter, typeFilter]);

  const kpis = useMemo(() => {
    const total = contracts.length;
    const active = contracts.filter((c) => c.status === 'aktif' || c.status === 'onaylandi').length;
    const initialSum = contracts.reduce((s, c) => s + Number(c.initial_amount || 0), 0);
    const currentSum = contracts.reduce((s, c) => s + Number(c.current_amount || 0), 0);
    return { total, active, initialSum, currentSum };
  }, [contracts]);

  const writeAudit = async (entityId: string, action: string, description: string, oldVal?: unknown, newVal?: unknown) => {
    await supabase.from('contract_audit_logs').insert({
      project_id: projectId,
      entity_type: 'contract',
      entity_id: entityId,
      action,
      changed_by: profile.full_name || profile.email,
      old_value: oldVal ?? null,
      new_value: newVal ?? null,
      description,
    });
  };

  const openCreate = () => {
    setForm(emptyContractForm(projectId, project, contracts.length));
    setDeductions(DEFAULT_DEDUCTION_RULES);
    setDocs([]);
    setViewOnly(false);
    setActiveTab(1);
    setModalOpen(true);
  };

  const openEditOrView = async (c: ErpContract, readOnly: boolean) => {
    const locked = !readOnly && (c.approval_status === 'onaylandi' || c.status === 'tamamlandi');
    if (locked) {
      setMsg('Onaylanmış veya tamamlanmış sözleşmeler doğrudan değiştirilemez. Zeyilname/Revizyon oluşturun.');
    }
    setForm({ ...c });
    setViewOnly(readOnly || locked);
    setActiveTab(1);
    setModalOpen(true);

    const [{ data: dedData }, { data: docData }] = await Promise.all([
      supabase.from('contract_deductions').select('*').eq('contract_id', c.id).order('calc_order'),
      supabase.from('contract_documents').select('*').eq('contract_id', c.id).order('created_at', { ascending: false }),
    ]);
    setDeductions((dedData && dedData.length > 0 ? dedData : DEFAULT_DEDUCTION_RULES) as ContractDeductionRule[]);
    setDocs((docData ?? []) as ContractDocument[]);
  };

  const handleSave = async () => {
    if (!form.name?.trim() || !form.contract_no?.trim()) {
      setMsg('Sözleşme numarası ve sözleşme adı zorunludur.');
      return;
    }
    setSaving(true);
    setMsg(null);
    const initialAmt = roundMoney(Number(form.initial_amount || 0));
    const payload = {
      ...form,
      project_id: projectId,
      initial_amount: initialAmt,
      current_amount: form.id ? roundMoney(Number(form.current_amount || initialAmt)) : initialAmt,
      advance_remaining: form.id
        ? roundMoney(Number(form.advance_remaining ?? form.advance_amount ?? 0))
        : roundMoney(Number(form.advance_amount || 0)),
      created_by: form.created_by || profile.full_name || profile.email,
      updated_at: new Date().toISOString(),
    };

    try {
      let contractId = form.id;
      if (contractId) {
        const { error } = await supabase.from('erp_contracts').update(payload).eq('id', contractId);
        if (error) throw error;
        await writeAudit(contractId, 'update', `${payload.contract_no} güncellendi`);
      } else {
        const { data, error } = await supabase.from('erp_contracts').insert(payload).select().single();
        if (error) throw error;
        contractId = data.id;
        await supabase.from('contract_versions').insert({
          contract_id: contractId,
          version_no: 1,
          reason: 'İlk sözleşme kaydı',
          amount_snapshot: initialAmt,
          snapshot_data: payload,
          created_by: profile.full_name || profile.email,
        });
        await writeAudit(contractId!, 'create', `${payload.contract_no} oluşturuldu`);
      }

      if (contractId) {
        await supabase.from('contract_deductions').delete().eq('contract_id', contractId);
        if (deductions.length > 0) {
          await supabase.from('contract_deductions').insert(
            deductions.map((d, idx) => ({
              contract_id: contractId,
              deduction_type: d.deduction_type,
              name: d.name,
              calc_method: d.calc_method,
              rate: Number(d.rate || 0),
              fixed_amount: Number(d.fixed_amount || 0),
              basis: d.basis,
              calc_order: idx + 1,
              valid_from: d.valid_from || null,
              valid_to: d.valid_to || null,
              is_active: d.is_active,
            }))
          );
        }
      }

      setModalOpen(false);
      setMsg('Sözleşme başarıyla kaydedildi.');
      await loadContracts();
      onContractsChanged?.();
    } catch (e: unknown) {
      setMsg(`Hata: ${e instanceof Error ? e.message : 'Kayıt başarısız'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (c: ErpContract) => {
    const newNo = generateContractNo(project?.code, contracts.length);
    const { id: _id, created_at: _ca, updated_at: _ua, ...rest } = c;
    const { data, error } = await supabase
      .from('erp_contracts')
      .insert({
        ...rest,
        contract_no: newNo,
        name: `${c.name} (Kopya)`,
        status: 'taslak',
        approval_status: 'taslak',
        current_version: 1,
        current_amount: c.initial_amount,
      })
      .select()
      .single();
    if (!error && data) {
      await writeAudit(data.id, 'copy', `${c.contract_no} sözleşmesinden kopyalandı`);
      setMsg(`Sözleşme ${newNo} olarak kopyalandı.`);
      loadContracts();
    }
  };

  const handleCloseContract = async (c: ErpContract) => {
    if (!confirm(`${c.contract_no} sözleşmesini kapatmak (Tamamlandı) istiyor musunuz?`)) return;
    await supabase
      .from('erp_contracts')
      .update({ status: 'tamamlandi', actual_end_date: new Date().toISOString().slice(0, 10) })
      .eq('id', c.id);
    await writeAudit(c.id, 'close', 'Sözleşme kapatıldı (Tamamlandı)');
    setMsg('Sözleşme kapatıldı.');
    loadContracts();
  };

  const handleApproveStep = async (c: ErpContract, step: 'teknik' | 'pm' | 'finans' | 'yonetici') => {
    if (!permissions.canApprove && step !== 'teknik') {
      setMsg('Bu onay adımı için yetkiniz bulunmamaktadır.');
      return;
    }
    const { data, error } = await supabase.rpc('approve_contract_step', {
      p_contract_id: c.id,
      p_step: step,
      p_approver: profile.full_name || profile.email,
      p_note: '',
    });
    if (error) {
      setMsg(`Onay RPC hatası (009_sozlesme_poz_rpc.sql uygulanmalı): ${error.message}`);
      return;
    }
    const res = data as { approval_status: ErpContract['approval_status']; status: ErpContract['status']; approvals: ErpContract['approvals'] };
    setForm((prev) => ({
      ...prev,
      approval_status: res.approval_status,
      status: res.status,
      approvals: res.approvals,
    }));
    setMsg(`Onay adımı kaydedildi: ${step.toUpperCase()}`);
    loadContracts();
  };

  const handleApproveContract = async (c: ErpContract) => {
    await handleApproveStep(c, 'yonetici');
  };

  const handleOpenHistory = async (c: ErpContract) => {
    setHistoryTitle(`${c.contract_no} — ${c.name}`);
    setHistoryOpen(true);
    const { data } = await supabase
      .from('contract_audit_logs')
      .select('*')
      .eq('entity_id', c.id)
      .order('created_at', { ascending: false });
    setHistoryLogs((data ?? []) as ContractAuditLog[]);
  };

  const handleExportExcel = () => {
    const rows = filtered.map((c) => ({
      'Sözleşme No': c.contract_no,
      'Sözleşme Adı': c.name,
      'Şantiye': c.site_name,
      'İşveren': c.employer_name,
      'Yüklenici': c.contractor_name,
      'Tür': CONTRACT_TYPE_LABELS[c.contract_type],
      'İlk Bedel': c.initial_amount,
      'Güncel Bedel': c.current_amount,
      'Para Birimi': c.currency,
      'Sözleşme Tarihi': fmtDateTR(c.contract_date),
      'Başlama Tarihi': fmtDateTR(c.start_date),
      'Bitiş Tarihi': fmtDateTR(c.planned_end_date),
      'Sorumlu': c.contract_manager,
      'Durum': CONTRACT_STATUS_LABELS[c.status],
      'Onay': APPROVAL_STATUS_LABELS[c.approval_status],
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sözleşmeler');
    XLSX.writeFile(wb, `Sozlesmeler_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handlePrint = () => {
    downloadPdfReport({
      filename: `Sozlesmeler_${project?.name || 'RaumOps'}.pdf`,
      title: 'Sozlesme Listesi ve Ozet Raporu',
      subtitle: project?.name || '',
      orientation: 'landscape',
      meta: [
        { label: 'Toplam Sozlesme', value: String(filtered.length) },
        {
          label: 'Durum Filtresi',
          value: statusFilter === 'all' ? 'Tumu' : CONTRACT_STATUS_LABELS[statusFilter as ContractStatus] || statusFilter,
        },
      ],
      columns: [
        { header: 'Sozlesme No', widthRatio: 0.14 },
        { header: 'Sozlesme Adi', widthRatio: 0.24 },
        { header: 'Firma', widthRatio: 0.18 },
        { header: 'Tur', widthRatio: 0.12 },
        { header: 'Durum', widthRatio: 0.12 },
        { header: 'Guncel Bedel', widthRatio: 0.12, align: 'right' },
        { header: 'Vers.', widthRatio: 0.08, align: 'right' },
      ],
      rows: filtered.map((c) => [
        c.contract_no,
        c.name,
        c.subcontractor_name || c.contractor_name || c.employer_name || '-',
        CONTRACT_TYPE_LABELS[c.contract_type],
        CONTRACT_STATUS_LABELS[c.status],
        fmtCurrencyTR(c.current_amount, c.currency),
        `v${c.current_version}`,
      ]),
      summary: [
        {
          label: 'Toplam Guncel Bedel',
          value: fmtCurrencyTR(filtered.reduce((a, c) => a + Number(c.current_amount || 0), 0)),
          bold: true,
        },
      ],
    });
  };

  const handleAddDocument = async (file?: File) => {
    if (!form.id || (!newDocTitle.trim() && !file)) return;
    const title = newDocTitle.trim() || file?.name || 'Belge';
    let fileUrl = '';
    let fileName = file?.name || `${title.toLowerCase().replace(/\s+/g, '_')}.pdf`;
    let fileSize = file?.size || 0;

    if (file) {
      const storagePath = `contracts/${form.id}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: upErr } = await supabase.storage
        .from('contract-documents')
        .upload(storagePath, file, { upsert: true });
      if (!upErr) {
        const { data: pub } = supabase.storage.from('contract-documents').getPublicUrl(storagePath);
        fileUrl = pub.publicUrl;
      } else {
        setMsg(`Storage yükleme uyarısı ('contract-documents' bucket gerekli): ${upErr.message}`);
      }
    }

    const { data } = await supabase
      .from('contract_documents')
      .insert({
        contract_id: form.id,
        doc_type: newDocType,
        title,
        file_name: fileName,
        file_url: fileUrl,
        file_size: fileSize,
        uploaded_by: profile.full_name || profile.email,
      })
      .select()
      .single();
    if (data) {
      setDocs((prev) => [data as ContractDocument, ...prev]);
      setNewDocTitle('');
      setMsg(fileUrl ? 'Belge Storage’a yüklendi ve kaydedildi.' : 'Belge kaydı oluşturuldu.');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Kartları */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] font-medium text-zinc-500">Toplam Sözleşme</div>
          <div className="mt-1 text-2xl font-bold text-zinc-950 dark:text-zinc-50">{kpis.total}</div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">{kpis.active} aktif / onaylı</div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] font-medium text-zinc-500">İlk Sözleşme Toplamı</div>
          <div className="mt-1 text-lg font-bold text-zinc-950 dark:text-zinc-50">
            {permissions.canViewFinancials ? fmtCurrencyTR(kpis.initialSum) : '***'}
          </div>
          <div className="text-[11px] text-zinc-500">Başlangıç keşif toplamı</div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] font-medium text-zinc-500">Güncel Sözleşme Toplamı</div>
          <div className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
            {permissions.canViewFinancials ? fmtCurrencyTR(kpis.currentSum) : '***'}
          </div>
          <div className="text-[11px] text-zinc-500">Zeyilnameler dahil</div>
        </Card>
        <Card className="p-3.5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
          <div className="text-[11px] font-medium text-zinc-500">Net Revizyon Farkı</div>
          <div className="mt-1 text-lg font-bold text-sky-600 dark:text-sky-400">
            {permissions.canViewFinancials ? fmtCurrencyTR(kpis.currentSum - kpis.initialSum) : '***'}
          </div>
          <div className="text-[11px] text-zinc-500">İlk bedele göre değişim</div>
        </Card>
      </div>

      {/* Üst Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Sözleşme no, ad, yüklenici ara..."
              className="h-8 w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent pl-8 pr-3 text-xs outline-none focus:border-amber-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
          >
            <option value="all">Tüm Durumlar</option>
            {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
          >
            <option value="all">Tüm Türler</option>
            {Object.entries(CONTRACT_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canExport && (
            <>
              <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-8 text-xs gap-1.5">
                <Download className="h-3.5 w-3.5" /> Excel&apos;e Aktar
              </Button>
              <Button variant="outline" size="sm" onClick={handlePrint} className="h-8 text-xs gap-1.5">
                <Printer className="h-3.5 w-3.5" /> Yazdır / PDF
              </Button>
            </>
          )}
          {permissions.canCreate && (
            <Button
              size="sm"
              onClick={openCreate}
              className="h-8 text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> Yeni Sözleşme
            </Button>
          )}
        </div>
      </div>

      {msg && (
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Sözleşme Listesi Tablosu */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2.5">Sözleşme No</th>
              <th className="px-3 py-2.5">Sözleşme Adı / Şantiye</th>
              <th className="px-3 py-2.5">İşveren / Yüklenici</th>
              <th className="px-3 py-2.5">Tür</th>
              <th className="px-3 py-2.5 text-right">İlk Bedel</th>
              <th className="px-3 py-2.5 text-right">Güncel Bedel</th>
              <th className="px-3 py-2.5">Tarihler</th>
              <th className="px-3 py-2.5">Durum / Onay</th>
              <th className="px-3 py-2.5 text-right">İşlemler</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-zinc-500">Sözleşmeler yükleniyor...</td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-zinc-500">
                  Henüz sözleşme kaydı yok. &quot;Yeni Sözleşme&quot; butonuyla ilk sözleşmenizi oluşturun.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <td className="px-3 py-2.5 font-mono font-semibold text-amber-600 dark:text-amber-400">
                    {c.contract_no}
                    <div className="text-[10px] text-zinc-400">v{c.current_version}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{c.name}</div>
                    <div className="text-[11px] text-zinc-500">{c.site_name || project?.name}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="text-zinc-800 dark:text-zinc-200">{c.contractor_name || '—'}</div>
                    <div className="text-[11px] text-zinc-500">{c.employer_name || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant="outline" className="text-[10px]">
                      {CONTRACT_TYPE_LABELS[c.contract_type]}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {permissions.canViewFinancials ? fmtCurrencyTR(c.initial_amount, c.currency) : '***'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {permissions.canViewFinancials ? fmtCurrencyTR(c.current_amount, c.currency) : '***'}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-zinc-500">
                    <div>Baş: {fmtDateTR(c.start_date)}</div>
                    <div>Bit: {fmtDateTR(c.planned_end_date)}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col gap-1">
                      <Badge variant={c.status === 'aktif' || c.status === 'onaylandi' ? 'success' : 'secondary'} className="w-fit text-[10px]">
                        {CONTRACT_STATUS_LABELS[c.status]}
                      </Badge>
                      <span className="text-[10px] text-zinc-500">{APPROVAL_STATUS_LABELS[c.approval_status]}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button title="Görüntüle" onClick={() => openEditOrView(c, true)} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><Eye className="h-3.5 w-3.5" /></button>
                      {permissions.canEdit && (
                        <button title="Düzenle" onClick={() => openEditOrView(c, false)} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><Edit3 className="h-3.5 w-3.5" /></button>
                      )}
                      <button title="Poz Ekle / Keşif" onClick={() => onNavigate('sozlesme-pozlari', c.id)} className="rounded p-1 text-sky-600 hover:bg-sky-500/10"><Layers className="h-3.5 w-3.5" /></button>
                      <button title="Zeyilname / Revizyon" onClick={() => onNavigate('zeyilname-revizyon', c.id)} className="rounded p-1 text-amber-600 hover:bg-amber-500/10"><FilePlus2 className="h-3.5 w-3.5" /></button>
                      <button title="Kopyala" onClick={() => handleCopy(c)} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><Copy className="h-3.5 w-3.5" /></button>
                      <button title="Geçmiş" onClick={() => handleOpenHistory(c)} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700"><History className="h-3.5 w-3.5" /></button>
                      {c.status !== 'tamamlandi' && permissions.canApprove && (
                        <button title="Sözleşmeyi Kapat" onClick={() => handleCloseContract(c)} className="rounded p-1 text-rose-500 hover:bg-rose-500/10"><Lock className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 8 Sekmeli Sözleşme Oluşturma / Düzenleme Modalı */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  {viewOnly ? 'Sözleşme Detayı' : form.id ? 'Sözleşme Düzenle' : 'Yeni Sözleşme Oluştur'}
                </h2>
                <p className="text-[11px] text-zinc-500">{form.contract_no} • {project?.name}</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 8 Sekme */}
            <div className="flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-4 py-2">
              {FORM_TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors ${
                    activeTab === t.id
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* İçerik */}
            <div className="flex-1 overflow-y-auto p-5 text-xs">
              {activeTab === 1 && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Field label="Sözleşme No *">
                    <input disabled={viewOnly} value={form.contract_no || ''} onChange={(e) => setForm({ ...form, contract_no: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Sözleşme Adı *" className="md:col-span-2">
                    <input disabled={viewOnly} value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Örn: A Blok Kaba İnşaat Yapım Sözleşmesi" className="inp" />
                  </Field>
                  <Field label="Şantiye">
                    <input disabled={viewOnly} value={form.site_name || ''} onChange={(e) => setForm({ ...form, site_name: e.target.value })} className="inp" />
                  </Field>
                  <Field label="İşveren Firma">
                    <input disabled={viewOnly} value={form.employer_name || ''} onChange={(e) => setForm({ ...form, employer_name: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Yüklenici Firma">
                    <input disabled={viewOnly} value={form.contractor_name || ''} onChange={(e) => setForm({ ...form, contractor_name: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Alt Yüklenici">
                    <input disabled={viewOnly} value={form.subcontractor_name || ''} onChange={(e) => setForm({ ...form, subcontractor_name: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Vergi No">
                    <input disabled={viewOnly} value={form.tax_no || ''} onChange={(e) => setForm({ ...form, tax_no: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Vergi Dairesi">
                    <input disabled={viewOnly} value={form.tax_office || ''} onChange={(e) => setForm({ ...form, tax_office: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Yetkili Kişi">
                    <input disabled={viewOnly} value={form.authorized_person || ''} onChange={(e) => setForm({ ...form, authorized_person: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Telefon">
                    <input disabled={viewOnly} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="inp" />
                  </Field>
                  <Field label="E-posta">
                    <input disabled={viewOnly} value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Sözleşme Tarihi">
                    <input type="date" disabled={viewOnly} value={form.contract_date || ''} onChange={(e) => setForm({ ...form, contract_date: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Yer Teslim Tarihi">
                    <input type="date" disabled={viewOnly} value={form.site_delivery_date || ''} onChange={(e) => setForm({ ...form, site_delivery_date: e.target.value })} className="inp" />
                  </Field>
                  <Field label="İşe Başlama Tarihi">
                    <input type="date" disabled={viewOnly} value={form.start_date || ''} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Planlanan Bitiş">
                    <input type="date" disabled={viewOnly} value={form.planned_end_date || ''} onChange={(e) => setForm({ ...form, planned_end_date: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Sözleşme Sorumlusu">
                    <input disabled={viewOnly} value={form.contract_manager || ''} onChange={(e) => setForm({ ...form, contract_manager: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Teknik Ofis Sorumlusu">
                    <input disabled={viewOnly} value={form.technical_office_manager || ''} onChange={(e) => setForm({ ...form, technical_office_manager: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Proje Müdürü">
                    <input disabled={viewOnly} value={form.project_manager || ''} onChange={(e) => setForm({ ...form, project_manager: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Sözleşme Durumu">
                    <select disabled={viewOnly} value={form.status || 'taslak'} onChange={(e) => setForm({ ...form, status: e.target.value as ContractStatus })} className="inp">
                      {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="İş Kapsamı / Açıklama" className="md:col-span-3">
                    <textarea rows={2} disabled={viewOnly} value={form.scope || ''} onChange={(e) => setForm({ ...form, scope: e.target.value })} className="inp" />
                  </Field>
                </div>
              )}

              {activeTab === 2 && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Field label="Sözleşme Türü">
                    <select disabled={viewOnly} value={form.contract_type || 'birim_fiyat'} onChange={(e) => setForm({ ...form, contract_type: e.target.value as ContractType })} className="inp">
                      {Object.entries(CONTRACT_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sektör / Mevzuat">
                    <select disabled={viewOnly} value={form.sector_type || 'ozel'} onChange={(e) => setForm({ ...form, sector_type: e.target.value as 'kamu' | 'ozel' })} className="inp">
                      <option value="ozel">Özel Sektör</option>
                      <option value="kamu">Kamu (4735 Sayılı Kanun)</option>
                    </select>
                  </Field>
                  <Field label="Para Birimi">
                    <select disabled={viewOnly} value={form.currency || 'TRY'} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="inp">
                      <option value="TRY">TRY (₺)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                    </select>
                  </Field>
                  <Field label="İlk Sözleşme Bedeli">
                    <input type="number" step="0.01" disabled={viewOnly} value={form.initial_amount ?? 0} onChange={(e) => setForm({ ...form, initial_amount: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="KDV Oranı (%)">
                    <input type="number" step="0.01" disabled={viewOnly} value={form.kdv_rate ?? 20} onChange={(e) => setForm({ ...form, kdv_rate: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="KDV Durumu">
                    <select disabled={viewOnly} value={form.kdv_included ? 'dahil' : 'haric'} onChange={(e) => setForm({ ...form, kdv_included: e.target.value === 'dahil' })} className="inp">
                      <option value="haric">KDV Hariç</option>
                      <option value="dahil">KDV Dahil</option>
                    </select>
                  </Field>
                  <Field label="Hakediş Dönemi">
                    <select disabled={viewOnly} value={form.hakedis_period || 'Aylık'} onChange={(e) => setForm({ ...form, hakedis_period: e.target.value })} className="inp">
                      <option value="Aylık">Aylık</option>
                      <option value="15 Günlük">15 Günlük</option>
                      <option value="İlerleme Bazlı">İlerleme Bazlı</option>
                    </select>
                  </Field>
                  <Field label="Ödeme Vadesi (Gün)">
                    <input type="number" disabled={viewOnly} value={form.payment_term_days ?? 30} onChange={(e) => setForm({ ...form, payment_term_days: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Ödeme Yöntemi">
                    <input disabled={viewOnly} value={form.payment_method || ''} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="inp" />
                  </Field>
                  <Field label="İş Artışı Limiti (%)">
                    <input type="number" disabled={viewOnly} value={form.work_increase_limit ?? 20} onChange={(e) => setForm({ ...form, work_increase_limit: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="İş Azalışı Limiti (%)">
                    <input type="number" disabled={viewOnly} value={form.work_decrease_limit ?? 20} onChange={(e) => setForm({ ...form, work_decrease_limit: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Hakediş Düzenleme Günü">
                    <input type="number" disabled={viewOnly} value={form.hakedis_day ?? 25} onChange={(e) => setForm({ ...form, hakedis_day: Number(e.target.value) })} className="inp" />
                  </Field>
                </div>
              )}

              {activeTab === 3 && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Field label="Avans Verilecek mi?">
                    <select disabled={viewOnly} value={form.advance_enabled ? 'evet' : 'hayir'} onChange={(e) => setForm({ ...form, advance_enabled: e.target.value === 'evet' })} className="inp">
                      <option value="hayir">Hayır</option>
                      <option value="evet">Evet</option>
                    </select>
                  </Field>
                  <Field label="Avans Tutarı">
                    <input type="number" disabled={viewOnly || !form.advance_enabled} value={form.advance_amount ?? 0} onChange={(e) => setForm({ ...form, advance_amount: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Avans Mahsup Oranı (%)">
                    <input type="number" disabled={viewOnly || !form.advance_enabled} value={form.advance_deduction_rate ?? 0} onChange={(e) => setForm({ ...form, advance_deduction_rate: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Nakit Teminat Oranı (%)">
                    <input type="number" step="0.1" disabled={viewOnly} value={form.cash_bond_rate ?? 0} onChange={(e) => setForm({ ...form, cash_bond_rate: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Kesin Teminat Oranı (%)">
                    <input type="number" step="0.1" disabled={viewOnly} value={form.performance_bond_rate ?? 0} onChange={(e) => setForm({ ...form, performance_bond_rate: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Teminat Tutarı">
                    <input type="number" disabled={viewOnly} value={form.bond_amount ?? 0} onChange={(e) => setForm({ ...form, bond_amount: Number(e.target.value) })} className="inp" />
                  </Field>
                  <Field label="Teminat Türü">
                    <input disabled={viewOnly} value={form.bond_type || ''} onChange={(e) => setForm({ ...form, bond_type: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Teminat Mektubu No">
                    <input disabled={viewOnly} value={form.bond_letter_no || ''} onChange={(e) => setForm({ ...form, bond_letter_no: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Banka Adı">
                    <input disabled={viewOnly} value={form.bond_bank_name || ''} onChange={(e) => setForm({ ...form, bond_bank_name: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Teminat Başlangıç">
                    <input type="date" disabled={viewOnly} value={form.bond_start_date || ''} onChange={(e) => setForm({ ...form, bond_start_date: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Teminat Bitiş / Vade">
                    <input type="date" disabled={viewOnly} value={form.bond_end_date || ''} onChange={(e) => setForm({ ...form, bond_end_date: e.target.value })} className="inp" />
                  </Field>
                  <Field label="İade Koşulları">
                    <input disabled={viewOnly} value={form.bond_return_terms || ''} onChange={(e) => setForm({ ...form, bond_return_terms: e.target.value })} className="inp" />
                  </Field>
                </div>
              )}

              {activeTab === 4 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-zinc-500">Vergi ve kesinti oranları parametrik olarak yönetilir; hesaplama sırasına göre uygulanır.</p>
                    {!viewOnly && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDeductions((prev) => [
                            ...prev,
                            {
                              deduction_type: 'diger',
                              name: 'Yeni Kesinti',
                              calc_method: 'oran',
                              rate: 0,
                              fixed_amount: 0,
                              basis: 'hakedis_tutari',
                              calc_order: prev.length + 1,
                              valid_from: null,
                              valid_to: null,
                              is_active: true,
                            },
                          ])
                        }
                        className="h-7 text-xs"
                      >
                        <Plus className="h-3 w-3 mr-1" /> Kesinti Ekle
                      </Button>
                    )}
                  </div>
                  <table className="w-full text-left text-xs border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                    <thead className="bg-zinc-50 dark:bg-zinc-950/60">
                      <tr>
                        <th className="p-2">Sıra</th>
                        <th className="p-2">Kesinti Adı</th>
                        <th className="p-2">Yöntem</th>
                        <th className="p-2">Oran (%) / Tutar</th>
                        <th className="p-2">Matrah</th>
                        <th className="p-2">Aktif</th>
                        {!viewOnly && <th className="p-2"></th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {deductions.map((d, idx) => (
                        <tr key={idx}>
                          <td className="p-2 font-mono">{idx + 1}</td>
                          <td className="p-2">
                            <input
                              disabled={viewOnly}
                              value={d.name}
                              onChange={(e) => {
                                const next = [...deductions];
                                next[idx] = { ...d, name: e.target.value };
                                setDeductions(next);
                              }}
                              className="inp"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              disabled={viewOnly}
                              value={d.calc_method}
                              onChange={(e) => {
                                const next = [...deductions];
                                next[idx] = { ...d, calc_method: e.target.value as 'oran' | 'sabit' };
                                setDeductions(next);
                              }}
                              className="inp"
                            >
                              <option value="oran">Oran (%)</option>
                              <option value="sabit">Sabit Tutar</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              disabled={viewOnly}
                              value={d.calc_method === 'oran' ? d.rate : d.fixed_amount}
                              onChange={(e) => {
                                const next = [...deductions];
                                if (d.calc_method === 'oran') next[idx] = { ...d, rate: Number(e.target.value) };
                                else next[idx] = { ...d, fixed_amount: Number(e.target.value) };
                                setDeductions(next);
                              }}
                              className="inp w-24"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              disabled={viewOnly}
                              value={d.basis}
                              onChange={(e) => {
                                const next = [...deductions];
                                next[idx] = { ...d, basis: e.target.value as ContractDeductionRule['basis'] };
                                setDeductions(next);
                              }}
                              className="inp"
                            >
                              <option value="hakedis_tutari">Hakediş Tutarı</option>
                              <option value="kdv_tutari">KDV Tutarı</option>
                              <option value="kdv_dahil_tutar">KDV Dahil Tutar</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="checkbox"
                              disabled={viewOnly}
                              checked={d.is_active}
                              onChange={(e) => {
                                const next = [...deductions];
                                next[idx] = { ...d, is_active: e.target.checked };
                                setDeductions(next);
                              }}
                            />
                          </td>
                          {!viewOnly && (
                            <td className="p-2">
                              <button onClick={() => setDeductions(deductions.filter((_, i) => i !== idx))} className="text-rose-500">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === 5 && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Field label="Fiyat Farkı Uygulanacak mı?">
                    <select disabled={viewOnly} value={form.price_adjustment_enabled ? 'evet' : 'hayir'} onChange={(e) => setForm({ ...form, price_adjustment_enabled: e.target.value === 'evet' })} className="inp">
                      <option value="hayir">Hayır</option>
                      <option value="evet">Evet</option>
                    </select>
                  </Field>
                  <Field label="Hesaplama Yöntemi">
                    <input disabled={viewOnly} value={form.price_adjustment_method || ''} onChange={(e) => setForm({ ...form, price_adjustment_method: e.target.value })} className="inp" />
                  </Field>
                  <Field label="Endeks Kaynağı">
                    <input
                      disabled={viewOnly}
                      value={String((form.price_diff_config as Record<string, unknown>)?.index_source || 'TÜİK')}
                      onChange={(e) => setForm({ ...form, price_diff_config: { ...(form.price_diff_config || {}), index_source: e.target.value } })}
                      className="inp"
                    />
                  </Field>
                </div>
              )}

              {activeTab === 6 && (
                <div className="space-y-3">
                  <p className="text-zinc-500">Sözleşme iş programı hedefleri (Başlangıç: {fmtDateTR(form.start_date)} — Bitiş: {fmtDateTR(form.planned_end_date)})</p>
                  {!viewOnly && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setForm({
                          ...form,
                          work_schedule: [
                            ...(form.work_schedule || []),
                            { work_group: 'Yeni İş Grubu', planned_qty: 0, monthly_target: 0, progress_pct: 0, delay_days: 0 },
                          ],
                        })
                      }
                      className="h-7 text-xs"
                    >
                      <Plus className="h-3 w-3 mr-1" /> İş Grubu Ekle
                    </Button>
                  )}
                  {(form.work_schedule || []).map((row, i) => (
                    <div key={i} className="grid grid-cols-5 gap-2 items-center">
                      <input disabled={viewOnly} value={row.work_group} onChange={(e) => { const next = [...(form.work_schedule || [])]; next[i] = { ...row, work_group: e.target.value }; setForm({ ...form, work_schedule: next }); }} className="inp" placeholder="İş Grubu" />
                      <input type="number" disabled={viewOnly} value={row.planned_qty} onChange={(e) => { const next = [...(form.work_schedule || [])]; next[i] = { ...row, planned_qty: Number(e.target.value) }; setForm({ ...form, work_schedule: next }); }} className="inp" placeholder="Planlanan" />
                      <input type="number" disabled={viewOnly} value={row.monthly_target} onChange={(e) => { const next = [...(form.work_schedule || [])]; next[i] = { ...row, monthly_target: Number(e.target.value) }; setForm({ ...form, work_schedule: next }); }} className="inp" placeholder="Aylık Hedef" />
                      <input type="number" disabled={viewOnly} value={row.progress_pct} onChange={(e) => { const next = [...(form.work_schedule || [])]; next[i] = { ...row, progress_pct: Number(e.target.value) }; setForm({ ...form, work_schedule: next }); }} className="inp" placeholder="İlerleme %" />
                      <input type="number" disabled={viewOnly} value={row.delay_days} onChange={(e) => { const next = [...(form.work_schedule || [])]; next[i] = { ...row, delay_days: Number(e.target.value) }; setForm({ ...form, work_schedule: next }); }} className="inp" placeholder="Gecikme Gün" />
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 7 && (
                <div className="space-y-3">
                  {form.id ? (
                    <>
                      <div className="flex flex-wrap gap-2">
                        <select value={newDocType} onChange={(e) => setNewDocType(e.target.value)} className="inp w-44">
                          <option value="sozlesme">İmzalı Sözleşme</option>
                          <option value="teknik_sartname">Teknik Şartname</option>
                          <option value="idari_sartname">İdari Şartname</option>
                          <option value="birim_fiyat">Birim Fiyat Cetveli</option>
                          <option value="teminat">Teminat Belgesi</option>
                        </select>
                        <input value={newDocTitle} onChange={(e) => setNewDocTitle(e.target.value)} placeholder="Belge adı..." className="inp flex-1 min-w-[160px]" />
                        <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-amber-500/40 px-3 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/10">
                          Dosya Yükle (PDF/Excel/Görsel)
                          <input
                            type="file"
                            accept=".pdf,.xlsx,.xls,.png,.jpg,.jpeg"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleAddDocument(f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <Button size="sm" onClick={() => handleAddDocument()} className="h-8 text-xs">Kaydet</Button>
                      </div>
                      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800">
                        {docs.length === 0 ? (
                          <div className="p-4 text-center text-zinc-500">Henüz belge eklenmedi.</div>
                        ) : (
                          docs.map((d) => (
                            <div key={d.id} className="flex items-center justify-between p-2.5">
                              <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-sky-500" />
                                <div>
                                  <div className="font-medium">{d.title}</div>
                                  <div className="text-[10px] text-zinc-500">{d.file_name} • {d.uploaded_by}</div>
                                </div>
                              </div>
                              <Badge variant="outline">{d.doc_type}</Badge>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-zinc-500">Belge ekleyebilmek için önce sözleşmeyi kaydedin.</p>
                  )}
                </div>
              )}

              {activeTab === 8 && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
                    <div className="text-xs font-semibold">
                      Mevcut Onay Durumu: {APPROVAL_STATUS_LABELS[(form.approval_status || 'taslak')]}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Onaylanmış sözleşmeler kilitlenir; değişiklik için Zeyilname / Revizyon süreci başlatılır.
                    </p>
                  </div>

                  {form.id ? (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {(
                        [
                          { key: 'teknik', label: '1. Teknik Kontrol' },
                          { key: 'pm', label: '2. Proje Müdürü Onayı' },
                          { key: 'finans', label: '3. Finans Onayı' },
                          { key: 'yonetici', label: '4. Yönetici Onayı (Aktifleştir)' },
                        ] as const
                      ).map((step) => {
                        const info = (form.approvals || {})[step.key];
                        const done = info?.status === 'onaylandi';
                        return (
                          <div
                            key={step.key}
                            className={`rounded-lg border p-3 ${
                              done
                                ? 'border-emerald-500/40 bg-emerald-500/5'
                                : 'border-zinc-200 dark:border-zinc-800'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">{step.label}</span>
                              <Badge variant={done ? 'success' : 'secondary'} className="text-[10px]">
                                {done ? 'Onaylandı' : 'Bekliyor'}
                              </Badge>
                            </div>
                            {done ? (
                              <div className="mt-1.5 text-[11px] text-zinc-500">
                                {info?.user} • {fmtDateTR(info?.date)}
                              </div>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleApproveStep(form as ErpContract, step.key)}
                                className="mt-2 h-7 text-[11px]"
                              >
                                Bu Adımı Onayla
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-zinc-500">Onay sürecini başlatmak için önce sözleşmeyi kaydedin.</p>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 px-5 py-3">
              <div className="text-[11px] text-zinc-500">
                {viewOnly ? 'Salt okunur görünüm' : 'Tüm değişiklikler denetim izine (audit log) kaydedilir.'}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Kapat</Button>
                {!viewOnly && (
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={handleSave}
                    className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold"
                  >
                    {saving ? 'Kaydediliyor...' : 'Sözleşmeyi Kaydet'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Denetim İzi / Geçmiş Modalı */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h3 className="text-sm font-bold">Sözleşme Geçmişi — {historyTitle}</h3>
              <button onClick={() => setHistoryOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
              {historyLogs.length === 0 ? (
                <div className="py-6 text-center text-zinc-500">Kayıtlı geçmiş bulunamadı.</div>
              ) : (
                historyLogs.map((l) => (
                  <div key={l.id} className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5">
                    <div className="flex justify-between font-medium">
                      <span>{l.description}</span>
                      <span className="text-[10px] text-zinc-500">{fmtDateTR(l.created_at)}</span>
                    </div>
                    <div className="text-[10px] text-zinc-500">İşlem: {l.action} • Kullanıcı: {l.changed_by}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .inp {
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid rgb(228 228 231);
          background: transparent;
          padding: 0.375rem 0.625rem;
          font-size: 0.75rem;
          outline: none;
        }
        :global(.dark) .inp {
          border-color: rgb(63 63 70);
        }
        .inp:focus {
          border-color: rgb(245 158 11);
        }
      `}</style>
    </div>
  );
}

function Field({
  label,
  children,
  className = '',
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      {children}
    </label>
  );
}
