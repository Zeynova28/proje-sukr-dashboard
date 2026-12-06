import { DEFAULT_IMPRINT, type CompanyImprintConfig } from '@/lib/siteConfig';

export type LegalPageKey =
  | 'kunye'
  | 'gizlilik-politikasi'
  | 'kullanim-kosullari'
  | 'cerez-politikasi'
  | 'iade-ve-iptal'
  | 'veri-seffafligi';

export interface LegalSectionItem {
  title: string;
  content: string;
}

export interface LegalPageDefinition {
  key: LegalPageKey;
  slug: LegalPageKey;
  path: string;
  navLabel: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  buildSections: (imprint: CompanyImprintConfig) => LegalSectionItem[];
}

export const LEGAL_PAGES: LegalPageDefinition[] = [
  {
    key: 'kunye',
    slug: 'kunye',
    path: '/kunye',
    navLabel: 'Şirket Künyesi',
    eyebrow: 'Kurumsal Bilgiler · Künye',
    title: 'Şirket Künyesi',
    subtitle:
      '6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun ve Türk Ticaret Kanunu kapsamında resmi hizmet sağlayıcı ve iletişim bilgileri.',
    lastUpdated: 'Güncelleme: Aralık 2026',
    buildSections: (c) => [
      {
        title: '1. Hizmet Sağlayıcı & Ticari Unvan',
        content: `Platform Markası: ${c.brandName}
Ticari Unvan: ${c.companyName}
Hukuki Statü: ${c.legalForm}
MERSİS No: ${c.mersisNo}
Ticaret Sicil Kaydı: ${c.tradeRegistryNo}
Vergi Dairesi / VKN: ${c.taxOffice} · ${c.taxNumber}`,
      },
      {
        title: '2. Merkez Adres & İletişim Kanalları',
        content: `Merkez Adres: ${c.address}, ${c.cityCountry}
E-posta: ${c.email}
KEP Adresi: ${c.kepAddress}
Telefon: ${c.phone}
Web Sitesi: ${c.website}
Çalışma Saatleri: ${c.workingHours}`,
      },
      {
        title: '3. Temsil ve İçerik Sorumluluğu',
        content: `Yasal Temsilci / Sorumlu Birim: ${c.responsiblePerson}

${c.brandName} üzerinden sunulan yazılım, dokümantasyon ve şantiye yönetim modülleri ${c.companyName} tarafından işletilmektedir. Şirket künyesi ve yasal metinler Admin Paneli → Site Ayarları ve Sayfa Yöneticisi üzerinden güncel tutulur.`,
      },
      {
        title: '4. Fikri Mülkiyet ve Telif Hakları',
        content: `Platform arayüzü, veri modelleri, blok/kat ilerleme matrisi algoritmaları, marka görselleri ve metinler ${c.companyName} mülkiyetindedir. Müşterilerin kendi şantiye projelerine yüklediği tüm metraj, sözleşme, fotoğraf ve günlük kayıtlarının mülkiyeti tamamen ilgili müşteriye aittir.`,
      },
      {
        title: '5. Uyuşmazlık Çözümü ve Yetkili Merciler',
        content: `Ticari sözleşmelerden doğabilecek uyuşmazlıklarda İstanbul (Çağlayan) Mahkemeleri ve İcra Daireleri yetkilidir. Resmi tebligat ve yasal bildirimler yukarıda belirtilen KEP adresi veya kayıtlı merkez adresi üzerinden kabul edilir.`,
      },
    ],
  },
  {
    key: 'gizlilik-politikasi',
    slug: 'gizlilik-politikasi',
    path: '/gizlilik-politikasi',
    navLabel: 'Gizlilik & KVKK',
    eyebrow: '6698 Sayılı KVKK Aydınlatma Metni',
    title: 'Gizlilik Politikası ve KVKK',
    subtitle:
      'Kişisel verilerinizin ve şantiye proje kayıtlarınızın nasıl işlendiği, korunduğu ve saklandığı hakkında açık bilgilendirme.',
    lastUpdated: 'Güncelleme: Aralık 2026',
    buildSections: (c) => [
      {
        title: '1. Veri Sorumlusu',
        content: `6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca kişisel verileriniz, veri sorumlusu sıfatıyla ${c.companyName} (${c.address}, ${c.cityCountry}) tarafından aşağıda açıklanan kapsamda işlenmektedir.`,
      },
      {
        title: '2. İşlenen Kişisel Veriler',
        content: `Kimlik ve İletişim Bilgileri: Ad, soyad, e-posta adresi, telefon numarası, şirket unvanı ve şantiye pozisyonu.
Hesap ve İşlem Güvenliği: Oturum kayıtları, rol/yetki atamaları (Müteahhit, Şef, İşçi), IP ve denetim izleri.
Proje ve Saha Verileri: Kullanıcılar tarafından sisteme girilen proje adı, blok/kat imalat ilerlemeleri, taşeron irtibat kayıtları ve günlük şantiye notları.`,
      },
      {
        title: '3. İşleme Amaçları ve Hukuki Sebepler',
        content: `Kişisel verileriniz; abonelik sözleşmesinin kurulması ve ifası (KVKK m.5/2-c), şantiye yetkilendirme ve ekip yönetiminin sağlanması, faturalandırma yükümlülüklerinin yerine getirilmesi (KVKK m.5/2-ç) ve sistem güvenliğinin korunması (KVKK m.5/2-f) amaçlarıyla işlenir.`,
      },
      {
        title: '4. Veri Saklama, Şifreleme ve Aktarım',
        content: `Tüm veriler aktarım sırasında TLS 1.3, depolama sırasında AES-256 standardı ile şifrelenir. Verileriniz hiçbir koşulda reklam veya pazarlama amacıyla üçüncü taraflara satılmaz. Yalnızca yasal zorunluluk veya altyapı barındırma hizmeti kapsamında sözleşmeli iş ortaklarıyla güvenli biçimde paylaşılır.`,
      },
      {
        title: '5. İlgili Kişi Hakları (KVKK Madde 11)',
        content: `KVKK’nın 11. maddesi uyarınca verilerinizin işlenip işlenmediğini öğrenme, düzeltilmesini veya silinmesini talep etme ve veri taşınabilirliği haklarına sahipsiniz. Başvurularınızı ${c.email} adresine veya ${c.kepAddress} KEP adresimize iletebilirsiniz; talepler en geç 30 gün içinde sonuçlandırılır.`,
      },
    ],
  },
  {
    key: 'kullanim-kosullari',
    slug: 'kullanim-kosullari',
    path: '/kullanim-kosullari',
    navLabel: 'Kullanım Koşulları',
    eyebrow: 'Hizmet Sözleşmesi',
    title: 'Kullanım Koşulları',
    subtitle:
      'Şantiyem Paneli SaaS platformunun kullanım esasları, abonelik planları, rol yetkileri ve tarafların sorumlulukları.',
    lastUpdated: 'Güncelleme: Aralık 2026',
    buildSections: (c) => [
      {
        title: '1. Kapsam ve Taraflar',
        content: `İşbu Kullanım Koşulları, ${c.companyName} tarafından sunulan ${c.brandName} bulut tabanlı şantiye yönetim platformunun bireysel mühendisler, müteahhitler ve kurumsal ekipler tarafından kullanımını düzenler. Hesap oluşturarak bu koşulları kabul etmiş sayılırsınız.`,
      },
      {
        title: '2. Hizmet Tanımı ve Workspace Modülleri',
        content: `${c.brandName}; proje bazlı blok/kat imalat matrisi, ağırlıklı ilerleme takibi, taşeron sözleşmeleri, maliyet & bütçe kontrolü, satın alma talepleri, günlük şantiye ajandası ve ekip yönetimi araçlarını çevrimiçi (SaaS) olarak sunar.`,
      },
      {
        title: '3. Hesap Güvenliği ve Ekip Rolleri',
        content: `Takım planında Müteahhit (Team Leader) hesabı, kendi organizasyonu altındaki Şef (Yönetici) ve İşçi hesaplarının yetki sınırlarından sorumludur. Kullanıcılar giriş bilgilerini gizli tutmakla yükümlüdür.`,
      },
      {
        title: '4. Abonelik, Ücretlendirme ve Yenileme',
        content: `Ücretsiz hesap yalnızca ön inceleme ve kayıt amaçlıdır. Aktif proje panellerine erişim Bireysel, Takım veya Kurumsal ücretli planlarla sağlanır. Plan değişikliği veya iptal talepleri bir sonraki fatura döneminden önce geçerli olur.`,
      },
      {
        title: '5. Hizmet Sürekliliği ve Sorumluluk Sınırı',
        content: `Platformun kesintisiz çalışması için %99,9 erişilebilirlik hedeflenir. Planlı bakım çalışmaları önceden bildirilir. Şantiye sahasındaki iş güvenliği, yasal yapı denetim yükümlülükleri ve mühendislik onay sorumluluğu ilgili proje yöneticisine ve yüklenici firmaya aittir.`,
      },
    ],
  },
  {
    key: 'cerez-politikasi',
    slug: 'cerez-politikasi',
    path: '/cerez-politikasi',
    navLabel: 'Çerez Politikası',
    eyebrow: 'Çerez ve Yerel Depolama',
    title: 'Çerez Politikası',
    subtitle:
      'Oturum güvenliği, tema tercihi ve uygulama performansı için kullanılan zorunlu ve işlevsel çerezler hakkında detaylar.',
    lastUpdated: 'Güncelleme: Aralık 2026',
    buildSections: (c) => [
      {
        title: '1. Çerez Nedir?',
        content: `Çerezler ve tarayıcı yerel depolama kayıtları, ${c.brandName} platformunu ziyaret ettiğinizde oturumunuzu güvenli biçimde sürdürmek, açık/koyu tema seçiminizi hatırlamak ve sayfa yükleme hızını artırmak için kullanılan küçük veri dosyalarıdır.`,
      },
      {
        title: '2. Kullandığımız Çerez Türleri',
        content: `Zorunlu Oturum Çerezleri: Kimlik doğrulama (Supabase Auth) ve güvenlik oturumlarını yönetir; devre dışı bırakılamaz.
Tercih Kayıtları: Seçili şantiye projesi, tema modu (açık/koyu) ve arayüz daraltma tercihlerini saklar.
Performans ve PWA Önbelleği: Mobil ve saha kullanımında hızlı açılış ve çevrimdışı direnç sağlar.`,
      },
      {
        title: '3. Üçüncü Taraf Reklam Çerezleri',
        content: `${c.brandName} içerisinde üçüncü taraf reklam ağlarına ait takip çerezleri veya çapraz site izleme pikselleri kullanılmaz.`,
      },
      {
        title: '4. Çerez Tercihlerinin Yönetimi',
        content: `Tarayıcı ayarlarınızdan çerezleri dilediğiniz zaman silebilir veya engelleyebilirsiniz. Zorunlu oturum çerezlerinin engellenmesi durumunda panele giriş yapılamayabilir. Sorularınız için ${c.email} adresinden bize ulaşabilirsiniz.`,
      },
    ],
  },
  {
    key: 'iade-ve-iptal',
    slug: 'iade-ve-iptal',
    path: '/iade-ve-iptal',
    navLabel: 'İptal & İade',
    eyebrow: 'Abonelik Güvencesi',
    title: 'İptal ve İade Politikası',
    subtitle:
      'Aylık ve yıllık aboneliklerde iptal prosedürü, cayma hakkı ve fatura iade koşulları.',
    lastUpdated: 'Güncelleme: Aralık 2026',
    buildSections: (c) => [
      {
        title: '1. Abonelik İptali',
        content: `Aboneliğinizi dilediğiniz zaman bir sonraki yenileme tarihinden en az 24 saat önce iptal edebilirsiniz. İptal sonrası mevcut ödeme döneminizin sonuna kadar tüm şantiye verilerinize erişiminiz devam eder.`,
      },
      {
        title: '2. 14 Gün İade Güvencesi',
        content: `İlk kez ücretli bir plana (Bireysel veya Takım) geçen kullanıcılar, satın alma tarihinden itibaren 14 gün içinde ${c.email} adresine yazılı bildirimde bulunarak koşulsuz ücret iadesi talep edebilir.`,
      },
      {
        title: '3. Veri Dışa Aktarımı',
        content: `Abonelik sona erdiğinde proje verileriniz 30 gün boyunca salt-okunur arşivde saklanır. Bu süre içinde tüm blok ilerleme ve sözleşme tablolarınızı Excel formatında dışa aktarabilirsiniz.`,
      },
    ],
  },
  {
    key: 'veri-seffafligi',
    slug: 'veri-seffafligi',
    path: '/veri-seffafligi',
    navLabel: 'Veri Şeffaflığı',
    eyebrow: 'Mimari & Güvenlik',
    title: 'Veri Şeffaflığı ve Güvenlik',
    subtitle:
      'Şantiye verilerinizin nerede tutulduğu, nasıl yedeklendiği ve kimlerin erişebildiği konusunda tam şeffaflık.',
    lastUpdated: 'Güncelleme: Aralık 2026',
    buildSections: (c) => [
      {
        title: '1. Veri Mülkiyeti',
        content: `${c.brandName} üzerinde oluşturduğunuz her proje, blok matrisi, taşeron sözleşmesi ve şantiye günlüğü %100 müşteriye aittir. ${c.companyName} bu verileri yalnızca hizmeti sunmak amacıyla işler.`,
      },
      {
        title: '2. Satır Bazlı Güvenlik (RLS) ve İzolasyon',
        content: `Veritabanı katmanında Row-Level Security (RLS) politikaları uygulanır. Bir firmanın veya şantiye ekibinin verileri diğer kiracılardan tamamen izole edilir.`,
      },
      {
        title: '3. Günlük Kilitleme ve Denetim İzi',
        content: `Şantiye Ajandası 03:00 otomatik kilidi ve işlem kayıtları sayesinde geçmiş saha raporlarının bütünlüğü korunur; uyuşmazlık ve hakediş süreçlerinde güvenilir kayıt sağlar.`,
      },
    ],
  },
];

const BY_KEY = new Map(LEGAL_PAGES.map((p) => [p.key, p]));

export function getLegalPage(key: LegalPageKey): LegalPageDefinition {
  return BY_KEY.get(key) ?? LEGAL_PAGES[0];
}

export function getLegalPageBySlug(slug: string): LegalPageDefinition | undefined {
  return BY_KEY.get(slug as LegalPageKey);
}

export function isLegalPageSlug(slug: string): boolean {
  return BY_KEY.has(slug as LegalPageKey);
}

export function publicPathForCmsPage(slug: string, fallbackPath?: string): string {
  const legal = getLegalPageBySlug(slug);
  if (legal) return legal.path;
  if (fallbackPath && fallbackPath.startsWith('/') && !fallbackPath.startsWith('/p/')) {
    return fallbackPath;
  }
  return `/p/${slug}`;
}

export function getDefaultImprint(): CompanyImprintConfig {
  return DEFAULT_IMPRINT;
}
