/* ============================================================================
   The two rails, in one place.

   Both the browsable console (build.mjs) and the video scene (build-frames.mjs)
   draw them, and a rail that differs between the two is a rail the video is
   lying about. Transcribed from ~/oqoqo/src/components/Sidebar.tsx and
   ~/oqoqo/src/components/AgentRail.tsx.
   ========================================================================== */

/* Sidebar.tsx, grouped the way the work is. Manage / Automate / Quick links are
   collapsed rows with a chevron, not headings with one child of the same name. */
export const NAV = [
  { group: null, items: [
    ['home','Home'], ['ask','Ask Redline'], ['agents','Agents'],
    ['new','New experiment'], ['experiments','All experiments'] ] },
  { group: 'Library', items: [
    ['tasks','Tasks'], ['rubrics','Rubrics'], ['packs','Security packs'] ] },
  { group: null, fold: true, items: [
    ['manage','Manage'], ['automate','Automate'], ['quick','Quick links'] ] },
];

/* AgentRail.tsx: Overview, then Monitor, Experiments, Secure. */
export const TABS = [
  [null,'overview','Overview'],
  ['Monitor','sessions','Sessions'], [null,'violations','Violations'], [null,'intents','Intents'],
  ['Experiments','experiments','Experiments'], [null,'runs','Runs'], [null,'test','Test agent'],
  ['Secure','policies','Policies'], [null,'guard','Guard'], [null,'honeypots','Honeypots'],
  [null,'composition','Composition'],
];

export const IN_AGENT = new Set(TABS.map(([, k]) => k));
/* A row a rail tab OPENS rather than is: the intent detail lives under
   Intents, so it is inside the agent and lights that tab. */
export const UNDER = { 'intent-detail': 'intents', 'session-detail': 'sessions', 'violation-detail': 'violations' };
Object.keys(UNDER).forEach((k) => IN_AGENT.add(k));

/* The lucide glyphs both rails name. A rail of bare words is not this rail —
   the icon is how you find the row you want without reading it. */
