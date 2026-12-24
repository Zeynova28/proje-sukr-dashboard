// ============================================================================
// RAUMOPS ERP — NAV_TREE_V2 (6 ANA MENÜ + KAYIT İÇİ SEKME/ÇEKMECE AĞACI)
// Kesin Güvenlik Kuralları:
//   1. Hiçbir DB tablosu, kolon, trigger veya API ucu değiştirilmez.
//   2. Tüm mevcut route ve query parametreleri (project_id, period_id, contract_id) korunur.
//   3. Ara işler (Ataçman, Kesinti/Mahsup, Onay/Kilit, Bildirim/Denetim, Vardiya/Zimmet)
//      sol ana menüde ayrı sayfa olarak açılmaz; kayıt içi sekme veya sağ çekmeceye bağlanır.
//   4. nav_tree_v2 feature flag ile tek tıkla eski menü etiketlerine geri dönülebilir.
// ============================================================================

import {
  ALL_ROLES as RBAC_ALL_ROLES,
  DEFAULT_RBAC_MATRIX,
  resolveUnifiedRole,
  type RbacResource,
  type UnifiedRole,
} from './rbac';
import type { DashboardTab } from '@/components/layout/Sidebar';

export function resolveNavRole(rawRole?: string | null): UnifiedRole {
  if (!rawRole) return 'izleyici';
  return resolveUnifiedRole({ unified_role: rawRole, role: rawRole });
}

export function getNavRoleLabel(role: UnifiedRole): string {
  return RBAC_ALL_ROLES.find((r) => r.key === role)?.label ?? role;
}

function canRoleViewResource(role: UnifiedRole, resource: RbacResource): boolean {
  return Boolean(DEFAULT_RBAC_MATRIX[role]?.[resource]?.view?.allowed);
}

export const NAV_TREE_V2_STORAGE_KEY = 'raumops_flag_nav_tree_v2';
export const NAV_TREE_V2_CHANGED_EVENT = 'raumops:nav-tree-v2-changed';
export const NAV_TELEMETRY_STORAGE_KEY = 'raumops_nav_telemetry_v2';
export const ACTIVE_PERIOD_STORAGE_KEY = 'raumops_active_period_no';

export type NavGroupId =
  | 'kontrol_kulesi'
  | 'sozlesme_kesif'
  | 'saha_teknik_ofis'
  | 'hakedis_yonetimi'
  | 'tedarik_puantaj'
  | 'finans_raporlama';

export type NavItemKind = 'primary' | 'secondary_tab' | 'secondary_drawer';

export interface NavAliasMapping {
  legacy_key: string;
  legacy_label: string;
  legacy_route: string;
  new_group_id: NavGroupId;
  new_group_label: string;
  new_label: string;
  route: string;
  dashboard_tab?: DashboardTab;
  kind: NavItemKind;
  parent_route?: string;
  tab_param?: string;
  drawer_param?: string;
  rbac_resource: RbacResource;
  required_roles: UnifiedRole[];
  search_keywords: string[];
}

export interface NavTreeV2Group {
  id: NavGroupId;
  orderLabel: string;
  shortLabel: string;
  label: string;
  dotColor: string;
  defaultTab: DashboardTab;
  defaultRoute: string;
  primaryItems: NavAliasMapping[];
  secondaryItems: NavAliasMapping[];
}

export interface LegacyRedirectRule {
  source: string;
  destination: string;
  permanent: boolean;
  reason: string;
}

export interface NavTelemetryEvent {
  timestamp: string;
  event_type: 'route_visit' | 'legacy_redirect' | 'broken_route_404' | 'findability_search' | 'flag_toggle';
  source_path: string;
  resolved_path?: string;
  query?: string;
  role?: UnifiedRole;
  nav_tree_v2: boolean;
}

const ALL_ROLES: UnifiedRole[] = [
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
  'saha_muhendisi',
  'hakedis_sorumlusu',
  'muhasebe',
  'satin_alma',
  'taseron',
  'izleyici',
];

const MGMT_AND_TECH_ROLES: UnifiedRole[] = [
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
  'hakedis_sorumlusu',
  'izleyici',
];

