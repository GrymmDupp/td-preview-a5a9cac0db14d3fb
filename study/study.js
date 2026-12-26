// The Study (t448u-t466u, Gussy & Grymm): a walkable, photographic Victorian gothic room.
// Nine viewpoints of one room; tap a place to walk there, swipe or use the arrows to turn. Everything that changes in
// the room comes from the traveler's real records: Scrolls on the shelves (opened/saved), photographs of public places
// they stamped, grave rubbings (cemetery stamps), trail lanterns and first-to-find keys in the cabinet, deed seals in the
// cubbies (generic once sold, never a private address), and the cosmetics they claimed with points (cabinet_buy checks
// rank and balance on the server; claiming lowers spendable points only, never lifetime points or rank).
// The town outside the window is view-only and grows with their saved places (town.js). Sound is synthesized and off
// until they turn it on (ambient.js). The old TV plays spots for real public places (tv.js).
import * as P from '../js/passport.js';
import * as T from '../js/points.js';
import * as C from '../js/cosmetics.js';
import { moonPhase } from '../js/world.js';
import { isPrivateHome } from '../js/privacy.js';
import { startDust, weather, weatherCanvas, ravenSvg, animateRaven, sound, reduced } from './ambient.js';
import { buildSpots, mountTV } from './tv.js';
import { townSvg, layout, kindOf } from './town.js';
import { syncOwnerPrivate, ownerPrivateListings, ownerPrivateImage, OWNER_BADGE } from '../js/owner-private.js';
import { feed as ownerFeed } from '../js/feed.js';

const $ = (s, r = document) => r.querySelector(s), esc = P.esc;
const X = (x) => (x / 10.24).toFixed(3) + '%', Y = (y) => (y / 5.76).toFixed(3) + '%';
const box = (x1, y1, x2, y2) => `left:${X(x1)};top:${Y(y1)};width:${X(x2 - x1)};height:${Y(y2 - y1)}`;
const at = (x, y) => `left:${X(x)};top:${Y(y)}`;
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const say = (t, ms = 5200) => { const el = $('#st-toast'); el.textContent = t; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { el.hidden = true; }, ms); };
const fmt = (d) => (d ? P.fmtDate(d) : '');
const placeLine = (x) => [x.town, x.state].filter(Boolean).join(', ');
const passportHref = (id) => '../passport/#open=' + encodeURIComponent(id);
const scrollHref = (id) => '../#/l/' + encodeURIComponent(id);
const placeHref = (id) => (P.RAW.has(id) && !String(id).includes(':') ? scrollHref(id) : passportHref(id));
const rankOrd = { wanderer: 1, seeker: 2, keeper: 3, warden: 4 };
const SEASON = (() => { const m = new Date().getMonth(); return m === 9 ? 'autumn' : m === 11 ? 'winter' : ''; })();
const SNOWY = (() => { const m = new Date().getMonth(); return m === 11 || m <= 1; })();

let ITEMS = [], ME = null, S = null, status = 'local', PACK = null, TOWN = [], PHOTOS = [], WX = { kind: 'clear', src: 'season' };
let PV = null;          // preview loadout (instant preview before claiming)
let cur = 'overview', busy = false, panX = 0, tv = null, spots = [], radio = null;

async function rpc(name, args) { const sb = await P.backend(); if (!sb) throw new Error('The study is offline right now.'); const r = await sb.rpc(name, args || {}); if (r.error) throw new Error(r.error.message); return r.data; }
const loadout = () => (PV ? PV : (ME && ME.loadout) || {});
const owned = (id) => !!(ME && (ME.owned || []).includes(id));
const equipped = (it) => !!(ME && ME.loadout && ME.loadout[it.slot] === it.id);

/* ---------------------------------------------------------------- records */
function scrollsRead() {
  if (!S) return [];
  const sc = S.scrolls || {}, ids = [...new Set([...(sc.opened || []), ...(sc.saved || []), ...(sc.unlocked || [])])];
  return ids.map((id) => { const m = P.RAW.get(id); return m && m.name ? { id, name: P.noAddr(m.name), place: m.place || '', summary: m.summary || '', home: isPrivateHome(m) } : null; })
    .filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}
const PHOTO_OK = new Set(['cc', 'public-domain', 'own', 'listing', 'alt-listing']);
// Map places (markers, National Register, cemeteries) carry Wikimedia Commons photos in live/layers/e cells; photo-cells.json
// says which cell holds which place, so the wall fetches only the cells it needs. Anything that reads as a dwelling is skipped
// (a Register-listed house is still somebody's home).
const HOUSEY = /\b(house|home|homestead|residence|cottage|farm(house)?|cabin|apartments?|bungalow|villa)\b/i;
let CELLS = null; const CELL = new Map();
async function mapPhoto(sid) {
  try {
    if (!CELLS) CELLS = fetch('photo-cells.json').then((r) => r.json()).then((j) => { const m = new Map(); for (const [k, ids] of Object.entries(j.c || {})) for (const i of ids) m.set(i, k); return { v: j.v, m }; });
    const ix = await CELLS, k = ix.m.get(sid); if (!k) return null;
    if (!CELL.has(k)) CELL.set(k, fetch(`../live/layers/e/${k}.json?v=${ix.v}`).then((r) => r.json()).then((j) => j.e || {}));
    const e = (await CELL.get(k))[sid]; return e && e.ph && /^https:/.test(e.ph.u) && !HOUSEY.test([e.ph.alt, e.ph.l, e.ph.u].join(' ').replace(/[_-]/g, ' ')) ? e.ph : null;
  } catch { return null; }
}
async function buildPhotos() {
  const out = [], sb = await P.backend().catch(() => null), sign = [];
  for (const s of (S && S.stamped) || []) {
    if (out.length >= 10) break;
    const l = P.RAW.get(s.id);
    if (l && isPrivateHome(l)) continue;
    const img = l && (l.images || []).find((i) => i && PHOTO_OK.has(i.image_type) && /^https?:/.test(i.url || i.src || '') && !/not a photo/i.test((i.caption || '') + (i.credit || '')));
    if (s.sphoto || s.cphoto) { out.push({ id: s.id, name: P.noAddr(s.name || (l && l.name) || ''), path: s.sphoto || s.cphoto, src: '' }); sign.push(out[out.length - 1]); }
    else if (img) out.push({ id: s.id, name: P.noAddr(s.name || l.name), src: img.url || img.src, credit: img.credit || '' });
    else if (/^L:/.test(s.id) && !HOUSEY.test(s.name || '')) { const ph = await mapPhoto(s.id.slice(2)); if (ph) out.push({ id: s.id, name: s.name || '', src: ph.u, credit: [ph.a, ph.lic, ph.src].filter(Boolean).join(' · ') }); }
  }
  if (sb && sign.length) { try { const { data } = await sb.storage.from('contributions').createSignedUrls(sign.map((x) => x.path), 3600); const m = new Map((data || []).map((d) => [d.path, d.signedUrl])); sign.forEach((x) => { x.src = m.get(x.path) || ''; }); } catch { /* unsigned: frame waits */ } }
  return out.filter((x) => x.src);
}
async function buildTown() {
  const saved = (S && S.scrolls && S.scrolls.saved) || [], stamped = ((S && S.stamped) || []).map((x) => x);
  const want = [];
  for (const id of saved) { const l = P.RAW.get(id); want.push({ id, kind: l ? kindOf(l, l._shelf) : kindOf({ name: String(id).replace(/[-_]/g, ' '), kind: 'house' }, '') }); }   // off the shelf: guess from its slug, never named
  for (const s of stamped) { if (want.length >= 30) break; if (want.some((w) => w.id === s.id)) continue; const l = P.RAW.get(s.id) || { name: String(s.id).replace(/[-_]/g, ' '), kind: 'house' }; want.push({ id: s.id, kind: kindOf(l, s.layer) }); }
  let stored = [];
  const sb = status === 'on' ? await P.backend().catch(() => null) : null;
  if (sb) { const r = await sb.from('study_town').select('place_id,slot,kind').limit(200); if (!r.error) stored = r.data || []; }
  else { try { stored = JSON.parse(localStorage.getItem('td-town') || '[]'); } catch { stored = []; } }
  const L = layout(stored, want);
  if (sb && (L.added.length || L.removed.length)) {
    try {
      if (L.removed.length) await sb.from('study_town').delete().in('place_id', L.removed);
      if (L.added.length) await sb.from('study_town').upsert(L.added.map((r) => ({ user_id: P.remote.uid, place_id: r.place_id, slot: r.slot, kind: r.kind })), { onConflict: 'user_id,place_id' });
    } catch { /* the layout still draws; it is stored next time */ }
  } else if (!sb) { try { localStorage.setItem('td-town', JSON.stringify(L.rows)); } catch { /* */ } }
  return L.rows;
}

