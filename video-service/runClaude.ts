import { spawn } from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';

// Runs Claude Code headless in one video's folder, the way Agentline's harness adapter does it:
//   claude -p --output-format stream-json --verbose --include-partial-messages
// One job = one process = one Claude session. Its stream is logged to the job's claude.log, and
// each tool call it starts is reported as a one-line label (the job's progress).
//
// Permissions: dontAsk, so anything not on the allow-list below is refused, never prompted.
// It may read and write files in its folder, use its skills, and run HyperFrames, node scripts and ffmpeg.
const TOOLS = 'Read,Write,Edit,Glob,Grep,Skill,Bash';
const ALLOWED = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Skill', 'Bash(npx hyperframes:*)', 'Bash(npx --yes hyperframes:*)', 'Bash(npx hyperframes@*)', 'Bash(node:*)', 'Bash(ffmpeg:*)', 'Bash(ffprobe:*)', 'Bash(ls:*)'];

// The CLI must not inherit this process's own Claude/Anthropic settings; it gets only the service's credential.
function cleanEnv(extra: Record<string, string>) {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/^(CLAUDE|ANTHROPIC_)/.test(k)) env[k] = v;
  return { ...env, ...extra };
}

// A step's line: its name and the most telling short value of its input (a description, path, command…).
function labelOf(name: string, input: unknown) {
  if (!input || typeof input !== 'object') return name;
  const o = input as Record<string, unknown>;
  const pick = [o.description, o.command, o.file_path, o.skill, ...Object.values(o)].find((v): v is string => typeof v === 'string' && v.trim().length > 0);
  if (!pick) return name;
  const one = pick.trim().split('\n')[0];
  return `${name} · ${one.length > 90 ? one.slice(0, 89) + '…' : one}`;
}

export type RunResult = { ok: boolean; error?: string };

export function runClaude(opts: {
  cwd: string;
  prompt: string;
  model: string;
  sessionId: string;
  env: Record<string, string>;
  log: string;
  timeoutMs: number;
  onStep: (label: string) => void;
}): Promise<RunResult> {
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode',
    'dontAsk',
    '--tools',
    TOOLS,
    '--allowedTools',
    ...ALLOWED,
    '--model',
    opts.model,
    '--session-id',
    opts.sessionId,
  ];
  return new Promise((resolve) => {
    const log = fs.createWriteStream(opts.log, { flags: 'a' });
    const child = spawn('claude', args, { cwd: opts.cwd, env: cleanEnv(opts.env), stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.end(opts.prompt);
    const timer = setTimeout(() => {
      log.write(`\n[timed out after ${Math.round(opts.timeoutMs / 60000)} min]\n`);
      child.kill('SIGTERM');
    }, opts.timeoutMs);

    let stderr = '';
    let spawnError = '';
    child.stderr.on('data', (d: Buffer) => {
      log.write(d);
      stderr = (stderr + d.toString()).slice(-4000);
    });
    child.on('error', (e: NodeJS.ErrnoException) => {
      spawnError = e.code === 'ENOENT' ? 'Claude Code (the claude CLI) is not installed on the video service' : e.message;
    });

    // tool inputs stream in pieces, by content block index
    const open = new Map<number, { name: string; json: string }>();
    let result: { error?: string } | null = null;
    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      log.write(line + '\n');
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line);
      } catch {
        return;
      }
      if (ev.type === 'stream_event') {
        const se = (ev.event ?? {}) as { type?: string; index?: number; content_block?: { type?: string; name?: string }; delta?: { type?: string; partial_json?: string } };
        if (se.type === 'content_block_start' && se.content_block?.type === 'tool_use') open.set(se.index ?? -1, { name: String(se.content_block.name ?? 'tool'), json: '' });
        else if (se.type === 'content_block_delta' && se.delta?.type === 'input_json_delta') {
          const t = open.get(se.index ?? -1);
          if (t) t.json += se.delta.partial_json ?? '';
        } else if (se.type === 'content_block_stop') {
          const t = open.get(se.index ?? -1);
          if (!t) return;
          open.delete(se.index ?? -1);
          let input: unknown = {};
          try {
            input = t.json ? JSON.parse(t.json) : {};
          } catch {
            input = {};
          }
          opts.onStep(labelOf(t.name, input));
        }
      } else if (ev.type === 'result') {
        result = ev.is_error ? { error: String(ev.result ?? ev.subtype ?? 'Claude Code reported an error') } : {};
      }
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      log.end();
      const error = spawnError || result?.error || (!result ? stderr.trim().split('\n').pop() || `claude exited (${code})` : undefined);
      resolve({ ok: !error, error });
    });
  });
}