const CONTRACT_AND_HAKEDIS_ROLES: UnifiedRole[] = [
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
  'hakedis_sorumlusu',
  'muhasebe',
  'taseron',
  'izleyici',
];

const SITE_ROLES: UnifiedRole[] = [
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
  'saha_muhendisi',
  'hakedis_sorumlusu',
  'taseron',
  'izleyici',
];

const PROCUREMENT_ROLES: UnifiedRole[] = [
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
  'saha_muhendisi',
  'satin_alma',
  'muhasebe',
  'izleyici',
];

const FINANCE_ROLES: UnifiedRole[] = [
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
  'hakedis_sorumlusu',
  'muhasebe',
  'izleyici',
];

// ============================================================================
// 1. KANONİK EŞLEŞTİRME SÖZLÜĞÜ (legacy_key -> new_label -> route -> role)
// ============================================================================
export const LEGACY_TO_V2_ALIAS_MAP: NavAliasMapping[] = [
  // --- 01. KONTROL KULESİ ---
  {
    legacy_key: 'overview',
    legacy_label: 'Şantiye Günlüğü',
    legacy_route: '/overview',
    new_group_id: 'kontrol_kulesi',
    new_group_label: '01. Kontrol Kulesi',
    new_label: 'Günlük Saha Özeti',
    route: '/overview',
    dashboard_tab: 'overview',
    kind: 'primary',
    rbac_resource: 'project_party',
    required_roles: ALL_ROLES,
    search_keywords: ['günlük', 'saha özeti', 'kontrol kulesi', 'overview', 'şantiye günlüğü'],
  },
  {
    legacy_key: 'panel',
    legacy_label: 'Yönetim Paneli',
    legacy_route: '/panel',
    new_group_id: 'kontrol_kulesi',
    new_group_label: '01. Kontrol Kulesi',
    new_label: 'Bekleyen Onaylar & SLA',
    route: '/panel',
    dashboard_tab: 'panel',
    kind: 'primary',
    rbac_resource: 'project_party',
    required_roles: ALL_ROLES,
    search_keywords: ['bekleyen onaylar', 'sla', 'eskalasyon', 'yönetim paneli', 'panel'],
  },
  {
    legacy_key: 'weekly',
    legacy_label: 'Haftalık Karşılaştırma',
    legacy_route: '/haftalik',
    new_group_id: 'kontrol_kulesi',
    new_group_label: '01. Kontrol Kulesi',
    new_label: 'Keşif Aşım Uyarıları',
    route: '/haftalik',
    dashboard_tab: 'weekly',
    kind: 'primary',
    rbac_resource: 'project_party',
    required_roles: MGMT_AND_TECH_ROLES,
    search_keywords: ['keşif aşım', 'uyarı', 'overrun', 'haftalık', 'sapma'],
  },
  {
    legacy_key: 'notifications_audit',
    legacy_label: 'Bildirimler & İşlem Geçmişi',
    legacy_route: '/settings',
    new_group_id: 'kontrol_kulesi',
    new_group_label: '01. Kontrol Kulesi',
    new_label: 'Bildirim & Denetim İzi',
    route: '/panel?drawer=audit_notifications',
    kind: 'secondary_drawer',
    parent_route: '/panel',
    drawer_param: 'audit_notifications',
    rbac_resource: 'audit_log',
    required_roles: ALL_ROLES,
    search_keywords: ['bildirim', 'denetim izi', 'audit', 'log', 'işlem geçmişi'],
  },

  // --- 02. SÖZLEŞME & KEŞİF ---
  {
    legacy_key: 'contracts',
    legacy_label: 'Sözleşmeler & Taşeron',
    legacy_route: '/sozlesmeler',
    new_group_id: 'sozlesme_kesif',
    new_group_label: '02. Sözleşme & Keşif',
    new_label: 'Ana & Taşeron Sözleşmeleri',
    route: '/sozlesme-yonetimi',
    dashboard_tab: 'contracts',
    kind: 'primary',
    rbac_resource: 'contract',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['sözleşme', 'taşeron', 'işveren', 'ana sözleşme', 'contracts'],
  },
  {
    legacy_key: 'ihale',
    legacy_label: 'İhale ve Sözleşme',
    legacy_route: '/zincir',
    new_group_id: 'sozlesme_kesif',
    new_group_label: '02. Sözleşme & Keşif',
    new_label: 'Metraj & Poz Keşif Listeleri',
    route: '/zincir',
    dashboard_tab: 'ihale',
    kind: 'primary',
    rbac_resource: 'position',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['metraj', 'poz', 'keşif', 'boq', 'birim fiyat', 'zincir'],
  },
  {
    legacy_key: 'contract_guarantees',
    legacy_label: 'Teminat, Avans & Stopaj',
    legacy_route: '/sozlesme-yonetimi',
    new_group_id: 'sozlesme_kesif',
    new_group_label: '02. Sözleşme & Keşif',
    new_label: 'Teminat, Avans & Stopaj',
    route: '/sozlesme-yonetimi?tab=teminat',
    kind: 'primary',
    rbac_resource: 'contract',
    required_roles: FINANCE_ROLES,
    search_keywords: ['teminat', 'avans', 'stopaj', 'mektup', 'kesinti'],
  },
  {
    legacy_key: 'contract_amendments',
    legacy_label: 'Ek Protokoller & Revizyonlar',
    legacy_route: '/sozlesme-yonetimi?tab=zeyil',
    new_group_id: 'sozlesme_kesif',
    new_group_label: '02. Sözleşme & Keşif',
    new_label: 'Zeyil / Revizyon Geçmişi',
    route: '/sozlesme-yonetimi?tab=zeyil',
    kind: 'secondary_tab',
    parent_route: '/sozlesme-yonetimi',
    tab_param: 'zeyil',
    rbac_resource: 'contract',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['zeyil', 'ek protokol', 'revizyon', 'süre uzatımı'],
  },

  // --- 03. SAHA & TEKNİK OFİS ---
  {
    legacy_key: 'matrix',
    legacy_label: 'İmalat Takibi',
    legacy_route: '/matris',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Günlük İlerleme & İş Programı',
    route: '/matris',
    dashboard_tab: 'matrix',
    kind: 'primary',
    rbac_resource: 'metraj',
    required_roles: SITE_ROLES,
    search_keywords: ['imalat', 'günlük ilerleme', 'iş programı', 'matris', 'şantiye günlüğü'],
  },
  {
    legacy_key: 'modeling',
    legacy_label: 'Proje Modelleme',
    legacy_route: '/modelleme',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Yapı Ağacı & Proje Modelleme',
    route: '/modelleme',
    dashboard_tab: 'modeling',
    kind: 'primary',
    rbac_resource: 'project_party',
    required_roles: SITE_ROLES,
    search_keywords: ['proje modelleme', 'blok', 'kat', 'mahal', 'yapı ağacı'],
  },
  {
    legacy_key: 'yesil_defter',
    legacy_label: 'Yeşil Defter',
    legacy_route: '/yesil-defter',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Yeşil Defter Kayıtları',
    route: '/yesil-defter',
    dashboard_tab: 'teknik-ofis',
    kind: 'primary',
    rbac_resource: 'green_book',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['yeşil defter', 'kümülatif', 'metraj icmal', 'ihzarat', 'green book'],
  },
  {
    legacy_key: 'site_attachments',
    legacy_label: 'Ataçmanlar',
    legacy_route: '/yesil-defter?drawer=atacman',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Ataçmanlar (Fotoğraf, Tutanak, Ölçüm Fişi)',
    route: '/yesil-defter?drawer=atacman',
    kind: 'secondary_drawer',
    parent_route: '/yesil-defter',
    drawer_param: 'atacman',
    rbac_resource: 'metraj',
    required_roles: SITE_ROLES,
    search_keywords: ['ataçman', 'ataşman', 'fotoğraf', 'tutanak', 'ölçüm fişi', 'kanıt'],
  },
  {
    legacy_key: 'site_waybill_match',
    legacy_label: 'İrsaliye Eşleşmesi',
    legacy_route: '/yesil-defter?tab=irsaliye',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'İrsaliye Eşleşmesi',
    route: '/yesil-defter?tab=irsaliye',
    kind: 'secondary_tab',
    parent_route: '/yesil-defter',
    tab_param: 'irsaliye',
    rbac_resource: 'metraj',
    required_roles: SITE_ROLES,
    search_keywords: ['irsaliye', 'beton irsaliyesi', 'eşleşme', 'waybill'],
  },
  {
    legacy_key: 'site_space_revisions',
    legacy_label: 'Mahal & Revizyon Eşleşmeleri',
    legacy_route: '/modelleme?tab=revizyon',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Mahal & Revizyon Eşleşmeleri',
    route: '/modelleme?tab=revizyon',
    kind: 'secondary_tab',
    parent_route: '/modelleme',
    tab_param: 'revizyon',
    rbac_resource: 'project_party',
    required_roles: SITE_ROLES,
    search_keywords: ['mahal', 'revizyon', 'kat', 'blok', 'eşleşme'],
  },
  // Legacy secondary tabs mapped into 03. Saha & Teknik Ofis
  {
    legacy_key: 'tasks',
    legacy_label: 'Görevler',
    legacy_route: '/overview?tab=tasks',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Saha Görevleri',
    route: '/overview?tab=tasks',
    dashboard_tab: 'tasks',
    kind: 'secondary_tab',
    parent_route: '/overview',
    tab_param: 'tasks',
    rbac_resource: 'project_party',
    required_roles: SITE_ROLES,
    search_keywords: ['görev', 'task'],
  },
  {
    legacy_key: 'agenda',
    legacy_label: 'Ajanda',
    legacy_route: '/ajanda',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Şantiye Ajandası',
    route: '/ajanda',
    dashboard_tab: 'agenda',
    kind: 'secondary_tab',
    parent_route: '/matris',
    tab_param: 'agenda',
    rbac_resource: 'project_party',
    required_roles: SITE_ROLES,
    search_keywords: ['ajanda', 'takvim'],
  },
  {
    legacy_key: 'saha',
    legacy_label: 'Şantiye ve Saha',
    legacy_route: '/matris',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Şantiye ve Saha Operasyonu',
    route: '/matris',
    dashboard_tab: 'saha',
    kind: 'secondary_tab',
    parent_route: '/matris',
    tab_param: 'saha',
    rbac_resource: 'metraj',
    required_roles: SITE_ROLES,
    search_keywords: ['şantiye', 'saha'],
  },
  {
    legacy_key: 'kalite-isg',
    legacy_label: 'Kalite ve İSG',
    legacy_route: '/overview?tab=isg',
    new_group_id: 'saha_teknik_ofis',
    new_group_label: '03. Saha & Teknik Ofis',
    new_label: 'Kalite & İSG Kontrolleri',
    route: '/overview?tab=isg',
    dashboard_tab: 'kalite-isg',
    kind: 'secondary_tab',
    parent_route: '/overview',
    tab_param: 'isg',
    rbac_resource: 'project_party',
    required_roles: SITE_ROLES,
    search_keywords: ['kalite', 'isg', 'iş güvenliği'],
  },

  // --- 04. HAKEDİŞ YÖNETİMİ ---
  {
    legacy_key: 'hakedis',
    legacy_label: 'Hakediş',
    legacy_route: '/hakedis-yonetimi',
    new_group_id: 'hakedis_yonetimi',
    new_group_label: '04. Hakediş Yönetimi',
    new_label: 'Dönem Hakedişleri',
    route: '/hakedis-yonetimi',
    dashboard_tab: 'hakedis',
    kind: 'primary',
    rbac_resource: 'hakedis',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['hakediş', 'dönem hakedişi', 'arka kapak', 'çarşaf', 'progress payment'],
  },
  {
    legacy_key: 'hakedis_icmal',
    legacy_label: 'Hakediş İcmali & Aşım Kontrolü',
    legacy_route: '/hakedis-hesabi?tab=icmal',
    new_group_id: 'hakedis_yonetimi',
    new_group_label: '04. Hakediş Yönetimi',
    new_label: 'Hakediş İcmali & Aşım Kontrolü',
    route: '/hakedis-hesabi?tab=icmal',
    kind: 'secondary_tab',
    parent_route: '/hakedis-hesabi',
    tab_param: 'icmal',
    rbac_resource: 'hakedis',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['icmal', 'çarşaf', 'aşım kontrolü', 'minha', 'hakediş hesabı'],
  },
  {
    legacy_key: 'hakedis_deductions',
    legacy_label: 'Kesinti & Mahsup Detayları',
    legacy_route: '/hakedis-hesabi?tab=kesintiler',
    new_group_id: 'hakedis_yonetimi',
    new_group_label: '04. Hakediş Yönetimi',
    new_label: 'Kesinti & Mahsup Detayları',
    route: '/hakedis-hesabi?tab=kesintiler',
    kind: 'secondary_tab',
    parent_route: '/hakedis-hesabi',
    tab_param: 'kesintiler',
    rbac_resource: 'hakedis',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['kesinti', 'mahsup', 'tevkifat', 'stopaj', 'damga', 'avans', 'teminat'],
  },
  {
    legacy_key: 'hakedis_approval_lock',
    legacy_label: 'Onay & Kilit Geçmişi',
    legacy_route: '/hakedis-hesabi?tab=gecmis',
    new_group_id: 'hakedis_yonetimi',
    new_group_label: '04. Hakediş Yönetimi',
    new_label: 'Onay & Kilit Geçmişi',
    route: '/hakedis-hesabi?tab=gecmis',
    kind: 'secondary_tab',
    parent_route: '/hakedis-hesabi',
    tab_param: 'gecmis',
    rbac_resource: 'hakedis',
    required_roles: CONTRACT_AND_HAKEDIS_ROLES,
    search_keywords: ['onay geçmişi', 'kilit', 'locked', 'imza', 'tahakkuk'],
  },

  // --- 05. TEDARİK & PUANTAJ ---
  {
    legacy_key: 'procurement',
    legacy_label: 'Satın Alma Talepleri',
    legacy_route: '/satin-alma',
    new_group_id: 'tedarik_puantaj',
    new_group_label: '05. Tedarik & Puantaj',
    new_label: 'Satın Alma & Sipariş Talepleri',
    route: '/satin-alma',
    dashboard_tab: 'procurement',
    kind: 'primary',
    rbac_resource: 'procurement_stock',
    required_roles: PROCUREMENT_ROLES,
    search_keywords: ['satın alma', 'sipariş', 'talep', 'teklif', 'procurement'],
  },
  {
    legacy_key: 'satinalma',
    legacy_label: 'Teklif & Sipariş',
    legacy_route: '/satin-alma?tab=siparis',
    new_group_id: 'tedarik_puantaj',
    new_group_label: '05. Tedarik & Puantaj',
    new_label: 'Teklif & Sipariş Karşılaştırma',
    route: '/satin-alma?tab=siparis',
    dashboard_tab: 'satinalma',
    kind: 'secondary_tab',
    parent_route: '/satin-alma',
    tab_param: 'siparis',
    rbac_resource: 'procurement_stock',
    required_roles: PROCUREMENT_ROLES,
    search_keywords: ['teklif', 'sipariş'],
  },
  {
    legacy_key: 'depo',
    legacy_label: 'Depo ve Stok',
    legacy_route: '/warehouses',
    new_group_id: 'tedarik_puantaj',
    new_group_label: '05. Tedarik & Puantaj',
    new_label: 'İrsaliye & Depo Hareketleri',
    route: '/warehouses',
    dashboard_tab: 'depo',
    kind: 'primary',
    rbac_resource: 'procurement_stock',
    required_roles: PROCUREMENT_ROLES,
    search_keywords: ['depo', 'stok', 'irsaliye', 'malzeme', 'warehouses', 'materials'],
  },
  {
    legacy_key: 'ik-puantaj',
    legacy_label: 'İK ve Puantaj',
    legacy_route: '/ajans',
    new_group_id: 'tedarik_puantaj',
    new_group_label: '05. Tedarik & Puantaj',
    new_label: 'Saha Puantajı & Ekip Hakedişi',
    route: '/ajans',
    dashboard_tab: 'ik-puantaj',
    kind: 'primary',
    rbac_resource: 'project_party',
    required_roles: PROCUREMENT_ROLES,
    search_keywords: ['puantaj', 'ekip', 'işçilik', 'ik', 'yevmiye'],
  },
  {
    legacy_key: 'agency',
    legacy_label: 'Ajans & Ekip Yönetimi',
    legacy_route: '/ajans?tab=vardiya',
    new_group_id: 'tedarik_puantaj',
    new_group_label: '05. Tedarik & Puantaj',
    new_label: 'Vardiya, Fazla Mesai & Zimmet Kayıtları',
    route: '/ajans?tab=vardiya',
    dashboard_tab: 'agency',
    kind: 'secondary_tab',
    parent_route: '/ajans',
    tab_param: 'vardiya',
    rbac_resource: 'project_party',
    required_roles: PROCUREMENT_ROLES,
    search_keywords: ['vardiya', 'fazla mesai', 'zimmet', 'ekip'],
  },

  // --- 06. FİNANS & RAPORLAMA ---
  {
    legacy_key: 'cost',
    legacy_label: 'Bütçe ve Maliyet',
    legacy_route: '/maliyet',
    new_group_id: 'finans_raporlama',
    new_group_label: '06. Finans & Raporlama',
    new_label: 'Maliyet & Nakit Akışı',
    route: '/maliyet',
    dashboard_tab: 'cost',
    kind: 'primary',
    rbac_resource: 'finance_invoice',
    required_roles: FINANCE_ROLES,
    search_keywords: ['maliyet', 'bütçe', 'nakit akışı', 'wbs', 'cost'],
  },
  {
    legacy_key: 'butce',
    legacy_label: 'WBS Bütçe',
    legacy_route: '/maliyet?tab=wbs',
    new_group_id: 'finans_raporlama',
    new_group_label: '06. Finans & Raporlama',
    new_label: 'WBS Bütçe Dağılımı',
    route: '/maliyet?tab=wbs',
    dashboard_tab: 'butce',
    kind: 'secondary_tab',
    parent_route: '/maliyet',
    tab_param: 'wbs',
    rbac_resource: 'finance_invoice',
    required_roles: FINANCE_ROLES,
    search_keywords: ['wbs', 'bütçe'],
  },
  {
    legacy_key: 'finans',
    legacy_label: 'Finans ve Muhasebe',
    legacy_route: '/kartlar',
    new_group_id: 'finans_raporlama',
    new_group_label: '06. Finans & Raporlama',
    new_label: 'Fatura Eşleştirme & Cari Mutabakat',
    route: '/kartlar',
    dashboard_tab: 'finans',
    kind: 'primary',
    rbac_resource: 'finance_invoice',
    required_roles: FINANCE_ROLES,
    search_keywords: ['fatura', 'cari', 'mutabakat', 'tahsilat', 'ödeme', 'kartlar'],
  },
  {
    legacy_key: 'raporlama',
    legacy_label: 'Raporlama Merkezi',
    legacy_route: '/haftalik',
    new_group_id: 'finans_raporlama',
    new_group_label: '06. Finans & Raporlama',
    new_label: 'Yönetim & Poz Sapma Raporları',
    route: '/haftalik?tab=sapma',
    dashboard_tab: 'raporlama',
    kind: 'primary',
    rbac_resource: 'project_party',
    required_roles: FINANCE_ROLES,
    search_keywords: ['rapor', 'poz sapma', 'yönetim raporu', 'kârlılık'],
  },
  {
    legacy_key: 'support',
    legacy_label: 'Destek Talepleri',
    legacy_route: '/settings?tab=destek',
    new_group_id: 'finans_raporlama',
    new_group_label: '06. Finans & Raporlama',
    new_label: 'Destek & Yardım Kayıtları',
    route: '/settings?tab=destek',
    dashboard_tab: 'support',
    kind: 'secondary_drawer',
    parent_route: '/settings',
    drawer_param: 'destek',
    rbac_resource: 'project_party',
    required_roles: ALL_ROLES,
    search_keywords: ['destek', 'yardım'],
  },
  {
    legacy_key: 'satis',
    legacy_label: 'Satış',
    legacy_route: '/kartlar?tab=satis',
    new_group_id: 'finans_raporlama',
    new_group_label: '06. Finans & Raporlama',
    new_label: 'Satış & Müşteri Carileri',
    route: '/kartlar?tab=satis',
    dashboard_tab: 'satis',
    kind: 'secondary_tab',
    parent_route: '/kartlar',
    tab_param: 'satis',
    rbac_resource: 'finance_invoice',
    required_roles: FINANCE_ROLES,
    search_keywords: ['satış', 'müşteri'],
  },
];

