// Curio Cabinet cosmetics (t448u-t450u). Art for every item the server sells, and the code that dresses a page in
// the traveler's equipped loadout. Ownership and the loadout live on the server (cosmetic_owned, cosmetic_loadout,
// cabinet_buy, cabinet_equip in _build/migrations/20261204_curio_cabinet.sql). This file only paints: a cached copy of
// the server loadout gives a quick first paint, and refresh() replaces it with the server's answer.
//
// Radio contract for the Twisted Tales radio (another worker owns the radio itself):
//   window.TDCabinet.stationUnlocked('midnight-parlor') -> boolean (from the server's last answer)
//   window.TDCabinet.ownedStations() -> ['midnight-parlor', ...]
//   window.addEventListener('td-cabinet', ...) fires whenever the loadout or stations change.
//   The server check is rpc('cabinet_station_ok', { p_station }) for anything that must not trust the browser.
// Station ids are slugs of the station names; a new paid station is one row in cosmetic_items (slot 'radio').
const KEY = 'td-loadout';
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } } };

export const SLOTS = [
  ['theme', 'Color themes'], ['map', 'Map styles'], ['cardback', 'Card backs'], ['cover', 'Passport covers'],
  ['ink', 'Inks'], ['title', 'Titles'], ['radio', 'Radio stations'],
];
export const RANK_NAME = { seeker: 'Seeker', keeper: 'Keeper', warden: 'Grave Warden' };

// Each theme re-dresses the whole app: page, headers, cards, buttons, map chrome, the study's walls, wood and light.
// k: keys the app's own CSS reads (--bg, --gold ...); room: the study's wallpaper, wood and candlelight.
export const ROOM_DEFAULT = { wall: '#2b1416', wall2: '#140909', pat: '#55302a', wood: '#3d2416', wood2: '#1d1009', trim: '#c9a227', light: '#ffc46a', glass: '#0b1020' };
export const THEMES = {
  'theme-gaslight': { bg: '#120c05', bg2: '#0b0703', panel: '#22180b', panel2: '#30220f', line: '#6a5226', gold: '#e0b354', gold2: '#ffd98a', crimson: '#8a3a10', ember: '#ff9a3a', bronze: '#a07a32', text: '#f5e6c4', muted: '#bca67c',
    btn: ['#f0c35a', '#a8741e'], btnText: '#1a1000', glow: 'rgba(255,170,60,.22)',
    room: { wall: '#3a2410', wall2: '#1c1006', pat: '#7a5622', wood: '#55331a', wood2: '#2a170a', trim: '#f0c35a', light: '#ffb54a', glass: '#141020' } },
  'theme-verdigris': { bg: '#04100c', bg2: '#020a07', panel: '#0d221b', panel2: '#133226', line: '#2f6e58', gold: '#5fd0a8', gold2: '#a8f5d6', crimson: '#7a2a22', ember: '#3fe0a6', bronze: '#3f8a70', text: '#e2f4eb', muted: '#8fb8a7',
    btn: ['#6ee0b6', '#1f7a5e'], btnText: '#03140d', glow: 'rgba(70,230,170,.2)',
    room: { wall: '#123a30', wall2: '#071c17', pat: '#2f6e5a', wood: '#2a3b31', wood2: '#121e18', trim: '#7fe8c0', light: '#c6ffe6', glass: '#06141a' } },
  'theme-mourning': { bg: '#0d0814', bg2: '#08050c', panel: '#1e142b', panel2: '#2a1c3c', line: '#5e4480', gold: '#c7a8f0', gold2: '#ecdcff', crimson: '#6a2a5a', ember: '#e07ad8', bronze: '#7e5aa6', text: '#f0e7fb', muted: '#ab9dc2',
    btn: ['#c29cf0', '#6a46a4'], btnText: '#12081e', glow: 'rgba(190,140,255,.22)',
    room: { wall: '#2e1c44', wall2: '#140c20', pat: '#5a3e80', wood: '#2c1e33', wood2: '#150d1a', trim: '#d6bcff', light: '#e6c4ff', glass: '#0e0a1c' } },
  'theme-bone': { bg: '#171510', bg2: '#0e0d0a', panel: '#272319', panel2: '#343024', line: '#7a7260', gold: '#ece2cc', gold2: '#fffaf0', crimson: '#6e3b2e', ember: '#d8c39a', bronze: '#9a8f76', text: '#f7f2e7', muted: '#b9b09d',
    btn: ['#f3ead6', '#a89c82'], btnText: '#17140f', glow: 'rgba(255,245,220,.16)',
    room: { wall: '#4e483c', wall2: '#2a261f', pat: '#857c68', wood: '#3e372d', wood2: '#221e18', trim: '#f3ead6', light: '#fff2d2', glass: '#14161a' } },
  'theme-bloodmoon': { bg: '#120303', bg2: '#0a0101', panel: '#280808', panel2: '#360c0c', line: '#86201c', gold: '#ff6a48', gold2: '#ffa284', crimson: '#c01414', ember: '#ff2a2a', bronze: '#a0301c', text: '#ffe8de', muted: '#d49a8a',
    btn: ['#ff5436', '#900e0e'], btnText: '#fff4ef', glow: 'rgba(255,40,30,.26)',
    room: { wall: '#470c0c', wall2: '#220404', pat: '#7e1e16', wood: '#3e130c', wood2: '#1e0704', trim: '#ff7a56', light: '#ff7040', glass: '#1a0606' } },
};
export const roomPalette = (id) => (THEMES[id] && THEMES[id].room) || ROOM_DEFAULT;
export const MAPS = {
  'map-sepia': 'sepia(.75) contrast(1.05) brightness(.85) saturate(.8)',
  'map-moonlit': 'grayscale(.6) brightness(.72) sepia(.3) hue-rotate(180deg) saturate(1.4)',
  'map-inkbone': 'grayscale(1) contrast(1.35) brightness(.95) sepia(.15)',
  'map-bloodmoon': 'grayscale(.4) sepia(1) hue-rotate(-35deg) saturate(2.2) brightness(.7)',
};
export const INKS = { 'ink-irongall': '#2b3550', 'ink-oxblood': '#6e1414', 'ink-absinthe': '#4f7a1e', 'ink-gilt': '#a8801f' };

