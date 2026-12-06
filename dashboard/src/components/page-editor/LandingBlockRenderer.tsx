'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronDown,
  Globe2,
  Heart,
  Image as ImageIcon,
  Layers,
  Quote,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LandingBlockContent, LandingBlockSection } from '@/lib/cms/pageEditorTypes';

function BlockIcon({ name, className }: { name?: string; className?: string }) {
  switch (name) {
    case 'Heart':
      return <Heart className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Target':
      return <Target className={className} />;
    case 'Globe2':
      return <Globe2 className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Layers':
      return <Layers className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'Image':
      return <ImageIcon className={className} />;
    default:
      return <Rocket className={className} />;
  }
}

interface LandingBlockRendererProps {
  block: LandingBlockSection;
  isEditing?: boolean;
}

export function LandingBlockRenderer({
  block,
  isEditing = false,
}: LandingBlockRendererProps) {
  const { blockType, content } = block;

  const wrap = (children: React.ReactNode, className = '') => (
    <section className={`mx-auto max-w-5xl px-4 sm:px-6 mb-10 md:mb-14 ${className}`}>
      {children}
    </section>
  );

  switch (blockType) {
    case 'landing-hero':
      return wrap(
        <div className="mx-auto max-w-3xl text-center space-y-3 py-4">
          {content.eyebrow && (
            <span className="inline-flex items-center rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              {content.eyebrow}
            </span>
          )}
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-4xl md:text-5xl">
            {content.title || 'Başlık'}{' '}
            {content.titleAccent && (
              <span className="text-blue-600 dark:text-blue-400">{content.titleAccent}</span>
            )}
          </h1>
          {content.subtitle && (
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              {content.subtitle}
            </p>
          )}
        </div>
      );

    case 'hero-image':
      return wrap(
        <div className="aspect-[16/7] overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900">
          {content.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={content.imageUrl}
              alt={content.imageAlt || ''}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center text-zinc-400">
              <ImageIcon className="mb-2 h-8 w-8 opacity-60" />
              <span className="text-xs">Görsel URL ekleyin</span>
            </div>
          )}
        </div>
      );

    case 'story-card':
      return wrap(
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 md:p-12 text-center shadow-xs">
          <div className="mx-auto max-w-3xl">
            {content.storyEyebrow && (
              <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {content.storyEyebrow}
              </p>
            )}
            <h2 className="mb-5 text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
              {content.storyTitle}{' '}
              {content.storyTitleAccent && (
                <span className="text-blue-600 dark:text-blue-400">
                  {content.storyTitleAccent}
                </span>
              )}
            </h2>
            <div className="space-y-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              {(content.storyParagraphs || []).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            {(content.badges || []).length > 0 && (
              <div className="mt-7 flex flex-wrap items-center justify-center gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-6">
                {content.badges!.map((b, i) => (
                  <span
                    key={i}
                    className="rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    {b.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      );

    case 'trust-panel':
      return wrap(<TrustPanelBlock content={content} />);

    case 'feature-cards':
      return wrap(
        <div className="grid gap-5 md:grid-cols-2">
          {(content.cards || []).map((card, i) => (
            <div
              key={i}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 shadow-xs"
            >
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                <BlockIcon name={card.icon} className="h-5 w-5" />
              </div>
              {card.eyebrow && (
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  {card.eyebrow}
                </p>
              )}
              <h3 className="mb-2.5 text-xl font-bold tracking-tight">{card.title}</h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {card.description}
              </p>
            </div>
          ))}
        </div>
      );

    case 'values-grid':
      return wrap(
        <>
          {(content.sectionTitle || content.sectionSubtitle) && (
            <div className="mb-8 text-center">
              {content.sectionTitle && (
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {content.sectionTitle}
                </h2>
              )}
              {content.sectionSubtitle && (
                <p className="mx-auto mt-2 max-w-2xl text-sm text-zinc-500 dark:text-zinc-400">
                  {content.sectionSubtitle}
                </p>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(content.values || []).map((v, i) => {
              const body = (
                <div className="flex h-full flex-col justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 transition-all hover:border-blue-400/60 hover:shadow-sm">
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                        <BlockIcon name={v.icon} className="h-5 w-5" />
                      </div>
                      {v.badge && (
                        <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                          {v.badge}
                        </span>
                      )}
                    </div>
                    <h3 className="mb-1.5 text-base font-semibold">{v.title}</h3>
                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {v.description}
                    </p>
                  </div>
                  {v.link && (
                    <div className="mt-4 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800 pt-3 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <span>Detayları Gör</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              );
              if (v.link && !isEditing) {
                return (
                  <Link key={i} href={v.link} className="block h-full">
                    {body}
                  </Link>
                );
              }
              return (
                <div key={i} className="h-full">
                  {body}
                </div>
              );
            })}
          </div>
        </>
      );

    case 'section-header':
      return wrap(
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{content.sectionTitle}</h2>
          {content.sectionSubtitle && (
            <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
              {content.sectionSubtitle}
            </p>
          )}
        </div>
      );

    case 'landing-cta':
      return wrap(
        <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-8 md:p-12 text-center text-white shadow-lg">
          <h2 className="mx-auto max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
            {content.ctaTitle}
          </h2>
          {content.ctaSubtitle && (
            <p className="mx-auto mt-3 max-w-xl text-sm text-blue-100">{content.ctaSubtitle}</p>
          )}
          {content.ctaButton && (
            <div className="mt-6">
              {isEditing ? (
                <span className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-blue-700">
                  {content.ctaButton}
                  <ArrowRight className="h-4 w-4" />
                </span>
              ) : (
                <Link
                  href={content.ctaButtonUrl || '/iletisim'}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
                >
                  {content.ctaButton}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          )}
        </div>
      );

    case 'container': {
      const paddingClass =
        content.containerPadding === 'lg'
          ? 'py-12 md:py-16'
          : content.containerPadding === 'sm'
            ? 'py-6'
            : content.containerPadding === 'none'
              ? 'py-0'
              : 'py-9 md:py-12';
      const bgClass =
        content.containerBg === 'muted'
          ? 'bg-zinc-100/70 dark:bg-zinc-900/60'
          : content.containerBg === 'card'
            ? 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl'
            : '';
      const maxWidthClass =
        content.containerMaxWidth === 'narrow'
          ? 'max-w-3xl'
          : content.containerMaxWidth === 'wide'
            ? 'max-w-6xl'
            : 'max-w-5xl';

      if (isEditing) {
        return wrap(
          <div
            className={`flex min-h-[100px] items-center justify-center rounded-xl border-2 border-dashed border-blue-400/40 text-xs text-zinc-500 ${paddingClass} ${bgClass}`}
          >
            Konteynır · {(content.children || []).length} blok
          </div>
        );
      }

      return (
        <div className={`mb-10 ${paddingClass} ${bgClass}`}>
          <div className={`mx-auto px-4 sm:px-6 ${maxWidthClass}`}>
            {(content.children || []).map((child) => (
              <LandingBlockRenderer key={child.id} block={child} isEditing={false} />
            ))}
          </div>
        </div>
      );
    }

    case 'spacer': {
      const h =
        content.spacerHeight === 'xl'
          ? 'h-24'
          : content.spacerHeight === 'lg'
            ? 'h-16'
            : content.spacerHeight === 'sm'
              ? 'h-6'
              : 'h-10';
      return <div className={`w-full ${h}`} aria-hidden />;
    }

    case 'rich-text':
      return wrap(
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 md:p-8 shadow-xs">
          {(content.sectionTitle || content.sectionSubtitle) && (
            <div className="mb-4">
              {content.sectionTitle && (
                <h2 className="text-lg font-bold tracking-tight sm:text-xl">
                  {content.sectionTitle}
                </h2>
              )}
              {content.sectionSubtitle && (
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {content.sectionSubtitle}
                </p>
              )}
            </div>
          )}
          <div className="space-y-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 whitespace-pre-line">
            {(content.richTextParagraphs || []).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>,
        'mb-6 md:mb-6'
      );

    case 'stats-row':
      return wrap(
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(content.stats || []).map((stat, i) => (
            <div
              key={i}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-center"
            >
              <p className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400 sm:text-3xl">
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{stat.label}</p>
            </div>
          ))}
        </div>
      );

    case 'faq-block':
      return wrap(<FaqBlockRenderer content={content} />);

    case 'logo-strip':
      return wrap(
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-6 py-8 text-center">
          {content.logoEyebrow && (
            <p className="mb-5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              {content.logoEyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
            {(content.logos || []).map((logo, i) =>
              logo.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={logo.imageUrl}
                  alt={logo.name}
                  className="h-8 w-auto object-contain opacity-75 grayscale transition hover:opacity-100 hover:grayscale-0"
                />
              ) : (
                <span
                  key={i}
                  className="text-sm font-bold tracking-tight text-zinc-500 dark:text-zinc-400"
                >
                  {logo.name}
                </span>
              )
            )}
          </div>
        </div>
      );

    case 'testimonials-strip':
      return wrap(
        <>
          {content.sectionTitle && (
            <h2 className="mb-8 text-center text-2xl font-bold tracking-tight sm:text-3xl">
              {content.sectionTitle}
            </h2>
          )}
          <div className="grid gap-5 md:grid-cols-2">
            {(content.testimonials || []).map((item, i) => (
              <div
                key={i}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6"
              >
                <Quote className="mb-3 h-6 w-6 text-blue-500/40" />
                <p className="mb-4 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <p className="text-xs font-semibold">{item.author}</p>
                {item.role && <p className="text-[11px] text-zinc-500">{item.role}</p>}
              </div>
            ))}
          </div>
        </>
      );

    case 'pricing-strip':
      return wrap(
        <>
          {(content.sectionTitle || content.sectionSubtitle) && (
            <div className="mb-8 text-center">
              {content.sectionTitle && (
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {content.sectionTitle}
                </h2>
              )}
              {content.sectionSubtitle && (
                <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
                  {content.sectionSubtitle}
                </p>
              )}
            </div>
          )}
          <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-2">
            {(content.pricingPlans || []).map((plan, i) => (
              <div
                key={i}
                className={`flex flex-col rounded-2xl border p-7 ${
                  plan.highlighted
                    ? 'border-blue-600 bg-zinc-950 text-white shadow-lg'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-wider opacity-70">{plan.name}</p>
                <p className="mt-2 text-3xl font-bold">
                  {plan.price}
                  {plan.period && <span className="text-sm font-normal opacity-70">{plan.period}</span>}
                </p>
                <p className="mt-2 text-xs opacity-75">{plan.description}</p>
                <ul className="my-6 flex-1 space-y-2 text-xs">
                  {plan.features.map((f, fi) => (
                    <li key={fi} className="flex items-center gap-2">
                      <span className="text-emerald-500">✓</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {plan.buttonLabel &&
                  (isEditing ? (
                    <Button variant={plan.highlighted ? 'outline' : 'default'} size="md">
                      {plan.buttonLabel}
                    </Button>
                  ) : (
                    <Link href={plan.buttonUrl || '/iletisim'} className="block">
                      <Button
                        variant={plan.highlighted ? 'outline' : 'default'}
                        size="md"
                        className="w-full"
                      >
                        {plan.buttonLabel}
                      </Button>
                    </Link>
                  ))}
              </div>
            ))}
          </div>
        </>
      );

    case 'video-embed':
      return wrap(
        <>
          {content.sectionTitle && (
            <h2 className="mb-6 text-center text-2xl font-bold tracking-tight">
              {content.sectionTitle}
            </h2>
          )}
          <div className="aspect-video overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900">
            {content.videoUrl ? (
              <iframe
                src={content.videoUrl}
                title={content.videoTitle || 'Video'}
                className="h-full w-full"
                allowFullScreen
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                Video Embed URL ekleyin
              </div>
            )}
          </div>
        </>
      );

    case 'two-column':
      return wrap(
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
            <h3 className="mb-2.5 text-lg font-bold tracking-tight">{content.leftTitle}</h3>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {content.leftBody}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
            <h3 className="mb-2.5 text-lg font-bold tracking-tight">{content.rightTitle}</h3>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {content.rightBody}
            </p>
          </div>
        </div>
      );

    default:
      return null;
  }
}

function TrustPanelBlock({ content }: { content: LandingBlockContent }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-br from-white via-white to-blue-50/60 dark:from-zinc-900 dark:via-zinc-900 dark:to-blue-950/30 p-7 md:p-10">
      <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-md">
          <BlockIcon name={content.trustIcon || 'ShieldCheck'} className="h-8 w-8" />
        </div>
        <div>
          {content.trustEyebrow && (
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {content.trustEyebrow}
            </p>
          )}
          <h3 className="mb-3 text-xl font-bold tracking-tight sm:text-2xl">
            {content.trustTitle}
          </h3>
          <div className="space-y-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {(content.trustParagraphs || []).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          {(content.trustTags || []).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {content.trustTags!.map((tag, i) => (
                <span
                  key={i}
                  className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FaqBlockRenderer({ content }: { content: LandingBlockContent }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div>
      {(content.sectionTitle || content.sectionSubtitle) && (
        <div className="mb-8 text-center">
          {content.sectionTitle && (
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {content.sectionTitle}
            </h2>
          )}
          {content.sectionSubtitle && (
            <p className="mx-auto mt-2 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
              {content.sectionSubtitle}
            </p>
          )}
        </div>
      )}
      <div className="mx-auto max-w-3xl divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        {(content.faqItems || []).map((item, i) => {
          const open = openIdx === i;
          return (
            <div key={i}>
              <button
                type="button"
                onClick={() => setOpenIdx(open ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold cursor-pointer"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {open && (
                <div className="px-5 pb-4 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-sm">
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
