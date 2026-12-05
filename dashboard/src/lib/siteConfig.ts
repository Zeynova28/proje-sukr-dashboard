export type ThemeDefaultMode = 'light' | 'dark' | 'system';

export interface SubscriptionPlanConfig {
  id: 'free' | 'pro' | 'enterprise';
  name: string;
  price: string;
  period: string;
  badge: string;
  highlight: boolean;
  active: boolean;
  description: string;
  features: string[];
}

export interface EmailTemplateConfig {
  slug: 'welcome' | 'plan_activated' | 'password_reset';
  title: string;
  subject: string;
  body: string;
}

export interface SiteConfig {
  site: {
    siteName: string;
    siteSubtitle: string;
    supportEmail: string;
    supportPhone: string;
    maintenanceMode: boolean;
    maintenanceMessage: string;
  };
  theme: {
    defaultMode: ThemeDefaultMode;
  };
  pwa: {
    enabled: boolean;
    appName: string;
    shortName: string;
    description: string;
    themeColor: string;
    backgroundColor: string;
  };
  mail: {
    fromName: string;
    fromEmail: string;
    templates: EmailTemplateConfig[];
  };
  plans: SubscriptionPlanConfig[];
}

export const SITE_CONFIG_STORAGE_KEY = 'proje_sukr_site_config';

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  site: {
    siteName: 'Şantiye Yönetim Sistemi',
    siteSubtitle: 'Çok projeli standart imalat, ilerleme ve taşeron takip sistemi',
    supportEmail: 'destek@raumops.com',
    supportPhone: '',
    maintenanceMode: false,
    maintenanceMessage: 'Sistem planlı bakım çalışması nedeniyle kısa süreliğine kapalıdır.',
  },
  theme: {
    defaultMode: 'light',
  },
  pwa: {
    enabled: true,
    appName: 'Şantiye Yönetim Sistemi',
    shortName: 'Şantiye',
    description: 'Şantiye ilerleme, matris, maliyet ve satın alma takip platformu',
    themeColor: '#18181b',
    backgroundColor: '#fafafa',
  },
  mail: {
    fromName: 'Şantiye Yönetim Sistemi',
    fromEmail: 'onboarding@resend.dev',
    templates: [
      {
        slug: 'welcome',
        title: 'Hoş Geldiniz',
        subject: 'Şantiye Yönetim Sistemine Hoş Geldiniz',
        body: 'Merhaba {{name}}, hesabınız oluşturuldu. Yönetici onayından sonra tüm modüllere erişebilirsiniz.',
      },
      {
        slug: 'plan_activated',
        title: 'Plan Aktivasyonu',
        subject: 'Abonelik Planınız Aktif Edildi',
        body: 'Merhaba {{name}}, {{plan}} planınız aktif hale getirildi. Panele giriş yaparak projelerinizi yönetebilirsiniz.',
      },
      {
        slug: 'password_reset',
        title: 'Şifre Sıfırlama',
        subject: 'Şifre Sıfırlama Talebi',
        body: 'Merhaba {{name}}, şifrenizi yenilemek için gönderilen bağlantıyı kullanabilirsiniz.',
      },
    ],
  },
  plans: [
    {
      id: 'free',
      name: 'Başlangıç',
      price: '₺0',
      period: '/ay',
      badge: 'Ücretsiz',
      highlight: false,
      active: true,
      description: 'Sistemi incelemek ve hesap oluşturmak için.',
      features: ['Landing & hesap oluşturma', 'Plan yükseltme talebi', 'Dashboard erişimi kapalı'],
    },
    {
      id: 'pro',
      name: 'Pro',
      price: '₺1.490',
      period: '/ay',
      badge: 'Önerilen',
      highlight: true,
      active: true,
      description: 'Aktif şantiyeler ve mühendislik ekipleri için tam erişim.',
      features: [
        'Sınırsız proje & blok takibi',
        'Blok × Kat imalat matrisi',
        'Sözleşme & taşeron yönetimi',
        'Haftalık ilerleme karşılaştırması',
      ],
    },
    {
      id: 'enterprise',
      name: 'Kurumsal',
      price: '₺3.990',
      period: '/ay',
      badge: 'Çoklu Şantiye',
      highlight: false,
      active: true,
      description: 'Büyük ölçekli inşaat firmaları ve çoklu şantiye merkezleri.',
      features: [
        'Pro plandaki tüm özellikler',
        'Çoklu yönetici & ekip erişimi',
        'Öncelikli destek ve kurulum',
        'Özel şablon & raporlama',
      ],
    },
  ],
};

export function loadSiteConfig(): SiteConfig {
  if (typeof window === 'undefined') return DEFAULT_SITE_CONFIG;
  try {
    const raw = window.localStorage.getItem(SITE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_SITE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SiteConfig>;
    return {
      site: { ...DEFAULT_SITE_CONFIG.site, ...(parsed.site ?? {}) },
      theme: { ...DEFAULT_SITE_CONFIG.theme, ...(parsed.theme ?? {}) },
      pwa: { ...DEFAULT_SITE_CONFIG.pwa, ...(parsed.pwa ?? {}) },
      mail: {
        ...DEFAULT_SITE_CONFIG.mail,
        ...(parsed.mail ?? {}),
        templates: parsed.mail?.templates?.length
          ? parsed.mail.templates
          : DEFAULT_SITE_CONFIG.mail.templates,
      },
      plans: parsed.plans?.length ? parsed.plans : DEFAULT_SITE_CONFIG.plans,
    };
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

export function saveSiteConfig(config: SiteConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SITE_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}
