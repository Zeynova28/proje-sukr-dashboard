'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Circle,
  Download,
  Eye,
  Heading,
  Layers,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DEFAULT_DARK_PALETTE,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_RADIUS,
  DEFAULT_TYPOGRAPHY,
  type DesignSystemConfig,
  type SiteConfig,
  type ThemeColorPalette,
  type TypographyConfig,
} from '@/lib/siteConfig';
import {
  applySiteDesignToDom,
  CURATED_FONTS,
  hexToHslString,
  loadGoogleFont,
  resolveFontFamily,
} from '@/lib/themeRuntime';

type DesignSubTab = 'presets' | 'colors' | 'typography' | 'radius';

interface ThemePreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  light: ThemeColorPalette;
  dark: ThemeColorPalette;
  typography: Partial<TypographyConfig>;
  radius: { buttonRadius: number; cardRadius: number; inputRadius: number };
}

const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'default',
    name: 'Şantiye Varsayılan',
    badge: 'Kurumsal',
    description: 'Koyu lacivert menü ve net kurumsal mavi aksiyon rengi',
    light: DEFAULT_LIGHT_PALETTE,
    dark: DEFAULT_DARK_PALETTE,
    typography: { headingFont: 'Inter', subheadingFont: 'Inter', bodyFont: 'Inter', labelFont: 'Inter', fontSizeBase: 14 },
    radius: { buttonRadius: 0.5, cardRadius: 0.75, inputRadius: 0.5 },
  },
  {
    id: 'ios-style',
    name: 'iOS',
    badge: 'Apple',
    description: 'Apple minimalist ve yüksek kontrastlı tasarım dili',
    light: {
      background: '#ffffff',
      foreground: '#000000',
      card: '#ffffff',
      muted: '#f4f4f6',
      border: '#e5e5ea',
      surface: '#fafafa',
      surfaceElevated: '#ffffff',
      primary: '#007aff',
      secondary: '#f4f4f6',
      tertiary: '#af52de',
      accent: '#007aff',
      success: '#34c759',
      warning: '#ff9500',
      destructive: '#ff3b30',
      info: '#0ea5e9',
    },
    dark: {
      background: '#000000',
      foreground: '#ffffff',
      card: '#1c1c1e',
      muted: '#2c2c2e',
      border: '#38383a',
      surface: '#141416',
      surfaceElevated: '#242426',
      primary: '#0a84ff',
      secondary: '#2c2c2e',
      tertiary: '#bf5af2',
      accent: '#0a84ff',
      success: '#30d158',
      warning: '#ff9f0a',
      destructive: '#ff453a',
      info: '#38bdf8',
    },
    typography: { headingFont: 'System UI', subheadingFont: 'System UI', bodyFont: 'System UI', labelFont: 'System UI', fontSizeBase: 15 },
    radius: { buttonRadius: 0.75, cardRadius: 1, inputRadius: 0.625 },
  },
  {
    id: 'samsung-oneui',
    name: 'Samsung One UI',
    badge: 'Samsung',
    description: 'Yuvarlatılmış kartlar ve ergonomik dokunuş',
    light: {
      background: '#fafafa',
      foreground: '#212121',
      card: '#ffffff',
      muted: '#eff3f7',
      border: '#dfe5ec',
      surface: '#f5f7fa',
      surfaceElevated: '#ffffff',
      primary: '#0072e5',
      secondary: '#eff3f7',
      tertiary: '#22c1a7',
      accent: '#9b4de0',
      success: '#27ae60',
      warning: '#f5b027',
      destructive: '#ef4444',
      info: '#0080ff',
    },
    dark: {
      background: '#151a1f',
      foreground: '#f2f2f2',
      card: '#1e242b',
      muted: '#2c333b',
      border: '#3b434c',
      surface: '#1a2026',
      surfaceElevated: '#272e36',
      primary: '#1a8cff',
      secondary: '#2c333b',
      tertiary: '#26d9bb',
      accent: '#ad66eb',
      success: '#2ecc71',
      warning: '#f5b027',
      destructive: '#dc2626',
      info: '#1a8cff',
    },
    typography: { headingFont: 'Roboto', subheadingFont: 'Roboto', bodyFont: 'Roboto', labelFont: 'Roboto', fontSizeBase: 15 },
    radius: { buttonRadius: 1.5, cardRadius: 1.5, inputRadius: 1.25 },
  },
  {
    id: 'perplexity-style',
    name: 'Perplexity',
    badge: 'AI',
    description: 'Modern AI arayüzü, camgöbeği vurgu ve temiz odak',
    light: {
      background: '#fbfdfd',
      foreground: '#1c2121',
      card: '#ffffff',
      muted: '#f0f4f4',
      border: '#e2e8e8',
      surface: '#f5f8f8',
      surfaceElevated: '#ffffff',
      primary: '#14b8a6',
      secondary: '#f0f4f4',
      tertiary: '#2596be',
      accent: '#0d9488',
      success: '#10b981',
      warning: '#f59e0b',
      destructive: '#ef4444',
      info: '#0ea5e9',
    },
    dark: {
      background: '#0e1111',
      foreground: '#f0f3f3',
      card: '#171c1c',
      muted: '#262b2b',
      border: '#343b3b',
      surface: '#121616',
      surfaceElevated: '#202626',
      primary: '#2dd4bf',
      secondary: '#262b2b',
      tertiary: '#38bdf8',
      accent: '#14b8a6',
      success: '#10b981',
      warning: '#f59e0b',
      destructive: '#dc2626',
      info: '#38bdf8',
    },
    typography: { headingFont: 'Inter', subheadingFont: 'Inter', bodyFont: 'Inter', labelFont: 'Inter', fontSizeBase: 14 },
    radius: { buttonRadius: 0.5, cardRadius: 0.75, inputRadius: 0.5 },
  },
  {
    id: 'supabase-style',
    name: 'Supabase',
    badge: 'Emerald',
    description: 'Geliştirici odaklı, zümrüt yeşili vurgulu koyu/açık tema',
    light: {
      background: '#fcfcfc',
      foreground: '#171717',
      card: '#ffffff',
      muted: '#f3f4f6',
      border: '#e5e7eb',
      surface: '#f9fafb',
      surfaceElevated: '#ffffff',
      primary: '#10b981',
      secondary: '#f3f4f6',
      tertiary: '#059669',
      accent: '#34d399',
      success: '#10b981',
      warning: '#f59e0b',
      destructive: '#ef4444',
      info: '#3b82f6',
    },
    dark: {
      background: '#121212',
      foreground: '#ededed',
      card: '#1c1c1c',
      muted: '#262626',
      border: '#2e2e2e',
      surface: '#171717',
      surfaceElevated: '#232323',
      primary: '#3ecf8e',
      secondary: '#262626',
      tertiary: '#10b981',
      accent: '#3ecf8e',
      success: '#3ecf8e',
      warning: '#f59e0b',
      destructive: '#f43f5e',
      info: '#38bdf8',
    },
    typography: { headingFont: 'Inter', subheadingFont: 'Inter', bodyFont: 'Inter', labelFont: 'Inter', fontSizeBase: 14 },
    radius: { buttonRadius: 0.375, cardRadius: 0.5, inputRadius: 0.375 },
  },
  {
    id: 'stripe-style',
    name: 'Stripe',
    badge: 'Fintech',
    description: 'IBM Plex Sans ve derin indigo kurumsal finans estetiği',
    light: {
      background: '#f6f9fc',
      foreground: '#0a2540',
      card: '#ffffff',
      muted: '#edf2f7',
      border: '#e2e8f0',
      surface: '#f8fafc',
      surfaceElevated: '#ffffff',
      primary: '#635bff',
      secondary: '#edf2f7',
      tertiary: '#00d4ff',
      accent: '#5850ec',
      success: '#15be53',
      warning: '#f59e0b',
      destructive: '#df1b41',
      info: '#0073e6',
    },
    dark: {
      background: '#0a2540',
      foreground: '#f6f9fc',
      card: '#113052',
      muted: '#1b3d63',
      border: '#254a73',
      surface: '#0d2b49',
      surfaceElevated: '#16385d',
      primary: '#7a73ff',
      secondary: '#1b3d63',
      tertiary: '#00d4ff',
      accent: '#80e9ff',
      success: '#22c55e',
      warning: '#fbbf24',
      destructive: '#fb7185',
      info: '#38bdf8',
    },
    typography: { headingFont: 'IBM Plex Sans', subheadingFont: 'IBM Plex Sans', bodyFont: 'IBM Plex Sans', labelFont: 'IBM Plex Sans', fontSizeBase: 14 },
    radius: { buttonRadius: 0.5, cardRadius: 0.75, inputRadius: 0.5 },
  },
];

