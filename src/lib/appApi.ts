// The browser side of /api/app (server/api.ts).

export type Platform = 'linkedin' | 'instagram' | 'twitter' | 'facebook' | 'video';
export const PLATFORMS: Array<{ id: Platform; label: string }> = [
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'twitter', label: 'X' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'video', label: 'Video 16:9' },
];

// Post sizes the composer offers; '' keeps each platform's own size.
export type Size = '' | '4:5' | '1:1' | '16:9' | '9:16';
export const SIZES: Array<{ id: Size; label: string }> = [
  { id: '', label: 'Platform size' },
  { id: '4:5', label: 'Portrait 4:5' },
  { id: '1:1', label: 'Square 1:1' },
  { id: '16:9', label: 'Landscape 16:9' },
  { id: '9:16', label: 'Story 9:16' },
];

export interface BrandSummary {
  id: string;
  name: string;
  domain: string;
  logoUrl: string | null;
  colors: { primary: string; secondary: string; accent: string; background: string; text: string };
}

export interface BrandSlot {
  slot: number;
  status: 'none' | 'learning' | 'ready' | 'error';
  name: string;
  domain: string;
  logoUrl: string | null;
  /** false when the plan no longer includes this brand */
  included: boolean;
}

export interface Settings {
  websiteUrl: string;
  brandStatus: 'none' | 'learning' | 'ready' | 'error';
  brandError: string;
  brand: BrandSummary | null;
  activeSlot: number;
  plan: { id: 'pro' | 'max'; name: string; brands: number };
  brands: BrandSlot[];
}

// One of the brand's social accounts (connected through Composio).
export interface SocialAccount {
  toolkit: 'linkedin' | 'twitter' | 'instagram' | 'facebook';
  name: string;
  connected: boolean;
  status: string | null;
}

export interface PlanInfo {
  id: 'pro' | 'max';
  name: string;
  price: number;
  credits: number;
  brands: number;
}

// The account as the billing page shows it: plans and credits only.
export interface Account {
  plan: PlanInfo;
  credits: { left: number; available: number; monthly: number };
  period: { start: string; end: string };
  plans: PlanInfo[];
  prices: { image: number; video: number };
  brands: { used: number; included: number };
  recent: Array<{ at: string; credits: number; what: string }>;
}

// The brand profile the posts are made from, as the user can correct it.
export interface BrandDetails {
  name: string;
  tagline: string;
  industry: string;
  description: string;
  audience: string;
  voice: string;
  colors: { primary: string; secondary: string; accent: string; background: string; text: string };
  fonts: { heading: string; body: string };
  logoUrl: string | null;
  logoKind: 'mark' | 'lockup' | null;
  products: Array<{ name: string; description: string }>;
  valueProps: string[];
  proofPoints: string[];
}

// What the crawl found on the site, to choose from.
export interface BrandFound {
  domain: string;
  pages: number;
  colors: Array<{ value: string; roles: string[] }>;
  fonts: string[];
  fontFaceCss: string;
  logos: Array<{ id: string; category: string; url: string }>;
  images: Array<{ id: string; category: string; description: string; url: string }>;
}

export type BrandUpdate = Partial<Omit<BrandDetails, 'logoUrl'>> & { logoAssetId?: string; logoDataUrl?: string };

