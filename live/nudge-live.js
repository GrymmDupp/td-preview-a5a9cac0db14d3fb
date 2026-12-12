// "On your way" detour nudges on the live map (2026-12-04, Gussy & Grymm, t452u).
// While the live map is open with location ON (Start / Driving mode), this watches where you are and which way you are heading
// (and the Plan a Trip route, if one is planned) and suggests ONE place at a time that is about 5 minutes or less off the road
// ahead and that you have not stamped yet: Twisted Trails stops, Archive places and public Twysted Deeds.
// Rules it keeps:
//  - Private homes are NEVER candidates (they only give neighborhood stamps). Their location and distance are never read here.
//  - A few per drive, a cooldown between them, a place you waved off is not offered again that drive, nothing while turning.
//  - The card copy is the place's own story text from the feed / Trails; nothing is invented. No payments, no typing.
//  - It runs only while this page is open (a web app cannot wake the phone in your pocket). It never writes points: a stamp still
//    needs you to actually pass the place, and the server decides every award (points_ping).
//  - One switch (default ON), saved per account (nudge_settings_set) and on this device.
import * as P from '../js/passport.js';
import { isAreaOnly, isPrivateHome } from '../js/privacy.js';

const $ = (s) => document.querySelector(s);
const esc = P.esc;
const FEED_URL = 'https://grymmdupp.github.io/twisted-deeds-feed/feed/listings.json';
const FEED_FALLBACK = '../data/listings.snapshot.json';
const ARCH_URL = 'https://grymmdupp.github.io/twisted-deeds-feed/feed/archive.json';
const LS_ON = 'td-nudge-on', SS_DRIVE = 'td-nudge-drive';
const K = {
  MAX_PER_DRIVE: 3,          // a few per drive
  COOLDOWN_MS: 6 * 60000,    // between one nudge and the next
  AFTER_NOT_NOW_MS: 9 * 60000,
  WARMUP_MS: 45000,          // let GPS and heading settle after Start
  SHOW_MS: 50000,            // card fades by itself (counts as passed, not offered again this drive)
  MAX_MIN: 5,                // detour budget, minutes
  ROAD: 1.35,                // straight line -> road distance
  MIN_MS: 2.2, TURN_DEG: 24, TURN_HOLD_MS: 6000,
  MAX_ACC: 120, TICK_MS: 2000,
  SIDE_M: 1100, AHEAD_MAX_M: 5200, CONE: 50, SIDE_CONE: 100, MIN_M: 260,
  ROUTE_NEAR_MI: 0.6, ROUTE_OFF_MI: 0.9, ROUTE_AHEAD_MI: 8,
};
const R = 6371000, RAD = Math.PI / 180;
const meters = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); };
const bearing = (a, b, c, d) => { const y = Math.sin((d - b) * RAD) * Math.cos(c * RAD), x = Math.cos(a * RAD) * Math.sin(c * RAD) - Math.sin(a * RAD) * Math.cos(c * RAD) * Math.cos((d - b) * RAD); return (Math.atan2(y, x) / RAD + 360) % 360; };
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

let api = null, enabled = true, userSet = false, wid = null, card = null, shownP = null, shownAt = 0;
let pos = null;                     // latest accepted fix { t, lat, lon, acc, speed, head }
const track = [];                   // recent fixes
const heads = [];                   // recent { t, h } headings for turn detection
let turnUntil = 0;
let drive = loadDrive();
const teaser = new Map();           // id -> loreTeaser / summary from the feeds

function newDrive() { return { start: Date.now(), n: 0, last: 0, wait: K.COOLDOWN_MS, dismissed: [], shown: [], seen: Date.now() }; }
function loadDrive() { try { const d = JSON.parse(sessionStorage.getItem(SS_DRIVE) || 'null'); if (d && Date.now() - d.seen < 20 * 60000) return d; } catch { /* */ } return newDrive(); }
function saveDrive() { drive.seen = Date.now(); try { sessionStorage.setItem(SS_DRIVE, JSON.stringify(drive)); } catch { /* */ } }

