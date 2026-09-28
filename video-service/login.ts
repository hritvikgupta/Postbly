import readline from 'node:readline/promises';

// Connects a Claude subscription to the video service (Agentline's flow): open the approval page,
// paste the code it shows. The service must be running. With --api-key, paste an Anthropic API key instead.
const BASE = process.env.VIDEO_SERVICE_URL || 'http://localhost:9000';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const post = async (p: string, body: unknown) => {
  const res = await fetch(`${BASE}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(json.error));
  return json;
};
if (process.argv.includes('--api-key')) {
  console.log(await post('/auth/finish', { apiKey: await rl.question('Anthropic API key: ') }));
} else {
  const { flowId, url } = (await post('/auth/start', {})) as { flowId: string; url: string };
  console.log(`\nOpen this page, approve, and paste the code it shows:\n\n${url}\n`);
  console.log(await post('/auth/finish', { flowId, code: await rl.question('Code: ') }));
}
rl.close();
