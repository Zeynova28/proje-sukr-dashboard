import type { LandingBlockDefinition, LandingBlockSection } from './pageEditorTypes';
import { createBlock, generateBlockId } from './pageEditorTypes';

export { createBlock } from './pageEditorTypes';

export const LANDING_BLOCK_CATALOG: LandingBlockDefinition[] = [
  {
    type: 'container',
    icon: 'Box',
    name: 'Konteynır',
    description: 'Elementor tarzı bölüm — içine blok ekleyin',
    category: 'layout',
    defaultContent: {
      children: [],
      containerPadding: 'md',
      containerBg: 'none',
      containerMaxWidth: 'default',
    },
  },
  {
    type: 'spacer',
    icon: 'Minus',
    name: 'Boşluk',
    description: 'Dikey boşluk / ayırıcı',
    category: 'layout',
    defaultContent: { spacerHeight: 'md' },
  },
  {
    type: 'landing-hero',
    icon: 'Layout',
    name: 'Sayfa Başlığı',
    description: 'Üst etiket, başlık ve alt açıklama',
    category: 'content',
    defaultContent: {
      eyebrow: 'Şantiyem Paneli',
      title: 'Şantiye Operasyonları İçin',
      titleAccent: 'Tek Merkezli İşletim Sistemi',
      subtitle:
        'Blok-kat imalat matrisi, maliyet kontrolü, taşeron sözleşmeleri ve şantiye günlüğü tek workspace çatısında.',
    },
  },
  {
    type: 'hero-image',
    icon: 'Image',
    name: 'Hero Görsel',
    description: '16:7 tam genişlik görsel alanı (Unsplash destekli)',
    category: 'content',
    defaultContent: {
      imageUrl:
        'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1600&q=80',
      imageAlt: 'Modern şantiye ve yapı mühendisliği sahası',
    },
  },
  {
    type: 'story-card',
    icon: 'FileText',
    name: 'Hikaye Kartı',
    description: 'Ortalanmış hikaye kartı — paragraflar ve rozetler',
    category: 'content',
    defaultContent: {
      storyEyebrow: 'Hikayemiz',
      storyTitle: 'Sahadan doğan',
      storyTitleAccent: 'Mühendislik Yazılımı',
      storyParagraphs: [
        'Şantiyem Paneli, karmaşık Excel tabloları ve dağınık WhatsApp grupları arasında kaybolan saha verilerini tek bir standartta toplamak için inşaat mühendisleriyle birlikte geliştirildi.',
        'Müteahhitler, şantiye şefleri ve teknik ofis ekipleri aynı veriye anlık erişir; karar alma süreleri saatlerden saniyelere iner.',
      ],
      badges: [
        { label: 'Türkiye’de Geliştirildi' },
        { label: 'KVKK & ISO 27001 Uyumlu' },
        { label: 'Bulut & Mobil Hazır' },
      ],
    },
  },
  {
    type: 'rich-text',
    icon: 'AlignLeft',
    name: 'Metin Bloğu',
    description: 'Başlık ve paragraf metinleri — yasal veya kurumsal içerik',
    category: 'content',
    defaultContent: {
      sectionTitle: 'Neden Şantiyem Paneli?',
      sectionSubtitle: 'Kısa ve net özet',
      richTextParagraphs: [
        'Blok ve kat bazlı ilerleme matrisi ile Kaba (%30), İnce (%35), Mekanik (%20) ve Elektrik (%15) ağırlıklarını otomatik hesaplayın.',
        'Sözleşme bedelleri, satın alma talepleri ve günlük şantiye ajandası tek ekranda kayıt altında tutulur.',
      ],
    },
  },
  {
    type: 'two-column',
    icon: 'Columns',
    name: 'İki Sütun Metin',
    description: 'Yan yana iki kolon başlık ve metin',
    category: 'content',
    defaultContent: {
      leftTitle: 'Şantiye Şefleri İçin',
      leftBody:
        'Kat ve imalat ilerlemelerini sahadan mobil cihazla güncelleyin, günlük hava, ekip ve beton döküm kayıtlarını 03:00 kilidiyle güvenle saklayın.',
      rightTitle: 'Müteahhit & Yönetim İçin',
      rightBody:
        'Tüm projelerin nakit akışı, taşeron sözleşmeleri, haftalık ilerleme farkları ve kritik sapmalar tek bakışta elinizin altında.',
    },
  },
  {
    type: 'trust-panel',
    icon: 'ShieldCheck',
    name: 'Güven Paneli',
    description: 'Güvenlik, KVKK ve bulut altyapı vurgusu',
    category: 'content',
    defaultContent: {
      trustEyebrow: 'Güvenlik & Veri Gizliliği',
      trustTitle: 'Şantiye verileriniz güvende.',
      trustParagraphs: [
        'Tüm proje verileriniz, taşeron sözleşmeleriniz ve saha fotoğraflarınız uçtan uca şifrelenmiş bulut altyapısında saklanır.',
        'Rol bazlı erişim denetimi (Müteahhit, Şef, İşçi) sayesinde her ekip üyesi yalnızca yetkili olduğu veriyi görür.',
      ],
      trustTags: ['KVKK Uyumlu', 'AES-256 Şifreleme', 'Rol Bazlı Yetkilendirme', 'Günlük Yedekleme'],
      trustIcon: 'ShieldCheck',
    },
  },
  {
    type: 'feature-cards',
    icon: 'Columns',
    name: 'İki Sütun Kart',
    description: 'Misyon / vizyon veya ana özellik kartları',
    category: 'content',
    defaultContent: {
      cards: [
        {
          eyebrow: 'Misyonumuz',
          title: 'Saha verisini standartlaştırmak',
          description:
            'Her ölçekteki inşaat projesinde ölçülebilir, denetlenebilir ve şeffaf şantiye yönetimi sunmak.',
          icon: 'Target',
        },
        {
          eyebrow: 'Vizyonumuz',
          title: 'Tek Şantiye Workspace’i',
          description:
            'Türkiye ve Avrupa yapı sektörünün dijital omurgası olan bütünleşik şantiye işletim sistemi.',
          icon: 'Rocket',
        },
      ],
    },
  },
  {
    type: 'values-grid',
    icon: 'Grid3X3',
    name: 'Değerler Grid',
    description: 'Çok sütunlu ikonlu özellik / değer kartları',
    category: 'content',
    defaultContent: {
      sectionTitle: 'Temel İlkelerimiz',
      sectionSubtitle: 'Her güncellemede sahadaki gerçek ihtiyacı merkeze alıyoruz',
      values: [
        { icon: 'Rocket', title: 'Saha Hızı', description: 'Mobil uyumlu arayüz ile saniyeler içinde veri girişi.' },
        { icon: 'ShieldCheck', title: 'Tam Şeffaflık', description: 'Sözleşme, bütçe ve ilerlemede sıfır sürpriz.' },
        { icon: 'Heart', title: 'Mühendis Dostu', description: 'İnşaat pratiğine uygun ağırlıklı metraj mantığı.' },
        { icon: 'Globe2', title: 'Çoklu Proje', description: 'Farklı şehirlerdeki tüm şantiyeler tek konsolda.' },
      ],
    },
  },
  {
    type: 'stats-row',
    icon: 'BarChart3',
    name: 'İstatistik Şeridi',
    description: 'Sayısal başarı göstergeleri',
    category: 'marketing',
    defaultContent: {
      stats: [
        { value: '120+', label: 'Aktif Şantiye' },
        { value: '%42', label: 'Raporlama Zaman Tasarrufu' },
        { value: '99.9%', label: 'Bulut Erişilebilirliği' },
        { value: '7/24', label: 'Saha Teknik Destek' },
      ],
    },
  },
  {
    type: 'section-header',
    icon: 'Type',
    name: 'Bölüm Başlığı',
    description: 'Ortalanmış bölüm başlığı ve alt açıklama',
    category: 'content',
    defaultContent: {
      sectionTitle: 'Bölüm Başlığı',
      sectionSubtitle: 'Bu bölüm için kısa açıklayıcı alt metin yazın.',
    },
  },
  {
    type: 'faq-block',
    icon: 'HelpCircle',
    name: 'SSS / FAQ',
    description: 'Açılır-kapanır soru ve cevap listesi',
    category: 'content',
    defaultContent: {
      sectionTitle: 'Sık Sorulan Sorular',
      sectionSubtitle: 'Şantiyem Paneli hakkında merak edilenler',
      faqItems: [
        {
          question: 'Mevcut Excel şantiye dosyalarımızı içeri aktarabilir miyiz?',
          answer:
            'Evet, blok, kat ve imalat kalemlerinizi standart şablon ile dakikalar içinde Şantiyem Paneli’ne aktarabilirsiniz.',
        },
        {
          question: 'Takım planında kaç kullanıcı eklenebilir?',
          answer:
            'Müteahhit (Team Leader) altında Şef (Yönetici) ve İşçi rolleri tanımlayarak proje bazlı ekip yetkilendirmesi yapabilirsiniz.',
        },
      ],
    },
  },
  {
    type: 'logo-strip',
    icon: 'Building2',
    name: 'Logo / Referans Şeridi',
    description: 'İş ortağı ve firma isim şeridi',
    category: 'marketing',
    defaultContent: {
      logoEyebrow: 'Önde Gelen Yapı & Mühendislik Ekiplerinin Tercihi',
      logos: [
        { name: 'Kuzey Yapı A.Ş.' },
        { name: 'Anadolu Mühendislik' },
        { name: 'Marmara Konut' },
        { name: 'Vadi İnşaat' },
      ],
    },
  },
  {
    type: 'testimonials-strip',
    icon: 'Quote',
    name: 'Müşteri Yorumları',
    description: 'Kullanıcı referans kartları',
    category: 'marketing',
    defaultContent: {
      sectionTitle: 'Şantiye Ekipleri Ne Diyor?',
      testimonials: [
        {
          quote: 'Haftalık ilerleme toplantılarımız 2 saatten 15 dakikaya düştü. Her blok ve katın durumu canlı görünüyor.',
          author: 'Murat K.',
          role: 'Proje Müdürü, İstanbul',
        },
        {
          quote: 'Taşeron sözleşmeleri, maliyet sapmaları ve satın alma taleplerini tek panelde toplamak bütçe disiplinimizi kökten değiştirdi.',
          author: 'Selin D.',
          role: 'Yönetici Ortak, Ankara',
        },
      ],
    },
  },
  {
    type: 'pricing-strip',
    icon: 'CreditCard',
    name: 'Fiyatlandırma',
    description: 'Plan kartları ve özellik listesi',
    category: 'marketing',
    defaultContent: {
      sectionTitle: 'Şeffaf Abonelik Planları',
      sectionSubtitle: 'Ekibinizin büyüklüğüne uygun planı seçin',
      pricingPlans: [
        {
          name: 'Bireysel',
          price: '₺1.490',
          period: '/ay',
          description: 'Bireysel mühendisler ve tekil şantiye takibi için',
          features: ['Sınırsız proje & blok', 'İmalat matrisi', 'Sözleşme & maliyet', 'Şantiye günlüğü'],
          buttonLabel: 'Bireysel Başla',
          buttonUrl: '/giris?mode=register&plan=individual',
        },
        {
          name: 'Takım',
          price: '₺3.990',
          period: '/ay',
          description: 'Müteahhit, Şef ve Saha Ekibi için tam kontrol',
          features: ['Tüm Bireysel özellikler', 'Müteahhit & Şef rolleri', 'Satın alma onayları', 'Öncelikli destek'],
          highlighted: true,
          buttonLabel: 'Takım Planına Geç',
          buttonUrl: '/giris?mode=register&plan=team',
        },
      ],
    },
  },
  {
    type: 'video-embed',
    icon: 'Play',
    name: 'Video',
    description: 'YouTube / Vimeo tanıtım videosu',
    category: 'content',
    defaultContent: {
      sectionTitle: 'Şantiyem Paneli Tanıtım',
      videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      videoTitle: 'Şantiyem Paneli Demo',
    },
  },
  {
    type: 'landing-cta',
    icon: 'Megaphone',
    name: 'CTA (Eylem Çağrısı)',
    description: 'Son eylem çağrısı kartı — başlık, açıklama ve buton',
    category: 'marketing',
    defaultContent: {
      ctaTitle: 'Şantiyenizi dijitalleştirmeye hazır mısınız?',
      ctaSubtitle: 'Hemen ücretsiz hesabınızı oluşturun veya ekibimizle canlı demo planlayın.',
      ctaButton: 'Hemen Başla',
      ctaButtonUrl: '/giris?mode=register',
    },
  },
];

