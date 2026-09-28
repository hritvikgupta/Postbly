import { AsyncLocalStorage } from 'async_hooks';

const OR_URL = 'https://openrouter.ai/api/v1/chat/completions';

export const OR_TEXT_MODEL = process.env.OPENROUTER_TEXT_MODEL || 'google/gemini-3.8-flash';
export const OR_IMAGE_MODEL = process.env.OPENROUTER_IMAGE_MODEL || 'google/gemini-2.5-flash-image';

export function hasOpenRouterKey(): boolean {
  const key = process.env.OPENROUTER_API_KEY;
  return !!key && !key.includes('MY_');
}

// ---------- what the calls cost ----------
// OpenRouter reports each call's cost in USD (usage.cost); calls made inside withCost() add theirs to its total,
// so a post's real cost is known when it is made.
const costScope = new AsyncLocalStorage<{ usd: number; calls: number }>();

export function recordCost(data: { usage?: { cost?: number } }): void {
  const scope = costScope.getStore();
  const cost = Number(data?.usage?.cost);
  if (scope && Number.isFinite(cost)) {
    scope.usd += cost;
    scope.calls += 1;
  }
}

export async function withCost<T>(fn: () => Promise<T>): Promise<{ result: T; usd: number; calls: number }> {
  const scope = { usd: 0, calls: 0 };
  const result = await costScope.run(scope, fn);
  return { result, usd: scope.usd, calls: scope.calls };
}

type OrPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

interface OrMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | OrPart[];
}

// Extra user-message parts after the prompt: a string is a text part, { image } is an image.
export type PromptPart = string | { image: string };

interface OrChatBody {
  model: string;
  messages: OrMessage[];
  modalities?: string[];
  response_format?: Record<string, unknown>;
  max_tokens?: number;
  reasoning?: { effort: string };
}

interface OrImagePart {
  type: 'image_url' | 'text';
  image_url?: { url: string };
}

async function orChat(body: OrChatBody): Promise<{ content: string; images: OrImagePart[] }> {
  const res = await fetch(OR_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Postbly',
    },
    body: JSON.stringify({ ...body, usage: { include: true } }),
    signal: AbortSignal.timeout(180000),
  });
  const data = await res.json();
  recordCost(data);
  if (!res.ok || data.error) {
    throw new Error(`OpenRouter ${body.model} failed: ${data.error?.message || res.status}`);
  }
  const message = data.choices?.[0]?.message || {};
  return { content: message.content || '', images: message.images || [] };
}

type GenaiType = string | string[];

export function genaiToJsonSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'type') {
      const t: GenaiType = v as GenaiType;
      out.type = Array.isArray(t) ? t.map((x) => String(x).toLowerCase()) : String(t).toLowerCase();
    } else if (k === 'properties' && v && typeof v === 'object') {
      out.properties = Object.fromEntries(
        Object.entries(v as Record<string, Record<string, unknown>>).map(([pk, pv]) => [
          pk,
          genaiToJsonSchema(pv),
        ])
      );
    } else if (k === 'items' && v && typeof v === 'object') {
      out.items = genaiToJsonSchema(v as Record<string, unknown>);
    } else if (k === 'enum') {
      out.enum = v;
    } else if (k === 'required') {
      out.required = v;
    } else if (k === 'description') {
      out.description = v;
    }
  }
  return out;
}

export async function orJson<T>(args: {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  model?: string;
  parts?: PromptPart[];
  /** OpenRouter reasoning effort ('low', 'medium', 'high'); the model's default when omitted */
  reasoning?: string;
}): Promise<T> {
  const user: string | OrPart[] = args.parts?.length
    ? [
        { type: 'text', text: args.prompt },
        ...args.parts.map((p): OrPart => (typeof p === 'string' ? { type: 'text', text: p } : { type: 'image_url', image_url: { url: p.image } })),
      ]
    : args.prompt;
  // The model occasionally answers with empty or cut-off JSON; one more attempt is taken before failing.
  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { content } = await orChat({
      model: args.model || OR_TEXT_MODEL,
      messages: [
        { role: 'system', content: args.system },
        { role: 'user', content: user },
      ],
      ...(args.reasoning ? { reasoning: { effort: args.reasoning } } : {}),
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'response',
          strict: false,
          schema: genaiToJsonSchema(args.schema),
        },
      },
    });
    const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
    try {
      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastErr = err as Error;
      console.warn(`orJson attempt ${attempt}/2: unparseable response (${content.length} chars): ${lastErr.message}`);
    }
  }
  throw lastErr;
}

export async function orImage(args: {
  system: string;
  prompt: string;
  model?: string;
}): Promise<{ dataUrl: string; model: string }> {
  const { images } = await orChat({
    model: args.model || OR_IMAGE_MODEL,
    messages: [
      { role: 'system', content: args.system },
      { role: 'user', content: args.prompt },
    ],
    modalities: ['image', 'text'],
  });
  const first = images.find((i) => i.type === 'image_url' && i.image_url?.url);
  if (!first?.image_url?.url) {
    throw new Error(`OpenRouter image model returned no image (model ${args.model || OR_IMAGE_MODEL})`);
  }
  return { dataUrl: first.image_url.url, model: args.model || OR_IMAGE_MODEL };
}
