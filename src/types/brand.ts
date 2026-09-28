export interface BrandColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  text: string;
}

export interface BrandFonts {
  heading: string;
  body: string;
}

export interface BrandProduct {
  name: string;
  description: string;
}

export interface BrandProfile {
  id: string;
  url: string;
  brandName: string;
  tagline: string;
  industry: string;
  description: string;
  audience: string;
  voice: string;
  archetype: string;
  colors: BrandColors;
  fonts: BrandFonts;
  logoUrl?: string;
  imageAssetUrl?: string;
  products: BrandProduct[];
  valueProps: string[];
  competitors: string[];
  source: 'firecrawl' | 'exa' | 'browser';
  scrapedAt: string;
  // browser crawl: the site's pages, images and styles, kept on disk beside the profile
  crawlVersion?: number;
  crawlFile?: string;
  proofPoints?: string[];
  logoKind?: 'mark' | 'lockup';
  pagesCrawled?: string[];
}

export interface ClarifyQuestion {
  id: string;
  question: string;
  why: string;
  suggestions: string[];
}