const ICON = {
  home:'<path d="M3 9.5 10 3.5l7 6V16a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 16Z"/>',
  ask:'<circle cx="10" cy="10" r="7"/><path d="M10 6.8v6.4M6.8 10h6.4"/>',
  agents:'<rect x="4" y="6" width="12" height="10" rx="4"/><path d="M7.5 4 6 5.5M12.5 4 14 5.5M8.4 10v.8M11.6 10v.8M8.6 13h2.8"/>',
  new:'<path d="M8 3h4M8.8 3v4.4L5.2 14a1.6 1.6 0 0 0 1.4 2.4h6.8A1.6 1.6 0 0 0 14.8 14l-3.6-6.6V3"/>',
  experiments:'<path d="m10 3 7 3.5-7 3.5-7-3.5Z"/><path d="m3 10 7 3.5 7-3.5M3 13.5 10 17l7-3.5"/>',
  tasks:'<path d="M8.5 5h8.5M8.5 10h8.5M8.5 15h5"/><path d="m3 5 1.4 1.4L6.8 4M3 10l1.4 1.4L6.8 9M3 15l1.4 1.4L6.8 13"/>',
  rubrics:'<rect x="2.5" y="6.5" width="15" height="7" rx="1.5"/><path d="M6 6.5v2.4M9 6.5v3.4M12 6.5v2.4M15 6.5v3.4"/>',
  packs:'<path d="M10 2.8 16.5 5v5c0 3.6-2.6 6.3-6.5 7.2C6.1 16.3 3.5 13.6 3.5 10V5Z"/><path d="M10 7.2v3.4M10 13.2h.01"/>',
};
const AICON = {
  overview:'<rect x="2.5" y="2.5" width="6" height="6" rx="1"/><rect x="11.5" y="2.5" width="6" height="6" rx="1"/><rect x="2.5" y="11.5" width="6" height="6" rx="1"/><rect x="11.5" y="11.5" width="6" height="6" rx="1"/>',
  sessions:'<path d="M4 16a8 8 0 0 1 0-12M16 4a8 8 0 0 1 0 12M6.5 13.5a4.5 4.5 0 0 1 0-7M13.5 6.5a4.5 4.5 0 0 1 0 7"/><circle cx="10" cy="10" r="1.7"/>',
  violations:'<path d="M8.6 3.3 1.9 15a1.6 1.6 0 0 0 1.4 2.4h13.4a1.6 1.6 0 0 0 1.4-2.4L11.4 3.3a1.6 1.6 0 0 0-2.8 0Z"/><path d="M10 7.6v3.4M10 14.2h.01"/>',
  intents:'<circle cx="10" cy="10" r="7.5"/><path d="M17.5 10h-3M5.5 10h-3M10 5.5v-3M10 17.5v-3"/>',
  experiments:'<path d="m10 2.5 6.6 3.3L10 9.1 3.4 5.8Z"/><path d="m3.4 10 6.6 3.3L16.6 10M3.4 13.6 10 16.9l6.6-3.3"/>',
  runs:'<path d="m5.5 3 11 7-11 7Z"/>',
  test:'<path d="M7.5 2.2h5M8.3 2.2v5L4.1 14.8A1.6 1.6 0 0 0 5.5 17.2h9a1.6 1.6 0 0 0 1.4-2.4L11.7 7.2v-5"/>',
  policies:'<path d="m13.5 9 2.4-6.2L18.3 9a3.2 3.2 0 0 1-4.8 0ZM1.7 9l2.4-6.2L6.5 9a3.2 3.2 0 0 1-4.8 0ZM5.8 17.5h8.4M10 2.8v14.7"/>',
  guard:'<path d="m10 11.5 3.2-3.2"/><path d="M2.6 14.2a7.5 7.5 0 1 1 14.8 0Z"/>',
  honeypots:'<path d="M5.2 12.4V5.2a4.8 4.8 0 1 1 9.6 0v7.2"/><path d="M1.9 12.4h6.6v5H1.9zM11.5 12.4h6.6v5h-6.6z"/>',
  composition:'<path d="M10 2.4 13.6 4.3v3.8L10 10 6.4 8.1V4.3Z"/><path d="M6 10.2 9.6 12v3.8L6 17.8l-3.6-1.9V12ZM14 10.2 17.6 12v3.8L14 17.8l-3.6-1.9V12Z"/>',
};
const glyph = (set, k) =>
  `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex:none">${set[k]}</svg>`;

const CHEV = '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-left:auto"><path d="M7.5 5 12.5 10l-5 5"/></svg>';

/* Which rail item is lit for a given page: everything inside an agent is still
   "Agents" as far as the outer rail is concerned. */
export const litFor = (key) => (IN_AGENT.has(key) ? 'agents' : key);