/* ---------------------------------------------------------------- shared art bits */
const glow = (x, y, r, k = '') => `<i class="glow ${k}" style="${at(x, y)};--r:${r}px;--d:${(1.6 + (hash(x + ':' + y) % 13) / 10).toFixed(2)}s"></i>`;
const hs = (go, x1, y1, x2, y2, label, extra = '') => `<button type="button" class="hs" ${go} style="${box(x1, y1, x2, y2)}" aria-label="${esc(label)}"${extra}><span class="hs-l">${esc(label)}</span></button>`;
const arrow = (dir, to, label) => `<button type="button" class="st-arrow ${dir}" data-go="${to}" aria-label="${esc(label)}"><span aria-hidden="true">${dir === 'l' ? '‹' : dir === 'r' ? '›' : '⌄'}</span><b>${esc(label)}</b></button>`;
function moonDisc(r) {
  const m = moonPhase(), c = r + 2, rx = Math.abs(Math.cos(2 * Math.PI * m.p)) * r, outer = m.waxing ? 1 : 0, term = m.waxing ? (m.lit < 0.5 ? 0 : 1) : (m.lit < 0.5 ? 1 : 0);
  const lit = m.lit < 0.02 ? '' : m.lit > 0.98 ? `<circle cx="${c}" cy="${c}" r="${r}" fill="#efe6cc"/>` : `<path d="M${c} ${c - r}A${r} ${r} 0 0 ${outer} ${c} ${c + r}A${rx.toFixed(2)} ${r} 0 0 ${term} ${c} ${c - r}Z" fill="#efe6cc"/>`;
  return `<svg viewBox="0 0 ${c * 2} ${c * 2}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="#1c1f33"/>${lit}</svg>`;
}
const raven = (x1, y1, x2, y2) => `<button type="button" class="raven" style="${box(x1, y1, x2, y2)}" aria-label="A raven. It watches you.">${ravenSvg()}</button>`;
const nyx = (x, y) => `<button type="button" class="st-nyx" data-nyx style="${at(x, y)}" aria-label="A small spider"><i></i><img src="../assets/th/nyx.svg" alt="" draggable="false"></button>`;
const coverBg = (id) => C.COVERS[id] || 'radial-gradient(ellipse 120% 90% at 50% 50%,transparent 55%,rgba(0,0,0,.55)),linear-gradient(160deg,#4a2a16,#2a170c)';
const backArt = (id, w) => (C.BACKS[id] ? C.backSvg(id, w) : `<svg viewBox="0 0 120 180" width="${w}" height="${Math.round(w * 1.5)}" aria-hidden="true"><rect width="120" height="180" rx="8" fill="#3a0c10"/><rect x="8" y="8" width="104" height="164" rx="5" fill="none" stroke="#c9a227" stroke-width="2"/><circle cx="60" cy="90" r="24" fill="none" stroke="#c9a227" stroke-width="2"/><path d="M60 70v40M40 90h40" stroke="#c9a227" stroke-width="1.4"/></svg>`);
const frameImg = (p, i, empty) => p ? `<button type="button" class="frame-ph" data-place="${esc(p.id)}" data-kind="photo" style="--i:${i}" aria-label="Photograph: ${esc(p.name)}"${p.credit ? ` title="Photo: ${esc(p.credit)}"` : ''}><img src="${esc(p.src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('.frame-ph').classList.add('broken')"><i class="frame-sheen"></i></button>` : `<span class="frame-wait">${empty}</span>`;

/* ---------------------------------------------------------------- the nine viewpoints */
const RING = ['overview', 'shelves', 'window', 'photowall', 'fireplace', 'tv', 'gramophone', 'cabinet', 'desk'];
const VIEWS = {
  overview: { name: 'The room', img: 'overview', focus: 0.5, beam: [[450, 70], [600, 70], [760, 560], [400, 560]], near: { fire: 0.35, clock: 0.3 } },
  desk: { name: 'The desk', img: 'desk', focus: 0.5, near: { fire: 0.25, clock: 0.3 } },
  window: { name: 'The window', img: 'window', focus: 0.5, beam: [[430, 0], [600, 0], [700, 576], [380, 576]], near: { fire: 0.2, clock: 0.2 } },
  shelves: { name: 'The bookshelves', img: 'shelves', focus: 0.42, near: { fire: 0.25, clock: 0.25 } },
  cabinet: { name: 'The Curio Cabinet', img: 'cabinet', focus: 0.5, near: { fire: 0.25, clock: 0.3 } },
  photowall: { name: 'The photograph wall', img: 'photowall', focus: 0.5, near: { fire: 0.4, clock: 0.35 } },
  fireplace: { name: 'The fireplace', img: SEASON === 'autumn' ? 'fireplace-autumn' : SEASON === 'winter' ? 'fireplace-winter' : 'fireplace', focus: 0.5, near: { fire: 1, clock: 0.9 } },
  tv: { name: 'The television', img: 'tv', focus: 0.5, near: { fire: 0.3, clock: 0.2 } },
  gramophone: { name: 'The gramophone', img: 'gramophone', focus: 0.45, near: { fire: 0.3, clock: 0.2 } },
};
const imgUrl = (v) => `img/${VIEWS[v].img}-${(navigator.connection && navigator.connection.saveData) ? 960 : 1280}.webp`;