/* ---------------------------------------------------------------- the switch (default on, saved per user) */
function localOn() { try { const v = localStorage.getItem(LS_ON); return v === '0' ? false : v === '1' ? true : null; } catch { return null; } }
async function loadSetting() {
  const l = localOn(); if (l != null) { enabled = l; userSet = true; }
  try {
    const sb = await P.backend();
    if (!sb || P.remote.status !== 'on') return;
    const r = await sb.rpc('nudge_settings_get');
    if (r.error) return;
    if (r.data === true || r.data === false) { enabled = r.data; userSet = true; try { localStorage.setItem(LS_ON, r.data ? '1' : '0'); } catch { /* */ } }
    else if (userSet) await sb.rpc('nudge_settings_set', { p_on: enabled });   // chosen here before signing in: keep it with the account
    paintSwitches();
  } catch { /* offline or not signed in: the device copy is used */ }
}
async function setEnabled(on) {
  enabled = !!on; userSet = true;
  try { localStorage.setItem(LS_ON, on ? '1' : '0'); } catch { /* */ }
  if (!on) hide(false);
  paintSwitches(); ensureWatch();
  try { const sb = await P.backend(); if (sb && P.remote.status === 'on') await sb.rpc('nudge_settings_set', { p_on: !!on }); } catch { /* saved on this device */ }
}

