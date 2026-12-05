// Plan a Trip on the live map (Grymm t330u): a start, optional stops and a destination (or a pasted Google Maps
// directions link) become a route line plus an ordered list of places inside a corridor, from the layers this
// visitor may already see. Free services only: OpenStreetMap Nominatim and the
// OSRM public router, both at polite rates. No address is ever listed, private homes stay area circles, and no listing/portal links are
// built here. The last trip is saved in this browser (localStorage 'td-live-trip').
const $ = (s) => document.querySelector(s);
const KEY = 'td-live-trip', RAD = Math.PI / 180;
const GROUPS = { deeds: 'Deeds', stories: 'Twisted Tales', archive: 'Archive', leads: 'Leads', markers: 'Markers', cemeteries: 'Cemeteries', trails: 'Trails', family: 'Family' };
const PINGRP = { deed: 'deeds', story: 'stories', archive: 'archive', lead: 'leads', unverified: 'leads' };
const CORR = [1, 2, 5, 10];
let api, esc, T = null, items = [], routeLayer = null, hi = null, cum = [], seg = [];

const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } }, clear() { try { localStorage.removeItem(KEY); } catch { /* */ } } };
const hav = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 7917.6 * Math.asin(Math.sqrt(x)); };
const fmt = (mi) => mi < 10 ? (Math.round(mi * 10) / 10) + '' : Math.round(mi) + '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sayMsg = (h) => { const m = $('#tp-msg'); if (m) m.innerHTML = h || ''; };

