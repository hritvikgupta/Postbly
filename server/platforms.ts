import puppeteer from 'puppeteer';

// Platform defaults for slide sizes and caption limits.
export const PLATFORM_SPECS: Record<string, {
  name: string;
  ratio: string;
  maxChars: number;
  maxHashtags?: number;
}> = {
  linkedin: { name: 'LinkedIn carousel document', ratio: '4:5', maxChars: 3000 },
  twitter: { name: 'X/Twitter post', ratio: '16:9', maxChars: 280 },
  instagram: { name: 'Instagram feed', ratio: '4:5', maxChars: 2200, maxHashtags: 30 },
  facebook: { name: 'Facebook feed', ratio: '1:1', maxChars: 63206 },
};

export const launchBrowser = () => puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
