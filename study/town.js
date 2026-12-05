// The town outside the study window (t465u, t466u, t474u). VIEW ONLY: nothing out there can be tapped, named or linked.
// It grows as the traveler saves places (user_state 'saved', the app's favorites ribbon) and, behind those, the
// public places they have stamped. One building per place, its kind from the place's type, standing in a
// stable layout slot (study_town table) that fills from the middle outward. Homes are always the same generic house.
// Roku City was only the concept (a skyline of the traveler's own collection), not the art. The view is painted
// in Twisted Deeds' own register: near-photoreal gothic night, gilt gaslight, oxblood brick, violet mist, so it
// belongs in the same photograph as the room. Dreamlike touches stay subtle.
const KINDS = ['church', 'chapel', 'mansion', 'inn', 'lighthouse', 'school', 'jail', 'depot', 'cemetery', 'shop', 'cabin', 'farmhouse', 'house', 'tower', 'mill'];
const SPR = 'img/town/';
// Front-row size in the 1024×576 window space. Sprites are painterly cutouts, anchored at the baseline.
const SIZE = {
  church: [54, 74], chapel: [50, 64], mansion: [58, 64], inn: [56, 60], lighthouse: [44, 69],
  school: [58, 63], jail: [58, 47], depot: [62, 55], cemetery: [62, 57], shop: [52, 59],
  cabin: [56, 48], farmhouse: [58, 56], house: [50, 53], tower: [46, 65], mill: [56, 60]
};
export function kindOf(l, layer) {
  if (layer === 'cemetery') return 'cemetery';
  if (!l) return layer === 'cemetery' ? 'cemetery' : layer === 'trail' ? 'shop' : 'house';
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
  front.forEach((x) => out.push([x, 360, 1.18, 0])); back.forEach((x) => out.push([x, 328, 0.7, 1])); far.forEach((x) => out.push([x, 304, 0.42, 2]));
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
function img(href, x, y, w, h, cls = '') {
  const hrf = href.replace(/"/g, '');
  return `<image class="${cls}" href="${hrf}" xlink:href="${hrf}" x="${R(x)}" y="${R(y)}" width="${R(w)}" height="${R(h)}" preserveAspectRatio="xMidYMax meet"/>`;
}
function building(kind) {
  const k = KINDS.includes(kind) ? kind : 'house';
  const [w, h] = SIZE[k] || SIZE.house;
  return img(SPR + k + '.webp', -w / 2, -h, w, h, 'spr');
}

// Street life (t473u): a few unnamed period figures and drifting ghosts, view only. They match what is built (a keeper
// only by a lighthouse, a minister only by a church, a bootlegger by an inn or shop), walk randomized paths in and out
// of the mist, and the dead grow bolder after midnight. Generic silhouettes only: nobody real, no victims, no crimes.
// Rendered as soft painterly silhouettes in the same gothic night as the buildings (t474u).
let FSEED = (Math.random() * 1e9) | 0;
const rnd = () => { FSEED = (FSEED * 1664525 + 1013904223) >>> 0; return FSEED / 4294967296; };
const FIGSRC = { lamplighter: 'lamplighter', parasol: 'parasol', tophat: 'tophat', keeper: 'lamplighter', minister: 'tophat', bootlegger: 'tophat', wisp: 'veiled', veiled: 'veiled', child: 'child' };
const FIGSIZE = { tophat: [8, 24], parasol: [8, 24], child: [7, 20], veiled: [9, 24], lamplighter: [9, 28] };
function figMark(name) {
  const src = FIGSRC[name]; if (!src) return '';
  const [w, h] = FIGSIZE[src] || [8, 24];
  return img(SPR + 'fig-' + src + '.webp', -w / 2, -h, w, h, 'sil');
}
const ERA = { mansion: ['parasol', 'tophat'], depot: ['tophat'], school: ['parasol', 'child'], chapel: ['minister'], church: ['minister'], lighthouse: ['keeper'], inn: ['bootlegger', 'tophat'], shop: ['bootlegger', 'parasol'], farmhouse: ['tophat'], cabin: ['lamplighter'], mill: ['lamplighter'], jail: ['tophat'] };
function streetLife(rows, { night } = {}) {
  if (!rows.length) return `<g class="fig gh" style="--d:46s;--dl:-${(rnd() * 40).toFixed(1)}s;--x0:300px;--x1:720px;--xm:510px" transform="translate(0 368) scale(1)"><g class="walk"><g class="bob">${figMark('wisp')}</g></g></g>`;
  const kinds = new Set(rows.map((r) => r.kind)), xOf = (k) => { const r = rows.find((x) => x.kind === k); return r && SLOTS[r.slot] ? SLOTS[r.slot][0] : 512; };
  const pool = ['lamplighter', 'tophat', 'parasol'];
  for (const k of kinds) for (const f of ERA[k] || []) if (!pool.includes(f) || f === 'minister' || f === 'keeper' || f === 'bootlegger' || f === 'child') pool.push(f);
  const out = [], walkers = Math.min(4, 1 + Math.ceil(rows.length / 4)), ghosts = (night ? 3 : 1) + (rows.length > 8 ? 1 : 0);
  const put = (f, { lane = 0, near = null, ghost = false } = {}) => {
    if (!FIGSRC[f]) return;
    const y = [362, 374, 352][lane], sc = [1.15, 1.35, 0.92][lane], dir = rnd() < 0.5 ? 1 : -1;
    const span = near != null ? 60 + rnd() * 40 : 200 + rnd() * 220, c = near != null ? near : 330 + rnd() * 360;
    const a = Math.max(282, c - span / 2), b = Math.min(742, c + span / 2), x0 = dir > 0 ? a : b, x1 = dir > 0 ? b : a;
    const d = (ghost ? 34 : 44) + rnd() * 30;
    out.push(`<g class="fig${ghost ? ' gh' : ''} f-${f}" style="--d:${d.toFixed(1)}s;--dl:-${(rnd() * d).toFixed(1)}s;--x0:${x0.toFixed(0)}px;--x1:${x1.toFixed(0)}px;--xm:${((x0 + x1) / 2).toFixed(0)}px" transform="translate(0 ${y})"><g class="walk"><g transform="scale(${dir * sc} ${sc})"><g class="bob">${figMark(f)}</g></g></g></g>`);
  };
  if (kinds.has('lighthouse')) put('keeper', { near: xOf('lighthouse'), lane: 2 });
  if (kinds.has('church') || kinds.has('chapel')) put('minister', { near: xOf(kinds.has('church') ? 'church' : 'chapel'), lane: 2 });
  if (kinds.has('inn') || kinds.has('shop')) put('bootlegger', { near: xOf(kinds.has('inn') ? 'inn' : 'shop'), lane: 0 });
  const gen = pool.filter((f) => !['keeper', 'minister', 'bootlegger'].includes(f));
  const bag = gen.slice().sort(() => rnd() - 0.5);   // no twins on the street
  for (let i = 0; i < Math.min(walkers, bag.length); i++) put(bag[i], { lane: i % 2 });
  for (let i = 0; i < ghosts; i++) put(rnd() < 0.55 ? 'wisp' : 'veiled', { lane: (i + 1) % 3, ghost: true });
  // a faint figure at a lit window of one front-row building, there and gone
  const host = rows.find((r) => SLOTS[r.slot] && SLOTS[r.slot][3] === 0 && ['mansion', 'inn', 'school', 'house', 'farmhouse'].includes(r.kind));
  if (host) { const s = SLOTS[host.slot]; out.push(`<g class="winghost" style="--d:${(19 + rnd() * 12).toFixed(1)}s;--dl:-${(rnd() * 10).toFixed(1)}s" transform="translate(${s[0] - 3} ${s[1] - 22})"><path d="M1.6 0v-3.4a1.6 1.6 0 0 1 3.2 0v3.4z" class="gh-b"/></g>`); }
  return out.join('');
}

export function townSvg(rows, { moon, season = 'none', seed = 1, night = null } = {}) {
  const late = night == null ? (() => { const h = new Date().getHours(); return h < 5; })() : night;   // after midnight, local time
  const snow = season === 'winter';
  const panes = 'M285 432V78Q285 22 341 14Q398 22 398 78V432Z M428 432V60Q428 -6 512 -10Q597 -6 597 60V432Z M627 432V78Q627 22 683 14Q738 22 738 78V432Z M630 338h34v100h-34Z';
  // tonight's real phase, kept modest so the sky still reads as the window photograph
  const m = moon || { lit: 0.5, waxing: true, p: 0.25 }, mx = 518, my = 108, mr = 26;
  const rx = Math.abs(Math.cos(2 * Math.PI * m.p)) * mr, outer = m.waxing ? 1 : 0, term = m.waxing ? (m.lit < 0.5 ? 0 : 1) : (m.lit < 0.5 ? 1 : 0);
  const litPath = m.lit < 0.02 ? '' : m.lit > 0.98 ? `<circle cx="${mx}" cy="${my}" r="${mr}" fill="url(#tmoon)"/>` : `<path d="M${mx} ${my - mr}A${mr} ${mr} 0 0 ${outer} ${mx} ${my + mr}A${R(rx)} ${mr} 0 0 ${term} ${mx} ${my - mr}Z" fill="url(#tmoon)"/>`;
  const bySlot = rows.slice().sort((a, b) => (SLOTS[b.slot] ? SLOTS[b.slot][3] : 0) - (SLOTS[a.slot] ? SLOTS[a.slot][3] : 0) || (SLOTS[a.slot] ? SLOTS[a.slot][1] : 0) - (SLOTS[b.slot] ? SLOTS[b.slot][1] : 0));
  const blds = bySlot.map((r) => { const s = SLOTS[r.slot]; if (!s) return '';
    const flip = ((r.slot * 17 + seed) % 2) ? -1 : 1, jit = 0.9 + ((r.slot * 13 + seed) % 5) * 0.035;
    return `<g class="bd l${s[3]}" transform="translate(${s[0]} ${s[1]}) scale(${R(flip * s[2] * jit)} ${R(s[2] * jit)})">${building(KINDS.includes(r.kind) ? r.kind : 'house')}</g>`; }).join('');
  const flakes = snow ? Array.from({ length: 16 }, (_, i) => `<circle class="flake" cx="${290 + ((i * 67 + seed) % 440)}" cy="${12 + ((i * 41) % 280)}" r="${0.5 + (i % 3) * 0.35}" style="--d:${8 + i % 6}s;--dl:-${i * 1.1}s"/>`).join('') : '';
  const lampX = rows.length ? 600 : 512;
  const lamp = `<g class="lamp" transform="translate(${lampX} 396)"><radialGradient id="tlamp"><stop offset="0" stop-color="#e6c352" stop-opacity=".55"/><stop offset=".35" stop-color="#c9a227" stop-opacity=".18"/><stop offset="1" stop-color="#c9a227" stop-opacity="0"/></radialGradient><circle r="28" fill="url(#tlamp)"/><path d="M0 0v-42" stroke="#1a1210" stroke-width="1.3"/><path d="M-3.2-42h6.4l-1.2-6.2h-4z" fill="#1a1210"/><circle cy="-46" r="3.2" fill="#e6c352" opacity=".95"/><circle cy="-46" r="8" fill="#c9a227" opacity=".22"/></g>`;
  const empty = !rows.length;
  return `<svg class="town${empty ? ' empty' : ''}${snow ? ' winter' : ''}" viewBox="0 0 1024 576" preserveAspectRatio="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <defs><clipPath id="tpanes"><path d="${panes}" clip-rule="evenodd"/></clipPath>
   <radialGradient id="tmoon" cx=".38" cy=".36" r=".7"><stop offset="0" stop-color="#f3ecd4"/><stop offset=".65" stop-color="#d9c9a8"/><stop offset="1" stop-color="#c9a227" stop-opacity=".85"/></radialGradient>
   <linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0909" stop-opacity=".22"/><stop offset=".55" stop-color="#1a1020" stop-opacity=".16"/><stop offset="1" stop-color="#0b0909" stop-opacity=".55"/></linearGradient>
   <radialGradient id="thalo"><stop offset="0" stop-color="#e6c352" stop-opacity=".28"/><stop offset="1" stop-color="#e6c352" stop-opacity="0"/></radialGradient>
   <linearGradient id="tmist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a7a" stop-opacity="0"/><stop offset="1" stop-color="#4a2a6a" stop-opacity=".18"/></linearGradient>
   <clipPath id="tside"><path d="M285 432V78Q285 22 341 14Q398 22 398 78V432Z M627 432V78Q627 22 683 14Q738 22 738 78V432Z M630 338h34v100h-34Z" clip-rule="evenodd"/></clipPath>
   <pattern id="tlat" width="38" height="56" patternUnits="userSpaceOnUse" x="285"><path d="M0 0L19 28L0 56M38 0L19 28L38 56" stroke="#2a1a10" stroke-width="2.2" fill="none" opacity=".9"/></pattern></defs>
  <g clip-path="url(#tpanes)">
   <rect x="280" y="-20" width="465" height="460" fill="url(#tsky)"/>
   <circle cx="${mx}" cy="${my}" r="${mr * 2.1}" fill="url(#thalo)" class="halo"/>
   <circle cx="${mx}" cy="${my}" r="${mr}" fill="#1a1218" opacity=".55"/>${litPath}
   ${img(SPR + 'street.webp', 250, 286, 536, 208, 'cobbles')}
   <rect x="280" y="240" width="465" height="200" fill="url(#tmist)"/>
   <g class="city">${blds}</g>
   <g class="fog f1"><ellipse cx="420" cy="350" rx="190" ry="22"/><ellipse cx="640" cy="342" rx="160" ry="18"/></g>
   <g class="fog f2"><ellipse cx="560" cy="372" rx="230" ry="26"/></g>
   ${lamp}
   <g class="street-life">${streetLife(rows, { night: late })}</g>
   <g class="flurries">${flakes}</g>
  </g>
  <g clip-path="url(#tside)"><rect x="280" y="0" width="465" height="440" fill="url(#tlat)"/></g>
  </svg>`;
}
