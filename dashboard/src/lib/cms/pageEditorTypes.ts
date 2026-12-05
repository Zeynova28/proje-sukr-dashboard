/**
 * Bauia tabanlı görsel sayfa editörü blok tipleri (Şantiyem Paneli uyarlaması).
 */

export type LandingBlockCategory = 'layout' | 'content' | 'marketing';

export type LandingBlockType =
  | 'container'
  | 'spacer'
  | 'landing-hero'
  | 'hero-image'
  | 'story-card'
  | 'trust-panel'
  | 'feature-cards'
  | 'values-grid'
  | 'section-header'
  | 'landing-cta'
  | 'rich-text'
  | 'stats-row'
  | 'faq-block'
  | 'logo-strip'
  | 'testimonials-strip'
  | 'pricing-strip'
  | 'video-embed'
  | 'two-column';

export interface FeatureCardItem {
  eyebrow: string;
  title: string;
  description: string;
  icon: string;
}

export interface ValueItem {
  icon: string;
  title: string;
  description: string;
  badge?: string;
  link?: string;
}

export interface StoryBadge {
  label: string;
}

export interface StatItem {
  value: string;
  label: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface LogoItem {
  name: string;
  imageUrl?: string;
}

export interface TestimonialItem {
  quote: string;
  author: string;
  role?: string;
}

export interface PricingItem {
  name: string;
  price: string;
  period?: string;
  description: string;
  features: string[];
  highlighted?: boolean;
  buttonLabel?: string;
  buttonUrl?: string;
}

export interface LandingBlockContent {
  // container
  children?: LandingBlockSection[];
  containerPadding?: 'none' | 'sm' | 'md' | 'lg';
  containerBg?: 'none' | 'muted' | 'card';
  containerMaxWidth?: 'default' | 'narrow' | 'wide';

  // spacer
  spacerHeight?: 'sm' | 'md' | 'lg' | 'xl';

  // landing-hero
  eyebrow?: string;
  title?: string;
  titleAccent?: string;
  subtitle?: string;

  // hero-image
  imageUrl?: string;
  imageAlt?: string;

  // story-card
  storyEyebrow?: string;
  storyTitle?: string;
  storyTitleAccent?: string;
  storyParagraphs?: string[];
  badges?: StoryBadge[];

  // trust-panel
  trustEyebrow?: string;
  trustTitle?: string;
  trustParagraphs?: string[];
  trustTags?: string[];
  trustIcon?: string;

  // feature-cards
  cards?: FeatureCardItem[];

  // values-grid + section-header
  sectionTitle?: string;
  sectionSubtitle?: string;
  values?: ValueItem[];

  // landing-cta
  ctaTitle?: string;
  ctaSubtitle?: string;
  ctaButton?: string;
  ctaButtonUrl?: string;

  // rich-text
  richTextParagraphs?: string[];

  // stats-row
  stats?: StatItem[];

  // faq-block
  faqItems?: FaqItem[];

  // logo-strip
  logoEyebrow?: string;
  logos?: LogoItem[];

  // testimonials-strip
  testimonials?: TestimonialItem[];

  // pricing-strip
  pricingPlans?: PricingItem[];

  // video-embed
  videoUrl?: string;
  videoTitle?: string;

  // two-column
  leftTitle?: string;
  leftBody?: string;
  rightTitle?: string;
  rightBody?: string;
}

export interface LandingBlockSection {
  id: string;
  name: string;
  blockType: LandingBlockType;
  content: LandingBlockContent;
}

export interface LandingBlockDefinition {
  type: LandingBlockType;
  icon: string;
  name: string;
  description: string;
  category: LandingBlockCategory;
  defaultContent: LandingBlockContent;
}

export interface CmsPageData {
  id: string;
  title: string;
  slug: string;
  path: string;
  category: 'legal' | 'corporate' | 'custom';
  blocks: LandingBlockSection[];
  seo: {
    title?: string;
    description?: string;
    keywords?: string;
  };
  settings: {
    headerStyle?: 'default' | 'transparent' | 'hidden';
    footerStyle?: 'default' | 'minimal' | 'hidden';
    fullWidth?: boolean;
  };
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export function isLandingBlockSection(section: unknown): section is LandingBlockSection {
  return (
    typeof section === 'object' &&
    section !== null &&
    'blockType' in section &&
    typeof (section as LandingBlockSection).blockType === 'string'
  );
}

export function generateBlockId(): string {
  return `blk_${Math.random().toString(36).substring(2, 10)}`;
}

export function createBlock(
  type: LandingBlockType,
  definition: LandingBlockDefinition
): LandingBlockSection {
  return {
    id: generateBlockId(),
    name: definition.name,
    blockType: type,
    content: JSON.parse(JSON.stringify(definition.defaultContent)) as LandingBlockContent,
  };
}
