import { supabase } from '@/lib/supabase';

export type ThemeDefaultMode = 'light' | 'dark' | 'system';

export interface SubscriptionPlanConfig {
  id: 'free' | 'individual' | 'team';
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

export interface SiteBrandingConfig {
  faviconUrl: string;
  logoLight: string;
  logoDark: string;
  logoHeight: number;
  workspaceLogoLight: string;
  workspaceLogoDark: string;
  workspaceLogoHeight: number;
  adminLogoLight: string;
  adminLogoDark: string;
  adminLogoHeight: number;
  floorPlannerLogoLight: string;
  floorPlannerLogoDark: string;
  floorPlannerLogoHeight: number;
}

export interface ThemeColorPalette {
  background: string;
  foreground: string;
  card: string;
  muted: string;
  border: string;
  surface: string;
  surfaceElevated: string;
  primary: string;
  secondary: string;
  tertiary: string;
  accent: string;
  success: string;
  warning: string;
  destructive: string;
  info: string;
}

export interface TypographyConfig {
  headingFont: string;
  subheadingFont: string;
  bodyFont: string;
  labelFont: string;
  headingWeight: string;
  subheadingWeight: string;
  bodyWeight: string;
  labelWeight: string;
  fontSizeBase: number;
  fontSizeH1: number;
  fontSizeH2: number;
  fontSizeH3: number;
  fontSizeH4: number;
  letterSpacingTight: number;
  letterSpacingWide: number;
  lineHeightHeading: number;
  lineHeightBody: number;
  customFonts: string[];
}

export interface RadiusConfig {
  buttonRadius: number;
  cardRadius: number;
  inputRadius: number;
}

export interface DesignSystemConfig {
  activePreset: string;
  colorsLight: ThemeColorPalette;
  colorsDark: ThemeColorPalette;
  typography: TypographyConfig;
  radius: RadiusConfig;
}

export interface CompanyImprintConfig {
  brandName: string;
  companyName: string;
  legalForm: string;
  mersisNo: string;
  tradeRegistryNo: string;
  taxOffice: string;
  taxNumber: string;
  address: string;
  cityCountry: string;
  email: string;
  kepAddress: string;
  phone: string;
  website: string;
  responsiblePerson: string;
  workingHours: string;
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
  imprint: CompanyImprintConfig;
  branding: SiteBrandingConfig;
  theme: {
    defaultMode: ThemeDefaultMode;
  };
  design: DesignSystemConfig;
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
export const SITE_CONFIG_UPDATED_EVENT = 'proje-sukr-site-config-updated';

export const DEFAULT_BRANDING: SiteBrandingConfig = {
  faviconUrl: '',
  logoLight: '',
  logoDark: '',
  logoHeight: 36,
  workspaceLogoLight: '',
  workspaceLogoDark: '',
  workspaceLogoHeight: 32,
  adminLogoLight: '',
  adminLogoDark: '',
  adminLogoHeight: 32,
  floorPlannerLogoLight: '',
  floorPlannerLogoDark: '',
  floorPlannerLogoHeight: 24,
};

export const DEFAULT_LIGHT_PALETTE: ThemeColorPalette = {
  background: '#f4f6fa',
  foreground: '#0f172a',
  card: '#ffffff',
  muted: '#f1f5f9',
  border: '#e2e8f0',
  surface: '#f8fafc',
  surfaceElevated: '#ffffff',
  primary: '#2563eb',
  secondary: '#f1f5f9',
  tertiary: '#7c3aed',
  accent: '#1d4ed8',
  success: '#16a34a',
  warning: '#d97706',
  destructive: '#e11d48',
  info: '#0284c7',
};

export const DEFAULT_DARK_PALETTE: ThemeColorPalette = {
  background: '#09090b',
  foreground: '#fafafa',
  card: '#18181b',
  muted: '#27272a',
  border: '#27272a',
  surface: '#111113',
  surfaceElevated: '#1f1f23',
  primary: '#3b82f6',
  secondary: '#27272a',
  tertiary: '#8b5cf6',
  accent: '#60a5fa',
  success: '#22c55e',
  warning: '#f59e0b',
  destructive: '#f43f5e',
  info: '#38bdf8',
};

export const DEFAULT_TYPOGRAPHY: TypographyConfig = {
  headingFont: 'Inter',
  subheadingFont: 'Inter',
  bodyFont: 'Inter',
  labelFont: 'Inter',
  headingWeight: '600',
  subheadingWeight: '600',
  bodyWeight: '400',
  labelWeight: '500',
  fontSizeBase: 14,
  fontSizeH1: 2.25,
  fontSizeH2: 1.75,
  fontSizeH3: 1.25,
  fontSizeH4: 1.125,
  letterSpacingTight: -0.02,
  letterSpacingWide: 0.025,
  lineHeightHeading: 1.25,
  lineHeightBody: 1.5,
  customFonts: [],
};

export const DEFAULT_RADIUS: RadiusConfig = {
  buttonRadius: 0.5,
  cardRadius: 0.75,
  inputRadius: 0.5,
};

export const DEFAULT_IMPRINT: CompanyImprintConfig = {
  brandName: 'Şantiyem Paneli',
  companyName: 'Şantiyem Teknoloji ve Yapı Yazılımları A.Ş.',
  legalForm: 'Anonim Şirket (A.Ş.)',
  mersisNo: '0789-0123-4560-0018',
  tradeRegistryNo: 'İstanbul Ticaret Sicil Müdürlüğü · 412890-5',
  taxOffice: 'Beşiktaş Vergi Dairesi',
  taxNumber: '7890123456',
  address: 'Büyükdere Cad. No: 199, Kat: 12, Levent',
  cityCountry: '34394 Şişli / İstanbul, Türkiye',
  email: 'destek@santiyempaneli.com',
  kepAddress: 'santiyemteknoloji@hs01.kep.tr',
  phone: '+90 (212) 900 45 20',
  website: 'https://santiyempaneli.com',
  responsiblePerson: 'Yönetim Kurulu / Yazılım Operasyon Direktörlüğü',
  workingHours: 'Pazartesi – Cuma, 09:00 – 18:00 (TSİ)',
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  site: {
    siteName: 'Şantiyem Paneli',
    siteSubtitle: 'Çok projeli standart imalat, ilerleme ve taşeron takip sistemi',
    supportEmail: 'destek@santiyempaneli.com',
    supportPhone: '+90 (212) 900 45 20',
    maintenanceMode: false,
    maintenanceMessage: 'Sistem planlı bakım çalışması nedeniyle kısa süreliğine kapalıdır.',
  },
  imprint: DEFAULT_IMPRINT,
  branding: DEFAULT_BRANDING,
  theme: {
    defaultMode: 'light',
  },
  design: {
    activePreset: 'default',
    colorsLight: DEFAULT_LIGHT_PALETTE,
    colorsDark: DEFAULT_DARK_PALETTE,
    typography: DEFAULT_TYPOGRAPHY,
    radius: DEFAULT_RADIUS,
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
      name: 'Ücretsiz',
      price: '₺0',
      period: '/ay',
      badge: 'Başlangıç',
      highlight: false,
      active: true,
      description: 'Sistemi incelemek ve hesap oluşturmak için.',
      features: ['Landing & hesap oluşturma', 'Plan yükseltme talebi', 'Dashboard erişimi kapalı'],
    },
    {
      id: 'individual',
      name: 'Bireysel',
      price: '₺1.490',
      period: '/ay',
      badge: 'Tekil Kullanıcı',
      highlight: true,
      active: true,
      description: 'Bireysel mühendisler ve tekil şantiye takibi için tam erişim.',
      features: [
        'Sınırsız proje & blok takibi',
        'Blok × Kat imalat matrisi',
        'Sözleşme, maliyet & satın alma',
        'Günlük şantiye ajandası',
      ],
    },
    {
      id: 'team',
      name: 'Takım',
      price: '₺3.990',
      period: '/ay',
      badge: 'Müteahhit + Ekip',
      highlight: false,
      active: true,
      description: 'Müteahhit (Team Leader), Şef (Yönetici) ve İşçi ekip yönetimi.',
      features: [
        'Bireysel plandaki tüm özellikler',
        'Müteahhit → Takım Lideri yetkisi',
        'Şef → Yönetici & İşçi ekleme',
        'Proje bazlı ekip atamaları',
      ],
    },
  ],
};

export function mergeSiteConfig(parsed?: Partial<SiteConfig> | null): SiteConfig {
  if (!parsed) return DEFAULT_SITE_CONFIG;
  return {
    site: { ...DEFAULT_SITE_CONFIG.site, ...(parsed.site ?? {}) },
    imprint: { ...DEFAULT_IMPRINT, ...(parsed.imprint ?? {}) },
    branding: { ...DEFAULT_BRANDING, ...(parsed.branding ?? {}) },
    theme: { ...DEFAULT_SITE_CONFIG.theme, ...(parsed.theme ?? {}) },
    design: {
      activePreset: parsed.design?.activePreset ?? DEFAULT_SITE_CONFIG.design.activePreset,
      colorsLight: { ...DEFAULT_LIGHT_PALETTE, ...(parsed.design?.colorsLight ?? {}) },
      colorsDark: { ...DEFAULT_DARK_PALETTE, ...(parsed.design?.colorsDark ?? {}) },
      typography: {
        ...DEFAULT_TYPOGRAPHY,
        ...(parsed.design?.typography ?? {}),
        customFonts: parsed.design?.typography?.customFonts ?? [],
      },
      radius: { ...DEFAULT_RADIUS, ...(parsed.design?.radius ?? {}) },
    },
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
}

export function loadSiteConfig(): SiteConfig {
  if (typeof window === 'undefined') return DEFAULT_SITE_CONFIG;
  try {
    const raw = window.localStorage.getItem(SITE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_SITE_CONFIG;
    return mergeSiteConfig(JSON.parse(raw) as Partial<SiteConfig>);
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

export function saveSiteConfig(config: SiteConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SITE_CONFIG_STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent(SITE_CONFIG_UPDATED_EVENT, { detail: config }));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadSiteConfigRemote(): Promise<SiteConfig> {
  const local = loadSiteConfig();
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'site_config')
      .maybeSingle();
    if (!error && data?.value) {
      const merged = mergeSiteConfig(data.value as Partial<SiteConfig>);
      saveSiteConfig(merged);
      return merged;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export async function saveSiteConfigRemote(config: SiteConfig): Promise<void> {
  saveSiteConfig(config);
  try {
    await supabase
      .from('site_settings')
      .upsert(
        { key: 'site_config', value: config, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );
  } catch {
    // localStorage already updated
  }
}
