import type { IconSvgElement } from '@hugeicons/react';
import {
  Agreement01Icon,
  Analytics01Icon,
  BankIcon,
  Home01Icon,
  Invoice01Icon,
  Package01Icon,
  RulerIcon,
  Shield01Icon,
  ShoppingCart01Icon,
  TruckDeliveryIcon,
  UserGroup02Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import type { WidgetTint } from '@/components/ui/widget';

export type ErpModuleKey =
  | 'hakedis'
  | 'butce'
  | 'satinalma'
  | 'depo'
  | 'saha'
  | 'teknik-ofis'
  | 'ihale'
  | 'finans'
  | 'ik-puantaj'
  | 'kalite-isg'
  | 'satis'
  | 'raporlama';

export interface ErpModuleConfig {
  key: ErpModuleKey;
  title: string;
  shortDesc: string;
  subtitle: string;
  icon: IconSvgElement;
  tint: WidgetTint;
  codeLabel: string;
  titleLabel: string;
  partyLabel: string;
  categoryLabel: string;
  defaultUnit: string;
  statuses: string[];
  positiveStatus: string;
  warningStatus: string;
  sampleTitle: string;
  sampleParty: string;
  sampleCategory: string;
}

export const ERP_MODULES: ErpModuleConfig[] = [
  {
    key: 'hakedis',
    title: 'Hakediş',
    shortDesc: 'Taşeron ve işveren hakedişi, kesinti ve tevkifat, mukayeseli keşif ve fiyat farkı.',
    subtitle: 'Taşeron & İşveren Hakediş Yönetimi',
    icon: Invoice01Icon,
    tint: 'green',
    codeLabel: 'Hakediş No / Poz',
    titleLabel: 'Hakediş Açıklaması',
    partyLabel: 'Taşeron / İşveren',
    categoryLabel: 'Maliyet Merkezi',
    defaultUnit: 'Dönem',
    statuses: ['Onaylandı', 'İncelemede', 'Taslak'],
    positiveStatus: 'Onaylandı',
    warningStatus: 'İncelemede',
    sampleTitle: 'A Blok Kaba Yapı 3. Nolu Hakediş',
    sampleParty: 'Rasas İnşaat',
    sampleCategory: 'Kaba Yapı',
  },
  {
    key: 'butce',
    title: 'Bütçe ve Maliyet',
    shortDesc: 'Yönetim icmali, maliyet merkezi ve WBS bütçesi, S-eğrisi, nakit projeksiyonu.',
    subtitle: 'WBS Bütçe, Maliyet Merkezi & Nakit Projeksiyonu',
    icon: Wallet01Icon,
    tint: 'blue',
    codeLabel: 'WBS / Bütçe Kodu',
    titleLabel: 'Bütçe Kalemi',
    partyLabel: 'Sorumlu Birim',
    categoryLabel: 'Maliyet Merkezi',
    defaultUnit: 'Kalem',
    statuses: ['Bütçe İçi', 'Revize Gerekli', 'Aşım Riski'],
    positiveStatus: 'Bütçe İçi',
    warningStatus: 'Revize Gerekli',
    sampleTitle: 'Dış Cephe Mantolama WBS Bütçesi',
    sampleParty: 'Teknik Ofis',
    sampleCategory: 'İnce İşler',
  },
  {
    key: 'satinalma',
    title: 'Satın Alma',
    shortDesc: 'Talep, teklif mukayesesi, sipariş, onay zinciri ve tedarikçi kartları.',
    subtitle: 'Talep, Teklif Mukayesesi & Sipariş Onay Zinciri',
    icon: ShoppingCart01Icon,
    tint: 'amber',
    codeLabel: 'Talep / Sipariş No',
    titleLabel: 'Malzeme / Hizmet Tanımı',
    partyLabel: 'Tedarikçi Firma',
    categoryLabel: 'Kategori',
    defaultUnit: 'Ton',
    statuses: ['Sipariş Verildi', 'Teklif Bekleniyor', 'Onay Bekliyor'],
    positiveStatus: 'Sipariş Verildi',
    warningStatus: 'Teklif Bekleniyor',
    sampleTitle: 'Ø12-Ø16 Nervürlü İnşaat Demiri Alımı',
    sampleParty: 'Kardemir Çelik A.Ş.',
    sampleCategory: 'Demir / Çelik',
  },
  {
    key: 'depo',
    title: 'Depo ve Stok',
    shortDesc: 'Stok kartları, kritik seviye, mal kabul, zimmet, transfer ve sayım.',
    subtitle: 'Stok Kartları, Mal Kabul, Zimmet & Sayım',
    icon: Package01Icon,
    tint: 'orange',
    codeLabel: 'Stok Kodu',
    titleLabel: 'Malzeme / Ekipman Adı',
    partyLabel: 'Depo / Zimmetli Personel',
    categoryLabel: 'Stok Grubu',
    defaultUnit: 'Adet',
    statuses: ['Stokta Yeterli', 'Kritik Seviye', 'Zimmetli'],
    positiveStatus: 'Stokta Yeterli',
    warningStatus: 'Kritik Seviye',
    sampleTitle: 'C30 Hazır Beton Katkı Kimyasalı',
    sampleParty: 'Merkez Şantiye Deposu',
    sampleCategory: 'Kimyasal',
  },
  {
    key: 'saha',
    title: 'Şantiye ve Saha',
    shortDesc: 'Günlük rapor, beton, makine parkı, tutanak ve imalat ilerlemesi.',
    subtitle: 'Günlük Saha Raporu, Beton & Makine Parkı',
    icon: TruckDeliveryIcon,
    tint: 'teal',
    codeLabel: 'Rapor / Tutanak No',
    titleLabel: 'Saha Faaliyeti / Beton Dökümü',
    partyLabel: 'Ekip / Makine / Tedarikçi',
    categoryLabel: 'Blok / Alan',
    defaultUnit: 'm³',
    statuses: ['Tamamlandı', 'Devam Ediyor', 'Beklemede'],
    positiveStatus: 'Tamamlandı',
    warningStatus: 'Devam Ediyor',
    sampleTitle: 'B Blok 2. Kat Tabliye Beton Dökümü (C35)',
    sampleParty: 'Kule Vinç #1 / Beton Ekibi',
    sampleCategory: 'B BLOK',
  },
  {
    key: 'teknik-ofis',
    title: 'Teknik Ofis',
    shortDesc: 'Metraj, mahal ve poz eşleştirme; keşif, iş programı ve çizimden metraj.',
    subtitle: 'Metraj, Mahal-Poz Eşleştirme & Keşif',
    icon: RulerIcon,
    tint: 'purple',
    codeLabel: 'Poz No',
    titleLabel: 'Poz / Metraj Açıklaması',
    partyLabel: 'Mahal / Blok',
    categoryLabel: 'İş Grubu',
    defaultUnit: 'm²',
    statuses: ['Eşleştirildi', 'Kontrol Aşamasında', 'Taslak'],
    positiveStatus: 'Eşleştirildi',
    warningStatus: 'Kontrol Aşamasında',
    sampleTitle: '15.270.1003 Dış Cephe Taşyünü Mantolama',
    sampleParty: 'A Blok Tüm Cepheler',
    sampleCategory: 'İnce İşler',
  },
  {
    key: 'ihale',
    title: 'İhale ve Sözleşme',
    shortDesc: 'Tekliflerimiz, yaklaşık maliyet, taşeron ihaleleri, sözleşme ve zeyilname.',
    subtitle: 'Teklifler, Yaklaşık Maliyet & Taşeron İhaleleri',
    icon: Agreement01Icon,
    tint: 'zinc',
    codeLabel: 'İhale / Dosya No',
    titleLabel: 'İhale / Sözleşme Konusu',
    partyLabel: 'İstekli / Taşeron Firma',
    categoryLabel: 'İhale Türü',
    defaultUnit: 'Paket',
    statuses: ['İmzalandı', 'Değerlendirmede', 'Teklif Toplama'],
    positiveStatus: 'İmzalandı',
    warningStatus: 'Değerlendirmede',
    sampleTitle: 'Mekanik Tesisat ve Yangın Grubu İhalesi',
    sampleParty: 'Delta Mekanik Ltd.',
    sampleCategory: 'Mekanik',
  },
  {
    key: 'finans',
    title: 'Finans ve Muhasebe',
    shortDesc: 'Genel muhasebe (fiş, mizan, e-Defter), kasa ve banka, fatura, cari ve çek-senet.',
    subtitle: 'Kasa, Banka, Fatura, Cari & Çek-Senet',
    icon: BankIcon,
    tint: 'green',
    codeLabel: 'Fiş / Fatura No',
    titleLabel: 'İşlem Açıklaması',
    partyLabel: 'Cari / Banka Hesabı',
    categoryLabel: 'Hesap Türü',
    defaultUnit: 'İşlem',
    statuses: ['Ödendi / Tahsil', 'Vadesi Bekliyor', 'Gecikmiş'],
    positiveStatus: 'Ödendi / Tahsil',
    warningStatus: 'Vadesi Bekliyor',
    sampleTitle: 'Hazır Beton Fatura Ödemesi',
    sampleParty: 'Akçansa Beton Cari',
    sampleCategory: 'Banka Havale',
  },
  {
    key: 'ik-puantaj',
    title: 'İK ve Puantaj',
    shortDesc: 'Personel, puantaj ızgarası, taşeron işçisi, izin ve belge takibi.',
    subtitle: 'Personel, Puantaj, Taşeron İşçisi & İzin Takibi',
    icon: UserGroup02Icon,
    tint: 'blue',
    codeLabel: 'Sicil / TC No',
    titleLabel: 'Görev / Puantaj Dönemi',
    partyLabel: 'Personel / Ekip Başı',
    categoryLabel: 'Birim / Taşeron',
    defaultUnit: 'Gün',
    statuses: ['Aktif / Onaylı', 'İzinli', 'Belge Eksik'],
    positiveStatus: 'Aktif / Onaylı',
    warningStatus: 'İzinli',
    sampleTitle: 'Aralık Ayı Kaba Yapı Kalıpçı Ekibi Puantajı',
    sampleParty: 'Mehmet Demir (Formen)',
    sampleCategory: 'Saha Ekibi',
  },
  {
    key: 'kalite-isg',
    title: 'Kalite ve İSG',
    shortDesc: 'Risk değerlendirme, uyum takvimi, test ve numune, NCR.',
    subtitle: 'Risk Değerlendirme, Test/Numune & NCR Takibi',
    icon: Shield01Icon,
    tint: 'red',
    codeLabel: 'NCR / Test No',
    titleLabel: 'Denetim / Numune / Risk Konusu',
    partyLabel: 'Sorumlu Mühendis / İSG Uzmanı',
    categoryLabel: 'Kayıt Türü',
    defaultUnit: 'Adet',
    statuses: ['Uygun / Kapatıldı', 'Takip Ediliyor', 'Uygunsuzluk (NCR)'],
    positiveStatus: 'Uygun / Kapatıldı',
    warningStatus: 'Takip Ediliyor',
    sampleTitle: 'C35 Beton 28 Günlük Kırım Test Sonucu',
    sampleParty: 'Yapı Denetim Laboratuvarı',
    sampleCategory: 'Test & Numune',
  },
  {
    key: 'satis',
    title: 'Satış',
    shortDesc: 'Daire stoku, fiyat listesi sürümleri, satış vaadi, tahsilat ve tapu.',
    subtitle: 'Daire Stoku, Fiyat Listesi, Tahsilat & Tapu',
    icon: Home01Icon,
    tint: 'amber',
    codeLabel: 'Blok / Daire No',
    titleLabel: 'Bağımsız Bölüm / İşlem',
    partyLabel: 'Alıcı / Müşteri',
    categoryLabel: 'Daire Tipi',
    defaultUnit: 'Daire',
    statuses: ['Satıldı / Tapu', 'Rezerve', 'Satışta'],
    positiveStatus: 'Satıldı / Tapu',
    warningStatus: 'Rezerve',
    sampleTitle: 'A Blok 2. Kat Daire 8 (3+1 Brüt 145 m²)',
    sampleParty: 'Zeynep Kaya',
    sampleCategory: '3+1 Konut',
  },
  {
    key: 'raporlama',
    title: 'Raporlama',
    shortDesc: 'Bütçe-gerçekleşen, borç yaşlandırma, zamanlanmış raporlar.',
    subtitle: 'Bütçe-Gerçekleşen, Borç Yaşlandırma & Özetler',
    icon: Analytics01Icon,
    tint: 'purple',
    codeLabel: 'Rapor Kodu',
    titleLabel: 'Rapor Başlığı',
    partyLabel: 'Hedef Birim / Yönetici',
    categoryLabel: 'Rapor Periyodu',
    defaultUnit: 'Rapor',
    statuses: ['Hazır / Paylaşıldı', 'Hazırlanıyor', 'Planlandı'],
    positiveStatus: 'Hazır / Paylaşıldı',
    warningStatus: 'Hazırlanıyor',
    sampleTitle: 'Aylık Bütçe-Gerçekleşen & Borç Yaşlandırma İcmali',
    sampleParty: 'Yönetim Kurulu',
    sampleCategory: 'Aylık',
  },
];

export const ERP_MODULE_MAP = Object.fromEntries(
  ERP_MODULES.map((m) => [m.key, m])
) as Record<ErpModuleKey, ErpModuleConfig>;
