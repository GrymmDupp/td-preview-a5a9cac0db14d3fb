// The town outside the study window (t465u, t466u). VIEW ONLY: nothing out there can be tapped, named or linked.
// It grows as the traveler saves places (user_state 'saved', the app's favorites ribbon) and, behind those, the
// public places they have stamped. One building per place, its silhouette from the place's type, standing in a
// stable layout slot (study_town table) that fills from the middle outward. Homes are always the same generic house.
// Dreamlike on purpose: a too-large moon in tonight's real phase, mist, floating lanterns, leaning roofs, slow drift.
const KINDS = ['church', 'chapel', 'mansion', 'inn', 'lighthouse', 'school', 'jail', 'depot', 'cemetery', 'shop', 'cabin', 'farmhouse', 'house', 'tower', 'mill'];
export function kindOf(l, layer) {
  if (layer === 'cemetery') return 'cemetery';
  if (!l) return layer === 'trail' ? 'shop' : layer === 'marker' ? 'tower' : 'house';
  const t = `${l.name || ''} ${l.summary || ''} ${l.facts || ''}`.toLowerCase();
  const has = (re) => re.test(t);
  if (l.privateHome || l.private_home) return 'house';
  if (has(/lighthouse|\blight ?station|\blight keeper|\bisland light\b|\bpoint light\b|\bharbor light\b/)) return 'lighthouse';
  if (has(/cemetery|graveyard|burial ground|mausoleum/)) return 'cemetery';
  if (has(/cathedral|church|steeple|episcopal|methodist|baptist|lutheran|presbyterian|parish/)) return 'church';
  if (has(/chapel|chapter house|lodge hall|masonic|temple/)) return 'chapel';
  if (has(/prison|jail|penitentiary|asylum|sanatorium|reformatory/)) return 'jail';
  if (has(/depot|railroad|station|rail yard/)) return 'depot';
  if (has(/hotel|inn\b|tavern|b&b|bed and breakfast|saloon|brewing|brewery/)) return 'inn';
  if (has(/school|academy|college|seminary/)) return 'school';
  if (has(/mill\b|factory|works\b|foundry/)) return 'mill';
  if (has(/castle|mansion|manor|estate|villa/)) return 'mansion';
  if (has(/cabin|lodge|camp/)) return 'cabin';
  if (has(/farm|barn|homestead/)) return 'farmhouse';
  if (has(/theater|theatre|store|shop|bank|bar\b|restaurant|opera|block\b|commercial|prohibition/)) return 'shop';
  if (has(/tower|castle/)) return 'tower';
  return l.kind === 'house' ? 'house' : 'mansion';
}

// Slots, middle outward: front row first, then the back row, then the far hills. [x, baseline, scale, layer]
// Coordinates are in the window photo's 1024 x 576 space (the three panes span x 285-738).
const SLOTS = (() => {
  const out = [], front = [513, 474, 552, 440, 586, 372, 655, 330, 700, 304, 724, 410];
  const back = [492, 534, 455, 571, 352, 676, 390, 638, 318, 712, 420, 606];
  const far = [513, 470, 556, 340, 690, 430, 596, 300, 728, 380, 650];
  front.forEach((x) => out.push([x, 352, 1, 0])); back.forEach((x) => out.push([x, 318, 0.72, 1])); far.forEach((x) => out.push([x, 292, 0.5, 2]));
  return out;
})();
export const SLOT_COUNT = SLOTS.length;

// Assign stable slots: keep the ones already stored, give new places the lowest free slot, free the slots of places
// that are no longer saved or stamped. Returns { rows, added, removed } (rows: [{ place_id, slot, kind }]).
export function layout(stored, wanted) {
  const want = new Map(wanted.map((w) => [w.id, w])), rows = [], used = new Set(), removed = [], added = [];
  for (const r of stored) { if (want.has(r.place_id) && !used.has(r.slot) && r.slot < SLOT_COUNT) { rows.push({ place_id: r.place_id, slot: r.slot, kind: want.get(r.place_id).kind }); used.add(r.slot); } else removed.push(r.place_id); }
  for (const w of wanted) {
    if (rows.some((r) => r.place_id === w.id)) continue;
    let s = 0; while (used.has(s) && s < SLOT_COUNT) s++; if (s >= SLOT_COUNT) break;
    used.add(s); const r = { place_id: w.id, slot: s, kind: w.kind }; rows.push(r); added.push(r);
  }
  return { rows, added, removed };
}

