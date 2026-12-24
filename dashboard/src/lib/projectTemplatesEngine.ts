// ============================================================================
// RAUMOPS ERP — PROJECT TEMPLATES DYNAMIC LIBRARY ENGINE
// - 10 profesyonel kategori + tam hiyerarşi, mahal, imalat kategorisi & kalemleri
// - 7 Adımlı Şablonu Kullan Sihirbazı (bağımsız kopya, orijinal şablon değişmez)
// - Arama, kategori/öne çıkan/sistem/şirket/favori/popüler filtreleri
// ============================================================================

import {
  generateBlockStructure,
  type BlockGeneratorInput,
  type MahalTemplateItem,
  type StructureNode,
} from './projectModelingEngine';
import type { TrackingMethod, WorkPackage } from './workBreakdownEngine';
import { previewWorkMapping, type WorkPackageLocation } from './mappingEngine';

export interface TemplateTreeNodeSpec {
  code: string;
  name: string;
  nodeType: string;
  children?: TemplateTreeNodeSpec[];
}

export interface TemplateWorkItemSpec {
  code: string;
  name: string;
  categoryCode: string;
  unit: string;
  trackingMethod: TrackingMethod;
}

export interface RichProjectTemplate {
  id: string;
  slug: string;
  code: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  description: string;
  coverImage: string;
  coverAlt: string;
  galleryImages: string[];
  subTemplates: string[];
  hierarchyLevels: string[];
  structureSummary: string;
  structureTree: TemplateTreeNodeSpec[];
  roomTypes: MahalTemplateItem[];
  workCategories: Array<{ code: string; name: string }>;
  workItems: TemplateWorkItemSpec[];
  defaultBlocks: BlockGeneratorInput[];
  templateVersion: number;
  isSystem: boolean;
  isFeatured: boolean;
  status: 'draft' | 'published' | 'archived';
  usageCount: number;
  companyId?: string | null;
  isFavorite?: boolean;
}