// Card backs: 120 x 180 SVG, gilt on dark.
const frame = (c) => `<rect x="4" y="4" width="112" height="172" rx="7" fill="none" stroke="${c}" stroke-width="2"/><rect x="10" y="10" width="100" height="160" rx="4" fill="none" stroke="${c}" stroke-width=".8" stroke-dasharray="2 2"/>`;
export const BACKS = {
  'back-moth': `<rect width="120" height="180" rx="8" fill="#3a0c10"/>${frame('#c9a227')}<g fill="none" stroke="#e6c352" stroke-width="1.3"><path d="M60 54c-9-14-30-18-36-8-5 10 10 22 34 16M60 54c9-14 30-18 36-8 5 10-10 22-34 16M60 66c-8 6-22 16-18 24 4 7 16-2 18-12M60 66c8 6 22 16 18 24-4 7-16-2-18-12"/><ellipse cx="60" cy="64" rx="3.4" ry="13" fill="#e6c352"/><path d="M58 51l-6-8M62 51l6-8"/></g><g fill="none" stroke="#c9a227" stroke-width="1.6"><path d="M52 112h16M60 108v4M50 116h20l-3 4v24l3 4H50l3-4v-24z"/><path d="M57 128q3-6 6 0q-3 6-6 0z" fill="#e6c352"/><path d="M46 152h28"/></g><circle cx="60" cy="130" r="22" fill="#e6c352" opacity=".08"/>`,
  'back-lattice': `<rect width="120" height="180" rx="8" fill="#1c1914"/>${frame('#d9cfb8')}<defs><pattern id="tdbl" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M2 2l16 16M18 2 2 18" stroke="#d9cfb8" stroke-width="1.6" stroke-linecap="round"/><circle cx="2" cy="2" r="1.6" fill="#d9cfb8"/><circle cx="18" cy="18" r="1.6" fill="#d9cfb8"/><circle cx="18" cy="2" r="1.6" fill="#d9cfb8"/><circle cx="2" cy="18" r="1.6" fill="#d9cfb8"/></pattern></defs><rect x="14" y="14" width="92" height="152" fill="url(#tdbl)" opacity=".55"/><g transform="translate(60 90)"><circle r="20" fill="#1c1914" stroke="#d9cfb8" stroke-width="1.4"/><path d="M-9-2a9 9 0 1 1 18 0c0 5-3 6-3 9h-12c0-3-3-4-3-9z" fill="#d9cfb8"/><circle cx="-4" cy="-1" r="2.4" fill="#1c1914"/><circle cx="4" cy="-1" r="2.4" fill="#1c1914"/><path d="M-3 9v3M0 9v3M3 9v3" stroke="#1c1914" stroke-width="1"/></g>`,
  'back-raven': `<rect width="120" height="180" rx="8" fill="#08080a"/>${frame('#5a5560')}<circle cx="60" cy="90" r="40" fill="none" stroke="#6d6773" stroke-width="1.2"/><circle cx="60" cy="90" r="34" fill="none" stroke="#6d6773" stroke-width=".6"/><g stroke="#8d8693" stroke-width="1.2">${Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, r1 = 35, r2 = i % 3 ? 38 : 40; return `<path d="M${(60 + Math.cos(a) * r1).toFixed(1)} ${(90 + Math.sin(a) * r1).toFixed(1)}L${(60 + Math.cos(a) * r2).toFixed(1)} ${(90 + Math.sin(a) * r2).toFixed(1)}"/>`; }).join('')}</g><path d="M40 98c6-2 10-8 14-14 3-5 7-8 12-8 4 0 6 2 8 4l6 1-5 3c1 6-2 12-8 16l10 10-14-6c-6 2-14 2-23-6z" fill="#1d1b22" stroke="#9a93a0" stroke-width="1"/><circle cx="70" cy="80" r="1.2" fill="#c9c2cf"/>`,
  'back-eye': `<rect width="120" height="180" rx="8" fill="#120d06"/>${frame('#e6c352')}<g stroke="#c9a227" stroke-width="1">${Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2, r1 = 24, r2 = i % 2 ? 44 : 52; return `<path d="M${(60 + Math.cos(a) * r1).toFixed(1)} ${(90 + Math.sin(a) * r1).toFixed(1)}L${(60 + Math.cos(a) * r2).toFixed(1)} ${(90 + Math.sin(a) * r2).toFixed(1)}"/>`; }).join('')}</g><path d="M34 90q26-24 52 0q-26 24-52 0z" fill="#f3e3bd" stroke="#e6c352" stroke-width="1.6"/><circle cx="60" cy="90" r="9" fill="#5a3a12" stroke="#e6c352" stroke-width="1.2"/><circle cx="60" cy="90" r="4" fill="#0c0805"/><circle cx="62.5" cy="87.5" r="1.4" fill="#fff8e0"/>`,
};
export const backSvg = (id, w = 120) => BACKS[id] ? `<svg viewBox="0 0 120 180" width="${w}" height="${Math.round(w * 1.5)}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${BACKS[id]}</svg>` : '';
const backUrl = (id) => BACKS[id] ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 180' preserveAspectRatio='none'>${BACKS[id].replace(/"/g, "'")}</svg>`)}")` : '';

export const COVERS = {
  'cover-oxblood': 'radial-gradient(ellipse 80% 60% at 35% 25%,rgba(255,190,170,.12),transparent 65%),radial-gradient(ellipse 120% 90% at 50% 50%,transparent 55%,rgba(0,0,0,.55)),repeating-linear-gradient(45deg,rgba(0,0,0,.06) 0 2px,transparent 2px 5px),#4a0f12',
  'cover-funeral': 'linear-gradient(180deg,transparent 46%,#2b2b2e 46%,#3a3a3e 50%,#2b2b2e 54%,transparent 54%),radial-gradient(circle at 0 0,#b9bcc2 0 9%,transparent 9.5%),radial-gradient(circle at 100% 0,#b9bcc2 0 9%,transparent 9.5%),radial-gradient(circle at 0 100%,#b9bcc2 0 9%,transparent 9.5%),radial-gradient(circle at 100% 100%,#b9bcc2 0 9%,transparent 9.5%),radial-gradient(ellipse 120% 90% at 50% 50%,transparent 55%,rgba(0,0,0,.6)),#0e0d0d',
  'cover-verdigris': 'radial-gradient(circle at 22% 30%,rgba(120,200,170,.25),transparent 30%),radial-gradient(circle at 70% 65%,rgba(90,170,140,.22),transparent 35%),radial-gradient(circle at 40% 85%,rgba(160,110,60,.22),transparent 25%),radial-gradient(ellipse 120% 90% at 50% 50%,transparent 55%,rgba(0,0,0,.55)),#24453a',
  'cover-iron': 'radial-gradient(circle,#8a8c90 0 2.4px,#3b3c3f 2.6px 3.4px,transparent 3.6px) 0 0/22px 22px,radial-gradient(ellipse 120% 90% at 50% 50%,transparent 50%,rgba(0,0,0,.6)),linear-gradient(160deg,#3a3b3e,#222325)',
};

// ---------------------------------------------------------------- loadout state
let state = load();
function load() { try { const v = JSON.parse(ls.get(KEY) || 'null'); return v && typeof v === 'object' ? v : { loadout: {}, stations: [] }; } catch { return { loadout: {}, stations: [] }; } }
export const loadout = () => ({ ...(state.loadout || {}) });
export const inkColor = () => INKS[state.loadout?.ink] || null;
export const titleName = () => state.title_name || null;
export const ownedStations = () => (state.stations || []).slice();
export const stationUnlocked = (id) => (state.stations || []).includes(id);

let styleEl = null;
function themeCss(id, t) {
  const R = `:root[data-td-theme="${id}"]`, rm = t.room;
  const head = `linear-gradient(180deg,${t.panel2},${t.bg})`;
  return `${R}{--bg:${t.bg};--bg2:${t.bg2};--panel:${t.panel};--panel2:${t.panel2};--line:${t.line};--line2:${t.line};--gold:${t.gold};--gold2:${t.gold2};--crimson:${t.crimson};--ember:${t.ember};--bronze:${t.bronze};--bone:${t.text};--parch:${t.text};--muted:${t.muted};--red:${t.ember};--rose:${t.ember};--amber:${t.gold};--ox:${t.crimson};--ox2:${t.crimson};--ox-grad:linear-gradient(180deg,${t.btn[0]},${t.btn[1]});--gilt:linear-gradient(180deg,${t.gold2},${t.gold} 50%,${t.bronze});--td-accent:${t.gold2};--td-glow:${t.glow};`
    + `--rm-wall:${rm.wall};--rm-wall2:${rm.wall2};--rm-pat:${rm.pat};--rm-wood:${rm.wood};--rm-wood2:${rm.wood2};--rm-trim:${rm.trim};--rm-light:${rm.light};--rm-glass:${rm.glass}}`
    + `${R} body{background:radial-gradient(1100px 520px at 50% -8%,${t.glow},transparent 70%) fixed,${t.bg}!important;color:${t.text}}`
    + `${R} .site-head,${R} #top,${R} .pp-top,${R} .tdpt-top,${R} .st-top,${R} .lyrbar{background:${head}!important;border-bottom:2px solid ${t.gold}!important;box-shadow:0 6px 22px ${t.glow}!important}`
    + `${R} #dock,${R} .tabbar{background:linear-gradient(0deg,${t.bg2},${t.panel2})!important;border-top:2px solid ${t.gold}!important}`
    + `${R} .card,${R} .box,${R} .tdpt-card,${R} #sheet,${R} .lyr-sheet,${R} .tdwk,${R} #tdn,${R} .dv-box,${R} .pp-stats>*,${R} .st-panel{background:linear-gradient(180deg,${t.panel2},${t.panel})!important;border-color:${t.line}!important}`
    + `${R} .card h3,${R} .card h3 a,${R} .box h4,${R} .tdpt-card h3,${R} .block h2,${R} .tdpt-wrap h2,${R} .brand b,${R} .brand .b1{color:${t.gold2}!important}`
    + `${R} .btn:not(.ghost),${R} .tdpt-btn,${R} #dock .big.here,${R} .st-btn.p,${R} #find .btn.p{background:linear-gradient(180deg,${t.btn[0]},${t.btn[1]})!important;color:${t.btnText}!important;border-color:${t.gold}!important;box-shadow:0 0 16px ${t.glow}!important}`
    + `${R} .btn.ghost,${R} .st-btn:not(.p){color:${t.gold2}!important;border-color:${t.line}!important}`
    + `${R} #dock .mini button,${R} .lyrbar button,${R} #gps,${R} #findbtn,${R} .leaflet-bar a,${R} .leaflet-control-zoom a,${R} .tt-b,${R} .tdpt-tabs button,${R} .pp-tabs button{background:${t.panel2}!important;color:${t.gold2}!important;border-color:${t.line}!important}`
    + `${R} .tabbar a.on,${R} .tabbar a.on span{color:${t.gold2}!important;text-shadow:0 0 8px ${t.glow}!important}`
    + `${R} .td-cap-fab{border-color:${t.gold}!important;background:radial-gradient(circle at 35% 30%,${t.crimson},${t.bg} 75%)!important;color:${t.gold2}!important}`
    + `${R} main a:not(.btn):not([class*="card"]),${R} .tdpt-wrap a:not(.tdpt-btn){color:${t.gold2}}`;
}
function css() {
  return Object.entries(THEMES).map(([id, t]) => themeCss(id, t)).join('')
    + Object.entries(MAPS).map(([id, f]) => `:root[data-td-map="${id}"] .leaflet-tile-pane{filter:${f}!important}`).join('')
    + Object.keys(BACKS).map((id) => `:root[data-td-back="${id}"] .trl-tarot-deck,:root[data-td-back="${id}"] .trl-tarot-deck::before,:root[data-td-back="${id}"] .td-cardback{background:${backUrl(id)} center/100% 100% no-repeat,#120d0b!important}`).join('')
    + Object.entries(COVERS).map(([id, bg]) => `:root[data-td-cover="${id}"] .pp-book,:root[data-td-cover="${id}"] .td-cover{background:${bg}!important}`).join('');
}
let previewing = null;
// Instant preview: dress the page in a loadout without saving it. endPreview() puts the real loadout back.
export function preview(over) { previewing = { ...(state.loadout || {}), ...over }; apply({ loadout: previewing }); }
export function endPreview() { if (previewing) { previewing = null; apply(); } }
export const isPreviewing = () => !!previewing;
export function apply(s = state) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement, l = s.loadout || {};
  if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'td-cosmetics'; styleEl.textContent = css(); document.head.appendChild(styleEl); }
  const set = (k, v) => { if (v) root.setAttribute(k, v); else root.removeAttribute(k); };
  set('data-td-theme', THEMES[l.theme] ? l.theme : null);
  set('data-td-map', MAPS[l.map] ? l.map : null);
  set('data-td-back', BACKS[l.cardback] ? l.cardback : null);
  set('data-td-cover', COVERS[l.cover] ? l.cover : null);
  set('data-td-ink', INKS[l.ink] ? l.ink : null);
}
function publish() {
  window.TDCabinet = { stationUnlocked, ownedStations, loadout, titleName, refresh };
  try { window.dispatchEvent(new CustomEvent('td-cabinet', { detail: { loadout: loadout(), stations: ownedStations() } })); } catch { /* ignore */ }
}
// Take the server's answer (cabinet_me / cabinet_equip) as the truth and cache it for the next first paint.
export function accept(me) {
  if (!me) { state = { loadout: {}, stations: [] }; ls.del(KEY); }
  else { state = { loadout: me.loadout || {}, stations: me.stations || [], title_name: me.title_name || null }; ls.set(KEY, JSON.stringify(state)); }
  apply(); publish();
  return state;
}
// Ask the server. Signed out or unreachable: signed out clears the cache; offline keeps it.
export async function refresh() {
  try {
    const P = await import('./passport.js');
    const sb = await P.backend();
    if (!sb) return state;
    if (P.remote.status !== 'on') return accept(null);
    const r = await sb.rpc('cabinet_me');
    if (r.error) return state;
    return accept(r.data);
  } catch { return state; }
}
if (typeof window !== 'undefined') { globalThis.TDCosmetics = { inkColor }; apply(); publish(); }
