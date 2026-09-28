import { spawn } from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';

// Runs Prime Agent (~/Downloads/prime-agent) headless in one video's folder:
//   prime-agent.sh -p --mode json --cwd <job> --provider openrouter --model <m> --thinking <level>
// One job = one process = one Prime session, saved in the job folder. Its event stream is logged to
// prime.log, and each tool call it starts is reported as a one-line label (the job's progress).
// The launcher runs Prime from source with tsx, so the process itself must start in Prime's repo.

export const PRIME_DIR = process.env.PRIME_AGENT_DIR || path.join(process.env.HOME || '', 'Downloads', 'prime-agent');

// A step's line: the tool and the first telling line of its input (Prime's tool is a Python REPL).
function labelOf(name: string, args: unknown) {
  const o = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>;
  const text = [o.description, o.code, o.command, o.path, ...Object.values(o)].find((v): v is string => typeof v === 'string' && v.trim().length > 0);
  if (!text) return name;
  const line = text.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('import ') && !l.startsWith('#')) || text.trim().split('\n')[0];
  return `${name} · ${line.length > 90 ? line.slice(0, 89) + '…' : line}`;
}

export type RunResult = { ok: boolean; error?: string };

export function runPrime(opts: {
  cwd: string;
  prompt: string;
  model: string;
  thinking: string;
  skills: string[];
  env: Record<string, string>;
  log: string;
  timeoutMs: number;
  onStep: (label: string) => void;
}): Promise<RunResult> {
  const args = [
    '-p',
    '--mode',
    'json',
    '--cwd',
    opts.cwd,
    '--session-dir',
    path.join(opts.cwd, '.prime-session'),
    '--provider',
    'openrouter',
    '--model',
    opts.model,
    '--thinking',
    opts.thinking,
    '--no-skills',
    ...opts.skills.flatMap((s) => ['--skill', s]),
    '--',
    opts.prompt,
  ];
  return new Promise((resolve) => {
    const log = fs.createWriteStream(opts.log, { flags: 'a' });
    const child = spawn(path.join(PRIME_DIR, 'prime-agent.sh'), args, { cwd: PRIME_DIR, env: { ...process.env, ...opts.env }, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      log.write(`\n[timed out after ${Math.round(opts.timeoutMs / 60000)} min]\n`);
      child.kill('SIGTERM');
    }, opts.timeoutMs);

    let stderr = '';
    let spawnError = '';
    let ended = false;
    let lastError = '';
    child.stderr.on('data', (d: Buffer) => {
      log.write(d);
      stderr = (stderr + d.toString()).slice(-4000);
    });
    child.on('error', (e) => (spawnError = `Prime Agent could not start (${PRIME_DIR}): ${e.message}`));

    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      log.write(line + '\n');
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line);
      } catch {
        return;
      }
      if (ev.type === 'tool_execution_start') opts.onStep(labelOf(String(ev.toolName ?? 'tool'), ev.args));
      else if (ev.type === 'message_end') {
        const m = (ev.message ?? {}) as { role?: string; stopReason?: string; errorMessage?: string };
        if (m.role === 'assistant' && (m.stopReason === 'error' || m.stopReason === 'aborted')) lastError = m.errorMessage || `Prime stopped (${m.stopReason})`;
        else if (m.role === 'assistant') lastError = '';
      } else if (ev.type === 'agent_end') ended = true;
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      log.end();
      const error = spawnError || lastError || (!ended ? stderr.trim().split('\n').pop() || `prime-agent exited (${code})` : undefined);
      resolve({ ok: !error, error });
    });
  });
}