function overlays(v) {
  const l = loadout(), ph = PHOTOS, books = scrollsRead();
  switch (v) {
    case 'overview': {
      const fr = [[308, 125, 372, 193], [308, 240, 372, 308], [683, 125, 748, 193], [683, 240, 748, 308]];
      return `<div class="moon-s" style="${box(512, 80, 540, 108)}">${moonDisc(12)}</div><div class="wx" data-wx style="${box(440, 60, 612, 342)}"></div>`
        + fr.map((f, i) => `<div class="frame" style="${box(...f)}">${frameImg(ph[i], i, '')}</div>`).join('')
        + glow(388, 336, 26) + glow(406, 336, 26) + glow(640, 322, 70, 'lamp') + `<i class="smoke-wisp" style="${at(406, 330)}"></i>`
        + hs('data-go="shelves"', 0, 0, 262, 505, 'The bookshelves') + hs('data-go="window"', 425, 40, 635, 345, 'The window')
        + hs('data-go="photowall"', 288, 102, 392, 328, 'The photograph wall') + hs('data-go="photowall"', 662, 102, 768, 328, 'The photograph wall')
        + hs('data-go="desk"', 295, 345, 735, 560, 'Sit at the desk') + hs('data-go="cabinet"', 812, 85, 1000, 470, 'The Curio Cabinet') + hs('data-go="gramophone"', 920, 300, 1024, 430, 'The gramophone')
        + raven(860, 22, 948, 94) + arrow('l', 'fireplace', 'The fireplace') + arrow('r', 'tv', 'The television');
    }
    case 'desk': {
      const title = (ME && ME.title_name && !PV) ? ME.title_name : (PV && PV.title ? (ITEMS.find((x) => x.id === PV.title) || {}).name : (ME && ME.title_name)) || '';
      const name = (ME && ME.alias) || (status === 'on' ? 'Traveler' : 'Your name here');
      return glow(815, 160, 30) + glow(866, 166, 30) + glow(962, 96, 90, 'lamp')
        + `<button type="button" class="desk-pp" data-panel="cover" style="${box(300, 286, 452, 372)};background:${coverBg(l.cover)}" aria-label="Your Twysted Passport. Its cover: ${esc(l.cover ? (ITEMS.find((x) => x.id === l.cover) || {}).name || '' : 'the house leather')}"><b>Twisted</b><span>Passport</span></button>`
        + `<button type="button" class="nameplate" data-panel="title" style="${box(372, 392, 652, 442)}" aria-label="Your brass nameplate"><b>${esc(name)}</b>${title ? `<i>${esc(title)}</i>` : ''}</button>`
        + `<button type="button" class="inkwell" data-panel="ink" style="${box(726, 278, 792, 356)}" aria-label="Your ink">${C.INKS[l.ink] ? `<i style="background:${C.INKS[l.ink]}"></i>` : ''}</button>`
        + `<button type="button" class="deck" data-panel="cardback" style="${box(560, 272, 650, 356)}" aria-label="Your deck of cards"><span>${backArt(l.cardback, 60)}</span><span>${backArt(l.cardback, 60)}</span></button>`
        + `<a class="hs ledger" href="../#/account" style="${box(0, 142, 200, 300)}" aria-label="Your ledger: account settings"><i class="ledger-tag" aria-hidden="true">Ledger</i><span class="hs-l">Your ledger · Account settings</span></a>` + hs('data-panel="letters"', 0, 300, 250, 448, 'Letters from the road') + hs('data-go="shelves"', 185, 205, 415, 310, 'The scrolls: walk to the shelves')
        + arrow('b', 'overview', 'Stand up');
    }
    case 'window':
      return `<div class="town-wrap" data-town></div><div class="wx" data-wx style="${box(285, 0, 738, 432)}"></div>` + glow(646, 362, 34)
        + raven(712, 388, 820, 486) + hs('data-go="shelves"', 388, 445, 582, 528, 'The book on the seat: walk to the shelves') + arrow('b', 'overview', 'Step back');
    case 'shelves': {
      let h = '', row = 0, x = 214; const rows = [[214, 800, 178, 112], [220, 795, 300, 96]]; let shown = 0;
      for (const o of ownerPrivateListings()) {
        const ht = 112 * 0.92;
        h += `<button type="button" class="spine st-family" data-family="${esc(o.id)}" style="left:${X(x)};top:${Y(178 - ht)};width:${X(22)};height:${Y(ht)};--c:#2B2621" aria-label="${esc(o.name)} (${esc(OWNER_BADGE)})" title="${esc(o.name)} · ${esc(OWNER_BADGE)}"><i></i></button>`;
        x += 24;
      }
      if (!books.length && ownerPrivateListings().length) h += `<p class="brass-card" style="${box(380, 214, 640, 262)}">Your family file is on the shelf.</p>`;
      for (const b of books) {
        const R = rows[row]; if (!R) break; const w = 11 + (hash(b.id) % 7), ht = R[3] * (0.62 + ((hash(b.id) >> 5) % 30) / 100);
        if (x + w > R[1]) { row++; if (!rows[row]) break; x = rows[row][0]; }
        const Q = rows[row], hue = ['#4a0f12', '#1f2b3a', '#2a3a22', '#3a2a14', '#2b1a33', '#3d1010', '#262018', '#14281f'][hash(b.id) % 8];
        h += `<button type="button" class="spine" data-scroll="${esc(b.id)}" style="left:${X(x)};top:${Y(Q[2] - ht)};width:${X(w)};height:${Y(ht)};--c:${hue}" aria-label="${esc(b.name)}" title="${esc(b.name)}"><i></i></button>`;
        x += w + 1.5; shown++;
      }
      if (!books.length && !ownerPrivateListings().length) h += `<p class="brass-card" style="${box(380, 120, 640, 168)}">The shelves wait for the first Scroll you read.</p>`;
      if (books.length > shown) h += `<button type="button" class="brass-tag" data-panel="books" style="${at(742, 276)}">+${books.length - shown} more</button>`;
      const cub = [127, 183, 247, 307, 363, 423, 470, 525, 570, 632, 690, 735, 793, 852];
      ((S && S.deeds) || []).slice(0, 14).forEach((d, i) => { h += `<button type="button" class="dseal" data-deed="${i}" style="${at(cub[i], 382)}" aria-label="${esc(d.sold ? 'A Twysted Deed, since sold' : d.home ? 'A Twysted Deed neighborhood' : P.noAddr(d.name || 'A Twysted Deed'))}">D</button>`; });
      const miles = ((S && S.milestones) || []).filter((m) => m.reached).slice(-3);
      miles.forEach((m, i) => { h += `<button type="button" class="ms-tag" data-panel="books" style="${at([185, 375, 570][i], 498)}">${m.need} read</button>`; });
      return h + glow(706, 470, 30) + nyx(64, 44) + `<p class="view-cap" style="${at(512, 548)}">${books.length ? `${books.length} ${books.length === 1 ? 'Scroll' : 'Scrolls'} on your shelves${(S && S.deeds && S.deeds.length) ? ` · ${S.deeds.length} deed ${S.deeds.length === 1 ? 'seal' : 'seals'} in the cubbies` : ''}` : ''}</p>`
        + arrow('b', 'overview', 'Step back');
    }
    case 'cabinet': {
      let h = ''; const ow = ITEMS.filter((it) => owned(it.id)), by = (...s) => ow.filter((it) => s.includes(it.slot));
      const shelf = (list, y, draw, x0 = 330, step = 62) => list.slice(0, 6).forEach((it, i) => { h += draw(it, x0 + i * step, y); });
      ((S && S.trails) || []).slice(0, 5).forEach((t, i) => { h += `<button type="button" class="obj lantern" data-souv="trail:${i}" style="${at(338 + i * 52, 172)}" aria-label="Lantern: ${esc(t.name)}"><i></i></button>`; });
      const fk = ((S && S.firsts) || []).length;
      if (fk) h += `<button type="button" class="obj keys" data-souv="firsts" style="${at(640, 172)}" aria-label="${fk} first-to-find ${fk === 1 ? 'key' : 'keys'}">${Array.from({ length: Math.min(6, fk) }, (_, i) => `<i style="--k:${i}"></i>`).join('')}<b>${fk}</b></button>`;
      shelf(by('theme', 'ink'), 258, (it, x, y) => it.slot === 'theme'
        ? `<button type="button" class="obj jar" data-item="${it.id}" style="${at(x, y)};--c:${(C.THEMES[it.id] || {}).gold}" aria-label="${esc(it.name)}"><i></i></button>`
        : `<button type="button" class="obj ink" data-item="${it.id}" style="${at(x, y)};--c:${C.INKS[it.id]}" aria-label="${esc(it.name)}"><i></i></button>`);
      shelf(by('cover', 'cardback'), 345, (it, x, y) => it.slot === 'cover'
        ? `<button type="button" class="obj book" data-item="${it.id}" style="${at(x, y)};background:${C.COVERS[it.id]}" aria-label="${esc(it.name)}"></button>`
        : `<button type="button" class="obj card" data-item="${it.id}" style="${at(x, y)}" aria-label="${esc(it.name)}">${backArt(it.id, 30)}</button>`);
      shelf(by('map', 'title', 'radio'), 432, (it, x, y) => it.slot === 'map'
        ? `<button type="button" class="obj chart" data-item="${it.id}" style="${at(x, y)};--f:${C.MAPS[it.id]}" aria-label="${esc(it.name)}"><i></i></button>`
        : it.slot === 'title' ? `<button type="button" class="obj plaque" data-item="${it.id}" style="${at(x, y)}" aria-label="${esc(it.name)}"><i>${esc(it.name)}</i></button>`
          : `<button type="button" class="obj record" data-item="${it.id}" style="${at(x, y)}" aria-label="${esc(it.name)} record"><i></i></button>`);
      if (!ow.length) h += `<p class="brass-card" style="${box(380, 290, 640, 330)}">Empty glass. Whatever you claim stands here.</p>`;
      return hs('data-panel="cabinet"', 300, 90, 724, 512, 'Open the Curio Cabinet') + h
        + `<button type="button" class="brass-card cab-plate" data-panel="cabinet" style="${box(392, 520, 632, 566)}">${ME ? `${(ME.balance || 0).toLocaleString()} points to trade` : 'The Curio Cabinet'}</button>`
        + arrow('b', 'overview', 'Step back');
    }
    case 'photowall': {
      const fr = [[262, 63, 372, 173], [456, 63, 566, 173], [648, 63, 757, 173], [262, 243, 372, 355], [456, 243, 566, 355], [648, 243, 757, 355]];
      return fr.map((f, i) => `<div class="frame big" style="${box(...f)}">${frameImg(ph[i], i, 'Waiting for a photograph')}</div>${ph[i] ? `<span class="frame-lbl" style="${at((f[0] + f[2]) / 2, f[3] + 22)}">${esc(ph[i].name)}</span>` : ''}`).join('')
        + glow(90, 192, 30) + glow(147, 192, 30) + glow(866, 192, 30) + glow(920, 192, 30) + glow(510, 398, 30)
        + hs('data-panel="photos"', 340, 450, 680, 540, 'About the photographs') + arrow('b', 'overview', 'Step back');
    }
    case 'fireplace': {
      const cems = (S && S.cemeteries) || [];
      const rub = (c, i, f) => c ? `<button type="button" class="rubbing" data-place="${esc(c.id)}" data-kind="rubbing" style="${box(...f)}" aria-label="Grave rubbing: ${esc(P.noAddr(c.name || 'a cemetery'))}"><svg viewBox="0 0 60 70" aria-hidden="true"><path d="M14 64V30a16 16 0 0 1 32 0v34z" fill="none" stroke="#2b2b30" stroke-width="2.4"/><path d="M30 26v18M23 33h14" stroke="#2b2b30" stroke-width="2"/><path d="M18 52h24M20 57h20" stroke="#2b2b30" stroke-width="1" opacity=".6"/></svg><b>${esc(P.noAddr(c.name || ''))}</b></button>` : `<span class="frame-wait" style="${box(...f)};position:absolute">A rubbing waits here</span>`;
      return `<div class="fire" style="${box(440, 372, 590, 488)}"><i></i><i></i><i></i><i></i></div><i class="fire-light"></i>`
        + `<div class="clock" style="${box(489, 113, 529, 153)}"><i class="h"></i><i class="m"></i></div>`
        + rub(cems[cems.length - 1], 0, [88, 37, 188, 158]) + rub(cems[cems.length - 2], 1, [826, 37, 930, 158])
        + glow(324, 92, 24) + glow(354, 100, 24) + glow(666, 100, 24) + glow(695, 92, 24)
        + hs('data-act="sit"', 715, 265, 1015, 560, 'Sit by the fire a while') + arrow('l', 'photowall', 'The photograph wall') + arrow('r', 'tv', 'The television') + arrow('b', 'overview', 'Step back');
    }
    case 'tv':
      return `<div class="drape" aria-hidden="true"></div><div class="tv-screen" data-tv style="${box(398, 192, 627, 353)}"></div>`
        + `<button type="button" class="knob" data-act="tv-next" style="${box(409, 374, 437, 402)}" aria-label="Channel: next spot"></button><button type="button" class="knob" data-act="tv-power" style="${box(581, 374, 609, 402)}" aria-label="Turn the television on or off"></button>`
        + hs('data-act="tv-power"', 330, 150, 695, 520, 'Turn the television on or off', ' data-tvhs') + glow(595, 44, 34) + arrow('l', 'fireplace', 'The fireplace') + arrow('r', 'gramophone', 'The gramophone') + arrow('b', 'overview', 'Step back');
    case 'gramophone': {
      const st = stationsOwned();
      return `<div class="rec-sheen" style="${box(368, 318, 556, 360)}"></div><span class="rec-label" style="${at(460, 336)}">${esc((curStation() || {}).name || '')}</span>`
        + st.slice(0, 6).map((s, i) => `<span class="sleeve-tag" style="${at(540 + i * 34, 452 - (i % 2) * 4)}">${esc(s.name)}</span>`).join('')
        + glow(742, 250, 34) + hs('data-act="radio"', 300, 20, 615, 500, 'Play or stop the gramophone') + hs('data-panel="stations"', 505, 440, 780, 562, 'Choose a record')
        + arrow('l', 'tv', 'The television') + arrow('r', 'cabinet', 'The Curio Cabinet') + arrow('b', 'overview', 'Step back');
    }
  }
  return '';
}