export const SYSTEM_PROJECT_TEMPLATES: RichProjectTemplate[] = [
  {
    id: 'tpl-konut',
    slug: 'konut-toplu-konut',
    code: 'KONUT_TOPLU_KONUT',
    name: 'Konut ve Toplu Konut',
    categorySlug: 'konut-toplu-konut',
    categoryName: 'Konut ve Toplu Konut',
    description: 'Tek blok, çok bloklu, rezidans ve toplu konut projeleri için etap, blok, bodrum/normal kat, daire ve mahal bazlı tam imalat şablonu.',
    coverImage: '/images/templates/konut.png',
    coverAlt: 'Modern yüksek katlı konut ve toplu konut mimarisi',
    galleryImages: ['/images/templates/konut.png'],
    subTemplates: ['Tek blok konut', 'Çok bloklu konut', 'Rezidans', 'Toplu konut', 'Karma konut projesi'],
    hierarchyLevels: ['Proje', 'Etap', 'Blok', 'Kat', 'Daire', 'Mahal'],
    structureSummary: 'Proje → Etap → Blok → Kat → Daire → Mahal',
    structureTree: [
      {
        code: 'ETP-1',
        name: '1. Etap',
        nodeType: 'etap',
        children: [
          {
            code: 'A',
            name: 'A Blok',
            nodeType: 'blok',
            children: [
              { code: 'B2', name: '2. Bodrum Kat', nodeType: 'bodrum' },
              { code: 'B1', name: '1. Bodrum Kat', nodeType: 'bodrum' },
              { code: 'Z', name: 'Zemin Kat', nodeType: 'zemin' },
              {
                code: 'K1',
                name: '1. Kat',
                nodeType: 'kat',
                children: [
                  { code: 'D101', name: 'Daire 101', nodeType: 'daire', children: [{ code: 'SLN', name: 'Salon', nodeType: 'mahal' }, { code: 'MTF', name: 'Mutfak', nodeType: 'mahal' }, { code: 'BNY', name: 'Banyo', nodeType: 'mahal' }] },
                  { code: 'D102', name: 'Daire 102', nodeType: 'daire', children: [{ code: 'SLN', name: 'Salon', nodeType: 'mahal' }, { code: 'MTF', name: 'Mutfak', nodeType: 'mahal' }, { code: 'BNY', name: 'Banyo', nodeType: 'mahal' }] },
                ],
              },
            ],
          },
          { code: 'B', name: 'B Blok', nodeType: 'blok', children: [{ code: 'Z', name: 'Zemin Kat', nodeType: 'zemin' }, { code: 'K1', name: '1. Kat', nodeType: 'kat' }] },
        ],
      },
    ],
    roomTypes: [
      { code: 'SLN', name: 'Salon', mahal_type: 'yasam', area_m2: 28, floor_height_m: 2.9 },
      { code: 'MTF', name: 'Mutfak', mahal_type: 'islak_hacim', area_m2: 12, floor_height_m: 2.9 },
      { code: 'YOD', name: 'Yatak Odası', mahal_type: 'oda', area_m2: 16, floor_height_m: 2.9 },
      { code: 'BNY', name: 'Banyo', mahal_type: 'islak_hacim', area_m2: 6, floor_height_m: 2.7 },
      { code: 'WC', name: 'WC', mahal_type: 'islak_hacim', area_m2: 3, floor_height_m: 2.7 },
      { code: 'ANT', name: 'Antre', mahal_type: 'sirkulasyon', area_m2: 7, floor_height_m: 2.7 },
      { code: 'BLK', name: 'Balkon', mahal_type: 'dis_alan', area_m2: 5, floor_height_m: 2.9 },
      { code: 'KRD', name: 'Koridor', mahal_type: 'sirkulasyon', area_m2: 8, floor_height_m: 2.7 },
    ],
    workCategories: [
      { code: 'hafriyat', name: 'Hafriyat' }, { code: 'temel', name: 'Temel' }, { code: 'betonarme', name: 'Betonarme' },
      { code: 'duvar', name: 'Duvar' }, { code: 'siva', name: 'Sıva' }, { code: 'sap', name: 'Şap' },
      { code: 'su_yalitimi', name: 'Su Yalıtımı' }, { code: 'elektrik', name: 'Elektrik' }, { code: 'mekanik', name: 'Mekanik' },
      { code: 'seramik', name: 'Seramik' }, { code: 'parke', name: 'Parke' }, { code: 'boya', name: 'Boya' },
      { code: 'kapi', name: 'Kapı' }, { code: 'dograma', name: 'Doğrama' }, { code: 'cephe', name: 'Cephe' },
      { code: 'asansor', name: 'Asansör' }, { code: 'peyzaj', name: 'Peyzaj' },
    ],
    workItems: [
      { code: 'KNT-BET-01', name: 'C30/37 Betonarme Betonu', categoryCode: 'betonarme', unit: 'm³', trackingMethod: 'quantity' },
      { code: 'KNT-DUV-01', name: 'Tuğla / Gazbeton İç Duvar', categoryCode: 'duvar', unit: 'm²', trackingMethod: 'quantity' },
      { code: 'KNT-SIV-01', name: 'Alçı Sıva İmalatı', categoryCode: 'siva', unit: 'm²', trackingMethod: 'quantity' },
      { code: 'KNT-SER-01', name: 'Islak Hacim Seramik Kaplama', categoryCode: 'seramik', unit: 'm²', trackingMethod: 'quantity' },
      { code: 'KNT-BOY-01', name: 'Astar + 2 Kat İç Cephe Boya', categoryCode: 'boya', unit: 'm²', trackingMethod: 'percentage' },
      { code: 'KNT-ELK-01', name: 'Daire Elektrik Tesisatı Kontrolü', categoryCode: 'elektrik', unit: 'kontrol', trackingMethod: 'checklist' },
      { code: 'KNT-ASN-01', name: 'Asansör Montaj & Devreye Alma', categoryCode: 'asansor', unit: 'set', trackingMethod: 'milestone' },
    ],
    defaultBlocks: [
      { blockName: 'A Blok', blockCode: 'A', basementCount: 2, hasGroundFloor: true, normalFloorCount: 8, hasRoofFloor: true, unitsPerFloor: 4 },
      { blockName: 'B Blok', blockCode: 'B', basementCount: 1, hasGroundFloor: true, normalFloorCount: 5, hasRoofFloor: false, unitsPerFloor: 2 },
    ],
    templateVersion: 1,
    isSystem: true,
    isFeatured: true,
    status: 'published',
    usageCount: 24,
  },
  {
    id: 'tpl-villa',
    slug: 'villa-mustakil',
    code: 'VILLA_MUSTAKIL',
    name: 'Villa ve Müstakil Konut',
    categorySlug: 'villa-mustakil',
    categoryName: 'Villa ve Müstakil Konut',
    description: 'Tek villa, ikiz villa ve havuzlu villa siteleri için bahçe, havuz, teras, garaj ve pergola alanlarını içeren özel yapı şablonu.',
    coverImage: '/images/templates/villa.png',
    coverAlt: 'Modern lüks havuzlu villa ve müstakil konut mimarisi',
    galleryImages: ['/images/templates/villa.png'],
    subTemplates: ['Tek villa', 'İkiz villa', 'Villa sitesi', 'Lüks villa', 'Havuzlu villa'],
    hierarchyLevels: ['Proje', 'Etap', 'Villa', 'Kat', 'Mahal', 'Alt Alan'],
    structureSummary: 'Proje → Etap → Villa → Kat → Mahal → Alt Alan',
    structureTree: [
      { code: 'V1', name: 'Villa 1', nodeType: 'villa', children: [{ code: 'Z', name: 'Zemin Kat', nodeType: 'zemin' }, { code: 'K1', name: '1. Kat', nodeType: 'kat' }, { code: 'HVZ', name: 'Yüzme Havuzu', nodeType: 'havuz' }, { code: 'BHC', name: 'Bahçe & Peyzaj', nodeType: 'bahce' }] },
    ],
    roomTypes: [
      { code: 'SLN', name: 'Salon', mahal_type: 'yasam', area_m2: 45 },
      { code: 'MTF', name: 'Mutfak', mahal_type: 'islak_hacim', area_m2: 20 },
      { code: 'HVZ', name: 'Havuz', mahal_type: 'dis_alan', area_m2: 36 },
      { code: 'TRS', name: 'Teras', mahal_type: 'dis_alan', area_m2: 28 },
      { code: 'GRJ', name: 'Garaj', mahal_type: 'teknik', area_m2: 24 },
      { code: 'PRG', name: 'Pergola', mahal_type: 'dis_alan', area_m2: 18 },
    ],
    workCategories: [
      { code: 'betonarme', name: 'Betonarme' }, { code: 'cati', name: 'Çatı' }, { code: 'cephe', name: 'Cephe' },
      { code: 'dograma', name: 'Doğrama' }, { code: 'mekanik', name: 'Mekanik' }, { code: 'elektrik', name: 'Elektrik' },
      { code: 'ic_mimari', name: 'İç Mimari' }, { code: 'havuz', name: 'Havuz' }, { code: 'peyzaj', name: 'Peyzaj' },
      { code: 'dis_alan', name: 'Dış Alan Düzenleme' },
    ],
    workItems: [
      { code: 'VIL-BET-01', name: 'Villa Betonarme Karkas', categoryCode: 'betonarme', unit: 'm³', trackingMethod: 'quantity' },
      { code: 'VIL-HVZ-01', name: 'Havuz İzolasyon & Kaplama', categoryCode: 'havuz', unit: 'm²', trackingMethod: 'quantity' },
      { code: 'VIL-PEY-01', name: 'Bahçe Peyzaj & Sulama', categoryCode: 'peyzaj', unit: 'm²', trackingMethod: 'percentage' },
    ],
    defaultBlocks: [{ blockName: 'Villa 1', blockCode: 'V1', basementCount: 1, hasGroundFloor: true, normalFloorCount: 2, hasRoofFloor: true, unitsPerFloor: 1 }],
    templateVersion: 1,
    isSystem: true,
    isFeatured: true,
    status: 'published',
    usageCount: 18,
  },
  {
    id: 'tpl-ticari',
    slug: 'ticari-ofis',
    code: 'TICARI_OFIS',
    name: 'Ticari Binalar ve Ofisler',
    categorySlug: 'ticari-ofis',
    categoryName: 'Ticari Binalar ve Ofisler',
    description: 'Cam cepheli ofis kulesi, iş merkezi ve plazalar için kat, ofis, asma tavan, cephe, yangın ve otomasyon odaklı şablon.',
    coverImage: '/images/templates/ticari.png',
    coverAlt: 'Modern cam cepheli ofis kulesi ve ticari bina mimarisi',
    galleryImages: ['/images/templates/ticari.png'],
    subTemplates: ['Ofis kulesi', 'Ticari bina', 'İş merkezi', 'Karma kullanımlı bina', 'Plaza'],
    hierarchyLevels: ['Proje', 'Bina', 'Kat', 'Ofis', 'Mahal'],
    structureSummary: 'Proje → Bina → Kat → Ofis → Mahal',
    structureTree: [
      { code: 'K1', name: 'Ofis Kulesi', nodeType: 'kule', children: [{ code: 'B2', name: '2. Bodrum Otopark', nodeType: 'bodrum' }, { code: 'Z', name: 'Lobi & Mağazalar', nodeType: 'zemin' }, { code: 'K1', name: '1. Ofis Katı', nodeType: 'kat', children: [{ code: 'OF101', name: 'Ofis 101', nodeType: 'ofis' }] }] },
    ],
    roomTypes: [
      { code: 'ACO', name: 'Açık Ofis', mahal_type: 'ofis', area_m2: 120 },
      { code: 'TOP', name: 'Toplantı Odası', mahal_type: 'ofis', area_m2: 30 },
      { code: 'LBI', name: 'Kat Lobisi', mahal_type: 'ortak', area_m2: 40 },
    ],
    workCategories: [
      { code: 'bolme_duvar', name: 'Bölme Duvar' }, { code: 'asma_tavan', name: 'Asma Tavan' }, { code: 'zemin', name: 'Zemin Kaplama' },
      { code: 'cephe', name: 'Cephe' }, { code: 'elektrik', name: 'Elektrik' }, { code: 'mekanik', name: 'Mekanik' },
      { code: 'yangin', name: 'Yangın' }, { code: 'otomasyon', name: 'Otomasyon' }, { code: 'asansor', name: 'Asansör' },
      { code: 'ortak_alan', name: 'Ortak Alan İmalatları' },
    ],
    workItems: [
      { code: 'OFS-CEP-01', name: 'Giydirme Cam Cephe Sistemi', categoryCode: 'cephe', unit: 'm²', trackingMethod: 'quantity' },
      { code: 'OFS-ASM-01', name: 'Akustik Asma Tavan', categoryCode: 'asma_tavan', unit: 'm²', trackingMethod: 'quantity' },
      { code: 'OFS-OTO-01', name: 'Bina Otomasyon Devreye Alma', categoryCode: 'otomasyon', unit: 'kontrol', trackingMethod: 'checklist' },
    ],
    defaultBlocks: [{ blockName: 'Ofis Kulesi', blockCode: 'K1', basementCount: 3, hasGroundFloor: true, hasTechnicalFloor: true, normalFloorCount: 10, unitsPerFloor: 4 }],
    templateVersion: 1,
    isSystem: true,
    isFeatured: true,
    status: 'published',
    usageCount: 15,
  },
  {
    id: 'tpl-avm',
    slug: 'avm-alisveris',
    code: 'AVM_ALISVERIS',
    name: 'AVM ve Alışveriş Merkezi',
    categorySlug: 'avm-alisveris',
    categoryName: 'AVM ve Alışveriş Merkezi',
    description: 'Geniş ortak alan, mağaza teslimi, yemek katı, yürüyen merdiven ve otopark yönetimi için kapsamlı AVM şablonu.',
    coverImage: '/images/templates/avm.png',
    coverAlt: 'Modern alışveriş merkezi iç atrium ve mağaza mimarisi',
    galleryImages: ['/images/templates/avm.png'],
    subTemplates: ['Şehir AVM', 'Açık hava AVM', 'Karma AVM'],
    hierarchyLevels: ['Proje', 'Bina', 'Kat', 'Mağaza', 'Mahal'],
    structureSummary: 'Proje → Bina → Kat → Mağaza → Mahal',
    structureTree: [
      { code: 'AVM', name: 'AVM Ana Bina', nodeType: 'bina', children: [{ code: 'B2', name: 'Otopark Katı', nodeType: 'bodrum' }, { code: 'Z', name: 'Zemin Mağaza Katı', nodeType: 'zemin' }, { code: 'K2', name: 'Yemek Katı', nodeType: 'kat' }] },
    ],
    roomTypes: [
      { code: 'MGZ', name: 'Mağaza', mahal_type: 'ticari', area_m2: 150 },
      { code: 'YMK', name: 'Yemek Alanı', mahal_type: 'ortak', area_m2: 400 },
      { code: 'OTP', name: 'Otopark', mahal_type: 'teknik', area_m2: 1200 },
    ],
    workCategories: [
      { code: 'mimari', name: 'Mimari' }, { code: 'mekanik', name: 'Mekanik' }, { code: 'elektrik', name: 'Elektrik' },
      { code: 'yangin', name: 'Yangın' }, { code: 'hvac', name: 'Havalandırma' }, { code: 'asansor', name: 'Asansör' },
      { code: 'yuruyen_merdiven', name: 'Yürüyen Merdiven' }, { code: 'magaza_teslim', name: 'Mağaza Teslim' }, { code: 'ortak_alan', name: 'Ortak Alan' },
    ],
    workItems: [
      { code: 'AVM-YRM-01', name: 'Yürüyen Merdiven Montaj & Test', categoryCode: 'yuruyen_merdiven', unit: 'set', trackingMethod: 'milestone' },
      { code: 'AVM-MGT-01', name: 'Mağaza Kabuk Teslim Kontrolü', categoryCode: 'magaza_teslim', unit: 'kontrol', trackingMethod: 'checklist' },
    ],
    defaultBlocks: [{ blockName: 'AVM Ana Bina', blockCode: 'AVM', basementCount: 2, hasGroundFloor: true, normalFloorCount: 3, hasTechnicalFloor: true, unitsPerFloor: 10 }],
    templateVersion: 1,
    isSystem: true,
    isFeatured: true,
    status: 'published',
    usageCount: 11,
  },
  {
    id: 'tpl-otel',
    slug: 'otel-turizm',
    code: 'OTEL_TURIZM',
    name: 'Otel ve Turizm Tesisleri',
    categorySlug: 'otel-turizm',
    categoryName: 'Otel ve Turizm Tesisleri',
    description: 'Şehir oteli, resort ve tatil köyleri için oda katları, lobi, spa, restoran, havuz ve FF&E dekorasyon şablonu.',
    coverImage: '/images/templates/otel.png',
    coverAlt: 'Modern lüks resort otel ve havuz mimarisi',
    galleryImages: ['/images/templates/otel.png'],
    subTemplates: ['Şehir oteli', 'Resort otel', 'Butik otel', 'Tatil köyü'],
    hierarchyLevels: ['Proje', 'Bina', 'Kat', 'Oda', 'Mahal'],
    structureSummary: 'Proje → Bina → Kat → Oda → Mahal',
    structureTree: [
      { code: 'OTL', name: 'Otel Ana Blok', nodeType: 'bina', children: [{ code: 'Z', name: 'Lobi & Restoran', nodeType: 'zemin' }, { code: 'K1', name: '1. Oda Katı', nodeType: 'kat' }, { code: 'SPA', name: 'Spa & Havuz', nodeType: 'ortak_alan' }] },
    ],
    roomTypes: [
      { code: 'STD', name: 'Standart Oda', mahal_type: 'oda', area_m2: 32 },
      { code: 'SUT', name: 'Suit Oda', mahal_type: 'oda', area_m2: 64 },
      { code: 'LBI', name: 'Lobi & Resepsiyon', mahal_type: 'ortak', area_m2: 220 },
      { code: 'SPA', name: 'Spa & Wellness', mahal_type: 'islak_hacim', area_m2: 180 },
    ],
    workCategories: [
      { code: 'mimari', name: 'Mimari' }, { code: 'elektrik', name: 'Elektrik' }, { code: 'mekanik', name: 'Mekanik' },
      { code: 'hvac', name: 'HVAC' }, { code: 'yangin', name: 'Yangın' }, { code: 'mobilya', name: 'Mobilya' },
      { code: 'dekorasyon', name: 'Dekorasyon' }, { code: 'mutfak_ekipman', name: 'Mutfak Ekipmanları' },
      { code: 'havuz', name: 'Havuz' }, { code: 'peyzaj', name: 'Peyzaj' },
    ],
    workItems: [
      { code: 'OTL-MOB-01', name: 'Oda Sabit Mobilya & Dekorasyon', categoryCode: 'mobilya', unit: 'adet', trackingMethod: 'checklist' },
      { code: 'OTL-HVC-01', name: 'VRF / Merkezi Klima İmalatı', categoryCode: 'hvac', unit: 'set', trackingMethod: 'percentage' },
    ],
    defaultBlocks: [{ blockName: 'Otel Ana Blok', blockCode: 'O1', basementCount: 2, hasGroundFloor: true, normalFloorCount: 7, hasTechnicalFloor: true, unitsPerFloor: 12 }],
    templateVersion: 1,
    isSystem: true,
    isFeatured: false,
    status: 'published',
    usageCount: 9,
  },
  {
    id: 'tpl-hastane',
    slug: 'hastane-saglik',
    code: 'HASTANE_SAGLIK',
    name: 'Hastane ve Sağlık Yapıları',
    categorySlug: 'hastane-saglik',
    categoryName: 'Hastane ve Sağlık Yapıları',
    description: 'Ameliyathane, yoğun bakım, medikal gaz, hijyenik HVAC ve test-devreye alma süreçli hastane kampüsü şablonu.',
    coverImage: '/images/templates/hastane.png',
    coverAlt: 'Modern hastane ve sağlık kampüsü mimarisi',
    galleryImages: ['/images/templates/hastane.png'],
    subTemplates: ['Genel hastane', 'Poliklinik', 'Özel hastane', 'Tıp merkezi', 'Sağlık kampüsü'],
    hierarchyLevels: ['Proje', 'Bina', 'Bölüm', 'Kat', 'Oda', 'Teknik Mahal'],
    structureSummary: 'Proje → Bina → Bölüm → Kat → Oda → Teknik Mahal',
    structureTree: [
      { code: 'HST', name: 'Ana Hastane Binası', nodeType: 'bina', children: [{ code: 'AML', name: 'Ameliyathane Bölümü', nodeType: 'ozel_alan' }, { code: 'YGB', name: 'Yoğun Bakım', nodeType: 'ozel_alan' }, { code: 'SRV', name: 'Hasta Servis Katları', nodeType: 'kat' }] },
    ],
    roomTypes: [
      { code: 'AML', name: 'Ameliyathane', mahal_type: 'teknik', area_m2: 48 },
      { code: 'YGB', name: 'Yoğun Bakım', mahal_type: 'teknik', area_m2: 35 },
      { code: 'HST', name: 'Hasta Odası', mahal_type: 'oda', area_m2: 26 },
      { code: 'LAB', name: 'Laboratuvar', mahal_type: 'teknik', area_m2: 40 },
    ],
    workCategories: [
      { code: 'mimari', name: 'Mimari' }, { code: 'elektrik', name: 'Elektrik' }, { code: 'mekanik', name: 'Mekanik' },
      { code: 'medikal_gaz', name: 'Medikal Gaz' }, { code: 'yangin', name: 'Yangın' }, { code: 'hvac', name: 'HVAC' },
      { code: 'otomasyon', name: 'Otomasyon' }, { code: 'medikal_ekipman', name: 'Medikal Ekipman' }, { code: 'test_devreye_alma', name: 'Test ve Devreye Alma' },
    ],
    workItems: [
      { code: 'HST-MDG-01', name: 'Medikal Gaz Bakır Borulama & Test', categoryCode: 'medikal_gaz', unit: 'metre', trackingMethod: 'quantity' },
      { code: 'HST-TST-01', name: 'Hijyenik Oda HEPA Validasyon Testi', categoryCode: 'test_devreye_alma', unit: 'kontrol', trackingMethod: 'checklist' },
    ],
    defaultBlocks: [{ blockName: 'Hastane Ana Bina', blockCode: 'HA', basementCount: 2, hasGroundFloor: true, hasTechnicalFloor: true, normalFloorCount: 6, unitsPerFloor: 8 }],
    templateVersion: 1,
    isSystem: true,
    isFeatured: false,
    status: 'published',
    usageCount: 7,
  },
  {
    id: 'tpl-fabrika',
    slug: 'fabrika-endustriyel',
    code: 'FABRIKA_ENDUSTRIYEL',
    name: 'Fabrika ve Endüstriyel Tesis',
    categorySlug: 'fabrika-endustriyel',
    categoryName: 'Fabrika ve Endüstriyel Tesis',
    description: 'Çelik konstrüksiyon üretim holleri, endüstriyel zemin, proses borulama ve makine montajı odaklı tesis şablonu.',
    coverImage: '/images/templates/fabrika.png',
    coverAlt: 'Modern çelik konstrüksiyon fabrika ve lojistik tesisi',
    galleryImages: ['/images/templates/fabrika.png'],
    subTemplates: ['Üretim fabrikası', 'Depo', 'Lojistik merkezi', 'Endüstriyel tesis', 'Enerji tesisi'],
    hierarchyLevels: ['Proje', 'Tesis', 'Bina', 'Üretim Alanı', 'Hat', 'Ekipman'],
    structureSummary: 'Proje → Tesis → Bina → Üretim Alanı → Hat → Ekipman',
    structureTree: [
      { code: 'HOL1', name: 'Üretim Holü 1', nodeType: 'bina', children: [{ code: 'HAT1', name: 'Üretim Hattı 1', nodeType: 'ozel_alan' }, { code: 'DEPO', name: 'Sevkiyat Deposu', nodeType: 'ozel_alan' }] },
    ],
    roomTypes: [
      { code: 'URT', name: 'Üretim Holü', mahal_type: 'endustriyel', area_m2: 1500 },
      { code: 'DPO', name: 'Yüksek Raflı Depo', mahal_type: 'endustriyel', area_m2: 800 },
    ],
    workCategories: [
      { code: 'hafriyat', name: 'Hafriyat' }, { code: 'betonarme', name: 'Betonarme' }, { code: 'celik', name: 'Çelik Konstrüksiyon' },
      { code: 'cati', name: 'Çatı' }, { code: 'endustriyel_zemin', name: 'Endüstriyel Zemin' }, { code: 'borulama', name: 'Borulama' },
      { code: 'makine_montaji', name: 'Makine Montajı' }, { code: 'elektrik', name: 'Elektrik' }, { code: 'otomasyon', name: 'Otomasyon' },
      { code: 'yangin', name: 'Yangın' }, { code: 'test_devreye_alma', name: 'Test ve Devreye Alma' },
    ],
    workItems: [
      { code: 'FBR-CLK-01', name: 'Ağır Çelik Konstrüksiyon Montajı', categoryCode: 'celik', unit: 'ton', trackingMethod: 'quantity' },
      { code: 'FBR-ZMN-01', name: 'Yüzey Sertleştiricili Helikopterli Şap', categoryCode: 'endustriyel_zemin', unit: 'm²', trackingMethod: 'quantity' },
    ],
    defaultBlocks: [{ blockName: 'Üretim Holü 1', blockCode: 'H1', basementCount: 0, hasGroundFloor: true, hasMezzanine: true, normalFloorCount: 0, unitsPerFloor: 2 }],
    templateVersion: 1,
    isSystem: true,
    isFeatured: false,
    status: 'published',
    usageCount: 10,
  },
  {
    id: 'tpl-yol',
    slug: 'yol-altyapi',
    code: 'YOL_ALTYAPI',
    name: 'Yol ve Altyapı',
    categorySlug: 'yol-altyapi',
    categoryName: 'Yol ve Altyapı',
    description: 'Karayolu, otoyol, içme suyu ve kanalizasyon hatları için güzergâh ve kilometre aralığı bazlı mühendislik şablonu.',
    coverImage: '/images/templates/yol-altyapi.png',
    coverAlt: 'Havadan çekilmiş modern otoyol ve altyapı mühendislik projesi',
    galleryImages: ['/images/templates/yol-altyapi.png'],
    subTemplates: ['Karayolu', 'Otoyol', 'Kanalizasyon', 'İçme suyu', 'Yağmur suyu', 'Elektrik altyapısı', 'Doğalgaz hattı'],
    hierarchyLevels: ['Proje', 'Etap', 'Güzergâh', 'Kilometre Aralığı', 'Kesim', 'İmalat Noktası'],
    structureSummary: 'Proje → Etap → Güzergâh → KM Aralığı → Kesim → Nokta',
    structureTree: [
      { code: 'GZR-1', name: 'Ana Güzergâh', nodeType: 'guzergah', children: [{ code: 'KM0-1', name: 'KM 0+000 – 1+000', nodeType: 'km_araligi' }, { code: 'KM1-2', name: 'KM 1+000 – 2+000', nodeType: 'km_araligi' }] },
    ],
    roomTypes: [
      { code: 'KSM', name: 'Yol Kesimi (1 km)', mahal_type: 'altyapi', area_m2: 12000 },
    ],
    workCategories: [
      { code: 'kazi', name: 'Kazı' }, { code: 'dolgu', name: 'Dolgu' }, { code: 'stabilize', name: 'Stabilize' },
      { code: 'alttemel', name: 'Alttemel' }, { code: 'temel', name: 'Temel' }, { code: 'asfalt', name: 'Asfalt' },
      { code: 'bordur', name: 'Bordür' }, { code: 'kanalizasyon', name: 'Kanalizasyon' }, { code: 'borulama', name: 'Borulama' },
      { code: 'menfez', name: 'Menfez' }, { code: 'rogar', name: 'Rögar' }, { code: 'test_kabul', name: 'Test ve Kabul' },
    ],
    workItems: [
      { code: 'YOL-ASF-01', name: 'Bitümlü Sıcak Karışım (BSK) Asfalt', categoryCode: 'asfalt', unit: 'ton', trackingMethod: 'quantity' },
      { code: 'YOL-BOR-01', name: 'Altyapı Boru Döşeme & Basınç Testi', categoryCode: 'borulama', unit: 'metre', trackingMethod: 'quantity' },
    ],
    defaultBlocks: [],
    templateVersion: 1,
    isSystem: true,
    isFeatured: false,
    status: 'published',
    usageCount: 8,
  },
  {
    id: 'tpl-kopru',
    slug: 'kopru-sanat',
    code: 'KOPRU_SANAT',
    name: 'Köprü ve Sanat Yapıları',
    categorySlug: 'kopru-sanat',
    categoryName: 'Köprü ve Sanat Yapıları',
    description: 'Köprü, viyadük ve sanat yapıları için kazık, ayak, kolon, öngermeli tabliye ve genleşme derzi takip şablonu.',
    coverImage: '/images/templates/kopru.png',
    coverAlt: 'Modern gergin eğik askılı köprü ve sanat yapısı',
    galleryImages: ['/images/templates/kopru.png'],
    subTemplates: ['Karayolu köprüsü', 'Viyadük', 'Menfez ve sanat yapıları'],
    hierarchyLevels: ['Proje', 'Köprü', 'Ayak', 'Temel', 'Kolon', 'Tabliye', 'Genleşme Derzi'],
    structureSummary: 'Proje → Köprü → Ayak → Temel → Kolon → Tabliye',
    structureTree: [
      { code: 'KPR-1', name: 'Ana Köprü', nodeType: 'kopru', children: [{ code: 'P1', name: 'Kenar Ayak P1', nodeType: 'kopru_ayagi' }, { code: 'P2', name: 'Orta Ayak P2', nodeType: 'kopru_ayagi' }, { code: 'TBL-1', name: 'Tabliye Açıklığı 1', nodeType: 'tabliye' }] },
    ],
    roomTypes: [
      { code: 'AYK', name: 'Köprü Ayağı', mahal_type: 'sanat_yapisi', area_m2: 120 },
      { code: 'TBL', name: 'Tabliye', mahal_type: 'sanat_yapisi', area_m2: 450 },
    ],
    workCategories: [
      { code: 'kazik', name: 'Kazık' }, { code: 'temel', name: 'Temel' }, { code: 'betonarme', name: 'Betonarme' },
      { code: 'ongerme', name: 'Öngerme' }, { code: 'celik', name: 'Çelik' }, { code: 'tabliye', name: 'Tabliye' },
      { code: 'korkuluk', name: 'Korkuluk' }, { code: 'yalitim', name: 'Yalıtım' }, { code: 'kaplama', name: 'Kaplama' },
      { code: 'test', name: 'Test' },
    ],
    workItems: [
      { code: 'KPR-KZK-01', name: 'Fore Kazık İmalatı (Ø120)', categoryCode: 'kazik', unit: 'metre', trackingMethod: 'quantity' },
      { code: 'KPR-ONG-01', name: 'Öngerme Halat Germe & Enjeksiyon', categoryCode: 'ongerme', unit: 'ton', trackingMethod: 'milestone' },
    ],
    defaultBlocks: [],
    templateVersion: 1,
    isSystem: true,
    isFeatured: false,
    status: 'published',
    usageCount: 5,
  },
  {
    id: 'tpl-ozel',
    slug: 'ozel-proje',
    code: 'OZEL_PROJE',
    name: 'Özel Proje (Sıfırdan Modelle)',
    categorySlug: 'ozel-proje',
    categoryName: 'Özel Proje',
    description: 'Boş başlangıç modeli: Kendi yapı türlerinizi, hiyerarşinizi, imalat kategorilerinizi, ölçü birimlerinizi ve takip yönteminizi sıfırdan kurun.',
    coverImage: '/images/templates/ozel-proje.png',
    coverAlt: 'Özel çağdaş mimari ve mühendislik proje tasarımı',
    galleryImages: ['/images/templates/ozel-proje.png'],
    subTemplates: ['Boş başlangıç modeli'],
    hierarchyLevels: ['Serbest Hiyerarşi (Sınırsız Derinlik)'],
    structureSummary: 'Müşteri tarafından tanımlanan sınırsız yapı ağacı',
    structureTree: [],
    roomTypes: [],
    workCategories: [],
    workItems: [],
    defaultBlocks: [],
    templateVersion: 1,
    isSystem: true,
    isFeatured: false,
    status: 'published',
    usageCount: 12,
  },
];