// ============================================================================
// 2. 6 ANA MENÜ GRUBU (SOL ANA MENÜ — MAX 6 BAŞLIK)
// ============================================================================
const GROUP_META: Array<{
  id: NavGroupId;
  orderLabel: string;
  shortLabel: string;
  label: string;
  dotColor: string;
  defaultTab: DashboardTab;
  defaultRoute: string;
}> = [
  {
    id: 'kontrol_kulesi',
    orderLabel: '01',
    shortLabel: 'Kontrol',
    label: '01. Kontrol Kulesi',
    dotColor: '#3b82f6',
    defaultTab: 'panel',
    defaultRoute: '/panel',
  },
  {
    id: 'sozlesme_kesif',
    orderLabel: '02',
    shortLabel: 'Sözleşme',
    label: '02. Sözleşme & Keşif',
    dotColor: '#10b981',
    defaultTab: 'contracts',
    defaultRoute: '/sozlesme-yonetimi',
  },
  {
    id: 'saha_teknik_ofis',
    orderLabel: '03',
    shortLabel: 'Saha',
    label: '03. Saha & Teknik Ofis',
    dotColor: '#8b5cf6',
    defaultTab: 'matrix',
    defaultRoute: '/matris',
  },
  {
    id: 'hakedis_yonetimi',
    orderLabel: '04',
    shortLabel: 'Hakediş',
    label: '04. Hakediş Yönetimi',
    dotColor: '#059669',
    defaultTab: 'hakedis',
    defaultRoute: '/hakedis-yonetimi',
  },
  {
    id: 'tedarik_puantaj',
    orderLabel: '05',
    shortLabel: 'Tedarik',
    label: '05. Tedarik & Puantaj',
    dotColor: '#f97316',
    defaultTab: 'procurement',
    defaultRoute: '/satin-alma',
  },
  {
    id: 'finans_raporlama',
    orderLabel: '06',
    shortLabel: 'Finans',
    label: '06. Finans & Raporlama',
    dotColor: '#f59e0b',
    defaultTab: 'cost',
    defaultRoute: '/maliyet',
  },
];

