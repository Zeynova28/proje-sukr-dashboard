'use client';

import { useRef, useState } from 'react';
import { Globe, Image as ImageIcon, Loader2, Trash2, Upload, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { SiteBrandingConfig, SiteConfig } from '@/lib/siteConfig';
import { applyFavicon, compressLogoImage } from '@/lib/themeRuntime';

type LogoSection = 'favicon' | 'main' | 'workspace' | 'floor-planner' | 'admin';

const LOGO_SECTIONS: { id: LogoSection; label: string }[] = [
  { id: 'favicon', label: 'Web Favicon' },
  { id: 'main', label: 'Ana Logo' },
  { id: 'workspace', label: 'Workspace / Panel Logosu' },
  { id: 'floor-planner', label: 'Plan Editörü Logosu' },
  { id: 'admin', label: 'Admin Logosu' },
];

interface LogoPairSlotProps {
  label: string;
  url: string;
  height: number;
  tone: 'light' | 'dark';
  uploading: boolean;
  onPickFile: (file: File) => void;
  onUrlChange: (url: string) => void;
  onClear: () => void;
}

function LogoSlot({
  label,
  url,
  height,
  tone,
  uploading,
  onPickFile,
  onUrlChange,
  onClear,
}: LogoPairSlotProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{label}</p>
      <div
        className={`relative flex min-h-[7.5rem] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 ${
          tone === 'dark' ? 'bg-zinc-950' : 'bg-white'
        }`}
      >
        {url ? (
          <>
            <img
              src={url}
              alt={label}
              style={{ height, width: 'auto' }}
              className="max-w-full object-contain"
            />
            <button
              type="button"
              onClick={onClear}
              title="Logoyu kaldır"
              className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <div className="text-center text-zinc-400">
            <ImageIcon className="mx-auto mb-1.5 h-7 w-7 opacity-50" />
            <p className="text-[11px]">Logo yüklenmedi</p>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onPickFile(file);
        }}
      />

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          Yükle (PNG/SVG/WEBP)
        </Button>
        {url && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-rose-600 hover:text-rose-700"
            onClick={onClear}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <input
        type="text"
        value={url.startsWith('data:') ? '' : url}
        onChange={(e) => onUrlChange(e.target.value)}
        placeholder="veya harici logo URL yapıştırın (https://...)"
        className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-[11px]"
      />
    </div>
  );
}

export function AdminSiteLogoPanel({
  config,
  setConfig,
}: {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig>>;
}) {
  const [section, setSection] = useState<LogoSection>('main');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const faviconInputRef = useRef<HTMLInputElement | null>(null);

  const patchBranding = (patch: Partial<SiteBrandingConfig>) => {
    setConfig((prev) => ({
      ...prev,
      branding: {
        ...prev.branding,
        ...patch,
      },
    }));
  };

  const handleUpload = async (key: keyof SiteBrandingConfig, file: File, maxDim = 512) => {
    setUploadingKey(String(key));
    try {
      const dataUrl = await compressLogoImage(file, maxDim);
      patchBranding({ [key]: dataUrl } as Partial<SiteBrandingConfig>);
      if (key === 'faviconUrl') {
        applyFavicon(dataUrl);
      }
    } finally {
      setUploadingKey(null);
    }
  };

  const renderLogoPair = (
    title: string,
    description: string,
    lightKey: 'logoLight' | 'workspaceLogoLight' | 'floorPlannerLogoLight' | 'adminLogoLight',
    darkKey: 'logoDark' | 'workspaceLogoDark' | 'floorPlannerLogoDark' | 'adminLogoDark',
    heightKey: 'logoHeight' | 'workspaceLogoHeight' | 'floorPlannerLogoHeight' | 'adminLogoHeight',
    min = 16,
    max = 64
  ) => {
    const height = config.branding[heightKey];
    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
          <p className="text-[11px] text-zinc-500">{description}</p>
        </div>

        {/* Yükseklik Slider */}
        <div className="space-y-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Logo Yüksekliği</span>
            <span className="font-mono text-zinc-500">{height}px</span>
          </div>
          <input
            type="range"
            min={min}
            max={max}
            step={2}
            value={height}
            onChange={(e) =>
              patchBranding({ [heightKey]: Number(e.target.value) } as Partial<SiteBrandingConfig>)
            }
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        {/* Açık / Koyu Tema Logo Çifti (Bauia AdminSiteLogoPair) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <LogoSlot
            label="Açık Tema Logosu (Light Mode)"
            url={config.branding[lightKey]}
            height={height}
            tone="light"
            uploading={uploadingKey === lightKey}
            onPickFile={(f) => void handleUpload(lightKey, f)}
            onUrlChange={(v) => patchBranding({ [lightKey]: v } as Partial<SiteBrandingConfig>)}
            onClear={() => patchBranding({ [lightKey]: '' } as Partial<SiteBrandingConfig>)}
          />
          <LogoSlot
            label="Koyu Tema Logosu (Dark Mode / Lacivert Sidebar)"
            url={config.branding[darkKey]}
            height={height}
            tone="dark"
            uploading={uploadingKey === darkKey}
            onPickFile={(f) => void handleUpload(darkKey, f)}
            onUrlChange={(v) => patchBranding({ [darkKey]: v } as Partial<SiteBrandingConfig>)}
            onClear={() => patchBranding({ [darkKey]: '' } as Partial<SiteBrandingConfig>)}
          />
        </div>
      </div>
    );
  };

  return (
    <Card className="p-5 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            Site Logoları &amp; Marka Varlıkları
          </h2>
          <p className="text-[11px] text-zinc-500">
            Açık/koyu tema logoları, workspace/admin logoları ve tarayıcı favicon ayarlarını yönetin.
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {LOGO_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                section === s.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'favicon' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3">
              {config.branding.faviconUrl ? (
                <img
                  src={config.branding.faviconUrl}
                  alt="Favicon"
                  className="h-12 w-12 object-contain"
                />
              ) : (
                <Globe className="h-8 w-8 text-zinc-400" />
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                Tarayıcı Sekme İkonu (Favicon)
              </div>
              <p className="text-[11px] text-zinc-500">
                Önerilen boyut: 64×64 veya 128×128 PNG/SVG. Yüklendiğinde tarayıcı sekmesinde anında
                güncellenir.
              </p>
              <input
                ref={faviconInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleUpload('faviconUrl', file, 128);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingKey === 'faviconUrl'}
                  onClick={() => faviconInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Favicon Yükle
                </Button>
                {config.branding.faviconUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-rose-600"
                    onClick={() => patchBranding({ faviconUrl: '' })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Kaldır
                  </Button>
                )}
              </div>
            </div>
          </div>
          <input
            type="text"
            value={config.branding.faviconUrl.startsWith('data:') ? '' : config.branding.faviconUrl}
            onChange={(e) => {
              patchBranding({ faviconUrl: e.target.value });
              if (e.target.value) applyFavicon(e.target.value);
            }}
            placeholder="veya harici Favicon URL yapıştırın..."
            className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
          />
        </div>
      )}

      {section === 'main' &&
        renderLogoPair(
          'Ana Site Logosu',
          'Ana sayfa (Landing), giriş ekranı ve varsayılan alanlarda kullanılan ana marka logosu.',
          'logoLight',
          'logoDark',
          'logoHeight'
        )}

      {section === 'workspace' &&
        renderLogoPair(
          'Workspace / Panel Sol Menü Logosu',
          'Proje çalışma alanı sol koyu lacivert menüsünde gösterilen logo (Koyu Tema Logosu önceliklidir).',
          'workspaceLogoLight',
          'workspaceLogoDark',
          'workspaceLogoHeight'
        )}

      {section === 'floor-planner' &&
        renderLogoPair(
          'Plan Editörü Logosu',
          '2D Kat Planı Editörü üst başlık ve SVG çıktılarında kullanılan logo.',
          'floorPlannerLogoLight',
          'floorPlannerLogoDark',
          'floorPlannerLogoHeight',
          14,
          48
        )}

      {section === 'admin' &&
        renderLogoPair(
          'Admin Paneli Logosu',
          'Yönetici konsolu (/admin) sol menüsünde kullanılan logo.',
          'adminLogoLight',
          'adminLogoDark',
          'adminLogoHeight'
        )}
    </Card>
  );
}
