import crypto from "node:crypto";
import { HttpError } from "./httpError";

// CONNECTING A CLAUDE SUBSCRIPTION, the way Claude Code itself does it when it has no local callback
// (same flow as Worklone's server/cloud-agent2/claudeOauth.ts):
//   1. open claude.ai/oauth/authorize with a PKCE challenge; the redirect is Anthropic's own hosted page
//   2. that page shows the user a code "<code>#<state>"; they paste it back into Postbly
//   3. we check the state and exchange code + verifier for an access and refresh token
// `user:inference` is the scope that lets the token run Claude Code on the person's own plan.

const CLIENT_ID = "9d1c250a-e61b-44d9-88ed-5944d1962f5e"; // Claude Code's public client (no secret, so PKCE)
const AUTHORIZE = "https://claude.ai/oauth/authorize";
const REDIRECT = "https://console.anthropic.com/oauth/code/callback";
const SCOPE = "org:create_api_key user:profile user:inference";
const TOKEN_URLS = ["https://console.anthropic.com/v1/oauth/token", "https://platform.claude.com/v1/oauth/token"];

export type ClaudeTokens = { accessToken: string; refreshToken: string; expiresAt: number };

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Flows in progress, by flow id. In memory: the verifier is the secret half of PKCE.
const pending = new Map<string, { verifier: string; state: string; at: number }>();
const TTL_MS = 15 * 60_000;

export function startFlow() {
  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());
  const state = crypto.randomBytes(16).toString("hex"); // hex: claude.ai rejects "-" and "_" in state
  const flowId = crypto.randomBytes(12).toString("hex");
  pending.set(flowId, { verifier, state, at: Date.now() });
  const q = new URLSearchParams({
    code: "true",
    client_id: CLIENT_ID,
    response_type: "code",
    redirect_uri: REDIRECT,
    scope: SCOPE,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
  });
  return { flowId, url: `${AUTHORIZE}?${q}` };
}

async function exchange(body: Record<string, string>): Promise<ClaudeTokens> {
  let last = "";
  for (const url of TOKEN_URLS) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.status === 404) {
      last = `${url} → 404`;
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new HttpError(400, `Anthropic refused the code (${res.status}): ${text.slice(0, 200)}`);
    const json = JSON.parse(text) as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!json.access_token) throw new HttpError(502, "Anthropic returned no access token");
    return { accessToken: json.access_token, refreshToken: json.refresh_token ?? "", expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
  }
  throw new HttpError(502, `No Anthropic token endpoint answered (${last})`);
}

// What people paste: "code#state", just the code, or the whole callback URL.
function parsePasted(input: string): { code?: string; state?: string } {
  const v = input.trim();
  try {
    const u = new URL(v);
    return { code: u.searchParams.get("code") ?? undefined, state: u.searchParams.get("state") ?? undefined };
  } catch {
    /* not a URL */
  }
  if (v.includes("#")) {
    const [code, state] = v.split("#", 2);
    return { code, state };
  }
  return { code: v || undefined };
}

export async function finishFlow(flowId: string, pasted: string): Promise<ClaudeTokens> {
  const flow = pending.get(flowId);
  if (!flow || Date.now() - flow.at > TTL_MS) {
    pending.delete(flowId);
    throw new HttpError(410, "That approval expired. Start connecting again.");
  }
  const { code, state } = parsePasted(pasted);
  if (!code) throw new HttpError(400, "Paste the whole code, including the part after the # sign.");
  if (state && state !== flow.state) throw new HttpError(400, "That code belongs to a different approval. Start again.");
  const tokens = await exchange({
    grant_type: "authorization_code",
    code,
    state: flow.state,
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    code_verifier: flow.verifier,
  });
  pending.delete(flowId);
  return tokens;
}

export const refresh = (refreshToken: string) => exchange({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: CLIENT_ID });