const TYPOGRAPHY_PRESETS: {
  id: string;
  name: string;
  values: Partial<TypographyConfig>;
}[] = [
  {
    id: 'supabase',
    name: 'Supabase',
    values: {
      headingFont: 'Inter',
      subheadingFont: 'Inter',
      bodyFont: 'Inter',
      labelFont: 'Inter',
      fontSizeBase: 14,
      fontSizeH1: 2.25,
      fontSizeH2: 1.75,
      fontSizeH3: 1.25,
      fontSizeH4: 1.125,
      headingWeight: '600',
      bodyWeight: '400',
      lineHeightHeading: 1.2,
      lineHeightBody: 1.5,
      letterSpacingTight: -0.02,
    },
  },
  {
    id: 'linear',
    name: 'Linear',
    values: {
      headingFont: 'Inter',
      subheadingFont: 'Inter',
      bodyFont: 'Inter',
      labelFont: 'Inter',
      fontSizeBase: 14,
      fontSizeH1: 2.0,
      fontSizeH2: 1.5,
      fontSizeH3: 1.125,
      fontSizeH4: 1.0,
      headingWeight: '600',
      bodyWeight: '400',
      lineHeightHeading: 1.15,
      lineHeightBody: 1.45,
      letterSpacingTight: -0.03,
    },
  },
  {
    id: 'vercel',
    name: 'Vercel (Geist)',
    values: {
      headingFont: 'Geist',
      subheadingFont: 'Geist',
      bodyFont: 'Geist',
      labelFont: 'Geist',
      fontSizeBase: 14,
      fontSizeH1: 2.125,
      fontSizeH2: 1.625,
      fontSizeH3: 1.25,
      fontSizeH4: 1.125,
      headingWeight: '600',
      bodyWeight: '400',
      lineHeightHeading: 1.2,
      lineHeightBody: 1.5,
      letterSpacingTight: -0.04,
    },
  },
  {
    id: 'notion',
    name: 'Notion',
    values: {
      headingFont: 'System UI',
      subheadingFont: 'System UI',
      bodyFont: 'System UI',
      labelFont: 'System UI',
      fontSizeBase: 15,
      fontSizeH1: 2.375,
      fontSizeH2: 1.875,
      fontSizeH3: 1.375,
      fontSizeH4: 1.125,
      headingWeight: '700',
      bodyWeight: '400',
      lineHeightHeading: 1.3,
      lineHeightBody: 1.6,
      letterSpacingTight: -0.015,
    },
  },
  {
    id: 'stripe',
    name: 'Stripe (IBM Plex)',
    values: {
      headingFont: 'IBM Plex Sans',
      subheadingFont: 'IBM Plex Sans',
      bodyFont: 'IBM Plex Sans',
      labelFont: 'IBM Plex Sans',
      fontSizeBase: 14,
      fontSizeH1: 2.5,
      fontSizeH2: 2.0,
      fontSizeH3: 1.375,
      fontSizeH4: 1.125,
      headingWeight: '600',
      bodyWeight: '400',
      lineHeightHeading: 1.25,
      lineHeightBody: 1.5,
      letterSpacingTight: -0.02,
    },
  },
  {
    id: 'airbnb',
    name: 'Airbnb (Plus Jakarta)',
    values: {
      headingFont: 'Plus Jakarta Sans',
      subheadingFont: 'Plus Jakarta Sans',
      bodyFont: 'Plus Jakarta Sans',
      labelFont: 'Plus Jakarta Sans',
      fontSizeBase: 15,
      fontSizeH1: 2.5,
      fontSizeH2: 1.875,
      fontSizeH3: 1.375,
      fontSizeH4: 1.125,
      headingWeight: '700',
      bodyWeight: '400',
      lineHeightHeading: 1.2,
      lineHeightBody: 1.6,
      letterSpacingTight: -0.02,
    },
  },
];

