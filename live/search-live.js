// Live map place search (t426u): type-ahead over our own index first, then the Nominatim
// town/ZIP geocoder. Matcher follows js/places.js filterPlaces (every token must appear),
// plus public address and aliases, the private-home rule, and visibility (staff-only /
// staged / unverified never appear for non-staff). Research files use the exact-key RPC.
import { client } from '../js/passport.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CAT = { deed: 'Twysted Deed', story: 'Twysted Tale', lead: 'Lead', unverified: 'Unverified', context: 'Context', archive: 'The Archive' };
const LTYPE = { M: 'Michigan historical marker', S: 'State historical marker', N: 'National Register site', U: 'Museum', K: 'Historical marker', P: 'Plaque', B: 'History board', C: 'Cemetery' };

const MAX = 8;
const DEBOUNCE = 180;
const rpcCache = new Map();
let api = null, sb = null, sbTried = false, seq = 0, active = -1, shown = [];

function css() {
  if ($('#td-find-css')) return;
  const s = document.createElement('style');
  s.id = 'td-find-css';
  s.textContent = `#find-suggest{flex-basis:100%;margin:0;padding:0;list-style:none;max-height:min(36vh,280px);overflow:auto;border:1px solid var(--line);border-radius:10px;background:#0f0b0b}`
    + `#find-suggest[hidden]{display:none}`
    + `.find-hit{display:block;width:100%;text-align:left;min-height:44px;padding:8px 10px;border:0;border-bottom:1px solid rgba(201,169,106,.15);background:transparent;color:var(--bone);font:inherit;cursor:pointer}`
    + `.find-hit:last-child{border-bottom:0}`
    + `.find-hit:hover,.find-hit.on{background:rgba(201,169,106,.14)}`
    + `.find-hit-name{display:block;font-weight:600;line-height:1.25}`
    + `.find-hit-sub{display:block;margin-top:2px;font-size:.78rem;color:var(--muted);line-height:1.3}`
    + `.find-hit-tag{display:inline-block;margin-right:6px;font-size:.68rem;letter-spacing:.04em;text-transform:uppercase;color:#c9a96a}.find-m{position:relative;z-index:2;background:#171213}#find-suggest li.town{position:sticky;bottom:0;z-index:1;background:#161110}#find-suggest li.town .find-hit{border-top:1px solid rgba(201,169,106,.35);box-shadow:0 -8px 10px rgba(15,11,11,.55);background:#161110}`;
  document.head.appendChild(s);
}

function aliasText(x) {
  const a = x && (x.aliases || x.aka || x.also_known || x.alsoKnownAs);
  if (!a) return '';
  return Array.isArray(a) ? a.filter(Boolean).join(' ') : String(a);
}

function tokens(q) { return String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean); }

function hayOf(parts) { return parts.filter(Boolean).join(' ').toLowerCase(); }

function matches(hay, q) {
  const parts = tokens(q);
  return parts.length ? parts.every((p) => hay.includes(p)) : false;
}

function staffOk(p) { return !p || p.cat !== 'unverified' || !!(api && api.staff); }

function locOf(p) {
  if (api && api.isPriv && api.isPriv(p)) return (p.area || p.areaLabel || 'an area of town');
  return p.addr || p.address || p.place || [p.town, p.state].filter(Boolean).join(', ') || '';
}

function score(doc, q) {
  const n = String(doc.name || '').toLowerCase();
  const ql = String(q || '').toLowerCase().trim();
  if (n === ql) return 0;
  if (n.startsWith(ql)) return 1;
  if (ql.length >= 5 && n.includes(ql)) return 2;
  if (doc.kind === 'research') return 1;
  return 3;
}