/* ---------------------------------------------------------------- feed teasers (the place's own words) */
async function getJson(url, ms) { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 9000); try { const r = await fetch(url, { cache: 'no-cache', signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
let feedP = null;
function loadTeasers() {
  if (feedP) return feedP;
  feedP = (async () => {
    let feed = null;
    try { feed = await getJson(FEED_URL); } catch { try { feed = await getJson(FEED_FALLBACK); } catch { feed = null; } }
    const put = (l) => { if (l && l.id) teaser.set(l.id, { tease: l.loreTeaser || '', sum: l.summary || '' }); };
    for (const l of (feed && feed.listings) || []) put(l);
    try { const a = await getJson((feed && feed.archive && feed.archive.url) || ARCH_URL); for (const l of a.listings || []) put(l); } catch { /* Archive shelf offline */ }
  })();
  return feedP;
}

/* ---------------------------------------------------------------- wording (no addresses, no MLS, never the internal grading name) */
const SUFFIX = '(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Blvd|Boulevard|Ct|Court|Pl|Place|Way|Hwy|Highway|Pkwy|Parkway|Ter|Terrace|Cir|Circle|Trl|Trail|Pike|Sq|Square)';
const STREET_RE = new RegExp('\\b\\d{1,6}[A-Za-z]?\\s+(?:[NSEW]\\.?\\s+)?(?:[A-Za-z0-9][\\w\'.-]*\\s+){0,3}' + SUFFIX + '\\b\\.?', 'g');
function clean(t) {
  return String(t || '').replace(/https?:\/\/\S+/g, '').replace(/\bMLS\b\s*(?:#|no\.?|number|id)?\s*[:#]?\s*[A-Z0-9-]*\d[A-Z0-9-]*/gi, '').replace(/\bMLS\b/gi, '')
    .replace(/\btriple[\s-]*d\b/gi, '').replace(STREET_RE, '').replace(/\s+([,.;:!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
function snippet(t, max = 190) {
  const s = clean(t).replace(/\s*\n+\s*/g, ' ');
  if (s.length <= max) return s;
  const cut = s.slice(0, max), dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (dot > 70) return cut.slice(0, dot + 1);
  return cut.replace(/\s+\S*$/, '').replace(/[,;:\s-]+$/, '') + '…';
}
const prettyCat = (c) => String(c || '').replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());

/* ---------------------------------------------------------------- candidates: Trails stops, Archive, public deeds. NEVER private homes. */
function trailsOk() {
  try { if (localStorage.getItem('td-trails-show') === '0') return false; } catch { /* */ }
  const Pf = window.TDPrefs; if (Pf && Pf.showMoreCats && !Pf.showMoreCats() && Pf.interestOn && !Pf.interestOn('trails')) return false;
  return true;
}
function candidates() {
  const out = [], seen = new Set();
  const add = (c) => { if (!c.id || seen.has(c.id) || !isFinite(c.lat) || !isFinite(c.lon)) return; seen.add(c.id); out.push(c); };
  if (trailsOk() && window.TDTrails && window.TDTrails.places) {
    const T = window.TDTrails;
    for (const p of T.places) {
      if (p.status && p.status !== 'live') continue;                   // staged / retired stops are never offered
      if (p.category === 'event' && !(T.eventActive && T.eventActive(p))) continue;   // t528u: a Twysted Event is only suggested on its own dates (never a summer faire in January)
      let st = { known: false }; try { st = T.openState ? T.openState(p) : st; } catch { /* */ }
      if (st.known && !st.open) continue;                              // they are shut: not worth the detour
      add({ id: p.id, name: p.name, lat: +p.lat, lon: +p.lon, src: 'trail', label: p.kind || prettyCat(p.category), text: p.blurb, pt: { id: p.id, layer: 'trail' }, open: st.known ? 'Open now' : '' });
    }
  }
  const tags = window.TDPoints && window.TDPoints.tags, Pf = window.TDPrefs;
  for (const p of (api.pins || [])) {
    if (p.cat !== 'deed' && p.cat !== 'story' && p.cat !== 'archive') continue;
    if (p.off || p.approx) continue;                                    // off-market deeds, area-only records
    if (p.privateHome || p.deedHome || p.kind === 'house' || isPrivateHome(p) || isAreaOnly(p)) continue;   // private homes: never
    const dd = tags && tags._deed && tags._deed.get(p.id); if (dd && (dd.private_home || !dd.on_market)) continue;
    if (Pf && Pf.pinWanted && !Pf.pinWanted(p)) continue;
    const t = teaser.get(p.id) || {};
    add({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, src: p.cat, label: p.cat === 'archive' ? 'From the Archive' : p.cat === 'story' ? 'A Strong Story' : 'A Twysted Deed', text: t.tease || t.sum || p.hook, pt: { id: p.id, cat: p.cat } });
  }
  return out;
}
function stamped(id) { try { return !!P.stampOf(id); } catch { return false; } }

/* ---------------------------------------------------------------- where we are going */
function onPos(g) {
  const c = g.coords; if (!c || (c.accuracy || 999) > K.MAX_ACC) return;
  const now = Date.now(), f = { t: now, lat: c.latitude, lon: c.longitude, acc: c.accuracy || 0, speed: isFinite(c.speed) && c.speed != null ? c.speed : null, head: isFinite(c.heading) && c.heading != null ? c.heading : null };
  track.push(f); while (track.length > 40 || (track.length > 2 && now - track[0].t > 90000)) track.shift();
  // speed and heading from the track when the phone does not give them (they are often missing)
  const base = [...track].reverse().find((x) => now - x.t >= 3000 && meters(x.lat, x.lon, f.lat, f.lon) >= 12);
  if (f.speed == null && base) f.speed = meters(base.lat, base.lon, f.lat, f.lon) / ((now - base.t) / 1000);
  if (base) { const h = bearing(base.lat, base.lon, f.lat, f.lon); if (f.head == null || (f.speed || 0) < 2) f.head = h; heads.push({ t: now, h }); while (heads.length > 20) heads.shift(); }
  // turning: heading now vs about 7 s ago, while actually moving
  if (heads.length >= 2 && (f.speed || 0) > 4) {
    const old = heads.find((x) => now - x.t <= 9000 && now - x.t >= 4000), cur = heads[heads.length - 1];
    if (old && angDiff(old.h, cur.h) > K.TURN_DEG) turnUntil = now + K.TURN_HOLD_MS;
  }
  pos = f; drive.seen = now;
  if (api) tick();
}
function ensureWatch() {
  const want = !!(api && api.running && enabled && navigator.geolocation);
  if (want && wid == null) { try { wid = navigator.geolocation.watchPosition(onPos, () => {}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }); } catch { wid = null; } }
  else if (!want && wid != null) { try { navigator.geolocation.clearWatch(wid); } catch { /* */ } wid = null; track.length = 0; heads.length = 0; pos = null; hide(false); }
}
let wasRunning = false;
function driveEdge() {
  const run = !!(api && api.running);
  if (run && !wasRunning) { if (Date.now() - drive.seen > 20 * 60000 || !drive.start) drive = newDrive(); else drive.start = Date.now(); saveDrive(); }
  if (!run && wasRunning) { drive.seen = Date.now(); saveDrive(); }
  wasRunning = run;
}

// Plan a Trip route (live/trip-live.js exposes TDTripRoute); null when no trip is planned or the driver is not on it.
function routeFix(f) {
  const tr = window.TDTripRoute; if (!tr || !tr.active()) return null;
  const me = tr.near(f.lat, f.lon); if (!me || me.off > K.ROUTE_NEAR_MI) return null;
  return { tr, at: me.at };
}

// -> { min, text } or null. min = rough extra minutes to reach it and come back to the road.
function reach(c, f, rt) {
  const d = meters(f.lat, f.lon, c.lat, c.lon);
  if (d < K.MIN_M) return null;                                          // already here: the stamp will land by itself
  if (rt) {
    const q = rt.tr.near(c.lat, c.lon), ahead = q.at - rt.at;
    if (ahead < -0.05 || ahead > K.ROUTE_AHEAD_MI || q.off > K.ROUTE_OFF_MI) return null;
    const min = q.off * K.ROAD * 2 / 0.5;                                // 30 mph local roads, there and back
    if (min > K.MAX_MIN) return null;
    const where = ahead < 0.15 ? 'Right by your route' : (ahead < 10 ? Math.round(ahead * 10) / 10 : Math.round(ahead)) + ' mi ahead on your route';
    return { min, score: min + ahead * 0.4, text: min < 1 ? where + ' · barely a detour' : where + ' · about ' + Math.max(1, Math.round(min)) + ' min off it' };
  }
  if (f.head == null || (f.speed || 0) < K.MIN_MS) return null;
  const diff = angDiff(bearing(f.lat, f.lon, c.lat, c.lon), f.head);
  const v = Math.max(11, Math.min(20, f.speed));
  if (diff <= K.CONE && d <= K.AHEAD_MAX_M) {
    const min = d * K.ROAD / v / 60; if (min > K.MAX_MIN) return null;
    return { min, score: min, text: 'About ' + Math.max(1, Math.round(min)) + ' min ahead' };
  }
  if (diff <= K.SIDE_CONE && d <= K.SIDE_M) {
    const min = d * K.ROAD / 11 / 60 + 0.5; if (min > K.MAX_MIN) return null;
    const side = ((bearing(f.lat, f.lon, c.lat, c.lon) - f.head + 360) % 360) < 180 ? 'right' : 'left';
    return { min, score: min + 1, text: 'Just off to your ' + side + ' · about ' + Math.max(1, Math.round(min)) + ' min' };
  }
  return null;
}

/* ---------------------------------------------------------------- deciding */
function calm(now) {
  if (!pos || !api.running || !enabled) return false;
  if (now - drive.start < K.WARMUP_MS) return false;
  if (now < turnUntil) return false;                                     // never through a turn
  if ((pos.speed || 0) < K.MIN_MS) return false;                          // not moving: nothing to suggest, nothing to read
  const sheet = $('#sheet'), find = $('#find'), lyr = $('#lyr-panel');
  if (sheet && !sheet.hidden) return false; if (find && !find.hidden) return false; if (lyr && !lyr.hidden) return false;
  for (const id of ['dv-safety', 'dv-resume', 'dv-settings']) { const e = document.getElementById(id); if (e && !e.hidden) return false; }
  if (document.visibilityState !== 'visible') return false;
  return true;
}
function pick(f) {
  const rt = routeFix(f); let best = null;
  const skip = new Set([...drive.dismissed, ...drive.shown]);
  for (const c of candidates()) {
    if (skip.has(c.id) || stamped(c.id)) continue;
    if (Math.abs(c.lat - f.lat) > 0.12 || Math.abs(c.lon - f.lon) > 0.17) continue;
    const r = reach(c, f, rt); if (!r) continue;
    if (!best || r.score < best.r.score) best = { c, r };
  }
  return best;
}
function tick() {
  driveEdge();
  const now = Date.now();
  if (shownP && now - shownAt > K.SHOW_MS * 3) hide(true);              // e.g. you parked with it open
  paintVisibility(now);
  if (!pos || !calm(now)) return;
  if (shownP) {                                                          // keep the card honest as you move
    const r = reach(shownP.c, pos, routeFix(pos));
    if (!r || stamped(shownP.c.id)) { hide(true); return; }
    shownP.r = r; paintMeta();
    if (now - shownAt > K.SHOW_MS) hide(true);
    return;
  }
  if (drive.n >= K.MAX_PER_DRIVE || now - drive.last < drive.wait) return;
  loadTeasers();
  const b = pick(pos); if (b) show(b);
}

/* ---------------------------------------------------------------- the card */
function css() {
  if (document.querySelector('link[data-td-nudge-css]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'nudge.css'; l.dataset.tdNudgeCss = '1'; document.head.appendChild(l);
}
const LANTERN = '<svg viewBox="0 0 24 28" width="20" height="24" aria-hidden="true"><path d="M8.2 3.5h7.6M12 1.3v2.2" stroke="#c9a227" stroke-width="1.5" stroke-linecap="round"/><path d="M5.4 6.6h13.2l-1.35 2.2v13.4l1.35 2.2H5.4l1.35-2.2V8.8z" fill="#1a1416" stroke="#c9a227" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 10.6c1.7 1.7 1.7 3.8 0 5.3-1.7-1.5-1.7-3.6 0-5.3z" fill="#f2d27a"/><path d="M4.3 25.6h15.4" stroke="#c9a227" stroke-width="1.5" stroke-linecap="round"/></svg>';
function ptsLine(c) {
  const T = window.TDPoints; if (!T || T.state === 'off' || T.state === 'init') return '';
  let tag = ''; try { tag = T.ptsTag ? T.ptsTag(c.pt) : ''; } catch { /* */ }
  if (!tag) return '';
  return tag + (T.state === 'on' ? '' : '<span class="tdn-sign">sign in to earn</span>');
}
function build() {
  if (card) return card;
  card = document.createElement('section'); card.id = 'tdn'; card.hidden = true; card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'On your way: a place nearby'); card.setAttribute('aria-live', 'polite');
  ($('#stage') || document.body).appendChild(card);
  return card;
}
function show({ c, r }) {
  build(); css();
  const body = snippet(c.text);
  if (!body) { drive.shown.push(c.id); saveDrive(); return; }            // nothing true to say about it: do not nudge
  shownP = { c, r }; shownAt = Date.now();
  drive.n++; drive.last = shownAt; drive.wait = K.COOLDOWN_MS; drive.shown.push(c.id); saveDrive();
  card.innerHTML = '<div class="tdn-top"><span class="tdn-lan">' + LANTERN + '</span><b class="tdn-k">On your way</b><span class="tdn-lab">' + esc(c.label) + '</span></div>'
    + '<div class="tdn-name">' + esc(shortName(c.name)) + '</div>'
    + '<p class="tdn-story">' + esc(body) + '</p>'
    + '<div class="tdn-meta"><span class="tdn-d" id="tdn-d"></span><span class="tdn-pts">' + ptsLine(c) + '</span></div>'
    + '<div class="tdn-btns"><a class="tdn-go" id="tdn-go" target="_blank" rel="noopener" href="' + dirUrl(c) + '">Go</a><button type="button" class="tdn-no" id="tdn-no">Not now</button></div>';
  $('#tdn-no').onclick = () => { drive.dismissed.push(c.id); drive.wait = K.AFTER_NOT_NOW_MS; saveDrive(); hide(false); };
  $('#tdn-go').onclick = () => { drive.dismissed.push(c.id); saveDrive(); setTimeout(() => hide(false), 400); };
  paintMeta();
  card.hidden = false; card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
}
function shortName(n) {                                  // "Place (long description in brackets)" -> "Place"
  let t = P.noAddr(clean(n)) || String(n || '');
  const m = /^(.{6,}?)\s*\([^)]{18,}\)\s*$/.exec(t); if (m) t = m[1];
  return t;
}
const dirUrl = (c) => 'https://www.google.com/maps/dir/?api=1&destination=' + c.lat + ',' + c.lon + '&travelmode=driving';
function paintMeta() { const e = $('#tdn-d'); if (e && shownP) { const o = shownP.c.open ? ' · ' + shownP.c.open : ''; e.textContent = shownP.r.text + o; } }
function hide(passed) { if (passed && shownP) { /* already in drive.shown: never offered again this drive */ } shownP = null; if (card) { card.hidden = true; card.classList.remove('in'); } }
function paintVisibility(now) { if (card && shownP) card.classList.toggle('tdn-pause', now < turnUntil); }

/* ---------------------------------------------------------------- the settings switch (Layers panel and Driving settings) */
function paintSwitches() {
  document.querySelectorAll('.tdn-sw').forEach((b) => { b.checked = enabled; });
  const t = $('#tdn-lyr-btn'); if (t) { t.setAttribute('aria-pressed', String(enabled)); t.querySelector('b').textContent = enabled ? 'On' : 'Off'; }
}
function switches() {
  const dv = $('#dv-settings .dv-setbox');
  if (dv && !$('#dv-nudge')) {
    const lab = document.createElement('label'); lab.className = 'dv-tg'; lab.id = 'dv-nudge';
    lab.innerHTML = '<input type="checkbox" class="tdn-sw" aria-label="On your way suggestions"> <span>“On your way” suggestions<small>One small card at a time, a few per drive, for a place a few minutes ahead. Only while this page is open. Saved to your account.</small></span>';
    const before = dv.querySelector('.dv-rate'); dv.insertBefore(lab, before || null);
    lab.querySelector('input').onchange = (e) => setEnabled(e.target.checked);
  }
  const host = $('#chips');
  if (host && !$('#tdn-lyr')) {
    const g = document.createElement('section'); g.id = 'tdn-lyr';
    g.innerHTML = '<h3>On your way</h3><button type="button" id="tdn-lyr-btn" class="tdn-lyr-btn" aria-pressed="true">Suggestions while you drive: <b>On</b></button><p class="tdn-note">With location on, one small card at a time suggests a place a few minutes ahead that you have not stamped. A few per drive. Only works while this page is open.</p>';
    host.appendChild(g); $('#tdn-lyr-btn').onclick = () => setEnabled(!enabled);
  }
  paintSwitches();
}

/* ---------------------------------------------------------------- boot */
function boot() {
  api = window.__tdLiveApi;
  window.TDNudge = {
    on: () => !!(enabled && api && api.running),          // the Trails toast steps aside while this is on
    get enabled() { return enabled; }, setEnabled,
    get state() { return { enabled, n: drive.n, last: drive.last, dismissed: drive.dismissed.slice(), shown: drive.shown.slice(), showing: shownP && shownP.c.id, pos, turning: Date.now() < turnUntil }; },
    candidates: () => candidates().map((c) => ({ id: c.id, src: c.src, name: c.name })),
    newDrive: () => { drive = newDrive(); saveDrive(); hide(false); return true; },
    tune: (o) => Object.assign(K, o || {}),
  };
  css(); loadSetting().then(() => { switches(); ensureWatch(); });
  switches(); setInterval(() => { switches(); ensureWatch(); if (pos) tick(); }, K.TICK_MS);
}
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