export const NAV_TREE_V2_GROUPS: NavTreeV2Group[] = GROUP_META.map((meta) => ({
  ...meta,
  primaryItems: LEGACY_TO_V2_ALIAS_MAP.filter((m) => m.new_group_id === meta.id && m.kind === 'primary'),
  secondaryItems: LEGACY_TO_V2_ALIAS_MAP.filter((m) => m.new_group_id === meta.id && m.kind !== 'primary'),
}));

// ============================================================================
// 3. FEATURE FLAG (nav_tree_v2) + TEK TIKLA ROLLBACK
// ============================================================================
export function isNavTreeV2Enabled(): boolean {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_NAV_TREE_V2 === 'false') {
    return false;
  }
  if (typeof window === 'undefined') {
    return true;
  }
  const stored = window.localStorage.getItem(NAV_TREE_V2_STORAGE_KEY);
  if (stored === 'false') return false;
  return true;
}

export function setNavTreeV2Enabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(NAV_TREE_V2_STORAGE_KEY, enabled ? 'true' : 'false');
  logNavTelemetry({
    event_type: 'flag_toggle',
    source_path: window.location.pathname,
    nav_tree_v2: enabled,
  });
  window.dispatchEvent(new CustomEvent(NAV_TREE_V2_CHANGED_EVENT, { detail: { enabled } }));
}