function dist(doc) {
  try {
    const c = api.map.getCenter();
    const a = c.lat * Math.PI / 180, b = doc.lat * Math.PI / 180;
    const dlat = b - a, dlon = (doc.lon - c.lng) * Math.PI / 180;
    const x = Math.sin(dlat / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(dlon / 2) ** 2;
    return 2 * 3958.8 * Math.asin(Math.sqrt(x));
  } catch { return 0; }
}

function docsFromPins() {
  const out = [];
  for (const p of (api.pins || [])) {
    if (!staffOk(p) || p.retired) continue;
    const priv = !!(api.isPriv && api.isPriv(p));
    const hay = hayOf([p.name, aliasText(p), p.place, p.city, p.county, p.state, p.area, p.areaLabel,
      priv ? '' : (p.addr || p.address), String(p.id || '').replace(/-/g, ' ')]);
    out.push({ kind: 'pin', id: p.id, name: p.name, sub: locOf(p), tag: CAT[p.cat] || p.label || 'Place', lat: p.lat, lon: p.lon, priv, cat: p.cat, hay, ref: p });
  }
  return out;
}

function docsFromLyr() {
  const out = [];
  const items = api.lyr;
  if (!items || typeof items.values !== 'function') return out;
  for (const x of items.values()) {
    const tag = (x.t === 'C' ? (x.fl & 1 ? 'Historical cemetery' : 'Cemetery') : (LTYPE[x.t] || 'Marker'));
    const hay = hayOf([x.name, x.place, tag, String(x.id || '').replace(/[-:]/g, ' ')]);
    out.push({ kind: 'lyr', id: x.id, name: x.name, sub: [x.place, tag].filter(Boolean).join(' · '), tag, lat: x.lat, lon: x.lon, hay, ref: x });
  }
  return out;
}

function docsFromTrails() {
  const places = (window.TDTrails && window.TDTrails.places) || [];
  return places.filter((p) => p && p.status !== 'retired' && (p.status !== 'staged' || (api && api.staff))).map((p) => ({
    kind: 'trail', id: p.id, name: p.name,
    sub: p.address || [p.town, p.state].filter(Boolean).join(', '),
    tag: 'Trail stop', lat: p.lat, lon: p.lon,
    hay: hayOf([p.name, aliasText(p), p.kind, p.town, p.state, p.address, p.category]),
    ref: p
  }));
}

function docsFromAlbums(pins) {
  return (pins || []).map((p) => ({
    kind: 'album', id: p.id, name: p.name, sub: p.place || '', tag: 'Photos', lat: p.lat, lon: p.lon,
    hay: hayOf([p.name, p.place, p.album && p.album.name, p.album && p.album.city, p.album && p.album.state]),
    ref: p
  }));
}

async function albumPins() {
  const A = window.TDAlbums;
  if (!A) return [];
  if (A.pins && A.pins.length) return A.pins;
  if (typeof A.load === 'function') return (await A.load().catch(() => [])) || [];
  return [];
}

async function getSb() {
  if (sbTried) return sb;
  sbTried = true;
  try { sb = await client(); } catch { sb = null; }
  return sb;
}

// Exact name/alias/address key, same rule as research_place_lookup / Browse.
async function lookupResearch(q) {
  const t = String(q || '').trim();
  if (t.length < 5) return [];
  const key = t.toLowerCase();
  if (rpcCache.has(key)) return rpcCache.get(key);
  const c = await getSb();
  if (!c) { rpcCache.set(key, []); return []; }
  try {
    const r = await c.rpc('research_place_lookup', { q: t });
    const rows = (!r.error && Array.isArray(r.data)) ? r.data : [];
    rpcCache.set(key, rows);
    return rows;
  } catch {
    rpcCache.set(key, []);
    return [];
  }
}

function researchDocs(rows) {
  return (rows || []).map((r) => {
    const card = r.card || {};
    const addr = card.address || card.place || '';
    return {
      kind: 'research', id: r.id, name: r.name || card.name, sub: addr, tag: 'Research file',
      hay: '', ref: r
    };
  });
}

function pickOurs(q, extra) {
  const all = [...docsFromPins(), ...docsFromLyr(), ...docsFromTrails(), ...docsFromAlbums(extra && extra.albums), ...researchDocs(extra && extra.research)];
  const seen = new Set();
  const hits = [];
  for (const d of all) {
    if (!d.name || seen.has(d.kind + ':' + d.id)) continue;
    if (d.kind !== 'research' && !matches(d.hay, q)) continue;
    seen.add(d.kind + ':' + d.id);
    hits.push(d);
  }
  hits.sort((a, b) => {
    const ds = score(a, q) - score(b, q);
    if (ds) return ds;
    if (a.kind === 'research' && b.kind !== 'research') return -1;
    if (b.kind === 'research' && a.kind !== 'research') return 1;
    return (a.lat != null && b.lat != null) ? (dist(a) - dist(b)) : 0;
  });
  return hits;
}


const TOWN_TYPES = /^(city|town|village|municipality|locality|postcode|county|state|administrative)$/;
const GEO = { last: 0, cache: new Map() };
async function findTown(q, around) {
  q = String(q || '').trim();
  if (!q) return null;
  const ck = q.toLowerCase() + (around ? ':' + around.map((n) => n.toFixed(2)).join(',') : '');
  if (GEO.cache.has(ck)) return GEO.cache.get(ck);
  const wait = GEO.last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  GEO.last = Date.now();
  const zip = /^\d{5}(-\d{4})?$/.test(q);
  let u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=0&countrycodes='
    + (zip ? 'us&postalcode=' + encodeURIComponent(q.slice(0, 5)) : 'us,ca&q=' + encodeURIComponent(q));
  if (around && around.length === 2 && around.every(isFinite)) {
    const [la, lo] = around;
    u += '&viewbox=' + (lo - 2) + ',' + (la + 2) + ',' + (lo + 2) + ',' + (la - 2) + '&bounded=0';
  }
  try {
    const c = new AbortController(); const tmr = setTimeout(() => c.abort(), 10000);
    const j = await fetch(u, { signal: c.signal, headers: { Accept: 'application/json' } }).then((r) => r.json()).finally(() => clearTimeout(tmr));
    const rows = (Array.isArray(j) ? j : []).map((r) => ({
      name: r.display_name, lat: +r.lat, lon: +r.lon,
      bb: (r.boundingbox || []).map(Number),
      typ: r.addresstype || r.type || '',
      town: zip || TOWN_TYPES.test(r.addresstype || r.type || '')
    })).filter((r) => r.town && isFinite(r.lat) && isFinite(r.lon));
    let best = rows[0] || null;
    if (rows.length) {
      const wantCity = !/\bcounty\b/i.test(q);
      const rank = (r) => (/^(city|town|village|municipality|locality|postcode)$/.test(r.typ) ? 0 : 1);
      const hav = (a, b, c, d) => { const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2; return 2 * 3958.8 * Math.asin(Math.sqrt(x)); };
      rows.sort((a, b) => {
        if (wantCity && rank(a) !== rank(b)) return rank(a) - rank(b);
        if (around) return hav(around[0], around[1], a.lat, a.lon) - hav(around[0], around[1], b.lat, b.lon);
        return 0;
      });
      best = rows[0];
    }
    GEO.cache.set(ck, best);
    return best;
  } catch { GEO.cache.set(ck, null); return null; }
}

function townDoc(r, q) {
  if (!r || r.none || r.err) return null;
  const zip = /^\d{5}(-\d{4})?$/.test(String(q || '').trim());
  return {
    kind: 'town', id: 'geo:' + r.lat + ',' + r.lon,
    name: String(r.name || '').split(', ').slice(0, 3).join(', '),
    sub: zip ? 'ZIP' : (r.town ? 'Town, county or state' : 'Place'),
    tag: zip ? 'ZIP' : 'Town', lat: r.lat, lon: r.lon, ref: r
  };
}

function ensureList() {
  let ul = $('#find-suggest');
  if (!ul) {
    ul = document.createElement('ul');
    ul.id = 'find-suggest';
    ul.hidden = true;
    ul.setAttribute('role', 'listbox');
    ul.setAttribute('aria-label', 'Place suggestions');
    const form = $('#find');
    const meta = form && form.querySelector('.find-m');
    if (meta) form.insertBefore(ul, meta);
    else if (form) form.appendChild(ul);
  }
  return ul;
}

function hideList() {
  const ul = $('#find-suggest');
  if (ul) { ul.hidden = true; ul.innerHTML = ''; }
  const q = $('#find-q');
  if (q) { q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); }
  active = -1; shown = [];
}