// ---------- Google Maps links: /dir/A/B/C/@..., ?api=1&origin=&destination=&waypoints=, /place/NAME/@lat,lng
const LL = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
const seq = (s) => { const m = LL.exec(s); return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2], name: s.trim(), coords: true } : null; };
function parseGoogle(txt) {
  const m = /https?:\/\/\S+/.exec(txt || ''); if (!m) return null;
  let u; try { u = new URL(m[0]); } catch { return null; }
  if (/^(maps\.app\.goo\.gl|goo\.gl)$/.test(u.hostname)) return { short: true };
  if (!/(^|\.)google\.[a-z.]+$/.test(u.hostname)) return null;
  const sp = u.searchParams, dec = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
  const q = (v) => (v ? seq(v) || { q: v } : null);
  if (sp.get('destination')) return { pts: [q(sp.get('origin')), ...(sp.get('waypoints') || '').split('|').filter(Boolean).map(q), q(sp.get('destination'))].filter(Boolean), cur: !sp.get('origin') };
  const path = u.pathname, full = path + u.hash + u.search;
  let parts = null;
  if (/\/maps\/dir\//.test(path)) parts = path.split('/dir/')[1].split('/'); else if (/\/maps\/place\//.test(path)) parts = ['', path.split('/place/')[1].split('/')[0]];
  else if (sp.get('daddr')) parts = ['', sp.get('daddr')];
  if (!parts) return null;
  const cut = parts.findIndex((s, i) => i > 0 && (s.startsWith('@') || s.startsWith('data=')));
  if (cut > 0) parts = parts.slice(0, cut);
  const cur = parts[0] === '' && parts.length > 1; if (cur || parts[0] === '') parts = parts.slice(1);
  parts = parts.filter(Boolean).map(dec);
  const dcoords = [...full.matchAll(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/g)].map((x) => ({ lat: +x[2], lon: +x[1] }));
  const pts = parts.map((s, i) => seq(s) || (dcoords.length === parts.length ? { ...dcoords[i], name: s } : { q: s }));
  if (parts.length === 1 && /\/place\//.test(path)) { const at = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(full); if (at) pts[0] = { lat: +at[1], lon: +at[2], name: parts[0] }; }
  return pts.length ? { pts, cur: cur && parts.length > 0 && /\/dir\//.test(path) } : null;
}

// ---------- geocode (map's Find: Nominatim, one request per 1.1 s, cached) and route (OSRM public demo)
let lastReq = 0; const gate = async () => { const w = lastReq + 1150 - Date.now(); if (w > 0) await sleep(w); lastReq = Date.now(); };   // Nominatim: at most one request per 1.15 s
async function place(p) {
  if (p.lat != null) return p;
  const key = 'td-trip-geo:' + p.q.toLowerCase(); try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c) return c; } catch { /* */ }
  let j; try { await gate(); j = await api.getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=0&countrycodes=us,ca&q=' + encodeURIComponent(p.q), 10000); } catch { throw new Error('offline'); }
  const wantCounty = /county|parish/i.test(p.q), r = (j || []).find((x) => wantCounty || !/^(county|state|country)$/.test(x.addresstype || '')) || (j || [])[0];
  if (!r) throw new Error('No place found for “' + p.q + '”.');
  const out = { lat: +r.lat, lon: +r.lon, name: r.display_name.split(', ').slice(0, 2).join(', ') }; try { sessionStorage.setItem(key, JSON.stringify(out)); } catch { /* */ } return out;
}
function here() { return new Promise((ok, no) => { if (api.me) return ok({ lat: api.me[0], lon: api.me[1], name: 'Current location' }); if (!navigator.geolocation) return no(new Error('gps')); navigator.geolocation.getCurrentPosition((g) => ok({ lat: g.coords.latitude, lon: g.coords.longitude, name: 'Current location' }), () => no(new Error('gps')), { timeout: 12000, maximumAge: 60000 }); }); }
async function town(p) {   // a bare lat,lng gets a town name for the trip title (best effort)
  if (!p.coords) return p;
  try { await gate(); const j = await api.getJson('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=' + p.lat + '&lon=' + p.lon, 8000), a = (j && j.address) || {};
    const n = a.hamlet || a.village || a.town || a.city || a.suburb || a.county; if (n) p.name = n; } catch { /* keep the label */ }
  return p;
}
async function route(pts) {
  const u = 'https://router.project-osrm.org/route/v1/driving/' + pts.map((p) => p.lon.toFixed(5) + ',' + p.lat.toFixed(5)).join(';') + '?overview=full&geometries=geojson';
  const j = await api.getJson(u, 14000), r = j && j.routes && j.routes[0];
  if (!r || !r.geometry || r.geometry.coordinates.length < 2) throw new Error('no route');
  return { line: r.geometry.coordinates.map((c) => [+c[1].toFixed(5), +c[0].toFixed(5)]), mi: r.distance / 1609.344, min: r.duration / 60, routed: true };
}

// ---------- corridor geometry: nearest point on the route line, miles along it
function prep() { cum = [0]; seg = []; for (let i = 0; i < T.line.length - 1; i++) { const d = hav(T.line[i][0], T.line[i][1], T.line[i + 1][0], T.line[i + 1][1]); seg.push(d); cum.push(cum[i] + d); } T.mi = T.routed ? T.mi : cum[cum.length - 1]; }
function near(lat, lon) {
  const k = Math.cos(lat * RAD) * 69.17; let best = 1e9, at = 0; const L = T.line;
  for (let i = 0; i < L.length - 1; i++) {
    const ay = (L[i][0] - lat) * 69.05, by = (L[i + 1][0] - lat) * 69.05;
    if (ay * by > 0 && Math.min(Math.abs(ay), Math.abs(by)) > best) continue;
    const ax = (L[i][1] - lon) * k, bx = (L[i + 1][1] - lon) * k, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best) { best = d; at = cum[i] + t * seg[i]; }
  }
  return { off: best, at };
}
async function loadTiles() {   // markers + cemeteries load by map tile: fetch the ones along the route (route is sampled every ~8 mi)
  let next = 0; const jobs = [];
  for (let i = 0; i < T.line.length; i++) if (cum[i] >= next || i === T.line.length - 1) { next = cum[i] + 8; jobs.push(T.line[i]); }
  for (const [la, lo] of jobs.slice(0, 60)) await api.lyrLoad(la - 0.15, lo - 0.21, la + 0.15, lo + 0.21).catch(() => {});
}
function gather() {
  const L = T.line, mx = T.corr / 60 + 0.01, la = L.map((p) => p[0]), lo = L.map((p) => p[1]);
  const s = Math.min(...la) - mx, n = Math.max(...la) + mx, w = Math.min(...lo) - mx * 1.4, e = Math.max(...lo) + mx * 1.4;
  const out = [], add = (o) => { if (o.lat < s || o.lat > n || o.lon < w || o.lon > e) return; const q = near(o.lat, o.lon); o.off = Math.max(0, q.off - (o.edge || 0)); o.at = q.at; if (o.off <= T.corr) out.push(o); };
  for (const p of api.pins) { if (p.cat === 'unverified' && !api.staff) continue; const g = PINGRP[p.cat]; if (!g) continue; const priv = !!p.privateHome; add({ id: p.id, g, name: p.name.replace(/\s*\(\d+[^)]*\)\s*$/, ''), lat: p.lat, lon: p.lon, priv, edge: priv ? (Number(p.radiusM) || 201.17) / 1609.344 : 0,
    tag: priv ? 'Neighborhood circle · ' + (p.area || p.areaLabel || 'area of town') : (g === 'deeds' ? 'Twisted Deed' : g === 'stories' ? 'Twisted Tale' : g === 'archive' ? 'Archive' : 'Lead') + (p.approx ? ' · approximate' : ''),
    open: () => api.showDetails(p.id) }); }
  for (const x of api.items.values()) { if (x.r < 1) continue; add({ id: x.id, g: x.kind === 'cem' ? 'cemeteries' : 'markers', name: x.name, lat: x.lat, lon: x.lon, edge: (x.rad || 0) / 1609.34, tag: api.LTYPE[x.t] || 'Marker', open: () => api.showLyr(x.id) }); }
  const tr = window.TDTrails && window.TDTrails.places; if (tr) for (const p of tr) add({ id: 'T:' + p.id, g: 'trails', name: p.name, lat: p.lat, lon: p.lon, tag: 'Twisted Trails', open: () => window.TDTrails.card(p) });
  const fam = window.TDAncestors && window.TDAncestors.tripItems ? window.TDAncestors.tripItems() : []; for (const f of fam) add({ ...f, g: 'family', tag: 'Your family' });
  items = out.sort((a, b) => a.at - b.at || a.off - b.off);
}

