'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RichProjectTemplate, TemplateTreeNodeSpec } from '@/lib/projectTemplatesEngine';
import { UseTemplateWizard } from './UseTemplateWizard';

type DetailTab = 'overview' | 'structure' | 'rooms' | 'categories' | 'items' | 'tracking';

export function TemplateDetailView({ template }: { template: RichProjectTemplate }) {
  const router = useRouter();
  const [tab, setTab] = useState<DetailTab>('overview');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const renderTree = (nodes: TemplateTreeNodeSpec[], depth = 0) => (
    <div className="space-y-1.5">
      {nodes.map((n) => (
        <div key={`${depth}-${n.code}-${n.name}`} style={{ paddingLeft: `${depth * 18}px` }}>
          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-1.5 text-xs">
            <Badge variant="outline">{n.nodeType}</Badge>
            <span className="font-mono text-zinc-400">{n.code}</span>
            <span className="font-medium text-zinc-100">{n.name}</span>
          </div>
          {n.children?.length ? <div className="mt-1">{renderTree(n.children, depth + 1)}</div> : null}
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Üst Mimari Hero */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
        <div className="relative min-h-[260px] w-full flex flex-col justify-end p-6">
          {!imgFailed && (
            <img
              src={template.coverImage}
              alt={template.coverAlt || template.name}
              onError={() => setImgFailed(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/70 to-zinc-950/20" />
          <div className="relative z-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{template.categoryName}</Badge>
                <Badge variant="outline">v{template.templateVersion}</Badge>
                <Badge variant="outline">{template.usageCount} Kullanım</Badge>
              </div>
              <h1 className="text-2xl font-bold text-white">{template.name}</h1>
              <p className="max-w-2xl text-xs text-zinc-200">{template.description}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="outline" size="sm" onClick={() => router.push('/sablonlar')}>← Kütüphane</Button>
              <Button size="sm" onClick={() => setWizardOpen(true)}>Şablonu Kullan</Button>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Detay Sekmesi */}
      <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 pb-2">
        {([
          ['overview', '1. Genel Bakış'],
          ['structure', '2. Yapı Organizasyonu'],
          ['rooms', `3. Mahal Şablonları (${template.roomTypes.length})`],
          ['categories', `4. İmalat Kategorileri (${template.workCategories.length})`],
          ['items', `5. İmalat Listesi (${template.workItems.length})`],
          ['tracking', '6. Takip Yöntemleri'],
        ] as Array<[DetailTab, string]>).map(([id, label]) => (
          <Button key={id} size="sm" variant={tab === id ? 'default' : 'outline'} onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Widget>
            <WidgetHeader title="Şablon Özellikleri ve Alt Şablonlar" />
            <div className="p-4 space-y-3 text-xs">
              <div><span className="text-zinc-400">Yapı Özeti:</span> <strong>{template.structureSummary}</strong></div>
              <div className="flex flex-wrap gap-1.5">
                {template.subTemplates.map((s) => <Badge key={s} variant="outline">{s}</Badge>)}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {template.hierarchyLevels.map((l) => (
                  <span key={l} className="rounded bg-zinc-800 px-2 py-0.5 text-[11px]">{l}</span>
                ))}
              </div>
            </div>
          </Widget>
          <Widget>
            <WidgetHeader title="Varsayılan Blok / Model Özeti" />
            <div className="p-4 space-y-2 text-xs">
              {template.defaultBlocks.length === 0 ? (
                <div className="text-zinc-400">Bu şablon serbest veya lineer (güzergâh/köprü/özel) yapı ağacı kullanır.</div>
              ) : template.defaultBlocks.map((b, i) => (
                <div key={i} className="rounded border border-zinc-800 px-3 py-2">
                  <strong>{b.blockName} ({b.blockCode})</strong> — {b.basementCount} Bodrum, {b.hasGroundFloor ? 'Zemin, ' : ''}{b.normalFloorCount} Normal Kat, Kat Başına {b.unitsPerFloor ?? 0} Bölüm
                </div>
              ))}
            </div>
          </Widget>
        </div>
      )}

      {tab === 'structure' && (
        <Widget>
          <WidgetHeader title="Gerçek Hiyerarşik Yapı Ağacı" />
          <div className="p-4">
            {template.structureTree.length === 0 ? (
              <div className="text-xs text-zinc-400">Boş başlangıç şablonu — sihirbazda kendi hiyerarşinizi serbestçe tanımlayabilirsiniz.</div>
            ) : renderTree(template.structureTree)}
          </div>
        </Widget>
      )}

      {tab === 'rooms' && (
        <Widget>
          <WidgetHeader title="Hazır Mahal Şablonları" />
          <div className="p-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {template.roomTypes.length === 0 ? (
              <div className="text-zinc-400">Özel şablonda mahal türleri kullanıcı tarafından eklenir.</div>
            ) : template.roomTypes.map((r) => (
              <div key={r.code} className="rounded-lg border border-zinc-800 p-3">
                <div className="font-semibold">{r.name}</div>
                <div className="text-zinc-400 font-mono text-[11px]">{r.code} • {r.mahal_type} • {r.area_m2 ?? 0} m²</div>
              </div>
            ))}
          </div>
        </Widget>
      )}

      {tab === 'categories' && (
        <Widget>
          <WidgetHeader title="İmalat Kategorileri" />
          <div className="p-4 flex flex-wrap gap-2">
            {template.workCategories.map((c) => <Badge key={c.code} variant="outline">{c.name}</Badge>)}
          </div>
        </Widget>
      )}

      {tab === 'items' && (
        <Widget>
          <WidgetHeader title="Varsayılan İmalat Listesi" />
          <div className="p-4 space-y-1.5 text-xs">
            {template.workItems.map((it) => (
              <div key={it.code} className="flex items-center justify-between rounded border border-zinc-800 px-3 py-2">
                <div><span className="font-mono text-zinc-400 mr-2">{it.code}</span><span className="font-medium">{it.name}</span></div>
                <div className="flex gap-2"><Badge variant="outline">{it.unit}</Badge><Badge variant="outline">{it.trackingMethod}</Badge></div>
              </div>
            ))}
          </div>
        </Widget>
      )}

      {tab === 'tracking' && (
        <Widget>
          <WidgetHeader title="Desteklenen Takip Yöntemleri" />
          <div className="p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-zinc-800 p-3"><strong>1. Metraj Bazlı (Quantity):</strong> Onaylanmış gerçekleşme / planlanan miktar × 100.</div>
            <div className="rounded-lg border border-zinc-800 p-3"><strong>2. Yüzde Bazlı (Percentage):</strong> Saha ilerleme yüzdesi ve şantiye şefi kabulü.</div>
            <div className="rounded-lg border border-zinc-800 p-3"><strong>3. Kontrol Listesi (Checklist):</strong> Teknik test ve kalite kontrol adımları.</div>
            <div className="rounded-lg border border-zinc-800 p-3"><strong>4. Kilometre Taşı (Milestone):</strong> Asansör, yürüyen merdiven, öngerme kabul aşamaları.</div>
          </div>
        </Widget>
      )}

      <UseTemplateWizard
        template={template}
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreated={(proj) => router.push(`/${proj.code}/modelleme`)}
      />
    </div>
  );
}