/* ---------------------------------------------------------------- stage: render, walk, pan */
const views = () => $('#st-views');
function vpEl(v) {
  const el = document.createElement('section'); el.className = 'vp'; el.dataset.v = v; el.setAttribute('aria-label', VIEWS[v].name);
  el.innerHTML = `<div class="vp-pan"><img class="vp-img" src="${imgUrl(v)}" alt="" decoding="async" draggable="false"><i class="tint"></i><i class="flick"></i><div class="vp-ov">${overlays(v)}</div></div>`;
  el.append(...el.querySelectorAll('.vp-pan .st-arrow'));   // arrows live outside the panning layer so they stay on screen
  return el;
}
function size(el, keepPan) {
  const st = $('#st-stage').getBoundingClientRect(), pan = el.querySelector('.vp-pan'), r = 16 / 9;
  let w, h; if (st.width / st.height >= r) { w = st.width; h = w / r; } else { h = st.height; w = h * r; }
  pan.style.width = w + 'px'; pan.style.height = h + 'px'; el.dataset.pan = w > st.width + 2 ? '1' : '0';
  const min = st.width - w; if (!keepPan) panX = Math.max(min, Math.min(0, st.width / 2 - w * VIEWS[el.dataset.v].focus));
  panX = Math.max(min, Math.min(0, panX)); pan.style.setProperty('--px', panX + 'px'); pan.style.setProperty('--py', (st.height - h) / 2 + 'px');
  if (el.querySelector('.drape')) { const d = el.querySelector('.drape'); d.style.backgroundImage = `url(${imgUrl(el.dataset.v)})`; d.style.backgroundSize = `${w}px ${h}px`; }
  setBeam(el);
}
function setBeam(el) {
  const v = el.dataset.v, b = VIEWS[v].beam, pan = el.querySelector('.vp-pan');
  if (!dust) return; if (!b) { dust.setBeam(null); return; }
  const r = pan.getBoundingClientRect(), st = $('#st-stage').getBoundingClientRect();
  dust.setBeam(b.map(([x, y]) => [r.left - st.left + (x / 1024) * r.width, r.top - st.top + (y / 576) * r.height]));
}
function mountView(el) {
  const v = el.dataset.v;
  el.querySelectorAll('.raven').forEach((r) => animateRaven(r, sound));
  el.querySelectorAll('[data-wx]').forEach((w) => weatherCanvas(w, WX.kind));
  const t = el.querySelector('[data-town]'); if (t) t.innerHTML = townSvg(TOWN, { moon: moonPhase(), season: SNOWY ? 'winter' : '', seed: hash(P.remote.uid || 'x') % 97 });
  const scr = el.querySelector('[data-tv]'); if (scr) { const was = tv && tv.on; tv = mountTV(scr, { spots: () => spots, onPower: tvPower }); if (was) tv.power(true); el.classList.toggle('tv-is-on', !!(tv && tv.on)); }
  if (v === 'fireplace') tickClock(el);
  if (v === 'gramophone') el.classList.toggle('playing', !!(radio && !radio.paused));
}
function tickClock(el) {
  const c = el.querySelector('.clock'); if (!c) return; const d = new Date();
  c.querySelector('.h').style.transform = `rotate(${(d.getHours() % 12) * 30 + d.getMinutes() / 2}deg)`; c.querySelector('.m').style.transform = `rotate(${d.getMinutes() * 6}deg)`;
}
setInterval(() => { const el = document.querySelector(`.vp[data-v="fireplace"]`); if (el) tickClock(el); }, 20000);

function render(v = cur) {          // repaint the current view in place (after data or loadout changes)
  const old = document.querySelector('.vp.on'); const el = vpEl(v); el.classList.add('on');
  const same = !!old && old.dataset.v === v;
  if (old) old.replaceWith(el); else views().appendChild(el);
  size(el, same); mountView(el); paintNav();   // first paint centres the view on its focus (phones see the middle of the room)
}
function preload(v) { const i = RING.indexOf(v); [RING[(i + 1) % RING.length], RING[(i + RING.length - 1) % RING.length], 'overview'].forEach((n) => { const im = new Image(); im.src = imgUrl(n); }); }
async function go(v, origin) {
  if (busy || !VIEWS[v] || v === cur) return; busy = true; closePanel();
  const old = document.querySelector('.vp.on'), el = vpEl(v), back = v === 'overview';
  const im = el.querySelector('.vp-img'); const ready = im.complete ? Promise.resolve() : new Promise((r) => { im.onload = r; im.onerror = r; setTimeout(r, 1500); });
  el.classList.add('enter', back ? 'from-near' : 'from-far'); views().appendChild(el); size(el, false);
  await ready;
  if (old && origin && !reduced()) { const op = old.querySelector('.vp-pan'); op.style.transformOrigin = origin; }
  sound.step();
  requestAnimationFrame(() => { el.classList.add('on'); el.classList.remove('enter'); if (old) old.classList.add(back ? 'leave-back' : 'leave'); });
  cur = v; mountView(el); paintNav(); history.replaceState(history.state, '', '#' + v);
  sound.setNear(VIEWS[v].near);
  setTimeout(() => { if (old) old.remove(); el.classList.remove('from-near', 'from-far'); busy = false; }, reduced() ? 260 : 900);
  preload(v);
}
function paintNav() {
  $('#st-nav').innerHTML = RING.map((v) => `<button type="button" data-go="${v}" aria-current="${v === cur}">${esc(VIEWS[v].name.replace(/^The /, ''))}</button>`).join('');
  const m = moonPhase(), wxLine = WX.kind === 'clear' ? 'a clear night' : WX.kind === 'fog' ? 'fog' : WX.kind;
  const tip = { overview: 'Tap a place in the room to walk to it.', desk: 'Passport, nameplate, ink and cards. The ledger opens your account.', window: `${m.name} tonight, ${wxLine}${WX.src === 'local' ? ' where you are' : WX.src === 'season' ? ', by the season' : ''}. The town out there grows with the places you save.`,
    shelves: 'Pull a Scroll from the shelf to read it.', cabinet: 'Tap the glass to open the cabinet.', photowall: 'Photographs of public places you stamped.', fireplace: 'Sit in the chair and let the room play.', tv: tv && tv.on ? 'The channel knob finds another spot.' : 'Tap the set to turn it on.', gramophone: radio && !radio.paused ? 'Tap the horn to lift the needle.' : 'Tap the horn to play a record.' };
  $('#st-where').innerHTML = `<b>${esc(VIEWS[cur].name)}</b> <span>${esc(tip[cur] || '')}</span>`;
}