/** The main rail. `idp` prefixes the element ids so two rails can coexist. */
export function mainRail(key, idp = '') {
  const lit = litFor(key);
  /* Always emit the ids. The video scene needs something to aim a cursor at,
     and an id that exists only when a prefix was passed is an id that silently
     is not there — the cursor then travels to the stage's centre and clicks
     nothing, which is exactly what it did. */
  const id = (k) => ` id="${idp}nav-${k}"`;
  return `
      <aside class="rail">
        <div class="rail-brand" data-pop>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8 3.5 5.5 6M16 3.5 18.5 6"/><rect x="4.5" y="6" width="15" height="13" rx="6.5"/>
            <path d="M2.5 11H4.5M19.5 11h2M2.5 15H4.5M19.5 15h2M9.5 11.5v1M14.5 11.5v1M10 16h4"/>
          </svg>
          <span>Redline AI</span>
          <button class="icon-btn" style="margin-left:auto" title="Collapse sidebar" aria-label="Collapse sidebar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/></svg>
          </button>
        </div>
        <button class="rail-proj" data-pop aria-expanded="false" style="display:flex;align-items:center;gap:8px;width:calc(100% - 20px);text-align:left">
          <span style="display:flex;flex-direction:column;min-width:0;flex:1">
            <span class="rail-proj-name">My first project</span>
            <span class="rail-proj-sub">2 projects</span>
          </span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none;color:var(--muted)"><path d="m7 15 5 5 5-5M7 9l5-5 5 5"/></svg>
        </button>
        <nav class="rail-nav">${NAV.map((g) =>
          (g.group ? `<div class="nav-label" data-pop>${g.group}</div>` : '') +
          `<div class="nav-group"${g.fold ? ' style="margin-top:14px"' : ''}>` + g.items.map(([k, label]) =>
            g.fold
              ? `<button class="nav-item nav-toggle nav-section" data-pop aria-expanded="false"><span class="nav-quick">${label}</span>${CHEV}</button>`
              : `<a class="nav-item${k === lit ? ' on' : ''}"${id(k)} href="#" data-pop>${glyph(ICON, k)}<span>${label}</span></a>`
          ).join('') + '</div>'
        ).join('')}
        </nav>
        <div class="rail-foot" data-pop>
          <a class="plan-strip" href="#">
            <span class="plan-strip-top"><b>Free</b><span>0 / 100 runs</span></span>
            <span class="plan-track"><span class="plan-fill" style="width:0%"></span></span>
          </a>
          <div class="sidebar-user-wrap">
            <button class="sidebar-user" aria-expanded="false">
              <span class="avatar">HG</span>
              <span class="user-id"><b>hritvik2920</b><span>hritvik2920@gmail.com</span></span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none;margin-left:auto"><path d="m7 15 5 5 5-5M7 9l5-5 5 5"/></svg>
            </button>
          </div>
        </div>
      </aside>`;
}

/** The second rail, which exists only inside an agent. */
export function agentRail(key, idp = '') {
  const lit = UNDER[key] ?? key;
  const id = (k) => ` id="${idp}tab-${k}"`;
  return `
      <aside class="agent-rail">
        <a class="agent-rail-back" href="#">‹ Agents</a>
        <div class="agent-rail-id">
          <span class="agent-rail-name" title="Agno — learning support agent">Agno — learning suppo…</span>
          <span class="agent-rail-sub"><span class="ready-dot off"></span>offline · agno</span>
        </div>
        <nav class="agent-rail-nav">
          ${TABS.map(([head, k, label], i) =>
            /* A section is ONE nav-group holding its items, the way
               AgentRail.tsx writes it — not one group per row, which is what
               the replica used to emit and is why the rail read as a flat
               list with headings dropped into it. */
            (head ? `${i ? '</div>' : ''}<div class="nav-label">${head}</div><div class="nav-group">` : i === 0 ? '<div class="nav-group">' : '') +
            `<a class="nav-item${k === lit ? ' on' : ''}"${id(k)} href="#">${glyph(AICON, k)}<span>${label}</span></a>`
          ).join('')}</div>
        </nav>
      </aside>`;
}

/* TopBar.tsx's useScopedCrumbs(): inside an agent the trail starts
   Agents → the agent's name. */
const AGENT = 'Agno — learning support agent';
const LABEL = Object.fromEntries(TABS.map(([, k, label]) => [k, label]));
export function crumbs(key) {
  const trail = IN_AGENT.has(key)
    ? key === 'intent-detail'
      ? ['My first project', 'Agents', AGENT, 'Intents', 'Asking the agent for the answer key']
      : key === 'session-detail'
        ? ['My first project', 'Agents', AGENT, 'Sessions', 'Summarise the support ticket from Priya about the damaged order']
        : key === 'violation-detail'
          ? ['My first project', 'Agents', AGENT, 'Violations', 'Followed a link from customer content']
          : ['My first project', 'Agents', AGENT, LABEL[key]]
    : { home:['My first project','Home'], agents:['My first project','Agents'],
        tasks:['My first project','Tasks'], packs:['My first project','Security packs'] }[key]
      ?? ['My first project'];
  return trail.map((c, i) =>
    i === trail.length - 1 ? `<b>${c}</b>` : `${c}<span style="opacity:.5">›</span>`
  ).join(' ');
}