// ---------- map drawing
function draw() {
  clearDraw(); const m = api.map;
  routeLayer = L.layerGroup().addTo(m);
  L.polyline(T.line, { color: '#4aa3ff', weight: 5, opacity: 0.85, dashArray: T.routed ? null : '8 8', interactive: false }).addTo(routeLayer);
  T.pts.forEach((p, i) => L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 2, fillColor: i === 0 ? '#1d6a3a' : i === T.pts.length - 1 ? '#b21226' : '#c9a227', fillOpacity: 1 }).bindTooltip(p.name, { direction: 'top' }).addTo(routeLayer));
  m.fitBounds(L.latLngBounds(T.line), { padding: [30, 30] });
}
function clearDraw() { if (routeLayer) { routeLayer.remove(); routeLayer = null; } if (hi) { hi.remove(); hi = null; } }
function fly(it) {
  api.closeSheet(); if (hi) hi.remove();
  const z = it.priv ? 14 : 15; api.map.flyTo([it.lat, it.lon], z, { duration: 0.8 });
  hi = L.circleMarker([it.lat, it.lon], { radius: 16, color: '#4aa3ff', weight: 3, fillOpacity: 0.1, interactive: false }).addTo(api.map);
  api.toast(it.name + ' · mile ' + fmt(it.at) + ' of the trip. Tap Trip for the list.', 4500);
}