/* ---------------------------------------------------------------- panels */
let PSTACK = [];   // the list a place was opened from, so its overlay can step back to it
function panel(html, cls = '', keep = false) {
  const d = $('#st-panel'), body = $('#st-panel-body');
  if (!keep) PSTACK = [];
  d.className = 'st-panel ' + cls; body.innerHTML = html; body.scrollTop = 0; d.querySelector('.st-panel-in').scrollTop = 0;
  if (!d.open) { d.showModal(); if (!(history.state && history.state.stPanel)) history.pushState({ stPanel: 1 }, '', '#' + cur); }
}
function closePanel() { const d = $('#st-panel'); if (d.open) d.close(); }
// Esc, the ×, a backdrop tap or browser Back all land on the same view, sound and radio untouched.
window.addEventListener('popstate', () => { const d = $('#st-panel'); if (d.open && !(history.state && history.state.stPanel)) d.close(); });
const chip = (id, text, sub, kind = 'card') => id ? `<button type="button" class="st-chip" data-place="${esc(id)}" data-kind="${kind}">${esc(text)}${sub ? ' <small>· ' + esc(sub) + '</small>' : ''}</button>` : `<span class="st-chip dim">${esc(text)}${sub ? ' · ' + esc(sub) : ''}</span>`;
function signInLine() { return status === 'on' ? '' : '<p class="pn-note">Sign in on the <a href="../#/account">Account page</a> and your study fills with what you earn on the road.</p>'; }
function openSouv(key) {
  const [k, i] = key.split(':'); if (!S) return panel('<h2 id="st-panel-h">Nothing here yet</h2>' + signInLine());
  if (k === 'trail') { const t = S.trails[+i]; if (!t) return; panel(`<p class="pn-k">A lantern from the road</p><h2 id="st-panel-h">${esc(t.name)}</h2><p>Finished ${esc(fmt(t.at))}. Every stop on it:</p><div class="st-chips">${(t.stops || []).map((s) => chip(s.id, P.noAddr(s.name), s.town)).join('')}</div>`); }
  else if (k === 'cems') panel(`<p class="pn-k">Grave rubbings</p><h2 id="st-panel-h">${S.cemeteries.length} ${S.cemeteries.length === 1 ? 'cemetery' : 'cemeteries'}</h2><p>One rubbing for each cemetery in your passport.</p><div class="st-chips">${S.cemeteries.map((c) => chip(c.id, P.noAddr(c.name || 'A cemetery'), c.town, 'rubbing')).join('')}</div>`);
  else if (k === 'firsts') panel(`<p class="pn-k">Keys of the first to find</p><h2 id="st-panel-h">${S.firsts.length} ${S.firsts.length === 1 ? 'key' : 'keys'}</h2><p>You were the first traveler to check in at each of these.</p><div class="st-chips">${S.firsts.map((f) => chip(f.id, P.noAddr(f.name || 'A place'), f.town)).join('')}</div>`);
}
function openDeed(i) {
  const d = S && S.deeds[+i]; if (!d) return;
  panel(d.sold ? `<p class="pn-k">A sealed scroll</p><h2 id="st-panel-h">A Twysted Deed, since sold</h2><p>${esc(placeLine(d) || 'A town')}. Stamped ${esc(fmt(d.at))}. Once a deed sells, its keepsake keeps only the town.</p>`
    : `<p class="pn-k">A sealed scroll</p><h2 id="st-panel-h">${esc(d.home ? 'A Twysted Deed neighborhood' : P.noAddr(d.name || 'A Twysted Deed'))}</h2><p>${esc(placeLine(d))}. Stamped ${esc(fmt(d.at))}.${d.home ? ' A private home: the keepsake is for the neighborhood only.' : ''}</p>${d.home ? '' : `<p class="pn-acts"><button type="button" class="st-btn p" data-place="${esc(d.id)}" data-kind="scroll">Unroll it here</button></p>`}`);
}
function openScroll(id) {
  const b = scrollsRead().find((x) => x.id === id); if (!b) return; return openPlace(id, 'scroll');
}
/* ---------------------------------------------------------------- a place, held in the room (t470u)
   Everything opened in the study stays in the study: the Scroll unrolls on the desk, a rubbing is held up to the candle,
   a photograph comes off the wall, a letter is a passport page. The map and the full Scroll are secondary links, and
   browser Back from them returns to this view with the same overlay open. */
let ENR = null; const ENRC = new Map();
async function enrich(id) {
  if (!/^L:/.test(id)) return null;
  try {
    if (!ENR) ENR = fetch('place-cells.json').then((r) => r.json()).then((j) => { const m = new Map(); for (const [k, ids] of Object.entries(j.all || j.c || {})) for (const i of ids) m.set(i, k); return { v: j.v, m }; });
    const ix = await ENR, sid = id.slice(2), k = ix.m.get(sid); if (!k) return null;
    if (!ENRC.has(k)) ENRC.set(k, fetch(`../live/layers/e/${k}.json?v=${ix.v}`).then((r) => r.json()).then((j) => j.e || {}));
    return (await ENRC.get(k))[sid] || null;
  } catch { return null; }
}
function knownName(id) {
  const all = [...((S && S.stamped) || []), ...((S && S.cemeteries) || []), ...((S && S.firsts) || []), ...((S && S.trails) || []).flatMap((t) => t.stops || []), ...PHOTOS, ...(spots || [])];
  return all.find((x) => x && x.id === id) || null;
}
const KIND_K = { scroll: 'Unrolled on the desk', rubbing: 'Held up to the candle', photo: 'Taken down from the wall', card: 'A page from your passport' };
async function openPlace(id, kind = 'card', keep = false) {
  const l = P.RAW.get(id), k0 = knownName(id) || {}, home = l ? isPrivateHome(l) : false;
  const back = PSTACK.length ? '<button type="button" class="st-btn" data-pback>‹ Back</button>' : '';
  const head = (name, sub) => `<p class="pn-k">${KIND_K[kind] || KIND_K.card}</p><h2 id="st-panel-h">${esc(name)}</h2>${sub ? `<p class="pn-sub">${esc(sub)}</p>` : ''}`;
  panel(`<div class="pl-body"><div class="pl-wait">${head(P.noAddr(k0.name || (l && l.name) || 'A place'), k0.town || '')}<p class="pn-note">Unrolling…</p></div></div>`, 'place pk-' + kind, keep);
  const e = home ? null : await enrich(id);
  const name = home ? 'A Twysted Deed neighborhood' : P.noAddr((l && l.name) || k0.name || 'A place');
  const sub = home ? (k0.town || '') : [(l && (l.place || l.town)) || k0.town, k0.at ? 'stamped ' + fmt(k0.at) : ''].filter(Boolean).join(' · ');
  const ph = home ? null : (PHOTOS.find((x) => x.id === id) || (e && e.ph && /^https:/.test(e.ph.u) && !HOUSEY.test([k0.name, e.ph.alt, e.ph.l, e.ph.u].join(' ').replace(/[_-]/g, ' ')) ? { src: e.ph.u, credit: [e.ph.a, e.ph.lic, e.ph.src].filter(Boolean).join(' · ') } : null)
    || (() => { const i = l && (l.images || []).find((x) => x && PHOTO_OK.has(x.image_type) && /^https?:/.test(x.url || x.src || '')); return i ? { src: i.url || i.src, credit: i.credit || '' } : null; })());
  const text = home ? '' : (l && (l.summary || l.hook)) || (e && (e.d || (e.wx && e.wx[0]))) || '';
  const ins = !home && e && e.ins ? e.ins : '';
  const facts = !home && e && Array.isArray(e.f) ? e.f.filter((f) => !/^address$/i.test(f[0])).slice(0, 5) : [];
  const listing = l && !String(id).includes(':');
  const mapHref = '../live/?place=' + encodeURIComponent(id), scrollH = scrollHref(id), passH = passportHref(id);
  const acts = home ? '' : `<p class="pn-acts">${back}${listing ? `<a class="st-btn" href="${scrollH}" data-leave="${esc(id)}" data-leavekind="${kind}">Read the full Scroll</a>` : ''}<a class="st-btn" href="${mapHref}" data-leave="${esc(id)}" data-leavekind="${kind}">Find it on the map</a>${!listing ? `<a class="st-btn ghost" href="${passH}" data-leave="${esc(id)}" data-leavekind="${kind}">Its passport page</a>` : ''}</p>`;
  const html = kind === 'photo' && ph ? `<figure class="pl-photo"><img src="${esc(ph.src)}" alt="${esc(name)}" referrerpolicy="no-referrer">${ph.credit ? `<figcaption>Photo: ${esc(ph.credit)}</figcaption>` : ''}</figure>${head(name, sub)}${text ? `<p>${esc(text)}</p>` : ''}`
    : kind === 'rubbing' ? `<div class="pl-rub"><svg viewBox="0 0 60 70" aria-hidden="true"><path d="M14 64V30a16 16 0 0 1 32 0v34z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M30 26v18M23 33h14" stroke="currentColor" stroke-width="2"/></svg>${head(name, sub)}${ins ? `<blockquote>${esc(ins)}</blockquote>` : ''}${text ? `<p>${esc(text)}</p>` : '<p class="pn-sub">Charcoal on paper, from the gate of a cemetery you stamped.</p>'}</div>`
    : `<div class="pl-sheet">${head(name, sub)}${ph && kind === 'scroll' ? `<figure class="pl-photo sm"><img src="${esc(ph.src)}" alt="" referrerpolicy="no-referrer">${ph.credit ? `<figcaption>Photo: ${esc(ph.credit)}</figcaption>` : ''}</figure>` : ''}${home ? '<p>A private home. Its keepsake keeps only the neighborhood.</p>' : text ? `<p>${esc(text)}</p>` : ''}${ins ? `<blockquote>${esc(ins)}</blockquote>` : ''}${facts.length ? `<dl class="pl-facts">${facts.map((f) => `<dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd>`).join('')}</dl>` : ''}</div>`;
  const dlg = $('#st-panel'); if (!dlg.open) return;
  $('#st-panel-body').innerHTML = `<div class="pl-body">${html}${acts || (back ? `<p class="pn-acts">${back}</p>` : '')}</div>`;
}
function panelFor(k) {
  if (k === 'cabinet') return openCabinet('theme');
  if (['cover', 'title', 'ink', 'cardback', 'map', 'theme', 'radio'].includes(k)) return openCabinet(k);
  if (k === 'letters') {
    const st = ((S && S.stamped) || []).slice(0, 14);
    return panel(`<p class="pn-k">Letters from the road</p><h2 id="st-panel-h">${st.length ? 'Where you have been lately' : 'No letters yet'}</h2>${st.length ? `<div class="st-chips">${st.map((s) => chip(s.id, P.noAddr(s.name || 'A place'), [s.town, fmt(s.at)].filter(Boolean).join(' · '))).join('')}</div><p class="pn-note"><a href="../passport/">Open your Twysted Passport</a></p>` : '<p>Stamp a place from the live map and its letter arrives here.</p>' + signInLine()}`);
  }
  if (k === 'books') { const b = scrollsRead(); const ms = ((S && S.milestones) || []).filter((m) => m.reached); return panel(`<p class="pn-k">Your shelves</p><h2 id="st-panel-h">${b.length} ${b.length === 1 ? 'Scroll' : 'Scrolls'}</h2>${ms.length ? `<p>${ms.map((m) => `<span class="st-chip">${m.need} read</span>`).join(' ')}</p>` : ''}<div class="st-chips">${b.map((x) => chip(x.id, x.name, '', 'scroll')).join('')}</div>${b.length ? '' : '<p>Open a Scroll in the archive and it takes a place on your shelves.</p>' + signInLine()}`); }
  if (k === 'photos') return panel(`<p class="pn-k">The photograph wall</p><h2 id="st-panel-h">${PHOTOS.length ? `${PHOTOS.length} ${PHOTOS.length === 1 ? 'photograph' : 'photographs'}` : 'Empty frames, for now'}</h2><p>Each frame holds a real photograph of a public place you stamped: a photo from its Scroll, a community photo a keeper approved, or the one you took for a wax seal. Private homes never hang here. Stamp more public places and the frames fill.</p>${PHOTOS.length ? `<div class="st-list">${PHOTOS.map((p) => `<button type="button" class="st-row" data-place="${esc(p.id)}" data-kind="photo"><b>${esc(p.name)}</b>${p.credit ? `<span>Photo: ${esc(p.credit)}</span>` : ''}</button>`).join('')}</div>` : ''}${signInLine()}`);
  if (k === 'stations') return openStations();
}