export const BLOCK_CATEGORIES: { id: LandingBlockDefinition['category']; label: string }[] = [
  { id: 'layout', label: 'Düzen' },
  { id: 'content', label: 'İçerik' },
  { id: 'marketing', label: 'Pazarlama' },
];

export function getBlockDefinition(type: string): LandingBlockDefinition | undefined {
  return LANDING_BLOCK_CATALOG.find((b) => b.type === type);
}

/** Hakkımızda / Kurumsal şablonu */
export function createAboutTemplateBlocks(): LandingBlockSection[] {
  const types: LandingBlockSection['blockType'][] = [
    'landing-hero',
    'hero-image',
    'story-card',
    'trust-panel',
    'feature-cards',
    'values-grid',
    'stats-row',
    'landing-cta',
  ];
  return types
    .map((type) => {
      const def = getBlockDefinition(type);
      return def ? createBlock(type, def) : null;
    })
    .filter((block): block is LandingBlockSection => block !== null);
}

/** Yasal sayfa şablonu (Künye / Gizlilik / Koşullar) */
export function createLegalTemplateBlocks(
  title = 'Yasal Bilgilendirme',
  subtitle = 'Şirket künyesi, kullanım koşulları ve veri koruma politikaları.',
  sections?: { title: string; content: string }[]
): LandingBlockSection[] {
  const heroDef = getBlockDefinition('landing-hero');
  const textDef = getBlockDefinition('rich-text');

  const out: LandingBlockSection[] = [];
  if (heroDef) {
    const hero = createBlock('landing-hero', heroDef);
    hero.name = 'Üst Başlık';
    hero.content.eyebrow = 'Yasal & Kurumsal';
    hero.content.title = title;
    hero.content.titleAccent = '';
    hero.content.subtitle = subtitle;
    out.push(hero);
  }

  const items =
    sections && sections.length > 0
      ? sections
      : [
          {
            title: '1. Genel Hükümler',
            content:
              'Bu sayfa Admin Paneli → Sayfa Yöneticisi üzerinden görsel blok editörü ile tamamen düzenlenebilir.\n\nKurumunuzun güncel yasal metinlerini ekleyip tek tıkla yayına alabilirsiniz.',
          },
        ];

  if (textDef) {
    items.forEach((sec) => {
      const block = createBlock('rich-text', textDef);
      block.name = sec.title;
      block.content.sectionTitle = sec.title;
      block.content.sectionSubtitle = '';
      block.content.richTextParagraphs = sec.content
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      out.push(block);
    });
  }

  return out;
}

export function duplicateBlock(block: LandingBlockSection): LandingBlockSection {
  const copy = JSON.parse(JSON.stringify(block)) as LandingBlockSection;
  copy.id = generateBlockId();
  copy.name = `${block.name} (Kopya)`;
  if (copy.blockType === 'container' && copy.content.children?.length) {
    copy.content.children = copy.content.children.map((child) => duplicateBlock(child));
  }
  return copy;
}