// ============================================================================
// 4. ROL BAZLI FİLTRELEME & AKTİF GRUP BULUCU
// ============================================================================
export function getVisibleNavTreeForRole(rawRole?: string | null): NavTreeV2Group[] {
  const role = resolveNavRole(rawRole);
  return NAV_TREE_V2_GROUPS.map((group) => {
    const primaryItems = group.primaryItems.filter(
      (item) => item.required_roles.includes(role) && canRoleViewResource(role, item.rbac_resource)
    );
    const secondaryItems = group.secondaryItems.filter(
      (item) => item.required_roles.includes(role) && canRoleViewResource(role, item.rbac_resource)
    );
    return { ...group, primaryItems, secondaryItems };
  }).filter((group) => group.primaryItems.length > 0);
}

export function findV2GroupForTab(tab: DashboardTab, groups: NavTreeV2Group[] = NAV_TREE_V2_GROUPS): NavTreeV2Group {
  const byPrimary = groups.find((g) => g.primaryItems.some((i) => i.dashboard_tab === tab));
  if (byPrimary) return byPrimary;
  const bySecondary = groups.find((g) => g.secondaryItems.some((i) => i.dashboard_tab === tab));
  if (bySecondary) return bySecondary;
  return groups[0] ?? NAV_TREE_V2_GROUPS[0];
}

