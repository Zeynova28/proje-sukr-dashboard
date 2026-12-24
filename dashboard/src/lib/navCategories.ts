import type { DashboardTab } from '@/components/layout/Sidebar';

export interface NavSubTab {
  id: DashboardTab;
  label: string;
}

export interface NavCategory {
  id: string;
  label: string;
  dotColor: string;
  defaultTab: DashboardTab;
  tabs: NavSubTab[];
}

export const NAV_CATEGORIES: NavCategory[] = [
  {
    id: 'genel',
    label: 'Genel Bakış',
    dotColor: '#3b82f6',
    defaultTab: 'panel',
    tabs: [
      { id: 'panel', label: 'Yönetim Paneli' },
      { id: 'overview', label: 'Şantiye Günlüğü' },
      { id: 'weekly', label: 'Haftalık Karşılaştırma' },
    ],
  },
  {
    id: 'saha',
    label: 'Saha & Planlama',
    dotColor: '#8b5cf6',
    defaultTab: 'matrix',
    tabs: [
      { id: 'modeling', label: 'Proje Modelleme' },
      { id: 'matrix', label: 'İmalat Takibi' },
      { id: 'tasks', label: 'Görevler' },
      { id: 'agenda', label: 'Ajanda' },
      { id: 'saha', label: 'Şantiye ve Saha' },
      { id: 'teknik-ofis', label: 'Teknik Ofis' },
      { id: 'kalite-isg', label: 'Kalite ve İSG' },
    ],
  },
  {
    id: 'sozlesme',
    label: 'Sözleşme & Hakediş',
    dotColor: '#10b981',
    defaultTab: 'contracts',
    tabs: [
      { id: 'contracts', label: 'Sözleşmeler & Taşeron' },
      { id: 'hakedis', label: 'Hakediş' },
      { id: 'ihale', label: 'İhale ve Sözleşme' },
    ],
  },
  {
    id: 'butce',
    label: 'Bütçe & Maliyet',
    dotColor: '#f59e0b',
    defaultTab: 'cost',
    tabs: [
      { id: 'cost', label: 'Bütçe ve Maliyet' },
      { id: 'butce', label: 'WBS Bütçe' },
      { id: 'finans', label: 'Finans ve Muhasebe' },
    ],
  },
  {
    id: 'tedarik',
    label: 'Satın Alma & Stok',
    dotColor: '#f97316',
    defaultTab: 'procurement',
    tabs: [
      { id: 'procurement', label: 'Satın Alma Talepleri' },
      { id: 'satinalma', label: 'Teklif & Sipariş' },
      { id: 'depo', label: 'Depo ve Stok' },
    ],
  },
  {
    id: 'ekip',
    label: 'Ekip & Satış',
    dotColor: '#ec4899',
    defaultTab: 'agency',
    tabs: [
      { id: 'agency', label: 'Ajans & Ekip' },
      { id: 'ik-puantaj', label: 'İK ve Puantaj' },
      { id: 'satis', label: 'Satış' },
    ],
  },
  {
    id: 'rapor',
    label: 'Raporlar & Destek',
    dotColor: '#06b6d4',
    defaultTab: 'raporlama',
    tabs: [
      { id: 'raporlama', label: 'Raporlama Merkezi' },
      { id: 'support', label: 'Destek Talepleri' },
    ],
  },
];

export function findCategoryForTab(tab: DashboardTab): NavCategory {
  return (
    NAV_CATEGORIES.find((cat) => cat.tabs.some((t) => t.id === tab)) ??
    NAV_CATEGORIES[0]
  );
}