export interface UseTemplateWizardInput {
  projectName: string;
  projectCode: string;
  location: string;
  startDate: string;
  endDate: string;
  blocks: BlockGeneratorInput[];
  selectedWorkItemCodes: string[];
  customWorkItems?: TemplateWorkItemSpec[];
  customRoomTypes?: MahalTemplateItem[];
  trackingDepthLevels: string[];
  excludedFloorCodes?: string[];
  idempotencyKey?: string;
}

/** 7 Adımlı Sihirbaz Adım 6 (Önizleme) & Adım 7 (Bağımsız Proje Kopyası) Üreteci */
export function buildProjectFromTemplateWizard(input: {
  companyId: string;
  projectId: string;
  template: RichProjectTemplate;
  wizard: UseTemplateWizardInput;
}): {
  nodes: StructureNode[];
  packages: WorkPackage[];
  locations: WorkPackageLocation[];
  summary: {
    blockCount: number;
    floorCount: number;
    unitCount: number;
    mahalCount: number;
    workPackageCount: number;
    mappingCount: number;
  };
} {
  const { companyId, projectId, template, wizard } = input;
  const rooms = wizard.customRoomTypes?.length ? wizard.customRoomTypes : template.roomTypes;
  const nodes: StructureNode[] = [];

  if (wizard.blocks.length > 0) {
    wizard.blocks.forEach((b, idx) => {
      const gen = generateBlockStructure({
        companyId,
        projectId,
        parentId: null,
        sortOrder: idx + 1,
        block: {
          ...b,
          mahalTemplate: rooms,
        },
      });
      nodes.push(...gen);
    });
  } else if (template.structureTree.length > 0) {
    // Lineer / köprü şablon ağacını bağımsız kopyala
    let seq = 1;
    const walk = (specs: TemplateTreeNodeSpec[], parentId: string | null) => {
      for (const sp of specs) {
        const id = `tpln-${seq++}`;
        nodes.push({
          id,
          company_id: companyId,
          project_id: projectId,
          parent_id: parentId,
          node_type_code: sp.nodeType,
          name: sp.name,
          code: sp.code,
          sort_order: seq,
          metadata: {},
          status: 'active',
          version: 1,
        });
        if (sp.children?.length) walk(sp.children, id);
      }
    };
    walk(template.structureTree, null);
  }

  const allItems = [...template.workItems, ...(wizard.customWorkItems ?? [])].filter((item) =>
    wizard.selectedWorkItemCodes.length === 0 ? true : wizard.selectedWorkItemCodes.includes(item.code)
  );

  const packages: WorkPackage[] = allItems.map((it, idx) => ({
    id: `wp-tpl-${idx + 1}`,
    company_id: companyId,
    project_id: projectId,
    work_item_id: null,
    category_code: it.categoryCode,
    code: it.code,
    name: it.name,
    unit: it.unit,
    tracking_method: it.trackingMethod,
    approval_required: true,
    photo_required: false,
    weight_method: 'quantity',
    manual_weight: 1,
    budget_amount: 0,
    planned_start: wizard.startDate || null,
    planned_end: wizard.endDate || null,
    status: 'baslamadi',
  }));

  const excludedFloorIds = wizard.excludedFloorCodes?.length
    ? nodes.filter((n) => wizard.excludedFloorCodes!.includes(n.code)).map((n) => n.id)
    : [];

  const targetTypes = wizard.trackingDepthLevels.length > 0 ? wizard.trackingDepthLevels : ['mahal', 'kat'];
  const locations: WorkPackageLocation[] = [];

  for (const pkg of packages) {
    const prev = previewWorkMapping(
      {
        companyId,
        projectId,
        workPackage: pkg,
        scopeMode: 'all_project',
        targetNodeTypeCodes: targetTypes,
        excludeNodeIds: excludedFloorIds,
        useNodeAreaAsPlannedQty: true,
        defaultPlannedQty: 1,
      },
      nodes,
      locations
    );
    locations.push(...prev.newLocations);
  }

  const floorTypes = new Set(['bodrum', 'zemin', 'asma_kat', 'kat', 'teknik_kat', 'cati']);
  return {
    nodes,
    packages,
    locations,
    summary: {
      blockCount: nodes.filter((n) => n.node_type_code === 'blok' || n.node_type_code === 'bina' || n.node_type_code === 'villa').length,
      floorCount: nodes.filter((n) => floorTypes.has(n.node_type_code)).length,
      unitCount: nodes.filter((n) => n.node_type_code === 'daire' || n.node_type_code === 'ofis' || n.node_type_code === 'magaza').length,
      mahalCount: nodes.filter((n) => n.node_type_code === 'mahal').length,
      workPackageCount: packages.length,
      mappingCount: locations.length,
    },
  };
}

export function filterAndSortTemplates(
  templates: RichProjectTemplate[],
  opts: {
    search?: string;
    categorySlug?: string;
    scope?: 'all' | 'featured' | 'system' | 'company' | 'favorites';
    sortBy?: 'featured' | 'popular' | 'recent';
  }
): RichProjectTemplate[] {
  const q = (opts.search || '').trim().toLocaleLowerCase('tr-TR');
  let list = templates.filter((t) => {
    if (opts.categorySlug && opts.categorySlug !== 'all' && t.categorySlug !== opts.categorySlug) return false;
    if (opts.scope === 'featured' && !t.isFeatured) return false;
    if (opts.scope === 'system' && !t.isSystem) return false;
    if (opts.scope === 'company' && t.isSystem) return false;
    if (opts.scope === 'favorites' && !t.isFavorite) return false;
    if (q) {
      const hay = `${t.name} ${t.description} ${t.categoryName} ${t.subTemplates.join(' ')}`.toLocaleLowerCase('tr-TR');
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (opts.sortBy === 'popular') {
    list = [...list].sort((a, b) => b.usageCount - a.usageCount);
  } else if (opts.sortBy === 'recent') {
    list = [...list].reverse();
  } else {
    list = [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }
  return list;
}
