/* Assemble console.html from shell.template.html + one page in pages/.
   Redline has two rails inside an agent, so the shell takes both as slots: a
   workspace page leaves the agent rail empty, an in-agent page fills it. The
   rails themselves come from rails.mjs, which the video scene also uses.
   Run: node build.mjs [page]   (default: overview) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { mainRail, agentRail, crumbs, IN_AGENT } from './rails.mjs';

const key = process.argv[2] ?? 'overview';
const file = `pages/${key}.html`;
if (!existsSync(file)) {
  console.error(`no replica at ${file} — write it against CONTRACT.md first`);
  process.exit(1);
}

const shell = readFileSync('shell.template.html', 'utf8');
writeFileSync('console.html', shell
  .replace('<!--MAIN-RAIL-->', mainRail(key))
  .replace('<!--AGENT-RAIL-->', IN_AGENT.has(key) ? agentRail(key) : '')
  .replace('<!--CRUMBS-->', crumbs(key))
  .replace('<!--PAGES-->', readFileSync(file, 'utf8')));
console.log(`console.html · ${key}${IN_AGENT.has(key) ? ' (inside the agent)' : ''}`);
