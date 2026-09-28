/* Assemble console.html from shell.template.html + every page in pages/.
   Page order follows NAV. Run: node build.mjs */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const ORDER = ['overview','metrics','search','leaderboard','skills','traffic','chat','evals','prompts','settings','billing'];
const shell = readFileSync('shell.template.html','utf8');
const parts = [];
for (const k of ORDER) {
  const f = `pages/${k}.html`;
  if (existsSync(f)) parts.push(readFileSync(f,'utf8'));
  else parts.push(`<section class="page" data-page="${k}"><div class="card" style="padding:20px 22px"><div style="font-size:17px;font-weight:500">Not rebuilt yet</div><div style="font-size:14.5px;color:var(--muted2);margin-top:5px">This page has no HTML replica on disk.</div></div></section>`);
}
writeFileSync('console.html', shell.replace('<!--PAGES-->', parts.join('\n')));
console.log(`console.html · ${ORDER.filter(k=>existsSync(`pages/${k}.html`)).length}/${ORDER.length} pages rebuilt`);
