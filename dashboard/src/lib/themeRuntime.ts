import type { SiteConfig } from '@/lib/siteConfig';

export interface CuratedFontOption {
  id: string;
  label: string;
  value: string;
  description: string;
}

export const CURATED_FONTS: CuratedFontOption[] = [
  { id: 'inter', label: 'Inter', value: 'Inter', description: 'Supabase, Linear' },
  { id: 'geist', label: 'Geist', value: 'Geist', description: 'Vercel' },
  { id: 'ibm-plex-sans', label: 'IBM Plex Sans', value: 'IBM Plex Sans', description: 'Enterprise SaaS' },
  { id: 'system-ui', label: 'System UI', value: 'System UI', description: 'Native OS stack' },
  { id: 'plus-jakarta', label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans', description: 'Friendly SaaS' },
  { id: 'manrope', label: 'Manrope', value: 'Manrope', description: 'Rounded geometric' },
  { id: 'dm-sans', label: 'DM Sans', value: 'DM Sans', description: 'Figma-like product UI' },
  { id: 'noto-sans', label: 'Noto Sans', value: 'Noto Sans', description: 'Neutral engineering UI' },
  { id: 'outfit', label: 'Outfit', value: 'Outfit', description: 'Geometric UI' },
  { id: 'figtree', label: 'Figtree', value: 'Figtree', description: 'Editorial SaaS' },
  { id: 'poppins', label: 'Poppins', value: 'Poppins', description: 'Soft geometric' },
  { id: 'lexend', label: 'Lexend', value: 'Lexend', description: 'High readability' },
  { id: 'lato', label: 'Lato', value: 'Lato', description: 'Warm humanist' },
  { id: 'roboto', label: 'Roboto', value: 'Roboto', description: 'Android / Material' },
];

export const SYSTEM_UI_STACK =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export function resolveFontFamily(fontName: string): string {
  if (!fontName || fontName === 'System UI') return SYSTEM_UI_STACK;
  return `'${fontName}', ${SYSTEM_UI_STACK}`;
}

export function loadGoogleFont(fontName: string): void {
  if (typeof document === 'undefined' || !fontName || fontName === 'System UI') return;
  if (fontName === 'Geist') {
    if (document.querySelector('link[data-site-font="Geist"]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://cdn.jsdelivr.net/npm/geist@1.3.1/dist/fonts/geist-sans/style.css';
    link.setAttribute('data-site-font', 'Geist');
    document.head.appendChild(link);
    return;
  }
  if (document.querySelector(`link[data-site-font="${fontName}"]`)) return;
  const family = fontName
    .trim()
    .split(/\s+/)
    .map((p) => encodeURIComponent(p))
    .join('+');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@300;400;500;600;700;800&display=swap`;
  link.setAttribute('data-site-font', fontName);
  document.head.appendChild(link);
}

export function hexToHslString(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return '0 0% 0%';
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      case b:
        h = ((r - g) / d + 4) * 60;
        break;
    }
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

export function applyFavicon(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = url;
}

export function applySiteDesignToDom(config: SiteConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = root.classList.contains('dark');
  const palette = isDark ? config.design.colorsDark : config.design.colorsLight;
  const typo = config.design.typography;
  const radius = config.design.radius;

  // CSS Custom Properties
  root.style.setProperty('--background', palette.background);
  root.style.setProperty('--foreground', palette.foreground);
  root.style.setProperty('--site-card', palette.card);
  root.style.setProperty('--site-muted', palette.muted);
  root.style.setProperty('--site-border', palette.border);
  root.style.setProperty('--site-surface', palette.surface);
  root.style.setProperty('--site-surface-elevated', palette.surfaceElevated);
  root.style.setProperty('--site-primary', palette.primary);
  root.style.setProperty('--site-secondary', palette.secondary);
  root.style.setProperty('--site-tertiary', palette.tertiary);
  root.style.setProperty('--site-accent', palette.accent);
  root.style.setProperty('--site-success', palette.success);
  root.style.setProperty('--site-warning', palette.warning);
  root.style.setProperty('--site-destructive', palette.destructive);
  root.style.setProperty('--site-info', palette.info);

  // Typography
  loadGoogleFont(typo.headingFont);
  loadGoogleFont(typo.subheadingFont);
  loadGoogleFont(typo.bodyFont);
  loadGoogleFont(typo.labelFont);

  root.style.setProperty('--site-font-heading', resolveFontFamily(typo.headingFont));
  root.style.setProperty('--site-font-subheading', resolveFontFamily(typo.subheadingFont));
  root.style.setProperty('--site-font-body', resolveFontFamily(typo.bodyFont));
  root.style.setProperty('--site-font-label', resolveFontFamily(typo.labelFont));
  root.style.setProperty('--site-font-size-base', `${typo.fontSizeBase}px`);
  root.style.setProperty('--site-line-height-heading', String(typo.lineHeightHeading));
  root.style.setProperty('--site-line-height-body', String(typo.lineHeightBody));
  root.style.setProperty('--site-letter-spacing-tight', `${typo.letterSpacingTight}em`);
  root.style.setProperty('--site-radius-button', `${radius.buttonRadius}rem`);
  root.style.setProperty('--site-radius-card', `${radius.cardRadius}rem`);
  root.style.setProperty('--site-radius-input', `${radius.inputRadius}rem`);

  document.body.style.fontFamily = resolveFontFamily(typo.bodyFont);

  if (config.branding.faviconUrl) {
    applyFavicon(config.branding.faviconUrl);
  }
}

export function compressLogoImage(file: File, maxDim = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.onload = () => {
      const result = String(reader.result);
      // SVG ise doğrudan data URL olarak koru
      if (file.type === 'image/svg+xml') {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel yüklenemedi'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(result);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
