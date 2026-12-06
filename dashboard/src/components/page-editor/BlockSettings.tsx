'use client';

import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getBlockDefinition } from '@/lib/cms/blockCatalog';
import type { LandingBlockSection } from '@/lib/cms/pageEditorTypes';

interface BlockSettingsProps {
  block: LandingBlockSection;
  onUpdate: (updates: Partial<LandingBlockSection>) => void;
  onClose: () => void;
}

const INPUT_CLASS =
  'h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30';
const TEXTAREA_CLASS =
  'w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30';

export function BlockSettings({ block, onUpdate, onClose }: BlockSettingsProps) {
  const def = getBlockDefinition(block.blockType);
  const content = block.content;

  const setContent = (patch: Partial<typeof content>) => {
    onUpdate({ content: { ...content, ...patch } });
  };

  return (
    <div className="flex h-full flex-col text-xs">
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-semibold">{def?.name || block.name}</p>
          <p className="truncate text-[10px] text-zinc-500">{def?.description}</p>
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            Bölüm Adı
          </label>
          <input
            className={INPUT_CLASS}
            value={block.name}
            onChange={(e) => onUpdate({ name: e.target.value })}
          />
        </div>

        {block.blockType === 'landing-hero' && (
          <>
            <Field label="Üst Etiket (Eyebrow)" value={content.eyebrow} onChange={(v) => setContent({ eyebrow: v })} />
            <Field label="Başlık" value={content.title} onChange={(v) => setContent({ title: v })} />
            <Field label="Vurgulu Başlık" value={content.titleAccent} onChange={(v) => setContent({ titleAccent: v })} />
            <Field label="Alt Başlık" value={content.subtitle} onChange={(v) => setContent({ subtitle: v })} multiline />
          </>
        )}

        {block.blockType === 'hero-image' && (
          <>
            <Field label="Unsplash / Görsel URL" value={content.imageUrl} onChange={(v) => setContent({ imageUrl: v })} />
            <Field label="Alt Metin" value={content.imageAlt} onChange={(v) => setContent({ imageAlt: v })} />
          </>
        )}

        {block.blockType === 'story-card' && (
          <>
            <Field label="Eyebrow" value={content.storyEyebrow} onChange={(v) => setContent({ storyEyebrow: v })} />
            <Field label="Başlık" value={content.storyTitle} onChange={(v) => setContent({ storyTitle: v })} />
            <Field label="Vurgulu Kelime" value={content.storyTitleAccent} onChange={(v) => setContent({ storyTitleAccent: v })} />
            <ParagraphsEditor
              paragraphs={content.storyParagraphs || []}
              onChange={(storyParagraphs) => setContent({ storyParagraphs })}
            />
          </>
        )}

        {block.blockType === 'trust-panel' && (
          <>
            <Field label="Eyebrow" value={content.trustEyebrow} onChange={(v) => setContent({ trustEyebrow: v })} />
            <Field label="Başlık" value={content.trustTitle} onChange={(v) => setContent({ trustTitle: v })} />
            <ParagraphsEditor
              paragraphs={content.trustParagraphs || []}
              onChange={(trustParagraphs) => setContent({ trustParagraphs })}
            />
            <TagsEditor
              tags={content.trustTags || []}
              onChange={(trustTags) => setContent({ trustTags })}
            />
          </>
        )}

        {block.blockType === 'feature-cards' && (
          <div className="space-y-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              Kartlar
            </label>
            {(content.cards || []).map((card, i) => (
              <div key={i} className="space-y-2 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5">
                <Field
                  label="Eyebrow"
                  value={card.eyebrow}
                  onChange={(v) => {
                    const next = [...(content.cards || [])];
                    next[i] = { ...next[i], eyebrow: v };
                    setContent({ cards: next });
                  }}
                />
                <Field
                  label="Başlık"
                  value={card.title}
                  onChange={(v) => {
                    const next = [...(content.cards || [])];
                    next[i] = { ...next[i], title: v };
                    setContent({ cards: next });
                  }}
                />
                <Field
                  label="Açıklama"
                  value={card.description}
                  onChange={(v) => {
                    const next = [...(content.cards || [])];
                    next[i] = { ...next[i], description: v };
                    setContent({ cards: next });
                  }}
                  multiline
                />
              </div>
            ))}
          </div>
        )}

        {(block.blockType === 'values-grid' || block.blockType === 'section-header') && (
          <>
            <Field label="Bölüm Başlığı" value={content.sectionTitle} onChange={(v) => setContent({ sectionTitle: v })} />
            <Field label="Alt Başlık" value={content.sectionSubtitle} onChange={(v) => setContent({ sectionSubtitle: v })} multiline />
          </>
        )}

        {block.blockType === 'values-grid' && (
          <div className="space-y-3">
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              Kart Öğeleri
            </label>
            {(content.values || []).map((item, i) => (
              <div key={i} className="space-y-2 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5">
                <Field
                  label="Başlık"
                  value={item.title}
                  onChange={(v) => {
                    const next = [...(content.values || [])];
                    next[i] = { ...next[i], title: v };
                    setContent({ values: next });
                  }}
                />
                <Field
                  label="Açıklama"
                  value={item.description}
                  onChange={(v) => {
                    const next = [...(content.values || [])];
                    next[i] = { ...next[i], description: v };
                    setContent({ values: next });
                  }}
                  multiline
                />
              </div>
            ))}
          </div>
        )}

        {block.blockType === 'landing-cta' && (
          <>
            <Field label="Başlık" value={content.ctaTitle} onChange={(v) => setContent({ ctaTitle: v })} />
            <Field label="Alt Metin" value={content.ctaSubtitle} onChange={(v) => setContent({ ctaSubtitle: v })} multiline />
            <Field label="Buton Metni" value={content.ctaButton} onChange={(v) => setContent({ ctaButton: v })} />
            <Field label="Buton URL" value={content.ctaButtonUrl} onChange={(v) => setContent({ ctaButtonUrl: v })} />
          </>
        )}

        {block.blockType === 'container' && (
          <>
            <SelectField
              label="Dikey Boşluk"
              value={content.containerPadding || 'md'}
              options={[
                { value: 'none', label: 'Yok' },
                { value: 'sm', label: 'Küçük' },
                { value: 'md', label: 'Orta' },
                { value: 'lg', label: 'Büyük' },
              ]}
              onChange={(v) => setContent({ containerPadding: v as typeof content.containerPadding })}
            />
            <SelectField
              label="Arka Plan"
              value={content.containerBg || 'none'}
              options={[
                { value: 'none', label: 'Şeffaf' },
                { value: 'muted', label: 'Soluk Gri' },
                { value: 'card', label: 'Kart' },
              ]}
              onChange={(v) => setContent({ containerBg: v as typeof content.containerBg })}
            />
            <SelectField
              label="Genişlik"
              value={content.containerMaxWidth || 'default'}
              options={[
                { value: 'default', label: 'Standart' },
                { value: 'narrow', label: 'Dar' },
                { value: 'wide', label: 'Geniş' },
              ]}
              onChange={(v) => setContent({ containerMaxWidth: v as typeof content.containerMaxWidth })}
            />
          </>
        )}

        {block.blockType === 'spacer' && (
          <SelectField
            label="Yükseklik"
            value={content.spacerHeight || 'md'}
            options={[
              { value: 'sm', label: 'Küçük (24px)' },
              { value: 'md', label: 'Orta (40px)' },
              { value: 'lg', label: 'Büyük (64px)' },
              { value: 'xl', label: 'Çok Büyük (96px)' },
            ]}
            onChange={(v) => setContent({ spacerHeight: v as typeof content.spacerHeight })}
          />
        )}

        {block.blockType === 'rich-text' && (
          <>
            <Field label="Madde / Bölüm Başlığı" value={content.sectionTitle} onChange={(v) => setContent({ sectionTitle: v })} />
            <Field label="Alt Başlık" value={content.sectionSubtitle} onChange={(v) => setContent({ sectionSubtitle: v })} />
            <ParagraphsEditor
              paragraphs={content.richTextParagraphs || []}
              onChange={(richTextParagraphs) => setContent({ richTextParagraphs })}
            />
          </>
        )}

        {block.blockType === 'two-column' && (
          <>
            <Field label="Sol Başlık" value={content.leftTitle} onChange={(v) => setContent({ leftTitle: v })} />
            <Field label="Sol Metin" value={content.leftBody} onChange={(v) => setContent({ leftBody: v })} multiline />
            <Field label="Sağ Başlık" value={content.rightTitle} onChange={(v) => setContent({ rightTitle: v })} />
            <Field label="Sağ Metin" value={content.rightBody} onChange={(v) => setContent({ rightBody: v })} multiline />
          </>
        )}

        {block.blockType === 'stats-row' && (
          <div className="space-y-2.5">
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              İstatistikler
            </label>
            {(content.stats || []).map((s, i) => (
              <div key={i} className="grid grid-cols-2 gap-1.5">
                <input
                  className={INPUT_CLASS}
                  value={s.value}
                  placeholder="Değer"
                  onChange={(e) => {
                    const next = [...(content.stats || [])];
                    next[i] = { ...next[i], value: e.target.value };
                    setContent({ stats: next });
                  }}
                />
                <input
                  className={INPUT_CLASS}
                  value={s.label}
                  placeholder="Etiket"
                  onChange={(e) => {
                    const next = [...(content.stats || [])];
                    next[i] = { ...next[i], label: e.target.value };
                    setContent({ stats: next });
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {block.blockType === 'faq-block' && (
          <>
            <Field label="Bölüm Başlığı" value={content.sectionTitle} onChange={(v) => setContent({ sectionTitle: v })} />
            <Field label="Alt Başlık" value={content.sectionSubtitle} onChange={(v) => setContent({ sectionSubtitle: v })} />
            <div className="space-y-2.5">
              {(content.faqItems || []).map((item, i) => (
                <div key={i} className="space-y-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2">
                  <Field
                    label={`Soru ${i + 1}`}
                    value={item.question}
                    onChange={(v) => {
                      const next = [...(content.faqItems || [])];
                      next[i] = { ...next[i], question: v };
                      setContent({ faqItems: next });
                    }}
                  />
                  <Field
                    label="Cevap"
                    value={item.answer}
                    onChange={(v) => {
                      const next = [...(content.faqItems || [])];
                      next[i] = { ...next[i], answer: v };
                      setContent({ faqItems: next });
                    }}
                    multiline
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() =>
                  setContent({
                    faqItems: [...(content.faqItems || []), { question: 'Yeni soru?', answer: 'Cevap...' }],
                  })
                }
              >
                <Plus className="h-3 w-3" /> Soru Ekle
              </Button>
            </div>
          </>
        )}

        {block.blockType === 'logo-strip' && (
          <>
            <Field label="Üst Metin" value={content.logoEyebrow} onChange={(v) => setContent({ logoEyebrow: v })} />
            <div className="space-y-2">
              {(content.logos || []).map((logo, i) => (
                <input
                  key={i}
                  className={INPUT_CLASS}
                  value={logo.name}
                  onChange={(e) => {
                    const next = [...(content.logos || [])];
                    next[i] = { ...next[i], name: e.target.value };
                    setContent({ logos: next });
                  }}
                />
              ))}
            </div>
          </>
        )}

        {block.blockType === 'testimonials-strip' && (
          <>
            <Field label="Bölüm Başlığı" value={content.sectionTitle} onChange={(v) => setContent({ sectionTitle: v })} />
            {(content.testimonials || []).map((t, i) => (
              <div key={i} className="space-y-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2">
                <Field
                  label="Yorum"
                  value={t.quote}
                  onChange={(v) => {
                    const next = [...(content.testimonials || [])];
                    next[i] = { ...next[i], quote: v };
                    setContent({ testimonials: next });
                  }}
                  multiline
                />
                <Field
                  label="Kişi"
                  value={t.author}
                  onChange={(v) => {
                    const next = [...(content.testimonials || [])];
                    next[i] = { ...next[i], author: v };
                    setContent({ testimonials: next });
                  }}
                />
                <Field
                  label="Ünvan / Şehir"
                  value={t.role}
                  onChange={(v) => {
                    const next = [...(content.testimonials || [])];
                    next[i] = { ...next[i], role: v };
                    setContent({ testimonials: next });
                  }}
                />
              </div>
            ))}
          </>
        )}

        {block.blockType === 'pricing-strip' && (
          <>
            <Field label="Bölüm Başlığı" value={content.sectionTitle} onChange={(v) => setContent({ sectionTitle: v })} />
            <Field label="Alt Başlık" value={content.sectionSubtitle} onChange={(v) => setContent({ sectionSubtitle: v })} />
            {(content.pricingPlans || []).map((pl, i) => (
              <div key={i} className="space-y-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2">
                <Field
                  label="Plan"
                  value={pl.name}
                  onChange={(v) => {
                    const next = [...(content.pricingPlans || [])];
                    next[i] = { ...next[i], name: v };
                    setContent({ pricingPlans: next });
                  }}
                />
                <Field
                  label="Fiyat"
                  value={pl.price}
                  onChange={(v) => {
                    const next = [...(content.pricingPlans || [])];
                    next[i] = { ...next[i], price: v };
                    setContent({ pricingPlans: next });
                  }}
                />
                <Field
                  label="Açıklama"
                  value={pl.description}
                  onChange={(v) => {
                    const next = [...(content.pricingPlans || [])];
                    next[i] = { ...next[i], description: v };
                    setContent({ pricingPlans: next });
                  }}
                />
              </div>
            ))}
          </>
        )}

        {block.blockType === 'video-embed' && (
          <>
            <Field label="Bölüm Başlığı" value={content.sectionTitle} onChange={(v) => setContent({ sectionTitle: v })} />
            <Field label="Embed URL" value={content.videoUrl} onChange={(v) => setContent({ videoUrl: v })} />
            <Field label="Video Başlığı" value={content.videoTitle} onChange={(v) => setContent({ videoTitle: v })} />
          </>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
        {label}
      </label>
      {multiline ? (
        <textarea
          rows={3}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className={TEXTAREA_CLASS}
        />
      ) : (
        <input
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className={INPUT_CLASS}
        />
      )}
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT_CLASS}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ParagraphsEditor({
  paragraphs,
  onChange,
}: {
  paragraphs: string[];
  onChange: (p: string[]) => void;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
        Paragraflar
      </label>
      {paragraphs.map((p, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <textarea
            rows={3}
            value={p}
            onChange={(e) => {
              const next = [...paragraphs];
              next[i] = e.target.value;
              onChange(next);
            }}
            className={`${TEXTAREA_CLASS} flex-1`}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 text-rose-500"
            onClick={() => onChange(paragraphs.filter((_, j) => j !== i))}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => onChange([...paragraphs, ''])}
      >
        <Plus className="h-3 w-3" /> Paragraf Ekle
      </Button>
    </div>
  );
}

function TagsEditor({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (t: string[]) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
        Etiketler
      </label>
      {tags.map((tag, i) => (
        <div key={i} className="flex gap-1.5">
          <input
            className={`${INPUT_CLASS} flex-1`}
            value={tag}
            onChange={(e) => {
              const next = [...tags];
              next[i] = e.target.value;
              onChange(next);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-rose-500"
            onClick={() => onChange(tags.filter((_, j) => j !== i))}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => onChange([...tags, 'Yeni Etiket'])}
      >
        <Plus className="h-3 w-3" /> Etiket Ekle
      </Button>
    </div>
  );
}
