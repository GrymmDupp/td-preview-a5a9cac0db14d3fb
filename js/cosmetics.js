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

export const THEMES = {
  'theme-gaslight': { bg: '#0f0c08', bg2: '#0a0806', panel: '#1c160e', panel2: '#261d12', line: '#4a3a22', gold: '#c9a24a', gold2: '#e8c877', crimson: '#8a2a14', ember: '#e07a3a', bronze: '#8a6a2c' },
  'theme-verdigris': { bg: '#070d0b', bg2: '#050908', panel: '#0f1a16', panel2: '#16241f', line: '#2d4a40', gold: '#5fa58c', gold2: '#8fd0b4', crimson: '#6b2a22', ember: '#c9554a', bronze: '#3f7a64' },
  'theme-mourning': { bg: '#0d0a10', bg2: '#09070b', panel: '#18121e', panel2: '#221a2a', line: '#42324f', gold: '#b9a1d1', gold2: '#d8c6ec', crimson: '#6a2a5a', ember: '#c06aa8', bronze: '#7a5a96' },
  'theme-bone': { bg: '#12110f', bg2: '#0c0b0a', panel: '#1d1b18', panel2: '#2a2723', line: '#4d4840', gold: '#d8cfbc', gold2: '#f0e8d6', crimson: '#6e3b2e', ember: '#b8786a', bronze: '#8f8572' },
  'theme-bloodmoon': { bg: '#0e0505', bg2: '#090303', panel: '#1c0909', panel2: '#270d0d', line: '#4f1a1a', gold: '#d0543c', gold2: '#f08a62', crimson: '#9c1010', ember: '#ff4a3a', bronze: '#8a2a1a' },
};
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
function css() {
  return Object.entries(THEMES).map(([id, t]) => `:root[data-td-theme="${id}"]{--bg:${t.bg};--bg2:${t.bg2};--panel:${t.panel};--panel2:${t.panel2};--line:${t.line};--gold:${t.gold};--gold2:${t.gold2};--crimson:${t.crimson};--ember:${t.ember};--bronze:${t.bronze};--td-accent:${t.gold2}}`
    + `:root[data-td-theme="${id}"] body{background-color:${t.bg}}`).join('')
    + Object.entries(MAPS).map(([id, f]) => `:root[data-td-map="${id}"] .leaflet-tile-pane{filter:${f}!important}`).join('')
    + Object.keys(BACKS).map((id) => `:root[data-td-back="${id}"] .trl-tarot-deck,:root[data-td-back="${id}"] .trl-tarot-deck::before,:root[data-td-back="${id}"] .td-cardback{background:${backUrl(id)} center/100% 100% no-repeat,#120d0b!important}`).join('')
    + Object.entries(COVERS).map(([id, bg]) => `:root[data-td-cover="${id}"] .pp-book,:root[data-td-cover="${id}"] .td-cover{background:${bg}!important}`).join('');
}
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