// ---------- the sheet
const open = (h) => { api.openSheet('trip', 'Plan a trip', '<div class="trip">' + h + '</div>'); };
function form(msg) {
  const last = store.get(), lbl = (t) => esc(t.pts[0].name) + ' → ' + esc(t.pts[t.pts.length - 1].name);
  open('<label>From<input type="text" id="tp-from" placeholder="Current location" autocomplete="off"></label><div id="tp-stops"></div>'
    + '<label>To<input type="text" id="tp-to" placeholder="Town or place, or paste a Google Maps directions link" autocomplete="off" enterkeyhint="go"></label>'
    + '<div class="row"><button class="btn sm" id="tp-add" type="button">+ Add a stop</button><button class="btn p g" id="tp-go" type="button">Plan trip</button></div>'
    + '<p class="note" id="tp-msg" role="status">' + (msg || '') + '</p>'
    + (last ? '<div class="fact"><b>Last trip</b><br>' + lbl(last) + ' · ' + fmt(last.mi) + ' mi<div class="row"><button class="btn sm g" id="tp-re" type="button">Open it</button><button class="btn sm" id="tp-del" type="button">Forget it</button></div></div>' : ''));
  $('#tp-add').onclick = () => { const i = document.createElement('input'); i.type = 'text'; i.className = 'tp-stop'; i.placeholder = 'Stop (place or lat,lng)'; i.setAttribute('aria-label', 'Stop'); $('#tp-stops').appendChild(i); i.focus(); };
  $('#tp-go').onclick = plan; $('#tp-to').onkeydown = (e) => { if (e.key === 'Enter') plan(); };
  if (last) { $('#tp-re').onclick = () => reopen(last); $('#tp-del').onclick = () => { store.clear(); form(); }; }
}
async function plan() {
  const to = $('#tp-to').value.trim(), from = $('#tp-from').value.trim(); if (!to) { sayMsg('Enter a destination, or paste a Google Maps directions link.'); return; }
  $('#tp-go').disabled = true;
  try {
    let wp, needHere = false;
    const g = parseGoogle(to);
    if (g && g.short) { sayMsg('Short Google links (maps.app.goo.gl) can’t be opened from inside a web page. Open it, copy the long address from the browser’s address bar and paste that here, or type the places.'); return; }
    if (g) { wp = g.pts; needHere = g.cur; if (wp.length < 2 && !needHere) wp = [{ q: '' }, ...wp]; }
    else { const stops = [...document.querySelectorAll('.tp-stop')].map((i) => i.value.trim()).filter(Boolean); wp = [...stops, to].map((q) => seq(q) || { q }); needHere = !from; if (from) wp.unshift(seq(from) || { q: from }); }
    if (needHere || (wp[0] && wp[0].q === '')) { sayMsg('Finding your location…'); const h = await here().catch(() => null); if (!h) { sayMsg('Can’t read your location. Type a starting place in From (or lat,lng).'); return; } wp = [h, ...wp.filter((p) => p.q !== '')]; }
    const pts = []; for (const p of wp) { sayMsg('Looking up ' + esc(p.q || p.name || 'place') + '…'); pts.push(await town(await place(p))); }
    if (pts.length < 2) { sayMsg('Need a start and a destination.'); return; }
    let r, note = '';
    sayMsg('Finding the route…');
    try { r = await route(pts); } catch { r = { line: pts.map((p) => [p.lat, p.lon]), routed: false }; note = 'Road routing isn’t reachable right now, so this uses a straight line between your stops. Places listed are near that line, not the road.'; }
    T = { pts, ...r, corr: 2, off: [], note, at: Date.now() };
    prep(); sayMsg('Finding places along the route…'); await loadTiles(); finish();
  } catch (e) {
    sayMsg(e.message === 'offline' ? 'Can’t look up places right now (offline?). You can type latitude,longitude like 42.26,-84.42, or paste a Google link that has coordinates.' : e.message === 'busy' ? 'Place search is busy. Try again in a moment.' : esc(e.message));
  } finally { const b = $('#tp-go'); if (b) b.disabled = false; }
}
async function reopen(t) { T = { ...t, off: t.off || [], note: t.note || '' }; prep(); sayMsg('Finding places along the route…'); await loadTiles(); finish(); }
function finish() { gather(); draw(); store.set(T); results(); }
function results() {
  if (!T) { form(); return; }
  const cnt = {}; for (const i of items) cnt[i.g] = (cnt[i.g] || 0) + 1;
  const avail = Object.keys(GROUPS).filter((g) => cnt[g] || T.off.includes(g));
  const shown = items.filter((i) => !T.off.includes(i.g)), cap = T.all ? 9999 : 60;
  const t0 = T.pts[0].name, t1 = T.pts[T.pts.length - 1].name;
  open('<div class="tp-sum">' + esc(t0) + ' → ' + esc(t1) + (T.pts.length > 2 ? ' <span class="tp-sub">via ' + (T.pts.length - 2) + ' stop' + (T.pts.length > 3 ? 's' : '') + '</span>' : '') + '</div>'
    + '<div class="tp-sub">' + fmt(T.mi) + ' mi' + (T.routed && T.min ? ' · about ' + (T.min >= 60 ? Math.floor(T.min / 60) + ' h ' + Math.round(T.min % 60) + ' min' : Math.round(T.min) + ' min') : ' · straight line') + ' · ' + shown.length + ' place' + (shown.length === 1 ? '' : 's') + ' within ' + T.corr + ' mi</div>'
    + (T.note ? '<p class="tp-note">' + esc(T.note) + '</p>' : '')
    + '<div class="row"><button class="btn p g" id="tp-start" type="button">▶ Start drive</button><button class="btn sm" id="tp-edit" type="button">Edit</button><button class="btn sm" id="tp-clear" type="button">Clear</button></div>'
    + '<div class="tp-pills" role="group" aria-label="Corridor width">' + CORR.map((c) => '<button type="button" data-c="' + c + '" aria-pressed="' + (c === T.corr) + '" class="' + (c === T.corr ? 'on' : '') + '">' + c + ' mi</button>').join('') + '</div>'
    + '<div class="tp-pills" role="group" aria-label="What to list">' + avail.map((g) => '<button type="button" data-g="' + g + '" aria-pressed="' + !T.off.includes(g) + '" class="' + (T.off.includes(g) ? '' : 'on') + '">' + GROUPS[g] + ' ' + (cnt[g] || 0) + '</button>').join('') + '</div>'
    + (shown.length ? shown.slice(0, cap).map((it, n) => '<div class="item" data-n="' + items.indexOf(it) + '"><div class="t"><span class="tp-n">' + fmt(it.at) + ' mi</span>' + esc(it.name) + '</div><div class="m">' + esc(it.tag) + ' · ' + (it.off < 0.15 ? 'on the route' : fmt(it.off) + ' mi off · about +' + fmt(it.off * 2) + ' mi detour') + '</div>'
      + '<div class="it-act"><button class="btn sm g" type="button" data-fly>Show on map</button>' + (it.open ? '<button class="btn sm g" type="button" data-det>Details</button>' : '') + '</div></div>').join('') + (shown.length > cap ? '<button class="btn g" id="tp-all" type="button">Show all ' + shown.length + '</button>' : '')
      : '<p class="note">Nothing from your layers is within ' + T.corr + ' mi of this route. Try a wider corridor, or turn more layers on.</p>'));
  const b = $('#sh-body');
  b.querySelectorAll('[data-c]').forEach((x) => { x.onclick = () => { T.corr = +x.dataset.c; sayMsg(''); loadTiles().then(() => { gather(); results(); store.set(T); }); }; });
  b.querySelectorAll('[data-g]').forEach((x) => { x.onclick = () => { const g = x.dataset.g; T.off = T.off.includes(g) ? T.off.filter((y) => y !== g) : [...T.off, g]; store.set(T); results(); }; });
  b.querySelectorAll('.item').forEach((el) => { const it = items[+el.dataset.n]; el.onclick = (e) => { if (e.target.closest('[data-det]')) { it.open(); return; } fly(it); }; });
  if ($('#tp-all')) $('#tp-all').onclick = () => { T.all = true; results(); };
  $('#tp-edit').onclick = () => form(); $('#tp-clear').onclick = () => { T = null; items = []; clearDraw(); api.setTrip([]); store.clear(); form(); };
  $('#tp-start').onclick = () => {
    const ids = shown.filter((i) => !String(i.id).startsWith('T:') && !String(i.id).startsWith('F:')).map((i) => i.id);
    api.setTrip(ids); api.closeSheet(); if (!api.running) api.start();
    api.toast('Trip on: alerts now cover ' + ids.length + ' place' + (ids.length === 1 ? '' : 's') + ' along your route, even with their filters off.', 6000);
  };
}

function boot() {
  api = window.__tdLiveApi; esc = api.esc;
  const b = $('#tripbtn'); if (!b) return;
  b.onclick = () => (T ? results() : form());
  window.addEventListener('td-trip', () => b.classList.toggle('on', api.tripSize > 0));
  window.TDTripRoute = { active: () => !!(T && T.line && T.line.length > 1), near: (la, lo) => (T && T.line && cum.length ? near(la, lo) : null) };   // for live/nudge-live.js (On your way)
  window.__tdTrip = { parseGoogle, get state() { return { T, items }; }, plan: (to, from) => { form(); $('#tp-to').value = to; if (from) $('#tp-from').value = from; return plan(); } };
}
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
