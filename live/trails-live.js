// t528u: the Trails filter is its own "Trails ▾" button beside Layers, with a category dropdown (All Trails, or one or several
// categories incl. the dedicated Twysted Events category). The selection lives in td_live_map_state_v2.trails.
// Twisted Trails on the live map (2026-11-27, Grymm t296u-t300u; public launch t408u; category pins t424u):
// metaphysical and occult shops, oddities, dark museums, spiritual places, haunted eats, haunted venues,
// crime and mayhem sites, cemeteries, cryptid sites, bookstores and spiritual supply shops. Community picks and owner claims (t428u). The layer is on when public.trails_access() is true
// (app_settings 'trails_public' = 'true', or the signed-in account is staff / on the trails_allowlist).
// Places come from public.twisted_trails behind row level security: live stops are public; staged/draft
// stops stay staff-only. If access is false this file draws nothing and adds no chip.
import * as P from '../js/passport.js';
const $ = (s) => document.querySelector(s);
const esc = P.esc;
const SHOW = 'td-trails-show', CACHE = 'td-trails-cache';
const NEAR_M = 3219;          // nudge within 2 mi when open
const STAMP_M = 120;          // Curiosity stamp when you pass within ~400 ft
const GAP_MS = 45000;
// Shared ornate lantern frame; the glyph in the glass marks the stop's kind. Distinct silhouettes, not just color.
const CAT = {
  metaphysical: { label: 'Metaphysical & occult', short: 'metaphysical shop', legend: 'Metaphysical', col: '#7b4fa6', glyph: 'crystal' },
  oddities: { label: 'Oddities & curiosities', short: 'oddities shop', legend: 'Oddities', col: '#a3742c', glyph: 'jar' },
  dark_museum: { label: 'Dark museum', short: 'dark museum', legend: 'Museum', col: '#8e1b22', glyph: 'column' },
  spiritual: { label: 'Spiritual place', short: 'spiritual place', legend: 'Spiritual', col: '#3f6f7a', glyph: 'candle' },
  haunted_eats: { label: 'Haunted eats & drinks', short: 'haunted haunt for a drink or a meal', legend: 'Haunted eats', col: '#5e5a2a', glyph: 'goblet' },
  haunted_venue: { label: 'Haunted venue', short: 'haunted venue', legend: 'Haunted venue', col: '#6a3d7a', glyph: 'ghost' },
  crime_mayhem: { label: 'Crime & mayhem', short: 'crime and mayhem site', legend: 'Crime', col: '#8a2a22', glyph: 'dagger' },
  cemetery: { label: 'Cemetery', short: 'cemetery', legend: 'Cemetery', col: '#5a675c', glyph: 'stone' },
  cryptid: { label: 'Cryptid site', short: 'cryptid site', legend: 'Cryptid', col: '#3d5a3a', glyph: 'print' },
  bookstore: { label: 'Bookstore', short: 'occult or used bookstore', legend: 'Bookstore', col: '#6a4a28', glyph: 'book' },
  spiritual_supply: { label: 'Spiritual supply', short: 'spiritual supply shop', legend: 'Spiritual supply', col: '#4a6a52', glyph: 'vial' },
  event: { label: 'Twysted Events', short: 'Twysted Event', legend: 'Twysted Events', col: '#c2a25a', glyph: 'pennant' },
};
const LEGEND = ['event', 'metaphysical', 'bookstore', 'spiritual_supply', 'oddities', 'dark_museum', 'spiritual', 'haunted_eats', 'haunted_venue', 'crime_mayhem', 'cemetery', 'cryptid'];
const DAYS = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'], DAYN = { mo: 'Mon', tu: 'Tue', we: 'Wed', th: 'Thu', fr: 'Fri', sa: 'Sat', su: 'Sun' };
let api = null, lyr = null, on = false, places = [], uid = null, lastNudge = 0, queue = [], last = null;
const told = new Set(JSON.parse(sessionStorage.getItem('td-trails-told') || '[]'));
// t528u: Trails selection {all, cats[]} is restored from td_live_map_state_v2.trails (same pattern as Layers and Tours).
// A fresh Live Map (t506u) opens with nothing selected: 0 layers, 0 pins.
let sel = { all: false, cats: [] };
(function initSel() {
  if (window.__tdLiveFresh) return;
  try {
    const m = window.__tdLiveMapState, st = m && m.initial;
    if (!st) return;
    if (st.trails && typeof st.trails === 'object') { sel = { all: !!st.trails.all, cats: Array.isArray(st.trails.cats) ? st.trails.cats.filter((k) => typeof k === 'string') : [] }; }
    else if (st.layers && st.layers.trails === true) sel = { all: true, cats: [] };   // saved before the Trails button existed
  } catch { /* */ }
})();
on = sel.all || sel.cats.length > 0;
const shown = (p) => {
  const k = p && p.category;
  if (!(sel.all || sel.cats.includes(k))) return false;
  return !(k === 'event' && eventPast(p));          // a finished show rolls off the map by itself
};
const R = 6371000;
function meters(a, b, c, d) { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
function bearing(a, b, c, d) { const r = Math.PI / 180, y = Math.sin((d - b) * r) * Math.cos(c * r), x = Math.cos(a * r) * Math.sin(c * r) - Math.sin(a * r) * Math.cos(c * r) * Math.cos((d - b) * r); return (Math.atan2(y, x) / r + 360) % 360; }
const INK = '#1a1416', GOLD = '#f2d27a';
const GLYPH = {
  crystal: '<path d="M12 10.4l3.5 4.8-3.5 6.4-3.5-6.4z" fill="none" stroke="' + GOLD + '" stroke-width="1.35" stroke-linejoin="round"/><path d="M8.5 15.2h7M12 10.4v11.2" stroke="' + GOLD + '" stroke-width="1.05"/>',
  jar: '<path d="M9.3 11h5.4v1.3H9.3z" fill="' + GOLD + '"/><path d="M8.6 12.3h6.8v8.4c0 .7-.7 1.2-1.3 1.2h-4.2c-.6 0-1.3-.5-1.3-1.2z" fill="none" stroke="' + GOLD + '" stroke-width="1.3" stroke-linejoin="round"/><circle cx="12" cy="16.6" r="1.25" fill="' + GOLD + '"/>',
  column: '<path d="M8.1 11.2h7.8M8.7 12.5h6.6" stroke="' + GOLD + '" stroke-width="1.3" stroke-linecap="round"/><path d="M9.7 12.5v8M14.3 12.5v8" stroke="' + GOLD + '" stroke-width="1.45"/><path d="M8.7 20.5h6.6M8.2 21.8h7.6" stroke="' + GOLD + '" stroke-width="1.3" stroke-linecap="round"/>',
  candle: '<path d="M12 10.2c1.35 1.45 1.35 3.15 0 4.15-1.35-1-1.35-2.7 0-4.15z" fill="' + GOLD + '"/><rect x="10.55" y="14.4" width="2.9" height="6.6" rx=".35" fill="' + GOLD + '"/><path d="M8.8 21.5h6.4" stroke="' + GOLD + '" stroke-width="1.3" stroke-linecap="round"/>',
  goblet: '<path d="M8.7 11.2h6.6s.15 5.2-3.3 5.2-3.3-5.2-3.3-5.2z" fill="none" stroke="' + GOLD + '" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 16.4v4" stroke="' + GOLD + '" stroke-width="1.3"/><path d="M9.4 21.4h5.2" stroke="' + GOLD + '" stroke-width="1.35" stroke-linecap="round"/>',
  ghost: '<path d="M8.3 21.4v-7.1a3.7 3.7 0 0 1 7.4 0v7.1l-1.85-1.25-1.85 1.45-1.85-1.45z" fill="' + GOLD + '" stroke="' + GOLD + '" stroke-width=".4" stroke-linejoin="round"/><circle cx="10.55" cy="14.85" r=".7" fill="' + INK + '"/><circle cx="13.45" cy="14.85" r=".7" fill="' + INK + '"/>',
  dagger: '<path d="M12 10.3v2.2M9.5 12.5h5" stroke="' + GOLD + '" stroke-width="1.35" stroke-linecap="round"/><path d="M10.85 12.6h2.3v6.4L12 21.5 10.85 19z" fill="' + GOLD + '"/>',
  stone: '<path d="M8.3 21.6V14.4a3.7 3.7 0 0 1 7.4 0v7.2z" fill="none" stroke="' + GOLD + '" stroke-width="1.35" stroke-linejoin="round"/><path d="M12 13.5v5.4M10.3 15.4h3.4" stroke="' + GOLD + '" stroke-width="1.2" stroke-linecap="round"/>',
  print: '<ellipse cx="11.4" cy="18.7" rx="2.35" ry="2.7" fill="none" stroke="' + GOLD + '" stroke-width="1.25"/><circle cx="8.7" cy="14.2" r=".8" fill="' + GOLD + '"/><circle cx="10.35" cy="13.05" r=".9" fill="' + GOLD + '"/><circle cx="12.25" cy="12.85" r=".95" fill="' + GOLD + '"/><circle cx="13.95" cy="13.55" r=".85" fill="' + GOLD + '"/><circle cx="15.1" cy="14.9" r=".7" fill="' + GOLD + '"/>',
  book: '<path d="M12 12.2c-1.5-1-3.4-1.2-4-1.2v8.4c.8 0 2.6.3 4 1.2 1.5-.9 3.2-1.2 4-1.2v-8.4c-.7 0-2.5.2-4 1.2z" fill="none" stroke="' + GOLD + '" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 12.2v8.4" stroke="' + GOLD + '" stroke-width="1.15"/>',
  vial: '<path d="M10.7 11.2h2.6v1.2h-2.6z" fill="' + GOLD + '"/><path d="M10.3 12.4h3.4v8c0 .6-.6 1-1.1 1h-1.2c-.5 0-1.1-.4-1.1-1z" fill="none" stroke="' + GOLD + '" stroke-width="1.3" stroke-linejoin="round"/><circle cx="12" cy="16.6" r="1.05" fill="' + GOLD + '"/>',
  pennant: '<path d="M9.4 10.4v11.2" stroke="' + GOLD + '" stroke-width="1.35" stroke-linecap="round"/><path d="M9.4 10.9h6.4l-1.7 2.5 1.7 2.5H9.4z" fill="' + GOLD + '" stroke="' + GOLD + '" stroke-width=".5" stroke-linejoin="round"/><path d="M7.6 21.7h3.6" stroke="' + GOLD + '" stroke-width="1.3" stroke-linecap="round"/>',
  flame: '<path d="M12 10.6c1.7 1.7 1.7 3.8 0 5.3-1.7-1.5-1.7-3.6 0-5.3z" fill="' + GOLD + '"/>',
};
function catOf(key) { return CAT[key] || CAT.oddities; }
function pinSvg(key, s) {
  const c = catOf(key), w = Math.round(s * 24 / 20), h = Math.round(s * 28 / 20);
  const glyph = GLYPH[c.glyph] || GLYPH.flame;
  return '<svg viewBox="0 0 24 28" width="' + w + '" height="' + h + '" aria-hidden="true">'
    + '<path d="M8.2 3.5h7.6M12 1.3v2.2" stroke="' + c.col + '" stroke-width="1.5" stroke-linecap="round"/>'
    + '<path d="M5.4 6.6h13.2l-1.35 2.2v13.4l1.35 2.2H5.4l1.35-2.2V8.8z" fill="' + INK + '" stroke="' + c.col + '" stroke-width="1.5" stroke-linejoin="round"/>'
    + glyph
    + '<path d="M4.3 25.6h15.4" stroke="' + c.col + '" stroke-width="1.5" stroke-linecap="round"/>'
    + '</svg>';
}
function lanternSvg(col, s) {
  // Generic Trails lantern (flame in the glass) for the layer chip.
  return pinSvg('dark_museum', s).replaceAll(catOf('dark_museum').col, col).replace(GLYPH.column, GLYPH.flame);
}

/* ------------------------------------------------ Twysted Events: dates (t528u) */
// Windows come from live/events-2027.json (organizer-confirmed dates) and, for any event not listed there, from the
// date printed in its kind ("... · Jul 10-11, 2027"). An event with no window (date TBA) has none.
const evWin = new Map();
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
function parseWin(p) {
  const t = String((p && p.kind) || '').split('\u00b7').slice(1).join(' ');
  const m = /([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})(?:\s*[-\u2013]\s*(?:([A-Z][a-z]{2})[a-z]*\.?\s+)?(\d{1,2}))?,?\s+(20\d\d)/.exec(t);
  if (!m) return null;
  const m1 = MON[m[1].toLowerCase()], m2 = m[3] ? MON[m[3].toLowerCase()] : m1, y = +m[5];
  if (!m1 || !m2) return null;
  return { s: iso(y, m1, +m[2]), e: iso(y, m2, +(m[4] || m[2])) };
}
function eventWindow(p) { return (p && evWin.get(p.id)) || parseWin(p); }
function todayIn(tz) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } }
function eventPast(p) { const w = eventWindow(p); return !!w && todayIn(p.tz) > w.e; }
function eventActive(p) { const w = eventWindow(p); if (!w) return false; const t = todayIn(p.tz); return t >= w.s && t <= w.e; }
const MONN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortD = (s) => { const [y, m, d] = s.split('-').map(Number); return MONN[m] + ' ' + d + ', ' + y; };
function eventLine(p) {
  const w = eventWindow(p);
  if (!w) return '<span class="trl-st unk">Date to be announced</span>';
  const t = todayIn(p.tz);
  if (t > w.e) return '<span class="trl-st shut">This year\u2019s dates have passed</span>';
  if (t >= w.s) return '<span class="trl-st open">Happening now \u00b7 through ' + esc(shortD(w.e)) + '</span>';
  return '<span class="trl-st unk">Upcoming \u00b7 ' + esc(w.s === w.e ? shortD(w.s) : shortD(w.s) + ' \u2013 ' + shortD(w.e)) + '</span>';
}
async function loadEventWindows() {
  try {
    const r = await fetch('events-2027.json?v=t528', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json();
    for (const e of (Array.isArray(j) ? j : [])) if (e && e.id && e.start_date && e.end_date) evWin.set(e.id, { s: e.start_date, e: e.end_date });
  } catch { /* the printed date is the fallback */ }
}

/* ------------------------------------------------ hours (in the place's own time zone) */
function localNow(tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/Detroit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { d: DAYS.indexOf(p.weekday.slice(0, 2).toLowerCase()), m: (+p.hour % 24) * 60 + (+p.minute) };
}
const mins = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const clock = (t) => { let [h, m] = String(t).split(':').map(Number); if (h === 24 || (h === 0 && m === 0 && t !== '00:00')) return 'midnight'; const ap = h >= 12 && h < 24 ? 'PM' : 'AM'; h = h % 12 || 12; return h + (m ? ':' + String(m).padStart(2, '0') : '') + ' ' + ap; };
// -> { known: bool, open: bool, until?: 'HH:MM', next?: string }
function openState(p) {
  const h = p.hours; if (!h || typeof h !== 'object') return { known: false };
  const n = localNow(p.tz);
  // today's spans, plus yesterday's spans that run past midnight
  const today = h[DAYS[n.d]] || [], yday = h[DAYS[(n.d + 6) % 7]] || [];
  for (const [a, b] of yday) { const A = mins(a), B = mins(b); if (B <= A && n.m < B) return { known: true, open: true, until: b }; }
  for (const [a, b] of today) { const A = mins(a), B = mins(b); if (n.m >= A && (B <= A ? true : n.m < B)) return { known: true, open: true, until: b }; }
  for (let k = 0; k < 7; k++) {
    const d = (n.d + k) % 7, sp = (h[DAYS[d]] || []).filter(([a]) => k > 0 || mins(a) > n.m).sort((x, y) => mins(x[0]) - mins(y[0]));
    if (sp.length) return { known: true, open: false, next: (k === 0 ? 'today' : k === 1 ? 'tomorrow' : DAYN[DAYS[d]]) + ' at ' + clock(sp[0][0]) };
  }
  return { known: true, open: false };
}
function hoursTable(p) {
  if (!p.hours) return '<p class="muted">' + esc(p.hours_text || 'Hours aren’t published. Check their site or call before you go.') + '</p>';
  const rows = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'].map((d) => '<tr><th>' + DAYN[d] + '</th><td>' + ((p.hours[d] || []).length ? p.hours[d].map(([a, b]) => clock(a) + '–' + clock(b)).join(', ') : 'Closed') + '</td></tr>').join('');
  return '<table class="trl-h">' + rows + '</table>' + (p.hours_text ? '<p class="muted">' + esc(p.hours_text) + '</p>' : '');
}
function stateLine(p) {
  if (p && p.category === 'event') return eventLine(p);
  const s = openState(p);
  if (!s.known) return '<span class="trl-st unk">Hours not published</span>';
  return s.open ? '<span class="trl-st open">Open now · until ' + esc(clock(s.until)) + '</span>' : '<span class="trl-st shut">Closed now' + (s.next ? ' · opens ' + esc(s.next) : '') + '</span>';
}

/* ------------------------------------------------ passport (Curiosity stamps; public places, so counts and first-to-find work) */
const metaOf = (p) => ({ id: p.id, name: p.name, town: p.town, county: '', state: p.state, layer: 'trail', sub: p.category, theme: '', crew: false, priv: false, firstOk: true, lat: p.lat, lon: p.lon, exact: true });
function passportBox(p, el) {
  const s = P.stampOf(p.id), wax = s && s.tier === 'wax';
  const box = document.createElement('div'); box.className = 'tdp-det';
  box.innerHTML = '<h4>Twysted Passport · Curiosity stamp</h4>' + (s
    ? '<div class="tdp-row">' + P.stampSvg(s, { size: 86 }) + '<div><b>' + (wax ? 'Wax seal' : 'Curiosity stamp') + ' · ' + esc(P.fmtDate(wax ? (s.sealedAt || s.at) : s.at)) + '</b>' + (s.first ? '<br><span class="tdp-rare">First to find</span>' : '') + '</div></div>'
    : '<p class="note">Not stamped yet. Pass within about 400 ft with <b>Start</b> on and it lands as a Curiosity stamp in your passport. Linger about 3 minutes, or add a photo, for a wax seal.</p>'
      + (P.remote.ready ? '<p class="note tdp-first">The first traveler to stamp this place gets a rare “first to find” seal.</p>' : ''))
    + '<p class="tdp-cnt" hidden></p><div class="row"><a class="btn sm g" href="../passport/">Open my passport</a></div>';
  el.appendChild(box);
  P.counts([p.id]).then((c) => { const n = c.get(p.id); const q = box.querySelector('.tdp-cnt'); if (n && q) { q.textContent = P.countLine(n); q.hidden = false; } }).catch(() => {});
}
function stamp(p) {
  const s = P.addStamp(metaOf(p)); if (!s) return;
  draw();
  setTimeout(() => api.toast('✓ Curiosity stamp: ' + p.name, 4000), 600);
  try { if (navigator.vibrate) navigator.vibrate([40, 30, 40]); } catch { /* */ }
  if (P.remote.status === 'on') setTimeout(async () => { const r = await P.sync().catch(() => null); for (const f of r?.firsts || []) if (f.id === p.id) api.toast('First to find! You are the first traveler to stamp ' + p.name + '.', 6000); draw(); }, 1500);
}

/* ------------------------------------------------ map */
function draw() {
  if (!lyr) lyr = L.layerGroup().addTo(api.map);
  lyr.clearLayers();
  if (!on) return;
  for (const p of places) {
    if (!shown(p)) continue;
    const c = catOf(p.category), s = P.showOnMap() ? P.stampOf(p.id) : null;
    const pin = '<div class="trl-pin' + (p.claimed ? ' trl-kept' : '') + '" style="--c:' + c.col + '">' + pinSvg(p.category, 22) + '</div>';
    const html = s ? '<div class="tdp-pin">' + P.stampSvg(s, { mini: true, size: 36 }) + '</div>' : (p.claimed ? '<div class="trl-kept-wrap">' + pin + '</div>' : pin);
    const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html, iconSize: [32, 40], iconAnchor: [16, 38] }), keyboard: false, title: p.name + ' · ' + c.label, zIndexOffset: -100 });
    m.on('click', () => card(p)); lyr.addLayer(m);
  }
}
function communityBlock(p) {
  if (!(p.community || p.community_note || p.credit)) return '';
  return '<div class="trl-comm"><p class="trl-comm-k">A community pick' + (p.credit ? ' · ' + esc(p.credit) : '') + '</p>'
    + (p.community_note ? '<p class="trl-comm-note">“' + esc(p.community_note) + '”</p>' : '')
    + '<p class="muted trl-comm-disc">A traveler’s note, not verified history.</p></div>';
}
function ownerBlock(own) {
  if (!own) return '';
  let h = '';
  if (own.description) h += '<div class="trl-owner-words"><p class="trl-comm-k">The owner’s words</p><p class="trl-comm-note">' + esc(own.description) + '</p></div>';
  const ev = Array.isArray(own.events) ? own.events.filter((e) => e && (e.title || e.when_text)) : [];
  if (ev.length) h += '<h4>Upcoming</h4><ul class="trl-events">' + ev.map((e) => '<li><b>' + esc(e.title || 'Event') + '</b>' + (e.when_text ? ' · ' + esc(e.when_text) : '') + (e.note ? '<br><span class="muted">' + esc(e.note) + '</span>' : '') + '</li>').join('') + '</ul>';
  const ph = Array.isArray(own.photos) ? own.photos.filter((e) => e && e.url && /^https:\/\//i.test(e.url)) : [];
  if (ph.length) h += '<div class="trl-own-photos">' + ph.map((e) => '<figure><img src="' + esc(e.url) + '" alt="' + esc(e.caption || 'Owner photo') + '" loading="lazy">' + (e.caption ? '<figcaption class="muted">' + esc(e.caption) + '</figcaption>' : '') + '</figure>').join('') + '</div>';
  return h;
}
function card(p) {
  // ?card=sheet keeps the old slide-up as a hidden fallback; otherwise draw the tarot card.
  if (new URLSearchParams(location.search).get('card') !== 'sheet' && window.TDTrailTarot) {
    window.TDTrailTarot.open(p, { pinSvg, catOf, hoursTable, stateLine, communityBlock, ownerBlock, ownerOf, passportBox, api });
    return;
  }
  const c = catOf(p.category);
  const own = ownerOf(p.id);
  const hoursSrc = (own && own.hours) ? Object.assign({}, p, { hours: own.hours, hours_text: own.hours_text != null ? own.hours_text : p.hours_text }) : p;
  api.openSheet('trail', 'Twisted Trails', '<div class="trl-type">' + pinSvg(p.category, 18) + '<span class="tag trl-tag" style="--c:' + c.col + '">' + esc(c.label) + '</span></div>'
    + '<div class="addr" style="margin-top:8px">' + esc(p.name) + '</div>'
    + (p.kind ? '<p class="muted" style="margin:2px 0">' + esc(p.kind) + '</p>' : '')
    + '<p class="muted" style="margin:2px 0">' + esc(p.address || [p.town, p.state].filter(Boolean).join(', ')) + '</p>'
    + '<p>' + stateLine(hoursSrc) + (p.seasonal ? ' <span class="trl-st unk">Seasonal</span>' : '') + '</p>'
    + ownerBlock(own)
    + (p.community || p.community_note ? communityBlock(p) : '<p class="trl-blurb">' + esc(p.blurb) + '</p>')
    + '<details class="trl-hd"><summary>Hours</summary>' + hoursTable(hoursSrc) + (p.claimed ? '<p class="muted trl-chk">Hours kept by the ' + (!(p.keeper_role) || String(p.keeper_role).toLowerCase() === 'owner' ? 'owner' : 'caretaker') + ', when they have written them.</p>' : '') + '</details>'
    + (p.category === 'event' ? '<p class="muted trl-chk">Dates last checked ' + esc(P.fmtDate(p.last_checked + 'T12:00:00')) + '. Organizers move dates, hours and tickets, so confirm on their site before you travel.</p>' : '<p class="muted trl-chk">Hours last checked ' + esc(P.fmtDate(p.last_checked + 'T12:00:00')) + '. Shops change their hours often, so check before a long drive.</p>')
    + '<div class="row"><a class="btn p g" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lon + '&travelmode=driving">Directions</a>'
    + (p.website ? '<a class="btn g" target="_blank" rel="noopener" href="' + esc(p.website) + '">Their site</a>' : '')
    + (p.status !== 'staged' && p.status !== 'retired' ? '<button class="btn g" type="button" data-share-place="' + esc(p.id) + '" data-share-name="' + esc(p.name) + '">Share</button>' : '') + '</div>');
  passportBox(p, $('#sh-body'));
  if (p.category === 'event') {   // t544u: Who's Going (fallback sheet card)
    const gm = document.createElement('div'); $('#sh-body').appendChild(gm);
    const go = (n) => { if (window.TDEventGoing) window.TDEventGoing.mount(p, gm); else if (n < 20) setTimeout(() => go(n + 1), 250); }; go(0);
  }
  if (window.TDTrailOwner && window.TDTrailOwner.decorate) window.TDTrailOwner.decorate(p, $('#sh-body'));
}

/* ------------------------------------------------ nudges and stamps while driving */
function wanted() {
  const Pf = window.TDPrefs;
  if (Pf && Pf.showMoreCats && !Pf.showMoreCats() && Pf.interestOn && !Pf.interestOn('trails')) return false;
  return on;
}
function miles(m) { const mi = m / 1609.344; return mi < 0.2 ? 'right here' : (mi < 1 ? mi.toFixed(1) : Math.round(mi * 10) / 10) + ' mi'; }
function onFix(pos) {
  if (!places.length || !pos || !pos.coords) return;
  const c = pos.coords; if ((c.accuracy || 999) > 150) return;
  const here = [c.latitude, c.longitude];
  const head = c.heading != null && !isNaN(c.heading) && (c.speed || 0) > 3 ? c.heading : (last && meters(last[0], last[1], here[0], here[1]) > 25 ? bearing(last[0], last[1], here[0], here[1]) : null);
  if (!last || meters(last[0], last[1], here[0], here[1]) > 25) last = here;
  for (const p of places) {
    if (Math.abs(p.lat - here[0]) > 0.05 || Math.abs(p.lon - here[1]) > 0.07) continue;
    const d = meters(here[0], here[1], p.lat, p.lon);
    if (d <= STAMP_M && shown(p) && (p.category !== 'event' || eventActive(p))) stamp(p);
    if (d <= NEAR_M && wanted() && shown(p) && !told.has(p.id) && !(window.TDNudge && window.TDNudge.on())) {   // the On your way card (nudge-live.js) takes over this job when it is on
      const st = openState(p); if (!st.open) continue;           // only nudge when they're open
      told.add(p.id); sessionStorage.setItem('td-trails-told', JSON.stringify([...told]));
      const b = bearing(here[0], here[1], p.lat, p.lon), ahead = head != null && Math.abs(((b - head + 540) % 360) - 180) < 50;
      const what = catOf(p.category).short;
      queue.push({ p, t: 'A ' + what + ' is ' + miles(d) + (d > 300 ? (ahead ? ' ahead' : ' from here') : '') + ': ' + p.name + ', open until ' + clock(st.until) + '.' });
    }
  }
  flush();
}
function flush() {
  if (!queue.length || Date.now() - lastNudge < GAP_MS) { if (queue.length) setTimeout(flush, GAP_MS); return; }
  const { p, t } = queue.shift(); lastNudge = Date.now();
  api.toast('🏮 ' + t, 9000);
  const tEl = $('#toast'); if (tEl) tEl.onclick = () => card(p);
  let speak = false; try { speak = !!JSON.parse(localStorage.getItem('td-live-settings') || '{}').speak; } catch { /* */ }
  if (speak && 'speechSynthesis' in window) { try { const u = new SpeechSynthesisUtterance(t.replace(/ mi\b/g, ' miles')); u.lang = 'en-US'; speechSynthesis.speak(u); } catch { /* */ } }
}

/* ------------------------------------------------ Trails button + category dropdown (t528u) */
let tbtn = null, tpop = null, tOpen = false;
const visiblePlaces = () => places.filter((p) => !(p.category === 'event' && eventPast(p)));
const catCounts = () => { const m = new Map(); for (const p of visiblePlaces()) m.set(p.category, (m.get(p.category) || 0) + 1); return m; };
const catOrder = (m) => [...LEGEND.filter((k) => m.has(k)), ...[...m.keys()].filter((k) => !LEGEND.includes(k)).sort()];
function persist() {
  try { localStorage.setItem(SHOW, on ? '1' : '0'); } catch { /* */ }
  const st = window.__tdLiveMapState; if (st && st.save) st.save();
}
function normSel() {
  const have = [...catCounts().keys()];
  if (sel.all) sel.cats = [];
  else if (have.length && have.every((k) => sel.cats.includes(k))) sel = { all: true, cats: [] };
  on = sel.all || sel.cats.length > 0;
}
function applySel() { normSel(); persist(); draw(); paintBtn(); if (tOpen && tpop) { tpop.innerHTML = menuHtml(); bindRows(); placePop(); } }
function setAll(v) { sel = v ? { all: true, cats: [] } : { all: false, cats: [] }; applySel(); }
function toggleCat(k) {
  if (sel.all) sel = { all: false, cats: [...catCounts().keys()].filter((x) => x !== k) };
  else sel = { all: false, cats: sel.cats.includes(k) ? sel.cats.filter((x) => x !== k) : sel.cats.concat(k) };
  applySel();
}
function reveal(p) {   // a deep link or search hit opens just the category it needs
  const k = p && p.category; if (!k || shown(p)) return;
  if (sel.all) return;
  sel = { all: false, cats: sel.cats.concat(k) }; applySel();
}
function menuHtml() {
  const cc = catCounts(), total = [...cc.values()].reduce((a, b) => a + b, 0);
  const row = (k, pin, name, n, chk) => '<button type="button" class="tw-tm-row" role="menuitemcheckbox" data-cat="' + k + '" aria-checked="' + (chk ? 'true' : 'false') + '"><span class="tw-tm-pin">' + pin + '</span><span class="tw-tm-name">' + name + '</span><span class="tw-tm-n">' + n + '</span></button>';
  return '<div class="tw-tm-h"><b>Twisted Trails</b></div>'
    + '<div class="tw-tm-list" role="group" aria-label="Trails categories">'
    + row('*', lanternSvg('#d9a6ff', 18), 'All Trails', total, sel.all)
    + catOrder(cc).map((k) => { const c = catOf(k); return row(k, pinSvg(k, 18), esc(c.label) + (k === 'event' ? ' <small>fairs, balls, expos, cons \u00b7 dates on each card</small>' : ''), cc.get(k), sel.all || sel.cats.includes(k)); }).join('')
    + '</div>';
}
function paintBtn() {
  if (!tbtn) return;
  const n = sel.all ? catCounts().size : sel.cats.length;
  tbtn.classList.toggle('on', on);
  tbtn.innerHTML = '<span class="tw-tb-lbl">Trails</span><span class="tw-tb-car" aria-hidden="true">\u25be</span>';
  tbtn.setAttribute('aria-label', 'Twisted Trails' + (on ? (sel.all ? ', all categories showing' : ', ' + n + (n === 1 ? ' category' : ' categories') + ' showing') : ', off'));
}
function placePop() {
  if (!tpop || !tbtn) return;
  const b = tbtn.getBoundingClientRect(), bar = document.querySelector('.lyrbar');
  const top = Math.round((bar ? bar.getBoundingClientRect().bottom : b.bottom) + 4);
  const w = tpop.offsetWidth || 280;
  const left = Math.max(6, Math.min(Math.round(b.left), window.innerWidth - w - 6));
  tpop.style.top = top + 'px'; tpop.style.left = left + 'px';
  tpop.style.maxHeight = Math.max(200, window.innerHeight - top - 12) + 'px';
}
function openMenu() {
  if (!tpop || tOpen) return;
  const lp = document.getElementById('lyr-panel');
  if (lp && !lp.hidden) { const c = document.getElementById('lyr-close'); if (c) c.click(); }
  tpop.innerHTML = menuHtml(); bindRows(); tpop.hidden = false; tOpen = true; tbtn.setAttribute('aria-expanded', 'true'); placePop();
}
function closeMenu(refocus) {
  if (!tpop || !tOpen) return;
  tOpen = false; tpop.hidden = true; if (tbtn) { tbtn.setAttribute('aria-expanded', 'false'); if (refocus) tbtn.focus(); }
}
function bindRows() {
  tpop.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
    const k = b.getAttribute('data-cat');
    if (k === '*') { setAll(!sel.all); if (api) api.toast(sel.all ? 'Twisted Trails: all categories on' : 'Twisted Trails hidden', 1600); }
    else toggleCat(k);
  }));
}
function onDocDown(e) { if (!tOpen) return; if (tpop.contains(e.target) || (tbtn && tbtn.contains(e.target))) return; closeMenu(false); }
function onKey(e) { if (tOpen && e.key === 'Escape') { e.preventDefault(); closeMenu(true); } }
function mountBtn() {
  if (tbtn) return;
  const bar = document.querySelector('.lyrbar'), lb = document.getElementById('layers-btn'); if (!bar) return;
  tbtn = document.createElement('button');
  tbtn.type = 'button'; tbtn.id = 'trails-btn'; tbtn.className = 'trails-btn';
  tbtn.setAttribute('aria-expanded', 'false'); tbtn.setAttribute('aria-haspopup', 'true'); tbtn.setAttribute('aria-controls', 'trails-pop');
  tbtn.addEventListener('click', (e) => { e.stopPropagation(); if (tOpen) closeMenu(false); else openMenu(); });
  if (lb && lb.parentNode === bar) lb.insertAdjacentElement('afterend', tbtn); else bar.appendChild(tbtn);
  tpop = document.createElement('div');
  tpop.id = 'trails-pop'; tpop.className = 'tw-tmenu trl-tmenu'; tpop.hidden = true; tpop.setAttribute('role', 'menu'); tpop.setAttribute('aria-label', 'Twisted Trails categories');
  document.body.appendChild(tpop);
  document.addEventListener('pointerdown', onDocDown, true);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', placePop);
  paintBtn();
}
function css() {
  if ($('style#trl-css')) return;
  const s = document.createElement('style'); s.id = 'trl-css';
  s.textContent = '.trl-pin{width:32px;height:40px;display:flex;align-items:flex-end;justify-content:center;filter:drop-shadow(0 1px 1px rgba(0,0,0,.85)) drop-shadow(0 0 6px var(--c))}'
    + '.trl-tag{background:var(--c)!important;color:#f6ecd9}'
    + '.trl-type{display:flex;align-items:center;gap:8px}.trl-type svg{flex:0 0 auto;filter:drop-shadow(0 0 4px var(--c, #7b4fa6))}'
    + '.trl-legend{display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;list-style:none;margin:4px 0 8px;padding:8px 2px 2px;border-top:1px solid var(--line,#3d3033)}'
    + '.trl-legend li{display:flex;align-items:center;gap:6px;min-height:24px;color:var(--parch,#d9c9a8);font-size:.72rem;font-weight:650;line-height:1.15}'
    + '.trl-legend svg{flex:0 0 auto;filter:drop-shadow(0 0 3px var(--c))}'
    + '.trl-st{display:inline-block;font-size:.85em;padding:2px 8px;border-radius:10px;border:1px solid #3a2f30}.trl-st.open{color:#9fe0a0;border-color:#3d6b3e}.trl-st.shut{color:#e7a3a3;border-color:#6b3d3d}.trl-st.unk{color:#cbbf9f}'
    + '.trl-blurb{font-style:italic;line-height:1.45}.trl-h{border-collapse:collapse;margin:6px 0}.trl-h th{text-align:left;padding:2px 12px 2px 0;color:#a3967f;font-weight:normal}.trl-h td{padding:2px 0}.trl-hd summary{cursor:pointer;color:#e6c352}.trl-chk{font-size:.82em}';
  document.head.appendChild(s);
}
async function load() {
  const sb = await P.client(); if (!sb) return false;
  const { data: ses } = await sb.auth.getSession();
  uid = ses.session?.user?.id || null;
  // a cache from another account (or from before sign-out) is never used and is cleared
  let cache = null; try { cache = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { /* */ }
  if (cache && cache.u !== uid) { try { localStorage.removeItem(CACHE); } catch { /* */ } cache = null; }
  try {
    const acc = await sb.rpc('trails_access');
    if (acc.error) throw acc.error;
    if (acc.data !== true) { try { localStorage.removeItem(CACHE); } catch { /* */ } return false; }
    const r = await sb.from('twisted_trails').select('id,name,category,kind,address,town,state,lat,lon,hours,hours_text,seasonal,website,blurb,last_checked,tz,community,credit,community_note,claimed,keeper_role').limit(2000);
    if (r.error) throw r.error;
    places = r.data || [];
    await loadOwner();
    if (uid) try { localStorage.setItem(CACHE, JSON.stringify({ u: uid, at: Date.now(), places })); } catch { /* */ }
    return places.length > 0;
  } catch {
    if (cache && uid && cache.u === uid && Date.now() - cache.at < 14 * 864e5) { places = cache.places || []; return places.length > 0; }   // offline on a drive
    return false;
  }
}
let ownerMap = new Map();
function ownerOf(id) { return ownerMap.get(id) || null; }
async function loadOwner() {
  ownerMap = new Map();
  try {
    const sb = await P.client(); if (!sb) return;
    const r = await sb.from('trail_owner_public').select('trail_id,hours,hours_text,description,events,photos').limit(2000);
    if (!r.error) for (const row of r.data || []) ownerMap.set(row.trail_id, row);
  } catch { /* */ }
}
async function reload() {
  await load().catch(() => false);
  normSel(); draw(); paintBtn();
}
async function boot() {
  api = window.__tdLiveApi;
  if (!(await load().catch(() => false))) return;      // no access: nothing at all
  window.TDTrails = { onFix, onStop() { last = null; }, card, reload, openState, eventActive, eventWindow, reveal, setAll, get on() { return on; }, get places() { return places; } };
  window.__tdTrailsState = { get() { return { all: !!sel.all, cats: sel.all ? [] : sel.cats.slice() }; } };
  css(); mountBtn(); normSel(); paintBtn(); draw();
  loadEventWindows().then(() => { draw(); paintBtn(); });
  window.addEventListener('td-passport', () => draw());
  const stop = new URLSearchParams(location.search).get('stop');
  if (stop) {
    const p = places.find((x) => x.id === stop);
    if (p && p.status !== 'retired' && (p.status !== 'staged' || (api && api.staff))) {
      reveal(p);   // t506u/t528u: a deep link turns on just the category it needs
      try { api.map.setView([p.lat, p.lon], 16); } catch { /* */ }
      card(p);
    }
  }
}
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
window.__tdTrailsDebug = { get state() { return { n: places.length, on, uid: !!uid, told: told.size }; }, openState, onFix, pinSvg, CAT };