function paint(list) {
  const ul = ensureList();
  shown = list || [];
  active = shown.length ? 0 : -1;
  const q = $('#find-q');
  if (!shown.length) { hideList(); return; }
  ul.innerHTML = shown.map((d, i) =>
    '<li role="presentation"' + (d.kind === 'town' ? ' class="town"' : '') + '><button type="button" class="find-hit' + (d.kind === 'town' ? ' town' : '') + (i === active ? ' on' : '') + '" role="option" id="find-opt-' + i + '" data-i="' + i + '" aria-selected="' + (i === active ? 'true' : 'false') + '">'
    + '<span class="find-hit-name"><span class="find-hit-tag">' + esc(d.tag) + '</span>' + esc(d.name) + '</span>'
    + (d.sub ? '<span class="find-hit-sub">' + esc(d.sub) + '</span>' : '')
    + '</button></li>').join('');
  ul.hidden = false;
  if (q) { q.setAttribute('aria-expanded', 'true'); if (active >= 0) q.setAttribute('aria-activedescendant', 'find-opt-' + active); }
}

function markActive() {
  const ul = $('#find-suggest'); if (!ul) return;
  ul.querySelectorAll('.find-hit').forEach((el, i) => {
    const on = i === active;
    el.classList.toggle('on', on);
    el.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const q = $('#find-q');
  if (q) {
    if (active >= 0) q.setAttribute('aria-activedescendant', 'find-opt-' + active);
    else q.removeAttribute('aria-activedescendant');
  }
  const el = ul.querySelector('#find-opt-' + active);
  if (el) el.scrollIntoView({ block: 'nearest' });
}

function clickChip(sel) {
  const b = document.querySelector(sel);
  if (b && b.getAttribute('aria-pressed') !== 'true' && !b.hidden) b.click();
}

function goDoc(d) {
  const form = $('#find');
  if (form) form.hidden = true;
  hideList();
  const q = $('#find-q'); if (q) q.blur();
  if (!d) return;
  if (d.kind === 'research') {
    location.href = '../#/l/' + encodeURIComponent(d.id);
    return;
  }
  if (d.kind === 'town') {
    if (api.findGo) api.findGo(d.ref);
    return;
  }
  if (d.lat == null || d.lon == null || !isFinite(d.lat) || !isFinite(d.lon)) return;
  if (api.unfollow) api.unfollow();
  if (d.kind === 'pin' && d.cat) api.setShowChip && api.setShowChip(d.cat, true);
  if (d.kind === 'lyr') api.setShowChip && api.setShowChip(d.ref && d.ref.kind === 'cem' ? 'cem' : 'hmark', true);
  if (d.kind === 'trail') { if (window.TDTrails && window.TDTrails.reveal) window.TDTrails.reveal(d.ref); else clickChip('[data-k="trails"], #trl-chip'); }   // t528u
  if (d.kind === 'album') clickChip('[data-k="albums"], #alb-chip');
  const z = d.priv ? 15 : 17;
  api.map.setView([d.lat, d.lon], z);
  if (d.kind === 'pin') api.showDetails(d.id);
  else if (d.kind === 'lyr') api.showLyr(d.id);
  else if (d.kind === 'trail' && window.TDTrails && window.TDTrails.card) window.TDTrails.card(d.ref);
  else if (d.kind === 'album' && window.TDAlbums && window.TDAlbums.card) window.TDAlbums.card(d.ref);
}

async function suggest(q) {
  const my = ++seq;
  const st = $('#find-st');
  q = String(q || '').trim();
  if (!q) { hideList(); if (st) st.textContent = ''; return []; }
  if (st) st.textContent = 'Searching…';
  const albums = await albumPins();
  if (my !== seq) return shown;
  const research = await lookupResearch(q);
  if (my !== seq) return shown;
  let ours = pickOurs(q, { albums, research });
  const aroundPts = ours.filter((d) => d.lat != null && isFinite(d.lat));
  const around = aroundPts.length
    ? [aroundPts.reduce((s, d) => s + d.lat, 0) / aroundPts.length, aroundPts.reduce((s, d) => s + d.lon, 0) / aroundPts.length]
    : (api.map ? [api.map.getCenter().lat, api.map.getCenter().lng] : null);
  const r = await findTown(q, around);
  if (my !== seq) return shown;
  if (r) {
    const geo = townDoc(r, q);
    const geoName = String(geo && geo.name || "").toLowerCase().split(",")[0].trim();
    const dup = geo && ours.some((d) => String(d.name || "").toLowerCase().split(",")[0].trim() === geoName);
    if (geo && !dup) ours = [...ours.slice(0, MAX - 1), geo];
    else ours = ours.slice(0, MAX);
  } else ours = ours.slice(0, MAX);
  if (my !== seq) return shown;
  if (st) st.textContent = ours.length ? '' : ('No place found for “' + q + '”.');
  paint(ours.slice(0, MAX));
  return shown;
}

function wire() {
  const form = $('#find');
  const input = $('#find-q');
  if (!form || !input || form.dataset.searchWired) return;
  form.dataset.searchWired = '1';
  css();
  ensureList();
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'find-suggest');
  input.setAttribute('aria-expanded', 'false');
  let t = 0;
  const schedule = () => { clearTimeout(t); t = setTimeout(() => suggest(input.value), DEBOUNCE); };
  // Android IME (predictive / swipe typing): don't run a lookup while a word is still being composed.
  let composing = false;
  input.addEventListener('input', (e) => { if (composing || e.isComposing) { clearTimeout(t); return; } schedule(); });
  input.addEventListener('compositionstart', () => { composing = true; clearTimeout(t); });
  input.addEventListener('compositionend', () => { composing = false; schedule(); });
  input.addEventListener('focus', () => { if (input.value.trim()) schedule(); });
  // Overwrite live.js onsubmit (property, not a second listener) so both cannot fire.
  form.onsubmit = (e) => {
    e.preventDefault();
    const q = input.value;
    if (active >= 0 && shown[active]) { goDoc(shown[active]); return false; }
    suggest(q).then((list) => { if (list && list[0]) goDoc(list[0]); });
    return false;
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hideList(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!shown.length) { schedule(); e.preventDefault(); return; }
      e.preventDefault();
      active = e.key === 'ArrowDown' ? Math.min(shown.length - 1, active + 1) : Math.max(0, active < 0 ? shown.length - 1 : active - 1);
      markActive();
    } else if (e.key === 'Enter' && active >= 0 && shown[active] && !$('#find-suggest')?.hidden) {
      e.preventDefault();
      goDoc(shown[active]);
    }
  });
  $('#find-suggest').addEventListener('mousedown', (e) => { if (e.target.closest('[data-i]')) e.preventDefault(); });
  $('#find-suggest').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    e.preventDefault();
    const i = +b.dataset.i;
    if (shown[i]) goDoc(shown[i]);
  });
  const close = () => hideList();
  $('#find-x') && $('#find-x').addEventListener('click', close);
  const btn = $('#findbtn');
  if (btn) {
    const prev = btn.onclick;
    btn.addEventListener('click', () => { if ($('#find') && $('#find').hidden) hideList(); });
  }
}

function boot() {
  api = window.__tdLiveApi;
  if (!api) return;
  css();
  const ready = () => { wire(); albumPins(); };
  if (document.documentElement.dataset.ready === '1') ready();
  else {
    const obs = new MutationObserver(() => {
      if (document.documentElement.dataset.ready === '1') { obs.disconnect(); ready(); }
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ready'] });
    setTimeout(ready, 4000);
  }
  window.TDLiveSearch = { suggest, go: goDoc, lookupResearch };
}

if (window.__tdLiveApi) boot();
else window.addEventListener('td-live-api', boot, { once: true });