const COLOR_GROUPS: {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof Layers;
  keys: { key: keyof ThemeColorPalette; label: string; description: string }[];
}[] = [
  {
    id: 'core',
    title: 'Temel Renkler',
    subtitle: 'Arka plan, metin, kart ve kenarlık renkleri',
    icon: Layers,
    keys: [
      { key: 'background', label: 'Arka Plan', description: 'Sayfa arka planı' },
      { key: 'foreground', label: 'Metin', description: 'Ana metin rengi' },
      { key: 'card', label: 'Kart', description: 'Kart arka planı' },
      { key: 'muted', label: 'Soluk', description: 'Soluk alan arka planı' },
      { key: 'border', label: 'Kenarlık', description: 'Tüm kenarlık çizgileri' },
    ],
  },
  {
    id: 'surface',
    title: 'Yüzey Renkleri',
    subtitle: 'Modal, dropdown ve yükseltilmiş elemanlar',
    icon: Sparkles,
    keys: [
      { key: 'surface', label: 'Yüzey', description: 'Temel ikincil yüzey' },
      { key: 'surfaceElevated', label: 'Yükseltilmiş Yüzey', description: 'Modal ve popover' },
    ],
  },
  {
    id: 'brand',
    title: 'Marka Renkleri',
    subtitle: 'Buton, link ve özel vurgu renkleri',
    icon: Palette,
    keys: [
      { key: 'primary', label: 'Ana Renk (Primary)', description: 'CTA butonları, aktif linkler' },
      { key: 'secondary', label: 'İkincil (Secondary)', description: 'İkincil aksiyonlar' },
      { key: 'tertiary', label: 'Üçüncül (Tertiary)', description: 'Ek vurgu rengi' },
      { key: 'accent', label: 'Vurgu Rengi (Accent)', description: 'Özel vurgular ve rozetler' },
    ],
  },
  {
    id: 'status',
    title: 'Durum Renkleri',
    subtitle: 'Onay, uyarı, hata ve bilgi bildirimleri',
    icon: AlertCircle,
    keys: [
      { key: 'success', label: 'Başarı', description: 'Onay ve tamamlama' },
      { key: 'warning', label: 'Uyarı', description: 'Dikkat ve bekleyen durum' },
      { key: 'destructive', label: 'Hata', description: 'Hata ve silme aksiyonları' },
      { key: 'info', label: 'Bilgi', description: 'Bilgilendirme etiketleri' },
    ],
  },
];

