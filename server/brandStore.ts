import fs from 'fs';
import path from 'path';
import { BrandProfile } from '../src/types/brand';

const DATA_DIR = path.join(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'brands.json');

type Store = Record<string, BrandProfile>;

function load(): Store {
  try {
    return JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')) as Store;
  } catch {
    return {};
  }
}

function persist(store: Store): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2));
}

export function saveBrand(profile: BrandProfile): void {
  const store = load();
  store[profile.id] = profile;
  persist(store);
}

export function getBrand(id: string): BrandProfile | undefined {
  return load()[id];
}

export function listBrands(): BrandProfile[] {
  return Object.values(load()).sort((a, b) => b.scrapedAt.localeCompare(a.scrapedAt));
}