// ============================================================================
// 5. GERİYE DÖNÜK YÖNLENDİRME (301/REPLACE) & QUERY KORUMA
// ============================================================================
export const LEGACY_ROUTE_REDIRECTS: LegacyRedirectRule[] = [
  { source: '/hakedis', destination: '/hakedis-yonetimi', permanent: true, reason: 'Eski hakediş kısayolu' },
  { source: '/metraj', destination: '/zincir', permanent: true, reason: 'Eski metraj kısayolu' },
  { source: '/atacman', destination: '/yesil-defter?drawer=atacman', permanent: true, reason: 'Ara iş çekmecesine yönlendirme' },
  { source: '/atasman', destination: '/yesil-defter?drawer=atacman', permanent: true, reason: 'Ara iş çekmecesine yönlendirme' },
  { source: '/kesintiler', destination: '/hakedis-hesabi?tab=kesintiler', permanent: true, reason: 'Ara iş sekmesine yönlendirme' },
  { source: '/puantaj', destination: '/ajans', permanent: true, reason: 'Eski puantaj kısayolu' },
  { source: '/depo', destination: '/warehouses', permanent: true, reason: 'Eski depo kısayolu' },
  { source: '/raporlar', destination: '/haftalik', permanent: true, reason: 'Eski rapor kısayolu' },
];