/* ---------------------------------------------------------------- the Curio Cabinet */
function preview(it) {
  if (it.slot === 'theme') { const t = C.THEMES[it.id] || {}; return `<div class="pv-theme" style="--a:${t.bg};--b:${t.panel2};--c:${t.gold};--d:${t.gold2};--e:${t.crimson}"><i></i><i></i><i></i><b>Aa</b></div>`; }
  if (it.slot === 'map') return `<svg viewBox="0 0 200 120" width="100%" style="filter:${C.MAPS[it.id]}" aria-hidden="true"><rect width="200" height="120" fill="#f2efe9"/><path d="M0 30h200M0 78h200M46 0v120M120 0v120M160 0v120" stroke="#fff" stroke-width="7"/><path d="M0 104q60-36 110-20t90-30" fill="none" stroke="#f7c873" stroke-width="6"/><rect x="60" y="40" width="44" height="28" fill="#c8e0b4"/><path d="M128 88h26v22h-26z" fill="#aad3df"/><circle cx="86" cy="54" r="5" fill="#b21226"/></svg>`;
  if (it.slot === 'cardback') return C.backSvg(it.id, 70);
  if (it.slot === 'cover') return `<div class="td-cover" style="background:${C.COVERS[it.id]}">TWISTED<br>PASSPORT</div>`;
  if (it.slot === 'ink') return `<svg viewBox="0 0 120 120" width="96" height="96" aria-hidden="true"><g fill="none" stroke="${C.INKS[it.id]}" stroke-width="3"><circle cx="60" cy="60" r="52"/><circle cx="60" cy="60" r="45" stroke-width="1.4"/><path d="M53 70V59a7 7 0 0 1 14 0v11z" stroke-width="2"/><path d="M60 56v9M57 59h6M49 70h22" stroke-width="1.8"/></g><text x="60" y="94" text-anchor="middle" font-family="Special Elite, monospace" font-size="8" fill="${C.INKS[it.id]}">INK STAMP</text></svg>`;
  if (it.slot === 'title') return `<div class="pv-plate"><b>${esc((ME && ME.alias) || 'Your name')}</b><i>${esc(it.name)}</i></div>`;
  if (it.slot === 'radio') return `<div class="pv-record"><i></i><b>${esc(it.name)}</b></div>`;
  return '';
}
let cabTab = 'theme', armed = '';
function openCabinet(slot) {
  cabTab = slot || cabTab; armed = '';
  const me = ME, list = ITEMS.filter((it) => it.slot === cabTab);
  const tabs = C.SLOTS.filter(([k]) => ITEMS.some((it) => it.slot === k)).map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === cabTab}">${esc(t)}</button>`).join('');
  const def = cabTab !== 'radio' && status === 'on' && me && me.loadout && me.loadout[cabTab] ? `<article class="it"><div class="it-pv"><p class="st-empty">The house finish</p></div><h3>House default</h3><p>The Twysted Deeds original.</p><div class="it-act"><button type="button" class="st-btn" data-unequip="${cabTab}">Use the default</button></div></article>` : '';
  panel(`<p class="pn-k">Behind the glass</p><h2 id="st-panel-h">The Curio Cabinet</h2>
    <p class="cab-bal">${me ? `<span><b>${(me.balance || 0).toLocaleString()}</b> points to trade</span><span><b>${(me.earned || 0).toLocaleString()}</b> lifetime</span><span><b>${esc((me.rank && me.rank.name) || 'Wanderer')}</b></span>` : '<span>Finishes for your study and the whole app, claimed with points you earn on the road.</span>'}</p>
    <div class="cab-tabs" role="tablist">${tabs}</div><div class="cab-items">${list.map(itemCard).join('') + def || '<p class="st-empty">This drawer is empty.</p>'}</div>
    <p class="pn-note">Claiming trades points you have to spend. Lifetime points and rank never go down. Souvenirs can’t be claimed: they come home from the road.</p>${signInLine()}`, 'cab');
}
function itemCard(it) {
  const have = owned(it.id), on = equipped(it), bal = (ME && ME.balance) || 0, myRank = ME && ME.rank && ME.rank.id;
  const gated = it.rank_req && (!myRank || rankOrd[myRank] < rankOrd[it.rank_req]);
  const pv = ['theme', 'cover', 'cardback', 'ink', 'title'].includes(it.slot) && !on ? `<button type="button" class="st-btn" data-preview="${it.id}">Preview</button>` : '';
  let act = '';
  if (status !== 'on') act = '<p class="it-msg">Sign in to claim.</p>';
  else if (have && it.slot === 'radio') act = '<p class="it-msg ok">Yours. It plays on the gramophone and the Twysted Tales radio.</p>';
  else if (have) act = on ? `<button type="button" class="st-btn" data-unequip="${it.slot}">Take it off</button>` : `${pv}<button type="button" class="st-btn p" data-equip="${it.id}">Use it</button>`;
  else if (gated) act = `${pv}<button type="button" class="st-btn" disabled>${esc(C.RANK_NAME[it.rank_req])} rank and above</button>`;
  else if (bal < it.price) act = `${pv}<button type="button" class="st-btn" disabled>Claim for ${it.price.toLocaleString()} points</button><p class="it-msg">${(it.price - bal).toLocaleString()} more points to go.</p>`;
  else act = `${pv}<button type="button" class="st-btn p${armed === it.id ? ' arm' : ''}" data-claim="${it.id}">${armed === it.id ? `Tap again to trade ${it.price.toLocaleString()} points` : `Claim for ${it.price.toLocaleString()} points`}</button>`;
  return `<article class="it${on ? ' on' : ''}" data-item-card="${it.id}"><div class="it-pv">${preview(it)}</div><h3>${esc(it.name)}</h3>
    <p class="it-meta"><span>${it.price.toLocaleString()} points</span>${it.rank_req ? `<span class="gate${gated ? ' no' : ''}">${esc(C.RANK_NAME[it.rank_req])}</span>` : ''}${have ? '<span class="gate">Yours</span>' : ''}${on ? '<span class="gate">In use</span>' : ''}</p>
    <p>${esc(it.blurb)}</p><div class="it-act">${act}</div><p class="it-msg" data-msg></p></article>`;
}
function startPreview(id) {
  const it = ITEMS.find((x) => x.id === id); if (!it) return;
  PV = { ...((ME && ME.loadout) || {}), [it.slot]: it.id }; C.preview({ [it.slot]: it.id }); applyRoomTheme(); closePanel();
  const where = { cover: 'desk', cardback: 'desk', ink: 'desk', title: 'desk' }[it.slot];
  if (where && cur !== where) go(where); else render();
  const can = status === 'on' && !owned(it.id) && (ME && ME.balance >= it.price) && !(it.rank_req && rankOrd[(ME.rank || {}).id] < rankOrd[it.rank_req]);
  const bar = $('#st-preview'); bar.hidden = false;
  bar.innerHTML = `<span>Previewing <b>${esc(it.name)}</b></span>${owned(it.id) ? `<button type="button" class="st-btn p" data-equip="${it.id}">Use it</button>` : can ? `<button type="button" class="st-btn p" data-claim="${it.id}" data-from-preview>Claim for ${it.price.toLocaleString()} points</button>` : ''}<button type="button" class="st-btn" data-endpreview>Put it back</button>`;
}
function endPreview(repaint = true) { if (!PV) return; PV = null; C.endPreview(); applyRoomTheme(); $('#st-preview').hidden = true; if (repaint) render(); }
function unlockMoment(it) {
  const fx = $('#st-seal'); fx.hidden = false;
  fx.innerHTML = `<div class="seal"><svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="wx" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#d23a2a"/><stop offset=".6" stop-color="#8a1010"/><stop offset="1" stop-color="#4a0505"/></radialGradient></defs><path d="M60 6c10 0 14 6 22 8s14 2 18 10-2 14 0 22 8 12 6 20-10 10-14 16-4 14-12 18-14-2-20-2-14 6-22 2-6-12-12-18-12-6-14-16 4-14 2-22-6-14-2-20 12-6 18-10 10-8 20-8z" fill="url(#wx)"/><circle cx="60" cy="60" r="34" fill="none" stroke="#5e0808" stroke-width="3"/><text x="60" y="74" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="40" fill="#f3d3c0">TD</text></svg></div><p>${esc(it.name)} is yours</p>`;
  document.body.classList.add('flare'); sound.chime();
  setTimeout(() => { document.body.classList.remove('flare'); }, 1600); setTimeout(() => { fx.hidden = true; }, 2600);
}