const R = (n) => Math.round(n * 10) / 10;
function win(x, y, w, h, seed) { return `<rect class="lw${seed % 3 === 0 ? ' f' : ''}" x="${R(x)}" y="${R(y)}" width="${R(w)}" height="${R(h)}" style="--d:${(4 + (seed % 7))}s"/>`; }
function building(kind, seed, snow) {
  // drawn at scale 1 around x=0 with the base at y=0; ~20-36 wide
  const w = (x, y, ww, hh, k = 0) => win(x, y, ww, hh, seed + k);
  const cap = (d) => (snow ? `<path class="snow" d="${d}"/>` : '');
  const smoke = (x, y) => `<g class="smoke" transform="translate(${x} ${y})"><circle r="2"/><circle r="2.6" cx="1" cy="-4"/><circle r="3.2" cx="-1" cy="-9"/></g>`;
  switch (kind) {
    case 'church': return `<path d="M-12 0v-26l12-10 12 10v26z"/><path d="M-4-36v-14l4-16 4 16v14z"/>${cap('M-4-50l4-16 4 16z')}${w(-2, -46, 4, 6)}${w(-8, -20, 4, 8, 1)}${w(4, -20, 4, 8, 2)}<path class="lw" d="M-3 0v-9a3 3 0 0 1 6 0v9z"/>`;
    case 'chapel': return `<path d="M-10 0v-18l10-12 10 12v18z"/><path d="M-2-30v-6h4v6z"/><path d="M-3-36h6M0-39v6" stroke-width="1.2" class="st"/>${cap('M-10-18l10-12 10 12z')}<circle class="lw" cx="0" cy="-18" r="3"/>${w(-6, -12, 3, 6, 1)}${w(3, -12, 3, 6, 2)}`;
    case 'mansion': return `<path d="M-18 0v-22h36v22z"/><path d="M-20-22l20-10 20 10z"/><path d="M8-32v-12h6v12z"/><path d="M6-44l5-8 5 8z"/>${cap('M-20-22l20-10 20 10z')}${w(-14, -18, 4, 6)}${w(-6, -18, 4, 6, 1)}${w(2, -18, 4, 6, 2)}${w(10, -18, 4, 6, 3)}${w(-14, -9, 4, 6, 4)}${w(10, -9, 4, 6, 5)}<path class="lw" d="M-2 0v-7h4v7z"/>${smoke(-12, -30)}`;
    case 'inn': return `<path d="M-14 0v-30h28v30z"/><path d="M-16-30l16-8 16 8z"/>${cap('M-16-30l16-8 16 8z')}${[-24, -16, -8].map((y, i) => w(-10, y, 4, 5, i) + w(-2, y, 4, 5, i + 3) + w(6, y, 4, 5, i + 6)).join('')}<path d="M14-14h6v2h-6z"/><rect class="lw sign" x="16" y="-12" width="4" height="5"/>${smoke(9, -36)}`;
    case 'lighthouse': return `<path d="M-6 0l2-40h8l2 40z"/><path d="M-5-40h10v-6h-10z"/><path d="M-6-46l6-6 6 6z"/><rect class="beacon" x="-3" y="-45" width="6" height="4"/><path class="beam" d="M3-43l60-10v18z"/><path d="M-12 0h24v-3h-24z"/>`;
    case 'school': return `<path d="M-16 0v-20h32v20z"/><path d="M-18-20l18-8 18 8z"/><path d="M-3-28v-8h6v8z"/><path d="M-4-36l4-5 4 5z"/>${cap('M-18-20l18-8 18 8z')}${w(-12, -15, 5, 6)}${w(-3, -15, 6, 6, 1)}${w(7, -15, 5, 6, 2)}<circle class="lw" cx="0" cy="-32" r="1.6"/>`;
    case 'jail': return `<path d="M-18 0v-24h36v24z"/><path d="M-20-24h40v-3h-40z"/><path d="M-6-27v-10h12v10z"/>${[-14, -6, 2, 10].map((x, i) => `<rect class="lw dim" x="${x}" y="-18" width="4" height="7"/><path d="M${x + 1.3}-18v7M${x + 2.7}-18v7" class="bar"/>`).join('')}`;
    case 'depot': return `<path d="M-20 0v-14h40v14z"/><path d="M-24-14l24-9 24 9z"/>${cap('M-24-14l24-9 24 9z')}${w(-15, -10, 5, 5)}${w(-5, -10, 10, 5, 1)}${w(10, -10, 5, 5, 2)}<path d="M-26 0h52v1.5h-52z"/><circle class="lw" cx="0" cy="-18" r="2"/>`;
    case 'cemetery': return `<path d="M-20 0v-12M20 0v-12" class="st" stroke-width="2"/><path d="M-20-12q20-10 40 0" class="st" stroke-width="1.4" fill="none"/>${[-14, -7, 3, 11].map((x, i) => `<path d="M${x} 0v-${5 + (i % 2) * 2}a2.5 2.5 0 0 1 5 0v${5 + (i % 2) * 2}z"/>`).join('')}<path d="M-1-4v-8M-3.5-9h5" class="st" stroke-width="1.2"/><path d="M14-1q2-14 6-18q2 6-2 18z" class="tree"/>`;
    case 'shop': return `<path d="M-12 0v-26h24v26z"/><path d="M-13-26h26v-4h-26z"/>${w(-9, -21, 7, 5)}${w(2, -21, 7, 5, 1)}<rect class="lw" x="-9" y="-11" width="18" height="7"/><path d="M-12-12h24l-2 3h-20z" class="awn"/>`;
    case 'cabin': return `<path d="M-12 0v-12h24v12z"/><path d="M-15-12l15-10 15 10z"/>${cap('M-15-12l15-10 15 10z')}<path d="M6-19v-7h4v4z"/>${w(-8, -8, 5, 4)}<path class="lw" d="M3 0v-8h4v8z"/>${smoke(8, -28)}`;
    case 'farmhouse': return `<path d="M-14 0v-16h16v16z"/><path d="M-16-16l9-8 9 8z"/><path d="M4 0v-18l8-6 8 6v18z"/>${cap('M-16-16l9-8 9 8z')}${w(-11, -12, 4, 5)}${w(-4, -12, 4, 5, 1)}<path d="M8 0v-8h8v8z" class="barnd"/><path d="M8-8l8 8M16-8l-8 8" class="st" stroke-width=".8"/>`;
    case 'tower': return `<path d="M-6 0v-44h12v44z"/><path d="M-8-44h16v-4h-16z"/><path d="M-6-48l6-10 6 10z"/>${w(-2, -38, 4, 6)}${w(-2, -24, 4, 6, 1)}${w(-2, -10, 4, 6, 2)}`;
    case 'mill': return `<path d="M-14 0v-20h22v20z"/><path d="M8 0v-36h6v36z"/>${w(-10, -15, 4, 5)}${w(-3, -15, 4, 5, 1)}${w(-10, -7, 4, 5, 2)}${smoke(11, -40)}`;
    default: return `<path d="M-10 0v-14h20v14z"/><path d="M-12-14l12-9 12 9z"/>${cap('M-12-14l12-9 12 9z')}${w(-6, -10, 4, 4)}${w(2, -10, 4, 4, 1)}<path d="M5-19v-5h3v7z"/>${smoke(6, -26)}`;
  }
}