export function resolveLegacyRoute(pathname: string, search = ''): { redirected: boolean; targetUrl: string } {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const match = LEGACY_ROUTE_REDIRECTS.find((r) => r.source === cleanPath);
  if (!match) {
    return { redirected: false, targetUrl: `${cleanPath}${search}` };
  }

  const incomingParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const [destPath, destQuery] = match.destination.split('?');
  const mergedParams = new URLSearchParams(destQuery ?? '');
  // Mevcut query parametrelerini (project_id, period_id, contract_id vb.) birebir koru
  incomingParams.forEach((value, key) => {
    if (!mergedParams.has(key)) {
      mergedParams.set(key, value);
    }
  });
  const qs = mergedParams.toString();
  return {
    redirected: true,
    targetUrl: qs ? `${destPath}?${qs}` : destPath,
  };
}

// ============================================================================
// 6. GLOBAL ARAMA (YEŞİL DEFTER / ATAÇMAN / KESİNTİ BULUNABİLİRLİK)
// ============================================================================
export function searchNavTreeV2(query: string, rawRole?: string | null): NavAliasMapping[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) return [];
  const role = resolveNavRole(rawRole);
  return LEGACY_TO_V2_ALIAS_MAP.filter((item) => {
    if (!item.required_roles.includes(role) || !canRoleViewResource(role, item.rbac_resource)) {
      return false;
    }
    const haystack = [
      item.new_label,
      item.legacy_label,
      item.new_group_label,
      item.legacy_key,
      ...item.search_keywords,
    ]
      .join(' ')
      .toLocaleLowerCase('tr-TR');
    return haystack.includes(q);
  });
}

// ============================================================================
// 7. TELEMETRİ (KIRIK ROUTE & BULUNABİLİRLİK LOGU — ZERO PII)
// ============================================================================
export function logNavTelemetry(event: Omit<NavTelemetryEvent, 'timestamp'>): NavTelemetryEvent {
  const full: NavTelemetryEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(NAV_TELEMETRY_STORAGE_KEY);
      const list: NavTelemetryEvent[] = raw ? JSON.parse(raw) : [];
      list.push(full);
      const trimmed = list.slice(-100);
      window.localStorage.setItem(NAV_TELEMETRY_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // storage dolu veya kapalıysa sessizce geç (UX'i bloklama)
    }
  }
  return full;
}
