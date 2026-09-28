import puppeteer from 'puppeteer';

// The sizes each platform gets; the ratio goes into the slide prompt.
export const PLATFORM_SPECS: Record<string, { name: string; ratio: string }> = {
  linkedin: { name: 'LinkedIn carousel document', ratio: '4:5' },
  twitter: { name: 'X/Twitter post', ratio: '16:9' },
  instagram: { name: 'Instagram feed', ratio: '4:5' },
  facebook: { name: 'Facebook feed', ratio: '1:1' },
};

export const launchBrowser = () => puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