const WEIGHT_OPTIONS = [
  { value: '300', label: '300 — Light' },
  { value: '400', label: '400 — Regular' },
  { value: '500', label: '500 — Medium' },
  { value: '600', label: '600 — SemiBold' },
  { value: '700', label: '700 — Bold' },
  { value: '800', label: '800 — ExtraBold' },
];

export function AdminDesignSystemPanel({
  config,
  setConfig,
  onSaveConfig,
  dark,
  onToggleDark,
  initialSubTab = 'presets',
}: {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig>>;
  onSaveConfig: () => void;
  dark: boolean;
  onToggleDark: () => void;
  initialSubTab?: DesignSubTab;
}) {
  const [subTab, setSubTab] = useState<DesignSubTab>(initialSubTab);
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(dark ? 'dark' : 'light');
  const [newFontName, setNewFontName] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const design = config.design;
  const typo = design.typography;
  const radius = design.radius;
  const activePalette = colorMode === 'dark' ? design.colorsDark : design.colorsLight;

  // Canlı önizleme için DOM'a anında yansıt
  useEffect(() => {
    applySiteDesignToDom(config);
  }, [config]);

  const patchDesign = (updater: (prev: DesignSystemConfig) => DesignSystemConfig) => {
    setConfig((prev) => ({
      ...prev,
      design: updater(prev.design),
    }));
  };

  const setColor = (key: keyof ThemeColorPalette, hex: string) => {
    patchDesign((prev) =>
      colorMode === 'dark'
        ? { ...prev, colorsDark: { ...prev.colorsDark, [key]: hex } }
        : { ...prev, colorsLight: { ...prev.colorsLight, [key]: hex } }
    );
  };

  const setTypo = <K extends keyof TypographyConfig>(key: K, val: TypographyConfig[K]) => {
    if (
      key === 'headingFont' ||
      key === 'subheadingFont' ||
      key === 'bodyFont' ||
      key === 'labelFont'
    ) {
      loadGoogleFont(String(val));
    }
    patchDesign((prev) => ({
      ...prev,
      typography: { ...prev.typography, [key]: val },
    }));
  };

  const applyPreset = (preset: ThemePreset) => {
    if (preset.typography.headingFont) loadGoogleFont(preset.typography.headingFont);
    if (preset.typography.bodyFont) loadGoogleFont(preset.typography.bodyFont);
    patchDesign((prev) => ({
      ...prev,
      activePreset: preset.id,
      colorsLight: { ...preset.light },
      colorsDark: { ...preset.dark },
      typography: { ...prev.typography, ...preset.typography },
      radius: { ...preset.radius },
    }));
  };

  const handleReset = () => {
    patchDesign(() => ({
      activePreset: 'default',
      colorsLight: DEFAULT_LIGHT_PALETTE,
      colorsDark: DEFAULT_DARK_PALETTE,
      typography: DEFAULT_TYPOGRAPHY,
      radius: DEFAULT_RADIUS,
    }));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(design, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tema-ayarlari-${design.activePreset}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<DesignSystemConfig>;
        patchDesign((prev) => ({
          activePreset: parsed.activePreset ?? 'custom',
          colorsLight: { ...prev.colorsLight, ...(parsed.colorsLight ?? {}) },
          colorsDark: { ...prev.colorsDark, ...(parsed.colorsDark ?? {}) },
          typography: { ...prev.typography, ...(parsed.typography ?? {}) },
          radius: { ...prev.radius, ...(parsed.radius ?? {}) },
        }));
      } catch {
        // invalid json ignored
      }
    };
    reader.readAsText(file);
  };

  const allFonts = [
    ...CURATED_FONTS,
    ...(typo.customFonts ?? []).map((f) => ({
      id: `custom-${f}`,
      label: `${f} (Özel)`,
      value: f,
      description: 'Google Fonts',
    })),
  ];

  const handleAddGoogleFont = () => {
    const clean = newFontName.trim();
    if (!clean) return;
    loadGoogleFont(clean);
    if (!allFonts.some((f) => f.value.toLowerCase() === clean.toLowerCase())) {
      setTypo('customFonts', [...(typo.customFonts ?? []), clean]);
    }
    setNewFontName('');
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Üst Sekme ve Aksiyon Çubuğu (Bauia AdminUIKitTab) */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'presets', label: 'Hazır Temalar', icon: Wand2 },
                { id: 'colors', label: 'Renk Seçici', icon: Palette },
                { id: 'typography', label: 'Tipografi', icon: Type },
                { id: 'radius', label: 'Köşe & Bileşenler', icon: Circle },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                    subTab === t.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={config.theme.defaultMode}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  theme: {
                    ...prev.theme,
                    defaultMode: e.target.value as SiteConfig['theme']['defaultMode'],
                  },
                }))
              }
              title="Varsayılan Tema Modu"
              className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs"
            >
              <option value="light">Varsayılan: Açık Tema</option>
              <option value="dark">Varsayılan: Koyu Tema</option>
              <option value="system">Varsayılan: Sistem</option>
            </select>

            <Button type="button" variant="outline" size="sm" onClick={onToggleDark}>
              {dark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
              {dark ? 'Açık Önizle' : 'Koyu Önizle'}
            </Button>

            <Button type="button" variant="outline" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              Sıfırla
            </Button>

            <Button type="button" size="sm" onClick={onSaveConfig}>
              <Save className="h-3.5 w-3.5" />
              Kaydet
            </Button>
          </div>
        </div>
      </Card>

      {/* 1. HAZIR TEMALAR (BAUIA UIKitPresets) */}
      {subTab === 'presets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Hazır Tema Paketleri
              </h2>
              <p className="text-[11px] text-zinc-500">
                Tek tıkla renk paleti, tipografi ve köşe yarıçaplarını uygulayın.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={importRef}
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) handleImportJson(f);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => importRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                JSON İçe Aktar
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleExportJson}>
                <Download className="h-3.5 w-3.5" />
                JSON Dışa Aktar
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {THEME_PRESETS.map((preset) => {
              const isActive = design.activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    isActive
                      ? 'border-blue-600 ring-2 ring-blue-600/20 bg-blue-50/30 dark:bg-blue-950/20'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          {preset.name}
                        </span>
                        <Badge variant="secondary">{preset.badge}</Badge>
                      </div>
                      {isActive && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {preset.description}
                    </p>
                  </div>

                  {/* Renk Şeridi Önizlemesi */}
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                    <div className="flex items-center gap-1.5">
                      {[
                        preset.light.primary,
                        preset.light.accent,
                        preset.light.tertiary,
                        preset.light.background,
                        preset.dark.background,
                      ].map((hex, i) => (
                        <span
                          key={i}
                          className="h-5 w-5 rounded-full border border-zinc-300 dark:border-zinc-700 shadow-2xs"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {preset.typography.headingFont}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. RENK SEÇİCİ (BAUIA UIKitColors) */}
      {subTab === 'colors' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  <Palette className="h-4 w-4 text-blue-600" />
                  Tema Renk Paleti
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Açık ve koyu mod renklerini ayrı ayrı özelleştirin (HEX &amp; HSL anlık dönüşüm).
                </p>
              </div>
              <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setColorMode('light')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                    colorMode === 'light'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-500'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  Light Mod
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('dark')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                    colorMode === 'dark'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-500'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5 text-blue-500" />
                  Dark Mod
                </button>
              </div>
            </div>
          </Card>

          {COLOR_GROUPS.map((group) => {
            const Icon = group.icon;
            return (
              <Card key={group.id} className="p-4 space-y-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    <Icon className="h-4 w-4 text-blue-600" />
                    {group.title}
                  </h3>
                  <p className="text-[11px] text-zinc-500">{group.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.keys.map((item) => {
                    const hex = activePalette[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/40 p-3"
                      >
                        <label className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 border-zinc-300 dark:border-zinc-600 shadow-xs">
                          <input
                            type="color"
                            value={hex}
                            onChange={(e) => setColor(item.key, e.target.value)}
                            className="absolute -inset-2 h-14 w-14 cursor-pointer border-0 p-0"
                          />
                        </label>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.label}
                          </div>
                          <div className="truncate text-[10px] text-zinc-500">
                            {item.description}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <input
                              type="text"
                              value={hex}
                              onChange={(e) => {
                                if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                                  setColor(item.key, e.target.value);
                                }
                              }}
                              className="w-20 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px]"
                            />
                            <span className="truncate font-mono text-[9px] text-zinc-400">
                              HSL {hexToHslString(hex)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 3. TİPOGRAFİ (BAUIA UIKitTypography) */}
      {subTab === 'typography' && (
        <div className="space-y-4">
          {/* Hazır Tipografi Şablonları */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Wand2 className="h-4 w-4 text-blue-600" />
              Hazır Tipografi Şablonları
            </div>
            <div className="flex flex-wrap gap-2">
              {TYPOGRAPHY_PRESETS.map((p) => {
                const active =
                  typo.headingFont === p.values.headingFont &&
                  typo.fontSizeBase === p.values.fontSizeBase &&
                  typo.fontSizeH1 === p.values.fontSizeH1;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (p.values.headingFont) loadGoogleFont(p.values.headingFont);
                      if (p.values.bodyFont) loadGoogleFont(p.values.bodyFont);
                      patchDesign((prev) => ({
                        ...prev,
                        typography: { ...prev.typography, ...p.values },
                      }));
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-blue-400'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Font Rolleri Tablosu (Bauia TypographyFontSelector) */}
          <Card className="p-4 space-y-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Type className="h-4 w-4 text-blue-600" />
                Yazı Tipi Rolleri (Type Roles)
              </h3>
              <p className="text-[11px] text-zinc-500">
                Başlıklar, alt başlıklar, gövde metni ve etiketler için ayrı Google Font ve ağırlık
                seçebilirsiniz.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[38rem] border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                    <th className="w-[38%] px-2 py-2 font-medium">Kullanım Alanı</th>
                    <th className="w-[34%] px-2 py-2 font-medium">Font Ailesi</th>
                    <th className="px-2 py-2 font-medium">Kalınlık (Weight)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {(
                    [
                      {
                        label: 'Ana Başlıklar (H1)',
                        sample: 'Şantiye Yönetim Paneli',
                        fontKey: 'headingFont' as const,
                        weightKey: 'headingWeight' as const,
                        sampleCls: 'text-base',
                      },
                      {
                        label: 'Alt Başlıklar (H2–H4)',
                        sample: 'Blok Bazlı İlerleme Özeti',
                        fontKey: 'subheadingFont' as const,
                        weightKey: 'subheadingWeight' as const,
                        sampleCls: 'text-sm',
                      },
                      {
                        label: 'Gövde Metni (Body)',
                        sample: 'Günlük saha raporları ve metraj takibi.',
                        fontKey: 'bodyFont' as const,
                        weightKey: 'bodyWeight' as const,
                        sampleCls: 'text-xs',
                      },
                      {
                        label: 'Etiketler & Rozetler (Label)',
                        sample: 'AKTİF PROJE · %74.8',
                        fontKey: 'labelFont' as const,
                        weightKey: 'labelWeight' as const,
                        sampleCls: 'text-[11px] uppercase tracking-wider',
                      },
                    ] as const
                  ).map((row) => (
                    <tr key={row.fontKey}>
                      <td className="px-2 py-3">
                        <div className="text-[11px] text-zinc-500">{row.label}</div>
                        <div
                          className={`mt-1 ${row.sampleCls}`}
                          style={{
                            fontFamily: resolveFontFamily(typo[row.fontKey]),
                            fontWeight: Number(typo[row.weightKey]),
                          }}
                        >
                          {row.sample}
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <select
                          value={typo[row.fontKey]}
                          onChange={(e) => setTypo(row.fontKey, e.target.value)}
                          className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs"
                        >
                          {allFonts.map((f) => (
                            <option key={f.id} value={f.value}>
                              {f.label} — {f.description}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-3">
                        <select
                          value={typo[row.weightKey]}
                          onChange={(e) => setTypo(row.weightKey, e.target.value)}
                          className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs"
                        >
                          {WEIGHT_OPTIONS.map((w) => (
                            <option key={w.value} value={w.value}>
                              {w.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Özel Google Font Ekleme (Bauia GoogleFontManager) */}
            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
              <input
                type="text"
                value={newFontName}
                onChange={(e) => setNewFontName(e.target.value)}
                placeholder="Özel Google Font ekle (ör. Montserrat, Raleway, Sora)..."
                className="h-8 flex-1 min-w-[220px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 text-xs"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleAddGoogleFont}>
                <Plus className="h-3.5 w-3.5" />
                Google Font Ekle
              </Button>
            </div>
          </Card>

          {/* Ölçek ve Satır Yüksekliği (Bauia Scale Sliders) */}
          <Card className="p-4 space-y-4">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Heading className="h-4 w-4 text-blue-600" />
                Ölçek ve Satır Yüksekliği (Scale)
              </h3>
              <p className="text-[11px] text-zinc-500">
                Uygulama genelindeki başlık boyutları, harf aralığı ve satır yükseklikleri.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(
                [
                  { label: 'H1 Boyutu', key: 'fontSizeH1' as const, min: 1.5, max: 4.5, step: 0.125, unit: 'rem' },
                  { label: 'H2 Boyutu', key: 'fontSizeH2' as const, min: 1.0, max: 3.5, step: 0.125, unit: 'rem' },
                  { label: 'H3 Boyutu', key: 'fontSizeH3' as const, min: 1.0, max: 2.5, step: 0.125, unit: 'rem' },
                  { label: 'H4 Boyutu', key: 'fontSizeH4' as const, min: 0.875, max: 1.75, step: 0.0625, unit: 'rem' },
                  { label: 'Gövde Metin Boyutu', key: 'fontSizeBase' as const, min: 12, max: 20, step: 1, unit: 'px' },
                  { label: 'Başlık Harf Aralığı', key: 'letterSpacingTight' as const, min: -0.06, max: 0.02, step: 0.005, unit: 'em' },
                  { label: 'Başlık Satır Yüksekliği', key: 'lineHeightHeading' as const, min: 1.0, max: 1.6, step: 0.05, unit: '' },
                  { label: 'Gövde Satır Yüksekliği', key: 'lineHeightBody' as const, min: 1.2, max: 2.0, step: 0.05, unit: '' },
                ] as const
              ).map((s) => (
                <div key={s.key} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">{s.label}</span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      {typo[s.key]}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={typo[s.key]}
                    onChange={(e) => setTypo(s.key, Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* Canlı Tipografi Önizlemesi (Bauia TypographyPreview) */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2 text-sm font-semibold">
              <Eye className="h-4 w-4 text-blue-600" />
              Canlı Tipografi Önizlemesi
            </div>
            <div className="space-y-2">
              <p
                style={{
                  fontFamily: resolveFontFamily(typo.headingFont),
                  fontWeight: Number(typo.headingWeight),
                  fontSize: `${typo.fontSizeH1}rem`,
                  lineHeight: typo.lineHeightHeading,
                  letterSpacing: `${typo.letterSpacingTight}em`,
                }}
              >
                Başlık 1 — Şantiye İlerleme Özeti
              </p>
              <p
                style={{
                  fontFamily: resolveFontFamily(typo.subheadingFont),
                  fontWeight: Number(typo.subheadingWeight),
                  fontSize: `${typo.fontSizeH2}rem`,
                  lineHeight: typo.lineHeightHeading,
                }}
              >
                Başlık 2 — Blok &amp; Kat Matrisi
              </p>
              <p
                style={{
                  fontFamily: resolveFontFamily(typo.subheadingFont),
                  fontWeight: Number(typo.subheadingWeight),
                  fontSize: `${typo.fontSizeH3}rem`,
                  lineHeight: typo.lineHeightHeading,
                }}
              >
                Başlık 3 — Taşeron Sözleşmeleri
              </p>
              <p
                className="uppercase text-zinc-500"
                style={{
                  fontFamily: resolveFontFamily(typo.labelFont),
                  fontWeight: Number(typo.labelWeight),
                  fontSize: '11px',
                  letterSpacing: `${typo.letterSpacingWide}em`,
                }}
              >
                ETİKET ÖNİZLEME · AKTİF PROJE DURUMU
              </p>
              <p
                className="text-zinc-600 dark:text-zinc-300"
                style={{
                  fontFamily: resolveFontFamily(typo.bodyFont),
                  fontWeight: Number(typo.bodyWeight),
                  fontSize: `${typo.fontSizeBase}px`,
                  lineHeight: typo.lineHeightBody,
                }}
              >
                Tüm şantiyelerinizi tek panelden yönetin: blok bazlı kaba/ince/mekanik/elektrik
                imalat matrisi, günlük şantiye defteri, satın alma ve maliyet kontrolü.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* 4. KÖŞE YARIÇAPI & BİLEŞEN ÖNİZLEMESİ */}
      {subTab === 'radius' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-semibold">Köşe Yarıçapları (Border Radius)</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {(
                [
                  { label: 'Buton Köşesi', key: 'buttonRadius' as const },
                  { label: 'Kart Köşesi', key: 'cardRadius' as const },
                  { label: 'Input Köşesi', key: 'inputRadius' as const },
                ] as const
              ).map((r) => (
                <div key={r.key} className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">{r.label}</span>
                    <span className="font-mono text-zinc-500">{radius[r.key]}rem</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.125}
                    value={radius[r.key]}
                    onChange={(e) =>
                      patchDesign((prev) => ({
                        ...prev,
                        radius: { ...prev.radius, [r.key]: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-semibold">Canlı Bileşen Önizlemesi</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold text-white shadow-xs"
                style={{
                  backgroundColor: activePalette.primary,
                  borderRadius: `${radius.buttonRadius}rem`,
                }}
              >
                Ana Buton (Primary)
              </button>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold text-white"
                style={{
                  backgroundColor: activePalette.success,
                  borderRadius: `${radius.buttonRadius}rem`,
                }}
              >
                Başarılı (Success)
              </button>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold text-white"
                style={{
                  backgroundColor: activePalette.warning,
                  borderRadius: `${radius.buttonRadius}rem`,
                }}
              >
                Uyarı (Warning)
              </button>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold text-white"
                style={{
                  backgroundColor: activePalette.destructive,
                  borderRadius: `${radius.buttonRadius}rem`,
                }}
              >
                Hata (Destructive)
              </button>
            </div>

            <div
              className="border p-4"
              style={{
                backgroundColor: activePalette.card,
                borderColor: activePalette.border,
                color: activePalette.foreground,
                borderRadius: `${radius.cardRadius}rem`,
              }}
            >
              <div
                className="text-sm font-bold"
                style={{ fontFamily: resolveFontFamily(typo.headingFont) }}
              >
                Örnek Proje Kartı
              </div>
              <p
                className="mt-1 opacity-75"
                style={{
                  fontFamily: resolveFontFamily(typo.bodyFont),
                  fontSize: `${typo.fontSizeBase}px`,
                }}
              >
                Seçilen renk paleti, font ve köşe yarıçaplarıyla kartların görünümü.
              </p>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