export interface Session {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface PostCard {
  id: string;
  createdAt: string;
  format: string;
  slides: number;
  caption: string;
  headlines: string[];
  sells: boolean;
  brief: string | null;
  why: string | null;
  sessionId: string | null;
  images: Partial<Record<Platform, string[]>>;
}

export interface LibraryPost extends PostCard {
  brand: BrandSummary;
  source: 'chat' | 'plan' | 'deck';
}

/** A post being made: the story's headlines once written, and each slide's image as it is drawn. */
export interface Progress {
  /** writing/drawing: an image post; video: the video agent at work */
  stage: 'writing' | 'drawing' | 'video';
  videoLabel?: string;
  percent?: number | null;
  headlines: string[];
  platforms: string[];
  images: Partial<Record<Platform, string[]>>;
  /** the size chosen in the composer, when one was */
  ratio?: string;
}

// The picture that stands for a post on a platform: a video's poster frame
// (its files are [mp4, poster]), or the first slide.
export function thumbOf(post: { images: Partial<Record<Platform, string[]>> }, platform: Platform): string | undefined {
  const files = post.images[platform] || [];
  return platform === 'video' ? files.find((f) => !f.endsWith('.mp4')) : files[0];
}

// A screenshot of the brand's own product, uploaded for videos; used once approved.
export interface ProductScreen {
  id: string;
  url: string;
  label: string;
  width: number;
  height: number;
  approved: boolean;
  position: number;
  targets: Array<{ id: string; kind: string; text: string }>;
}

export type TimelineItem =
  | { id: string; kind: 'user'; text: string; platform?: string; size?: string }
  | { id: string; kind: 'assistant'; text: string }
  | { id: string; kind: 'reasoning'; text: string }
  | {
      id: string;
      kind: 'tool';
      callId: string;
      name: string;
      label: string;
      input?: unknown;
      output?: unknown;
      state: 'running' | 'done' | 'error';
      startedAt?: number;
      endedAt?: number;
      progress?: Progress;
    }
  | { id: string; kind: 'post'; post: PostCard }
  | { id: string; kind: 'screens'; note: string }
  | { id: string; kind: 'error'; text: string };

export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'reasoning'; text: string }
  | { type: 'tool'; id: string; name: string; label: string; input: unknown; at: number }
  | { type: 'tool-result'; id: string; output: unknown; state: 'done' | 'error'; at: number }
  | { type: 'progress'; id: string; progress: Progress }
  | { type: 'post'; post: PostCard }
  | { type: 'screens'; note: string }
  | { type: 'error'; text: string }
  | { type: 'done' };

const BASE = '/api/app';

async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export type AuthUser = { id: string; email: string; name: string | null; picture: string | null };

/** The signed-in user (Google sign-in, server/auth.ts), or null when nobody is signed in. */
export async function me(): Promise<AuthUser | null> {
  const r = await fetch('/api/auth/me');
  if (r.status === 401) return null;
  return (await json<{ user: AuthUser }>(r)).user;
}

export const logout = () => fetch('/api/auth/logout', { method: 'POST' }).then((r) => json<{ ok: boolean }>(r));