// Street life (t473u): a few unnamed period figures and drifting ghosts, view only. They match what is built (a keeper
// only by a lighthouse, a minister only by a church, a bootlegger by an inn or shop), walk randomized paths in and out
// of the mist, and the dead grow bolder after midnight. Generic silhouettes only: nobody real, no victims, no crimes.
let FSEED = (Math.random() * 1e9) | 0;
const rnd = () => { FSEED = (FSEED * 1664525 + 1013904223) >>> 0; return FSEED / 4294967296; };
const FIG = {
  // each drawn standing on y=0, about 12 units tall, facing right
  lamplighter: '<circle cx="0" cy="-10.5" r="1.6"/><path d="M-1.8 0l.6-8h2.4l.6 8zM-2-12.2h4v-1h-4z"/><path d="M1-7l6-9" class="st" stroke-width=".6"/><circle cx="7.2" cy="-16.3" r="1" class="fl"/>',
  parasol: '<circle cx="0" cy="-10.5" r="1.4"/><path d="M-1.2-9l-3 9h8.4l-3-9z"/><path d="M1.5-8l2.5-6" class="st" stroke-width=".5"/><path d="M-1-14.5q5-4 10 0z"/>',
  tophat: '<circle cx="0" cy="-10" r="1.5"/><path d="M-1.3-11.6h2.6v-3.2h-2.6zM-2-11.6h4v-.6h-4z"/><path d="M-1.8 0l.4-8.4h2.8l.4 8.4z"/><path d="M1.6-6l2.4 6" class="st" stroke-width=".5"/>',
  keeper: '<circle cx="0" cy="-10.2" r="1.6"/><path d="M-2-12h4l-.5-1.4h-3z"/><path d="M-2.2 0l.4-8.6h3.6l.4 8.6z"/><rect x="2.6" y="-6.4" width="1.8" height="2.4" class="fl"/><circle cx="3.5" cy="-5.2" r="3" class="flg"/>',
  minister: '<circle cx="0" cy="-10.4" r="1.5"/><path d="M-2-12.4h4v-.8h-4zM-1.2-13.2h2.4v-1h-2.4z"/><path d="M-2.4 0l.8-9h3.2l.8 9z"/><rect x="1.4" y="-7" width="1.6" height="2.2" class="bk"/>',
  bootlegger: '<circle cx="0" cy="-10" r="1.5"/><path d="M-1.8-11.2h3.6l1 .4h-4.6z"/><path d="M-1.8 0l.3-8.4h3l.3 8.4z"/><path d="M1.4-7.2h4v3.2h-4z"/><path d="M1.6-6h3.6M1.6-5h3.6" class="st" stroke-width=".25"/>',
  carriage: '<path d="M-14 0h12v-7h-11z"/><path d="M-13-7h10l-1-2h-8z"/><circle cx="-11" cy="0" r="2.4"/><circle cx="-4" cy="0" r="2.4"/><rect class="lw" x="-10" y="-5.6" width="3" height="2.4"/><path d="M-2-4h5"/><path d="M3-3h7l1.5-4 2 .6-1 3.6-1.5 3h-1l-.5-2.5h-4l-.8 2.5h-1z"/>',
  wisp: '<circle r="3.2" class="gh-g"/><circle r="1.4" class="gh-c"/><path d="M-1.4 0q-6 2-10 0" class="gh-t"/>',
  veiled: '<path d="M0-13q2.4 0 2.4 3l1.2 10q-1.6-1.2-3.6 0q-2-1.2-3.6 0l1.2-10q0-3 2.4-3z" class="gh-b"/><path d="M-2.4-10q2.4-2 4.8 0" class="gh-t"/>',
};
const ERA = { mansion: ['parasol', 'tophat'], depot: ['tophat'], school: ['parasol'], chapel: ['minister'], church: ['minister'], lighthouse: ['keeper'], inn: ['bootlegger', 'tophat'], shop: ['bootlegger', 'parasol'], farmhouse: ['tophat'], cabin: ['lamplighter'], mill: ['lamplighter'], jail: ['tophat'] };
function streetLife(rows, { night } = {}) {
  if (!rows.length) return `<g class="fig gh" style="--d:46s;--dl:-${(rnd() * 40).toFixed(1)}s;--x0:300px;--x1:720px;--xm:510px" transform="translate(0 368) scale(1)"><g class="walk"><g class="bob">${FIG.wisp}</g></g></g>`;
  const kinds = new Set(rows.map((r) => r.kind)), xOf = (k) => { const r = rows.find((x) => x.kind === k); return r && SLOTS[r.slot] ? SLOTS[r.slot][0] : 512; };
  const pool = ['lamplighter', 'tophat', 'parasol'];
  for (const k of kinds) for (const f of ERA[k] || []) if (!pool.includes(f) || f === 'minister' || f === 'keeper' || f === 'bootlegger') pool.push(f);
  const out = [], walkers = Math.min(4, 1 + Math.ceil(rows.length / 4)), ghosts = (night ? 3 : 1) + (rows.length > 8 ? 1 : 0);
  const put = (f, { lane = 0, near = null, ghost = false } = {}) => {
    const y = [362, 374, 352][lane], sc = [1.7, 2, 1.35][lane], dir = rnd() < 0.5 ? 1 : -1;
    const span = near != null ? 60 + rnd() * 40 : 200 + rnd() * 220, c = near != null ? near : 330 + rnd() * 360;
    const a = Math.max(282, c - span / 2), b = Math.min(742, c + span / 2), x0 = dir > 0 ? a : b, x1 = dir > 0 ? b : a;
    const d = (f === 'carriage' ? 26 : ghost ? 34 : 44) + rnd() * 30;
    out.push(`<g class="fig${ghost ? ' gh' : ''} f-${f}" style="--d:${d.toFixed(1)}s;--dl:-${(rnd() * d).toFixed(1)}s;--x0:${x0.toFixed(0)}px;--x1:${x1.toFixed(0)}px;--xm:${((x0 + x1) / 2).toFixed(0)}px" transform="translate(0 ${y})"><g class="walk"><g transform="scale(${dir * sc} ${sc})"><g class="bob">${FIG[f]}</g></g></g></g>`);
  };
  if (kinds.has('lighthouse')) put('keeper', { near: xOf('lighthouse'), lane: 2 });
  if (kinds.has('church') || kinds.has('chapel')) put('minister', { near: xOf(kinds.has('church') ? 'church' : 'chapel'), lane: 2 });
  if (kinds.has('inn') || kinds.has('shop')) put('bootlegger', { near: xOf(kinds.has('inn') ? 'inn' : 'shop'), lane: 0 });
  const gen = pool.filter((f) => !['keeper', 'minister', 'bootlegger'].includes(f));
  const bag = gen.slice().sort(() => rnd() - 0.5);   // no twins on the street
  for (let i = 0; i < Math.min(walkers, bag.length); i++) put(bag[i], { lane: i % 2 });
  if (rows.length > 2) put('carriage', { lane: 1 });
  for (let i = 0; i < ghosts; i++) put(rnd() < 0.55 ? 'wisp' : 'veiled', { lane: (i + 1) % 3, ghost: true });
  // a faint figure at a lit window of one front-row building, there and gone
  const host = rows.find((r) => SLOTS[r.slot] && SLOTS[r.slot][3] === 0 && ['mansion', 'inn', 'school', 'house', 'farmhouse'].includes(r.kind));
  if (host) { const s = SLOTS[host.slot]; out.push(`<g class="winghost" style="--d:${(19 + rnd() * 12).toFixed(1)}s;--dl:-${(rnd() * 10).toFixed(1)}s" transform="translate(${s[0] - 3} ${s[1] - 16})"><path d="M1.6 0v-3.4a1.6 1.6 0 0 1 3.2 0v3.4z" class="gh-b"/></g>`); }
  return out.join('');
}