/* ---------------------------------------------------------------- gramophone and television (never both) */
function stationsAll() { return (PACK && PACK.stations) || []; }
function stationsOwned() { return stationsAll().filter((s) => s.free || s.is_default || (PACK && PACK.all_open) || (ME && (ME.stations || []).includes(s.id))); }
function curStation() { let id = null; try { id = localStorage.getItem('td-study-station'); } catch { /* */ } return stationsOwned().find((s) => s.id === id) || stationsOwned()[0] || null; }
function openStations() {
  const all = stationsAll(), mine = new Set(stationsOwned().map((s) => s.id)), c = curStation();
  panel(`<p class="pn-k">The record sleeves</p><h2 id="st-panel-h">Choose a record</h2><div class="st-list">${all.map((s) => mine.has(s.id)
    ? `<button type="button" class="st-row${c && c.id === s.id ? ' on' : ''}" data-station="${s.id}"><b>${esc(s.name)}</b><span>${esc(s.tagline || '')}</span></button>`
    : `<div class="st-row lock"><b>${esc(s.name)}</b><span>${esc(s.tagline || '')}${s.in_cabinet && s.price ? ` · Claim for ${Number(s.price).toLocaleString()} points in the Curio Cabinet` : ''}</span></div>`).join('') || '<p>The records are still arriving.</p>'}</div>
    <p class="pn-note">The same stations play on the Twysted Tales radio on the live map. Every record is a public-domain recording made before 1926.</p>`);
}
function radioPlay(on = !(radio && !radio.paused)) {
  if (!on) { if (radio) radio.pause(); sound.duck(1); paintRadio(); return; }
  if (tv && tv.on) tv.power(false);
  const st = curStation(), pool = ((PACK && PACK.tracks) || []).filter((t) => (t.stations || []).includes(st && st.id));
  if (!pool.length) { say('This record is still being pressed.'); return; }
  if (!radio) { radio = new Audio(); radio.preload = 'none'; radio.volume = 0.55; radio.addEventListener('ended', () => radioNext()); radio.addEventListener('pause', paintRadio); radio.addEventListener('play', paintRadio); }
  radio._pool = pool; radioNext(); sound.duck(0.35);
}
function radioNext() { const p = radio._pool || []; const t = p[Math.floor(Math.random() * p.length)]; if (!t) return; radio.src = '../' + t.file; radio.play().catch(() => say('Tap the horn again to start the record.')); radio._t = t; paintRadio(); }
function paintRadio() { const el = document.querySelector('.vp.on[data-v="gramophone"]'); if (el) el.classList.toggle('playing', !!(radio && !radio.paused)); if (radio && !radio.paused && radio._t) $('#st-where').innerHTML = `<b>The gramophone</b> <span>${esc(radio._t.title)} · ${esc(radio._t.performer || '')}, ${radio._t.year}</span>`; else if (cur === 'gramophone') paintNav(); }
function tvPower(on) {
  if (on && radio && !radio.paused) { radio.pause(); }
  sound.duck(on ? 0.3 : 1);
  const el = document.querySelector('.vp.on[data-v="tv"]'); if (el) el.classList.toggle('tv-is-on', on); paintNav();
}

/* ---------------------------------------------------------------- theme on the room */
function applyRoomTheme() { const id = loadout().theme; document.documentElement.dataset.room = C.THEMES[id] ? id : ''; }
function paintWho() {
  const me = ME;
  $('#st-who').innerHTML = status !== 'on' ? '<a href="../#/account">Sign in to fill your study</a>'
    : `<b>${esc(me && me.alias ? me.alias : 'Traveler')}</b>${me && me.title_name ? ` <i>${esc(me.title_name)}</i>` : ''}<span>${((me && me.balance) || 0).toLocaleString()} points to trade</span>`;
}

/* ---------------------------------------------------------------- input */
document.addEventListener('click', async (e) => {
  if (dragged) { e.preventDefault(); e.stopPropagation(); return; }
  const t = e.target.closest('[data-family],[data-go],[data-place],[data-pback],[data-leave],[data-panel],[data-act],[data-souv],[data-deed],[data-scroll],[data-item],[data-tab],[data-claim],[data-equip],[data-unequip],[data-preview],[data-endpreview],[data-close],[data-nyx],[data-station],[data-mix],[data-wxpick]');
  if (!t) return;
  const d = t.dataset;
  if (d.go) { const r = t.getBoundingClientRect(), pan = document.querySelector('.vp.on .vp-pan').getBoundingClientRect(); go(d.go, `${((r.left + r.width / 2 - pan.left) / pan.width * 100).toFixed(1)}% ${((r.top + r.height / 2 - pan.top) / pan.height * 100).toFixed(1)}%`); return; }
  if ('close' in d) { closePanel(); return; }
  if (d.panel) { panelFor(d.panel); return; }
  if (d.place) { e.preventDefault(); const d0 = $('#st-panel'); if (d0.open && !d0.classList.contains('place')) PSTACK.push([$('#st-panel-body').innerHTML, d0.className.replace('st-panel', '').trim()]); openPlace(d.place, d.kind || 'card', true); return; }
  if ('pback' in d) { const [h, c] = PSTACK.pop() || []; if (h) panel(h, c, true); else closePanel(); return; }
  if (d.leave) { history.replaceState({ stPanel: 1, open: d.leave, kind: d.leavekind || 'card' }, '', '#' + cur); return; }   // let the link go; Back reopens this
  if (d.souv) { e.preventDefault(); openSouv(d.souv); return; }
  if (d.deed) { openDeed(d.deed); return; }
  if (d.scroll) { openScroll(d.scroll); return; }
  if (d.family) { openFamily(d.family); return; }
  if (d.item) { const it = ITEMS.find((x) => x.id === d.item); if (it) openCabinet(it.slot); return; }
  if (d.tab) { openCabinet(d.tab); return; }
  if (d.preview) { startPreview(d.preview); return; }
  if ('endpreview' in d) { endPreview(); return; }
  if (d.station) { try { localStorage.setItem('td-study-station', d.station); } catch { /* */ } closePanel(); render(); radioPlay(true); return; }
  if ('nyx' in d) { try { const k = 'td-nyx', a = JSON.parse(localStorage.getItem(k) || '[]'); if (!a.includes('study')) { a.push('study'); localStorage.setItem(k, JSON.stringify(a)); } } catch { /* */ } say('Nyx has been reading over your shoulder. She has opinions about your shelving.'); return; }
  if (d.mix) { sound.setMix(d.mix, sound.mix[d.mix] > 0 ? 0 : (d.mix === 'thunder' ? 1 : 0.5)); openMixer(); return; }
  if (d.wxpick) { try { localStorage.setItem('td-study-wx', d.wxpick); } catch { /* */ } WX = await weather(); sound.setWeather(WX.kind); render(); openMixer(); return; }
  if (d.act === 'sit') { sit(true); return; }
  if (d.act === 'tv-power') { if (tv) tv.power(); return; }
  if (d.act === 'tv-next') { if (tv) tv.next(); return; }
  if (d.act === 'radio') { radioPlay(); return; }
  const card = t.closest('[data-item-card]'), msg = card && card.querySelector('[data-msg]');
  try {
    if (d.claim) {
      const fromPv = 'fromPreview' in d;
      if (armed !== d.claim && !fromPv) { armed = d.claim; const it = ITEMS.find((x) => x.id === d.claim); card.outerHTML = itemCard(it); return; }
      if (fromPv && t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = `Tap again to trade ${(ITEMS.find((x) => x.id === d.claim) || {}).price.toLocaleString()} points`; t.classList.add('arm'); return; }
      armed = ''; t.disabled = true;
      const r = await rpc('cabinet_buy', { p_item: d.claim });
      const it = ITEMS.find((x) => x.id === r.item);
      ME = await rpc('cabinet_me');
      if (it && it.slot !== 'radio') ME = await rpc('cabinet_equip', { p_slot: it.slot, p_item: it.id });
      endPreview(false); C.accept(ME); applyRoomTheme(); closePanel(); unlockMoment(it || { name: 'It' });
      say(`${it ? it.name : 'It'} is yours${it && it.slot !== 'radio' ? ' and in use' : ''}. ${Number(r.spent).toLocaleString()} points traded; lifetime points and rank are untouched.`);
      paintWho(); render();
    } else if (d.equip) {
      const it = ITEMS.find((x) => x.id === d.equip); t.disabled = true;
      ME = await rpc('cabinet_equip', { p_slot: it.slot, p_item: it.id }); endPreview(false); C.accept(ME); applyRoomTheme(); closePanel(); say(`${it.name} is in use.`); paintWho(); render();
    } else if (d.unequip) {
      t.disabled = true; ME = await rpc('cabinet_equip', { p_slot: d.unequip, p_item: null }); C.accept(ME); applyRoomTheme(); say('Back to the house finish.'); paintWho(); render(); openCabinet(d.unequip);
    }
  } catch (err) { armed = ''; if (msg) msg.textContent = err.message; else say(err.message); t.disabled = false; }
});
$('#st-panel').addEventListener('click', (e) => { if (e.target === e.currentTarget) closePanel(); });
$('#st-panel').addEventListener('close', () => { armed = ''; PSTACK = []; if (history.state && history.state.stPanel) history.back(); });

