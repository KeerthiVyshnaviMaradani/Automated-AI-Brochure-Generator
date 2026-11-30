export interface WebsiteImage {
  url: string;
  alt: string;
  role: 'hero' | 'gallery';
  width: number | null;
  height: number | null;
}

export interface WebsiteCategory {
  id: string;
  label: string;
  confidence: number;
}

export interface WebsiteAnalysis {
  normalizedUrl: string;
  domain: string;
  domainKeyword?: string;
  fetchMethod: string;
  crawledPages: string[];
  brandName: string;
  title: string;
  description: string;
  category: WebsiteCategory;
  favicon: string | null;
  headings: string[];
  paragraphs: string[];
  listItems: string[];
  sections: { heading: string; summary: string; bullets: string[] }[];
  extractedOfferings: { title: string; description: string }[];
  extractedFeatures: string[];
  images: WebsiteImage[];
  contact: {
    emails: string[];
    phones: string[];
    addresses: string[];
    socialLinks: string[];
    website: string;
  };
  analyzedAt: string;
}

export interface BrochureSection {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  items: string[];
  type: 'overview' | 'offerings' | 'features' | 'highlights' | 'additional' | 'audience' | 'contact';
}

export interface HighlightPill {
  title: string;
  subtitle: string;
}

export interface BrochurePage {
  pageNumber: number;
  pageRole: 'cover-overview' | 'offerings-features' | 'details-contact' | 'single-complete';
  heading: string;
  subheading?: string;
  highlightPills?: HighlightPill[];
  pageImages?: string[];
  sections: BrochureSection[];
}

export interface BrochureContent {
  domainKeyword?: string;
  brochureTitle?: string;
  brandName: string;
  tagline: string;
  headline: string;
  introduction: string;
  categoryLabel: string;
  purpose: string;
  heroImage: string | null;
  galleryImages: string[];
  pages: BrochurePage[];
  contact: {
    website: string;
    emails: string[];
    phones: string[];
    addresses: string[];
    socialLinks: string[];
  };
  callToAction: {
    heading: string;
    description: string;
    buttonLabel: string;
  };
  generationMode?: string;
}

export interface BrochureCustomization {
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  headingFont?: string;
  bodyFont?: string;
  fontScale?: number;
  cardTintMode?: 'pastel' | 'themed' | 'clean';
}

export interface TemplateColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
}

export interface BrochureTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  layoutVariant: string;
  bestFor: string[];
  colors: TemplateColors;
  fonts: {
    heading: string;
    body: string;
  };
  headerStyle: string;
  imageShape: 'rect' | 'rounded' | 'circle' | 'arch' | 'angled' | 'panoramic';
  cardStyle: 'bordered' | 'elevated' | 'minimal' | 'tinted' | 'dark-glass' | 'left-accent';
  decorative: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at?: string;
}

export interface SavedBrochure {
  id: string;
  userId?: string | null;
  title: string;
  sourceUrl: string;
  category: string;
  purpose: string;
  pageCount: 1 | 2 | 3;
  templateId: string;
  data: BrochureContent;
  customization: BrochureCustomization;
  downloadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DownloadRecord {
  id: string;
  brochure_id: string;
  title: string;
  source_url: string;
  format: string;
  page_count: number;
  template_id: string;
  downloaded_at: string;
}