export function townSvg(rows, { moon, season = 'none', seed = 1, night = null } = {}) {
  const late = night == null ? (() => { const h = new Date().getHours(); return h < 5; })() : night;   // after midnight, local time
  const snow = season === 'winter';
  const panes = 'M285 432V78Q285 22 341 14Q398 22 398 78V432Z M428 432V60Q428 -6 512 -10Q597 -6 597 60V432Z M627 432V78Q627 22 683 14Q738 22 738 78V432Z M630 338h34v100h-34Z';
  // moon: tonight's real phase, impossibly large and low
  const m = moon || { lit: 0.5, waxing: true, p: 0.25 }, mx = 512, my = 128, mr = 54;
  const rx = Math.abs(Math.cos(2 * Math.PI * m.p)) * mr, outer = m.waxing ? 1 : 0, term = m.waxing ? (m.lit < 0.5 ? 0 : 1) : (m.lit < 0.5 ? 1 : 0);
  const litPath = m.lit < 0.02 ? '' : m.lit > 0.98 ? `<circle cx="${mx}" cy="${my}" r="${mr}" fill="url(#tmoon)"/>` : `<path d="M${mx} ${my - mr}A${mr} ${mr} 0 0 ${outer} ${mx} ${my + mr}A${R(rx)} ${mr} 0 0 ${term} ${mx} ${my - mr}Z" fill="url(#tmoon)"/>`;
  const bySlot = rows.slice().sort((a, b) => (SLOTS[b.slot] ? SLOTS[b.slot][3] : 0) - (SLOTS[a.slot] ? SLOTS[a.slot][3] : 0));
  const blds = bySlot.map((r, i) => { const s = SLOTS[r.slot]; if (!s) return ''; const lean = ((r.slot * 37 + seed) % 7 - 3) * 0.9; const bob = 6 + (r.slot % 5);
    return `<g class="bd l${s[3]}" style="--bob:${bob}s;--lean:${lean}deg" transform="translate(${s[0]} ${s[1]}) scale(${s[2]})"><g class="lean">${building(KINDS.includes(r.kind) ? r.kind : 'house', r.slot * 13 + i, snow)}</g></g>`; }).join('');
  const lanterns = Array.from({ length: Math.min(9, 2 + rows.length) }, (_, i) => { const x = 300 + ((i * 97 + seed * 31) % 430), y = 60 + ((i * 53) % 160); return `<g class="lan" style="--d:${14 + (i % 5) * 3}s;--dl:-${i * 2.3}s"><circle cx="${x}" cy="${y}" r="5" class="lan-g"/><rect x="${x - 1.6}" y="${y - 2.4}" width="3.2" height="4.4" rx="1" class="lan-b"/></g>`; }).join('');
  const lamp = `<g class="lamp" transform="translate(${rows.length ? 600 : 512} 392)"><path d="M0 0v-46" class="st" stroke-width="1.6"/><path d="M-4-46h8l-1.5-7h-5z"/><circle cy="-50" r="9" class="lamp-g"/></g>`;
  const empty = !rows.length;
  return `<svg class="town${empty ? ' empty' : ''}${snow ? ' winter' : ''}" viewBox="0 0 1024 576" preserveAspectRatio="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs><clipPath id="tpanes"><path d="${panes}" clip-rule="evenodd"/></clipPath>
   <radialGradient id="tmoon" cx=".4" cy=".38" r=".7"><stop offset="0" stop-color="#fff8e6"/><stop offset=".7" stop-color="#e9dcbc"/><stop offset="1" stop-color="#c9b88e"/></radialGradient>
   <linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--tw-sky1,#0a0f26)"/><stop offset=".65" stop-color="var(--tw-sky2,#1d2346)"/><stop offset="1" stop-color="var(--tw-sky3,#3a3050)"/></linearGradient>
   <radialGradient id="thalo"><stop offset="0" stop-color="#f6ecd0" stop-opacity=".35"/><stop offset="1" stop-color="#f6ecd0" stop-opacity="0"/></radialGradient>
   <clipPath id="tside"><path d="M285 432V78Q285 22 341 14Q398 22 398 78V432Z M627 432V78Q627 22 683 14Q738 22 738 78V432Z M630 338h34v100h-34Z" clip-rule="evenodd"/></clipPath>
   <pattern id="tlat" width="38" height="56" patternUnits="userSpaceOnUse" x="285"><path d="M0 0L19 28L0 56M38 0L19 28L38 56" stroke="#2a1a10" stroke-width="2.2" fill="none" opacity=".9"/></pattern>
   <filter id="tsoft"><feGaussianBlur stdDeviation=".6"/></filter></defs>
  <g clip-path="url(#tpanes)">
   <rect x="280" y="-20" width="465" height="460" fill="url(#tsky)"/>
   <g class="stars">${Array.from({ length: 40 }, (_, i) => `<circle cx="${290 + (i * 113) % 450}" cy="${8 + (i * 61) % 200}" r="${0.4 + (i % 3) * 0.35}" style="--d:${3 + i % 5}s"/>`).join('')}</g>
   <circle cx="${mx}" cy="${my}" r="${mr * 2.4}" fill="url(#thalo)" class="halo"/>
   <circle cx="${mx}" cy="${my}" r="${mr}" fill="#2a2c44" opacity=".9"/>${litPath}
   <circle cx="${mx - 16}" cy="${my - 10}" r="7" fill="#000" opacity=".06"/><circle cx="${mx + 14}" cy="${my + 18}" r="10" fill="#000" opacity=".05"/>
   <circle cx="${mx + 92}" cy="${my - 70}" r="9" class="moon2"/>
   <path class="hills" d="M280 300Q340 268 400 290T520 280T640 286T745 276V440H280Z"/>
   <g class="city" filter="url(#tsoft)">${blds}</g>
   ${lanterns}
   <path class="street" d="M280 352H745V440H280Z"/>
   <g class="fog f1"><ellipse cx="420" cy="350" rx="190" ry="20"/><ellipse cx="640" cy="342" rx="160" ry="16"/></g>
   <g class="fog f2"><ellipse cx="560" cy="372" rx="230" ry="24"/></g>
   ${lamp}
   <g class="bats"><path d="M0 0q3-3 6 0q3-3 6 0q-3-1-6 2q-3-3-6-2z"/></g>
   <g class="street-life">${streetLife(rows, { night: late })}</g>
  </g>
  <g clip-path="url(#tside)"><rect x="280" y="0" width="465" height="440" fill="url(#tlat)"/></g>
  <g>
  </g></svg>`;
}