export const api = {
  settings: () => fetch(`${BASE}/settings`).then((r) => json<Settings>(r)),
  setWebsite: (url: string) =>
    fetch(`${BASE}/settings/website`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) }).then((r) =>
      json<{ ok: boolean }>(r)
    ),
  addBrand: () => fetch(`${BASE}/brands`, { method: 'POST' }).then((r) => json<{ ok: boolean; slot: number }>(r)),
  switchBrand: (slot: number) =>
    fetch(`${BASE}/brands/active`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slot }) }).then((r) => json<{ ok: boolean }>(r)),
  account: () => fetch(`${BASE}/account`).then((r) => json<Account>(r)),
  socialAccounts: () => fetch(`${BASE}/social/accounts`).then((r) => json<{ accounts: SocialAccount[] }>(r)),
  socialConnect: (toolkit: string) =>
    fetch(`${BASE}/social/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toolkit }) }).then((r) => json<{ url: string }>(r)),
  socialDisconnect: (toolkit: string) => fetch(`${BASE}/social/${toolkit}`, { method: 'DELETE' }).then((r) => json<{ ok: boolean }>(r)),
  setPlan: (plan: 'pro' | 'max') =>
    fetch(`${BASE}/account/plan`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan }) }).then((r) => json<{ ok: boolean }>(r)),
  brand: () => fetch(`${BASE}/brand`).then((r) => json<{ brand: BrandDetails; found: BrandFound }>(r)),
  updateBrand: (update: BrandUpdate) =>
    fetch(`${BASE}/brand`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(update) }).then((r) =>
      json<{ ok: boolean }>(r)
    ),
  screens: () => fetch(`${BASE}/screens`).then((r) => json<{ screens: ProductScreen[] }>(r)),
  uploadScreen: (dataUrl: string) =>
    fetch(`${BASE}/screens`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl }) }).then((r) =>
      json<{ screen: ProductScreen }>(r)
    ),
  updateScreen: (id: string, patch: { label?: string; approved?: boolean }) =>
    fetch(`${BASE}/screens/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }).then((r) =>
      json<{ screen: ProductScreen }>(r)
    ),
  deleteScreen: (id: string) => fetch(`${BASE}/screens/${id}`, { method: 'DELETE' }).then((r) => json<{ ok: boolean }>(r)),
  sessions: () => fetch(`${BASE}/sessions`).then((r) => json<{ sessions: Session[] }>(r)),
  newSession: () => fetch(`${BASE}/sessions`, { method: 'POST' }).then((r) => json<{ session: Session }>(r)),
  deleteSession: (id: string) => fetch(`${BASE}/sessions/${id}`, { method: 'DELETE' }).then((r) => json<{ ok: boolean }>(r)),
  session: (id: string) =>
    fetch(`${BASE}/sessions/${id}`).then((r) =>
      json<{ session: Session; busy: boolean; videos?: number; timeline: Array<{ id: number; kind: TimelineItem['kind']; data: Record<string, unknown> }> }>(r)
    ),
  posts: () => fetch(`${BASE}/posts`).then((r) => json<{ posts: PostCard[] }>(r)),
  library: () => fetch(`${BASE}/library`).then((r) => json<{ posts: LibraryPost[] }>(r)),
  credits: () => fetch(`${BASE}/credits`).then((r) => json<{ balance: number; prices: { image: number; video: number } }>(r)),
  contentPlans: () => fetch(`${BASE}/content-plans`).then((r) => json<{ plans: ContentPlan[] }>(r)),

  // One chat turn: the server streams events until the turn is done.
  async send(sessionId: string, text: string, platform: string, size: string, onEvent: (e: ChatEvent) => void): Promise<void> {
    const res = await fetch(`${BASE}/sessions/${sessionId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, platform, size }),
    });
    if (!res.ok || !res.body) {
      await json(res);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut: number;
      while ((cut = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const data = block
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trimStart())
          .join('\n');
        if (data) onEvent(JSON.parse(data) as ChatEvent);
      }
    }
  },
};

// Stored timeline rows → the items the chat shows.
export function toItems(rows: Array<{ id: number; kind: TimelineItem['kind']; data: Record<string, unknown> }>, live = false): TimelineItem[] {
  return rows.map((r) => {
    const id = `t${r.id}`;
    switch (r.kind) {
      case 'user':
        return { id, kind: 'user', text: String(r.data.text ?? ''), platform: String(r.data.platform ?? ''), size: String(r.data.size ?? '') };
      case 'assistant':
        return { id, kind: 'assistant', text: String(r.data.text ?? '') };
      case 'tool':
        return {
          id,
          kind: 'tool',
          callId: String(r.data.callId ?? id),
          name: String(r.data.name ?? ''),
          label: String(r.data.label ?? ''),
          input: r.data.input,
          output: r.data.output,
          // a stored call that never returned belongs to a turn that is over,
          // unless the turn is still going
          state: r.data.state === 'error' ? 'error' : live && r.data.state === 'running' ? 'running' : 'done',
          startedAt: r.data.startedAt as number | undefined,
          endedAt: r.data.endedAt as number | undefined,
          progress: r.data.progress as Progress | undefined,
        };
      case 'post':
        return { id, kind: 'post', post: r.data as unknown as PostCard };
      case 'screens':
        return { id, kind: 'screens', note: String(r.data.note ?? '') };
      default:
        return { id, kind: 'error', text: String(r.data.text ?? '') };
    }
  });
}

// ---------- weekly content plans (server/contentPlan.ts) ----------
export type ContentPlanItem = {
  platform: string;
  kind: 'image' | 'carousel' | 'video';
  slides?: number;
  title: string;
  format: string;
  hook: string;
  framework: string;
  story: string;
  why: string;
  keywords: string[];
  hashtags: string[];
  sources: string[];
  time?: string;
  postId?: string;
  madeAt?: string;
};
export type ContentPlan = {
  weekStart: string;
  createdAt: string;
  updatedAt: string;
  storyline: string;
  why: string;
  pillars: string[];
  research: Array<{ title: string; url: string; date: string; angle: string }>;
  researchNote: string;
  keywords: Record<string, string[]>;
  hashtags: Record<string, string[]>;
  hashtagNote: string;
  days: Array<{ date: string; theme: string; items: ContentPlanItem[] }>;
};