// drag to look around (phones), swipe to turn, arrow keys
let dragged = false;
(() => {
  let x0 = 0, p0 = 0, down = false, moved = 0;
  const stage = $('#st-stage');
  stage.addEventListener('pointerdown', (e) => { if (e.button) return; down = true; dragged = false; moved = 0; x0 = e.clientX; p0 = panX; });
  addEventListener('pointermove', (e) => {
    if (!down) { parallax(e); return; }
    const dx = e.clientX - x0; moved = dx; if (Math.abs(dx) > 8) dragged = true; if (!dragged) return;
    const el = document.querySelector('.vp.on'); if (!el || el.dataset.pan !== '1') return;
    const pan = el.querySelector('.vp-pan'), st = stage.getBoundingClientRect(), min = st.width - pan.getBoundingClientRect().width;
    panX = Math.max(min - 40, Math.min(40, p0 + dx)); pan.style.setProperty('--px', panX + 'px');
  });
  addEventListener('pointerup', () => {
    if (!down) return; down = false; const el = document.querySelector('.vp.on'); if (!el) return;
    const pannable = el.dataset.pan === '1', st = stage.getBoundingClientRect(), pan = el.querySelector('.vp-pan'), min = st.width - parseFloat(pan.style.width);
    const i = RING.indexOf(cur);
    if (dragged && (!pannable ? Math.abs(moved) > 70 : (panX > 25 || panX < min - 25))) { go(RING[(i + (moved < 0 ? 1 : RING.length - 1)) % RING.length]); }
    else if (pannable) { panX = Math.max(min, Math.min(0, panX)); pan.style.setProperty('--px', panX + 'px'); setBeam(el); }
    setTimeout(() => { dragged = false; }, 30);
  });
})();
function parallax(e) {
  if (reduced() || matchMedia('(pointer: coarse)').matches) return;
  const el = document.querySelector('.vp.on .vp-pan'); if (!el) return;
  const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
  el.style.setProperty('--tx', (-nx * 10).toFixed(1) + 'px'); el.style.setProperty('--ty', (-ny * 6).toFixed(1) + 'px');
}
document.addEventListener('keydown', (e) => {
  if ($('#st-panel').open || /input|textarea/i.test(e.target.tagName)) return;
  const i = RING.indexOf(cur);
  if (e.key === 'ArrowRight') go(RING[(i + 1) % RING.length]); else if (e.key === 'ArrowLeft') go(RING[(i + RING.length - 1) % RING.length]); else if (e.key === 'Escape' || e.key === 'ArrowDown') go('overview');
});
addEventListener('resize', () => { const el = document.querySelector('.vp.on'); if (el) size(el, true); if (dust) dust.size(); });

/* ---------------------------------------------------------------- sound, ambience mode */
function paintSound() { const b = $('#st-sound'); b.setAttribute('aria-pressed', String(sound.on)); b.querySelector('b').textContent = sound.on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-label', sound.on ? 'Sound on. Tap to quiet the room.' : "Sound off. Tap to turn the room's sound on."); }
$('#st-sound').addEventListener('click', async () => { if (sound.on) { sound.stop(); try { localStorage.setItem('td-study-sound', '0'); } catch { /* */ } } else { await sound.start(); sound.setWeather(WX.kind); sound.setNear(VIEWS[cur].near); try { localStorage.setItem('td-study-sound', '1'); } catch { /* */ } } paintSound(); });
let idleT = 0;
function sit(on) {
  document.body.classList.toggle('sitting', on); $('#st-sit').querySelector('b').textContent = on ? 'Stand up' : 'Sit a while';
  if (on) { if (cur !== 'fireplace' && cur !== 'window') go('fireplace'); if (!sound.on) $('#st-sound').click(); openMixer(); setTimeout(closePanel, 2600); wake(); }
  else { document.body.classList.remove('idle'); clearTimeout(idleT); }
}
function wake() { document.body.classList.remove('idle'); clearTimeout(idleT); if (document.body.classList.contains('sitting')) idleT = setTimeout(() => document.body.classList.add('idle'), 4000); }
['pointermove', 'pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, wake, { passive: true }));
$('#st-sit').addEventListener('click', () => sit(!document.body.classList.contains('sitting')));
function openMixer() {
  const m = sound.mix, t = (k, label) => `<button type="button" class="mx${m[k] > 0 ? ' on' : ''}" data-mix="${k}" aria-pressed="${m[k] > 0}">${label}</button>`;
  let pick = 'auto'; try { pick = localStorage.getItem('td-study-wx') || 'auto'; } catch { /* */ }
  panel(`<p class="pn-k">Sit a while</p><h2 id="st-panel-h">The room, playing</h2><p>The lamps dim and the room keeps going on its own. Move or tap to bring the controls back.</p>
    <div class="mx-row">${t('fire', 'Fire')}${t('rain', 'Rain')}${t('wind', 'Wind')}${t('clock', 'Clock')}${t('thunder', 'Thunder')}</div>
    <p class="pn-sub">Weather at the window</p><div class="mx-row">${['auto', 'clear', 'rain', 'snow', 'fog'].map((k) => `<button type="button" class="mx${pick === k ? ' on' : ''}" data-wxpick="${k}" aria-pressed="${pick === k}">${k === 'auto' ? (WX.src === 'local' ? 'Your weather' : 'By the season') : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
    <p class="pn-note">Every sound is made in your browser, nothing recorded. Records from the gramophone play over it.</p>`, 'mixer');
}

/* ---------------------------------------------------------------- owner-only family file */
async function openFamily(id) {
  const l = ownerPrivateListings().find((o) => o.id === id); if (!l) return;
  const img = await ownerPrivateImage(id).catch(() => '');
  const card = l.ownerRow?.card || {};
  const href = '../#/l/' + encodeURIComponent(id);
  panel(`<p class="pn-k">${esc(OWNER_BADGE)} · family file</p><h2 id="st-panel-h">${esc(l.name)}</h2>`
    + (img ? `<figure class="st-family-plate"><img src="${esc(img)}" alt="${esc('Illustration, not a photo: ' + l.name)}"><figcaption>${esc(card.image_caption || 'Illustration, not a photograph')}</figcaption></figure>` : '')
    + (l.place ? `<p>${esc(l.place)}</p>` : '')
    + (l.preview?.summary ? `<p>${esc(l.preview.summary)}</p>` : '')
    + `<p class="pn-acts"><a class="st-btn p" href="${href}">Open the Book &amp; Scroll</a> <a class="st-btn" href="${href}?at=scroll">The Scroll</a> <a class="st-btn" href="../granary.html">Family page</a></p>`
    + `<p class="pn-note">Kept on this shelf for the Gussy &amp; Grymm account only.</p>`, 'family');
}

/* ---------------------------------------------------------------- boot */
let dust = null;
(async () => {
  const want = (location.hash || '').slice(1); if (VIEWS[want]) cur = want; if (want === 'cabinet') cur = 'cabinet';
  applyRoomTheme(); paintWho(); render(cur); paintSound();
  dust = startDust($('#st-dust')); setBeam(document.querySelector('.vp.on'));
  WX = await weather(); sound.setWeather(WX.kind); render();
  await T.ready(); status = P.remote.status;
  const sb = await P.backend();
  if (sb) { const r = await sb.from('cosmetic_items').select('id,slot,name,blurb,price,rank_req,station_id,sort').eq('active', true).order('sort'); ITEMS = r.error ? [] : (r.data || []); }
  await P.loadCatalog('../').catch(() => new Map());
  if (status === 'on') {
    const [me, so] = await Promise.all([rpc('cabinet_me').catch(() => null), rpc('study_souvenirs').catch(() => null)]);
    ME = me; S = so; if (ME) C.accept(ME);
  } else C.refresh();
  applyRoomTheme(); paintWho();
  [PHOTOS, TOWN] = await Promise.all([buildPhotos().catch(() => []), buildTown().catch(() => [])]);
  try { if (sb) { const r = await sb.rpc('twisted_tales_pack'); if (r && r.data && Array.isArray(r.data.tales)) PACK = r.data; } } catch { /* */ }
  if (!PACK) { try { PACK = await (await fetch('../live/twisted-tales.json')).json(); } catch { PACK = { tales: [], tracks: [], stations: [] }; } }
  await syncOwnerPrivate(ownerFeed).catch(() => {});
  spots = buildSpots(PACK, P.RAW, isPrivateHome);
  render(); preload(cur);
  if (want === 'cabinet') openCabinet('theme');
  else if (history.state && history.state.open) { const o = history.state; history.replaceState(null, '', '#' + cur); openPlace(o.open, o.kind || 'card'); }
  document.documentElement.dataset.ready = '1';
})();
window.addEventListener('td-cabinet', () => { applyRoomTheme(); });
