/* Twysted Tales radio · Live navigator Drive view (2026-12-04, Grymm t452u / t453u / t454u).
 * While Driving mode is open, a late-night radio plays old public-domain records and, as you pass a place that has a
 * verified Scroll (Twisted Trails stops, Archive entries, public Twysted Deeds), a short spoken tale about it. The tale
 * text lives in public.drive_tales (staff-editable; approved rows only reach this page, via the twisted_tales_pack()
 * RPC, with live/twisted-tales.json as the offline copy). Tales are written only from facts already in the place's
 * Scroll. Private homes never get a tale and are never named or measured: at most a neighborhood-level DJ line.
 *
 * Voice: browser speechSynthesis today (deep voice when one exists). A tale row's audio_url, when set, plays that
 * recording instead, through the same queue. Stations: named lists of tracks (public.radio_stations / radio_tracks);
 * the default station is free and follows the road; the rest carry an unlock_key for the Curio Cabinet
 * (window.TDCabinet.owns(key)). Every track is a US recording published before 1926 (see AUDIO_LICENSES.md).
 * Sound starts only after a tap (Driving mode entry is one). Music ducks under every spoken line. Nothing is sent
 * anywhere; no payment references (free testing mode). */
(function () {
'use strict';
const A = window.__tdLiveDriveApi, DRV = window.TDDrive;
if (!A || !DRV) return;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
const ss = { get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };
const FEED_URL = 'https://grymmdupp.github.io/twisted-deeds-feed/feed/listings.json';
const FEED_FALLBACK = '../data/listings.snapshot.json';
const PACK_CACHE = 'td-tales-pack-v1';

// ---------------------------------------------------------------- settings: Twysted Tales is ON by default; sound only after a tap
const DEFAULT_STATION = 'twisted-tales-radio';
const P = Object.assign({ on: true, music: true, station: DEFAULT_STATION, vol: 0.3 }, ls.get('td-tales', {}));
const saveP = () => ls.set('td-tales', P);
let pack = { enabled: true, all_open: true, tales: [], tracks: [], stations: [] };
let gesture = false;                                   // browsers block sound until the user taps
['pointerdown', 'touchend', 'keydown', 'click'].forEach((ev) => addEventListener(ev, () => { gesture = true; }, { capture: true, passive: true }));

// ---------------------------------------------------------------- data
async function getJson(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 9000);
  try { const r = await fetch(url, { cache: 'no-cache', signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); }
}
let ready = null;
function load() {
  if (ready) return ready;
  ready = (async () => {
    let got = null;
    try { const m = await import('../js/passport.js'); const sb = await m.client(); if (sb) { const r = await sb.rpc('twisted_tales_pack'); if (r && r.data && Array.isArray(r.data.tales)) got = r.data; } } catch (e) { /* offline or signed out: use the copy */ }
    if (got) { try { localStorage.setItem(PACK_CACHE, JSON.stringify(got)); } catch (e) { /* quota */ } }
    if (!got) { try { const c = localStorage.getItem(PACK_CACHE); if (c) got = JSON.parse(c); } catch (e) { /* ignore */ } }
    if (!got) { try { got = await getJson('twisted-tales.json'); } catch (e) { /* none */ } }
    if (got) pack = Object.assign(pack, got);
    try { // listing facts for the DJ breaks (public feed, same one the map reads)
      let f = null; try { f = await getJson(FEED_URL); } catch (e) { f = await getJson(FEED_FALLBACK); }
      for (const l of (f && f.listings) || []) if (l.id) FACTS.set(l.id, { facts: l.facts || '', place: l.place || '', price: l.price || '', summary: l.summary || '', status: l.status || '', kind: l.kind || '' });
    } catch (e) { /* DJ breaks just stay quiet */ }
    try { const C = await import('../js/cosmetics.js'); await C.refresh(); } catch (e) { /* Cabinet offline: only the free station */ }
    ready.done = true; paint();
  })();
  return ready;
}
const FACTS = new Map();
const TALE = () => new Map(pack.tales.map((t) => [t.id, t]));
let taleMap = null;
const tales = () => (taleMap && taleMap.size === pack.tales.length ? taleMap : (taleMap = TALE()));

// ---------------------------------------------------------------- stations and track choice (era- and place-matched)
const defStation = () => pack.stations.find((s) => s.is_default) || pack.stations.find((s) => s.free) || { id: DEFAULT_STATION, name: 'Twysted Tales Radio', adaptive: true, free: true, is_default: true };
// Free default station always opens. Paid stations open from the Curio Cabinet (js/cosmetics.js sets window.TDCabinet from the server's answer).
const owns = (s) => !!(s && (s.free || s.is_default || pack.all_open || (window.TDCabinet && typeof window.TDCabinet.stationUnlocked === 'function' && window.TDCabinet.stationUnlocked(s.id))));
const station = () => { const s = pack.stations.find((x) => x.id === P.station); return s && owns(s) ? s : defStation(); };
const DJ = {
  'twisted-tales-radio': ['You’re listening to Twysted Tales Radio. Keep your eyes on the road.', 'Twysted Tales Radio, for the long way home.'],
  'midnight-parlor': ['This is Midnight Parlor. Old songs for the long way home.', 'Midnight Parlor, still on the air.'],
  'speakeasy-static': ['You’re tuned to Speakeasy Static. Knock twice.', 'Speakeasy Static. Keep your voice down and your foot easy.'],
  'crossroads-blues': ['Crossroads Blues. The road’s long and the night’s longer.', 'You’re listening to Crossroads Blues.'],
  'the-vestry': ['This is The Vestry. A few songs for the quiet hours.', 'The Vestry, on the air.'],
  'hollow-hour': ['This is The Hollow Hour, for the places that hold on.', 'The Hollow Hour. Stay with me.'],
};
// Seasonal playlist: reuse js/radio.js (the app's own old-radio) rather than a second calendar.
let SEASON = [];
import('../js/radio.js').then((m) => { try { SEASON = m.playlist().list.slice(); } catch (e) { /* none */ } }).catch(() => {});
let ctxTags = [], ctxEra = null, ctxUntil = 0, recent = [];
function placeContext() { return Date.now() < ctxUntil ? { tags: ctxTags, era: ctxEra } : { tags: [], era: null }; }
function setContext(t) { ctxTags = (t && t.tags) || []; ctxEra = t && t.era && t.era <= 1935 ? t.era : (t && t.era ? 1925 : null); ctxUntil = Date.now() + 240000; }
function pickTrack() {
  const st = station(); const c = placeContext();
  let pool = pack.tracks.filter((t) => (t.stations || []).includes(st.id));
  if (!pool.length) pool = pack.tracks.slice();
  if (!pool.length) return null;
  const scored = pool.map((t) => {
    let s = Math.random() * 0.6;
    const m = (t.tags || []).filter((x) => c.tags.includes(x)).length; s += m * 3;
    if (c.era != null) s += 1.5 * (1 - Math.min(Math.abs(c.era - t.year), 60) / 60);
    if (st.is_default && SEASON.includes(t.id)) s += 1.8;   // the seasonal playlist from js/radio.js (Hallowe’en, Christmas, ...) when nothing nearer calls
    const r = recent.indexOf(t.id); if (r >= 0) s -= 4 + (recent.length - r) * 0.3;
    return { t, s };
  }).sort((a, b) => b.s - a.s);
  return scored[0].t;
}

// ---------------------------------------------------------------- music: one element through Web Audio, ducked under every spoken line
let ac = null, el = null, master = null, hissG = null, playing = false, wantPlay = false, curTrack = null, ducks = 0, lastTrackId = '';
const LEVEL = () => Math.max(0.05, Math.min(0.6, P.vol));
function noiseBuf(a, sec) {
  const b = a.createBuffer(1, Math.floor(a.sampleRate * sec), a.sampleRate), d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; if (Math.random() < 0.00025) d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.4); }
  return b;
}
function build() {
  if (ac) return true;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    el = new Audio(); el.preload = 'auto'; el.crossOrigin = 'anonymous';
    const src = ac.createMediaElementSource(el);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130;
    const warm = ac.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 280; warm.gain.value = 3;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4300; lp.Q.value = 0.4;
    master = ac.createGain(); master.gain.value = 0.0001;
    src.connect(hp); hp.connect(warm); warm.connect(lp); lp.connect(master);
    const hiss = ac.createBufferSource(); hiss.buffer = noiseBuf(ac, 4); hiss.loop = true;
    const hb = ac.createBiquadFilter(); hb.type = 'bandpass'; hb.frequency.value = 1800; hb.Q.value = 0.5;
    hissG = ac.createGain(); hissG.gain.value = 0.012; hiss.connect(hb); hb.connect(hissG); hissG.connect(lp); hiss.start();
    master.connect(ac.destination);
    el.addEventListener('ended', () => nextTrack());
    el.addEventListener('error', () => { if (wantPlay) setTimeout(nextTrack, 900); });
    return true;
  } catch (e) { ac = null; return false; }
}
function ramp(to, sec) {
  if (!ac || !master) return;
  const t = ac.currentTime; master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
  master.gain.exponentialRampToValueAtTime(Math.max(0.0001, to), t + sec);
}
const target = () => (ducks > 0 ? LEVEL() * 0.2 : LEVEL());
function duck() { ducks++; ramp(target(), 0.7); }
function unduck() { ducks = Math.max(0, ducks - 1); if (ducks === 0) setTimeout(() => { if (ducks === 0) ramp(target(), 1.8); }, 450); }
async function playTrack(t) {
  if (!t || !build()) return false;
  curTrack = t; lastTrackId = t.id; recent.push(t.id); if (recent.length > 8) recent.shift();
  el.src = '../' + t.file.replace(/^\/+/, ''); el.load();
  try { if (ac.state === 'suspended') await ac.resume(); await el.play(); playing = true; ramp(target(), 2.2); paint(); return true; }
  catch (e) { playing = false; paint(); return false; }
}
function nextTrack() { if (!wantPlay || !P.music) return; const t = pickTrack(); if (t) playTrack(t); }
function startMusic() { wantPlay = true; if (!P.music || playing || !gesture) return; nextTrack(); }
function stopMusic() { wantPlay = false; playing = false; if (master) ramp(0.0001, 0.8); setTimeout(() => { if (!wantPlay && el) el.pause(); }, 900); paint(); }

// ---------------------------------------------------------------- voice: a deep, slow late-night voice when the device has one
let voice = null;
function pickVoice() {
  if (voice || !('speechSynthesis' in window)) return;
  try {
    const vs = speechSynthesis.getVoices().filter((v) => /^en(-|_)/i.test(v.lang)); if (!vs.length) return;
    const deep = /Daniel|Alex\b|Fred\b|Aaron|Arthur|Oliver|Rishi|Guy|Davis|Mark\b|David|Google UK English Male|Male|Ralph|Bruce|Lee\b/i;
    voice = vs.find((v) => deep.test(v.name) && v.localService) || vs.find((v) => deep.test(v.name)) || null;
  } catch (e) { /* default voice */ }
}
if ('speechSynthesis' in window) { try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------- places and proximity
const told = new Set(ss.get('td-tales-told', []));
const toldSave = () => ss.set('td-tales-told', [...told]);
let wasOn = false, lastDj = 0, lastTaleEnd = 0, speaking = null, introDone = false;
const fixes = [];
function speedMph() {
  if (fixes.length < 2) return 0;
  const a = fixes[0], b = fixes[fixes.length - 1], h = (b.ts - a.ts) / 3600000;
  return h > 0 ? A.hav(a.lat, a.lon, b.lat, b.lon) / h : 0;
}
function sample() {
  const o = A.me; if (!o) return; const now = Date.now(), l = fixes[fixes.length - 1];
  if (!l || l.lat !== o[0] || l.lon !== o[1] || now - l.ts > 4000) fixes.push({ lat: o[0], lon: o[1], ts: now });
  while (fixes.length > 2 && now - fixes[0].ts > 15000) fixes.shift();
}
function trailsOn() { try { return localStorage.getItem('td-trails-show') !== '0'; } catch (e) { return true; } }
// where a tale's place is: Trails stops from the pack; deeds and Archive from the map's own pins (exact addresses only, never a private home)
function whereIs(t) {
  if (t.kind === 'trail') return trailsOn() && t.lat != null && t.lon != null ? { lat: t.lat, lon: t.lon } : null;
  const p = A.pins.find((x) => x.id === t.id);
  if (!p || p.approx || p.privateHome || p.private_home || p.deedHome || p.townOnly) return null;
  return { lat: p.lat, lon: p.lon };
}
function bearingOK(o, w) {
  const h = A.meHead; if (h == null || speedMph() < 6) return true;
  const d = A.hav(o[0], o[1], w.lat, w.lon); if (d < 0.12) return true;
  const r = (A.bearing(o[0], o[1], w.lat, w.lon) - h + 360) % 360; return r <= 110 || r >= 250;
}
function findTale() {
  const o = A.me; if (!o) return null;
  const mph = speedMph(), radius = Math.max(0.18, Math.min(0.7, 0.16 + mph * 0.009));   // miles; a bit more room at highway speed
  let best = null;
  for (const t of pack.tales) {
    if (told.has(t.id)) continue;
    if (Math.abs((t.lat != null ? t.lat : 0) - o[0]) > 0.5 && t.kind === 'trail') continue;
    const w = whereIs(t); if (!w) continue;
    if (Math.abs(w.lat - o[0]) > 0.02 || Math.abs(w.lon - o[1]) > 0.03) continue;           // cheap box first (~1.4 mi)
    const d = A.hav(o[0], o[1], w.lat, w.lon); if (d > radius || !bearingOK(o, w)) continue;
    if (!best || d < best.d) best = { t, d };
  }
  return best && best.t;
}
// DJ break for an active, for-sale deed near the road. Public places: name, town, one line from the listing, its facts and asking price.
// Private homes: the town only, never an address, a distance or a photo.
const KINDWORD = { house: 'a house with a past', commercial: 'a building with a past', investment: 'a property with a past' };
function findDjCandidate() {
  const o = A.me; if (!o) return null; let best = null;
  for (const p of A.pins) {
    if (p.cat !== 'deed' || told.has('dj:' + p.id) || !/^(active|pending)$/i.test(p.status || '')) continue;
    if (Math.abs(p.lat - o[0]) > 0.1 || Math.abs(p.lon - o[1]) > 0.14) continue;
    const priv = !!(p.deedHome || p.privateHome || p.private_home || p.townOnly);
    if (!priv && p.approx) continue;
    const d = Math.max(0, A.hav(o[0], o[1], p.lat, p.lon) - (priv ? (Number(p.radiusM) || 201) / 1609.344 : 0));
    if (d > (priv ? 3 : 4) || (!priv && !bearingOK(o, p))) continue;
    if (!best || d < best.d) best = { p, d, priv };
  }
  return best;
}
const cleanTxt = (t) => { const f = window.__tdDriveDebug && window.__tdDriveDebug.clean; return f ? f(t) : String(t || '').replace(/https?:\/\/\S+/g, ''); };
const firstSentence = (t) => { const s = cleanTxt(t).replace(/\s+/g, ' ').trim(); const m = s.match(/^.+?[.!?](?=\s|$)/); return (m ? m[0] : s).slice(0, 220); };
function spokenFacts(f) {
  return String(f || '').split('·').map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/\bbd\b/, 'bedrooms').replace(/\bba\b/, 'baths').replace(/\bsf\b/, 'square feet').replace(/^(\d+) bedrooms$/, (m, n) => (n === '1' ? '1 bedroom' : m))).join(', ');
}
function townOf(place) {
  const first = String(place || '').split(',')[0].trim();
  return /\d/.test(first) ? '' : first;
}
function djLine(c) {
  const f = FACTS.get(c.p.id) || {}; const town = townOf(f.place) || (c.p.area && !/\d/.test(c.p.area) ? c.p.area : '');
  const open = ['After dark, on the block:', 'A listing from the late edition:', 'And now, a place with a past, on the market:'][Math.floor(Math.random() * 3)];
  if (c.priv) {
    const where = town ? 'in the ' + town + ' area' : 'somewhere along your road';
    return open + ' ' + (KINDWORD[f.kind] || 'a house with a past') + ', ' + where + '. We keep private homes to the neighborhood, never the address. The Scroll is in the app when you’re parked.';
  }
  const name = (window.__tdDriveDebug && window.__tdDriveDebug.spokenName) ? window.__tdDriveDebug.spokenName(c.p) : c.p.name;
  const bits = [open, name + (town ? ', in ' + town : '') + '.'];
  const s = firstSentence(f.summary || c.p.hook); if (s) bits.push(s.replace(/[.!?]*$/, '.'));
  const fx = spokenFacts(f.facts); if (fx) bits.push(fx + '.');
  const price = f.price || c.p.price; const pend = /pending/i.test(f.status || c.p.status || '');
  if (pend) bits.push('The sale is pending.'); else if (price && /\d/.test(price)) bits.push('Asking ' + price + '.');
  bits.push('The full Scroll is in the app when you’re parked.');
  return bits.join(' ');
}

// ---------------------------------------------------------------- speaking through Driving mode's one queue (never overlaps its alerts)
function talk(text, opts) {
  pickVoice();
  const item = Object.assign({ text, prio: 3, kind: 'tale', tale: true, voice: voice, rate: 0.92, pitch: voice ? 1 : 0.7, expires: Date.now() + 90000 }, opts);
  DRV.speak(text, item);
}
function tellTale(t) {
  told.add(t.id); toldSave(); setContext(t);
  const text = 'Twysted Tales. ' + (t.title || t.name) + '. ' + t.text;
  const opts = { id: t.id, onstart: () => { speaking = { kind: 'tale', title: t.title || t.name }; paint(); }, onend: () => { speaking = null; lastTaleEnd = Date.now(); paint(); } };
  if (t.audio) opts.play = (done) => { const a = new Audio(t.audio); a.onended = done; a.onerror = done; a.play().catch(done); return () => { try { a.pause(); } catch (e) { /* ignore */ } }; };
  talk(text, opts);
}
function tellDj(c) {
  told.add('dj:' + c.p.id); toldSave(); lastDj = Date.now();
  talk(djLine(c), { rate: 0.95, onstart: () => { speaking = { kind: 'dj', title: 'On the block' }; paint(); }, onend: () => { speaking = null; paint(); } });
}
function stationId() {
  const s = station(); const lines = DJ[s.id] || ['You’re tuned to ' + s.name + '.'];
  talk(lines[Math.floor(Math.random() * lines.length)], { rate: 0.95, onstart: () => { speaking = { kind: 'id', title: s.name }; paint(); }, onend: () => { speaking = null; paint(); }, expires: Date.now() + 15000 });
}
// Duck the music under every spoken line (alerts and replies too), not just tales.
window.__tdTalk = { start() { duck(); }, end() { unduck(); } };

// ---------------------------------------------------------------- the loop
function enabled() { return pack.enabled !== false && P.on && DRV.on(); }
function tick() {
  const on = DRV.on();
  if (on && !wasOn) { introDone = false; told.clear(); toldSave(); fixes.length = 0; recent = []; ready || load(); load().then(() => { if (DRV.on()) paint(); }); paint(); }
  if (!on && wasOn) { told.clear(); toldSave(); stopMusic(); speaking = null; DRV.dropQueued((q) => q.tale); paint(); }
  wasOn = on;
  if (!on) return;
  if (window.__tdSpokenDriveActive) { if (playing || (el && !el.paused)) { playing = false; try { if (el) el.pause(); } catch (e) { /* */ } } return; }   // silent while a Spoken Live Drive is running
  sample();
  if (!ready || !ready.done) return;
  if (!enabled()) { if (playing || wantPlay) stopMusic(); return; }
  if (!gesture) { paint(); return; }                      // sound only after a tap
  if (!wantPlay) startMusic();
  else if (!playing && P.music && ac && el && el.paused && !el.error) nextTrack();
  if (!introDone) { introDone = true; stationId(); }
  if (DRV.busy) return;                                    // never stack on an alert, a reply or another tale
  const now = Date.now();
  const t = findTale();
  if (t) { tellTale(t); return; }
  if (now - lastDj > 480000 && now - lastTaleEnd > 60000) { const c = findDjCandidate(); if (c) tellDj(c); }
}
setInterval(tick, 2000);
document.addEventListener('visibilitychange', () => {
  if (!ac || !wantPlay) return;
  if (document.hidden) { if (el) el.pause(); ac.suspend(); }
  else { ac.resume(); if (P.music && el && el.src) el.play().catch(() => {}); }
});

// ---------------------------------------------------------------- controls on the Drive view
function css() { /* tales.css is linked from index.html */ }
function build_ui() {
  const dv = $('#drive'); if (!dv || $('#tt-bar')) return !!$('#tt-bar');
  css();
  const bar = document.createElement('div'); bar.id = 'tt-bar'; bar.className = 'tt-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Twysted Tales radio');
  bar.innerHTML = '<div class="tt-row"><button type="button" id="tt-on" class="tt-b" aria-pressed="true"></button><button type="button" id="tt-skip" class="tt-b">Skip tale</button><button type="button" id="tt-st" class="tt-b" aria-haspopup="dialog">Station</button></div>'
    + '<div class="tt-now" id="tt-now" role="status" aria-live="polite"></div>';
  const anchor = dv.querySelector('.dv-btns'); if (anchor) dv.insertBefore(bar, anchor); else dv.appendChild(bar);
  const ov = document.createElement('div'); ov.className = 'dv-over'; ov.id = 'tt-stations'; ov.hidden = true;
  ov.innerHTML = '<div class="dv-box dv-setbox"><h2>Twysted Tales radio</h2><p class="dv-support" id="tt-note"></p><div id="tt-list" role="radiogroup" aria-label="Stations"></div>'
    + '<label class="dv-tg"><input type="checkbox" id="tt-music"> <span>Play music between tales<small>Old public-domain records from before 1926, ducked under every spoken line.</small></span></label>'
    + '<div class="dv-rate" role="group" aria-label="Music volume"><span>Music</span><button data-v="0.14">Low</button><button data-v="0.3">Medium</button><button data-v="0.5">High</button></div>'
    + '<div class="dv-row"><button class="dv-ok" id="tt-done">Done</button></div></div>';
  dv.appendChild(ov);
  $('#tt-on').onclick = () => { P.on = !P.on; saveP(); if (!P.on) { stopMusic(); DRV.dropQueued((q) => q.tale); if (speaking) DRV.cutSpeech(); } else { introDone = false; if (gesture) startMusic(); } paint(); };
  $('#tt-skip').onclick = () => { if (speaking) { DRV.cutSpeech(); } else if (playing) { nextTrack(); } paint(); };
  $('#tt-st').onclick = () => { paintStations(); ov.hidden = false; };
  $('#tt-done').onclick = () => { ov.hidden = true; };
  $('#tt-music').onchange = (e) => { P.music = e.target.checked; saveP(); if (!P.music) { stopMusic(); wantPlay = true; } else startMusic(); paint(); };
  ov.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { P.vol = Number(b.dataset.v); saveP(); ramp(target(), 0.5); paintStations(); }; });
  return true;
}
window.addEventListener('td-cabinet', () => { try { paintStations(); paint(); } catch (e) { /* ignore */ } });
async function serverOk(id) {   // paid station: ask the server too, when signed in
  try { const m = await import('../js/passport.js'); const sb = await m.client(); if (!sb) return true; const r = await sb.rpc('cabinet_station_ok', { p_station: id }); return r.error || typeof r.data !== 'boolean' ? true : r.data; } catch (e) { return true; }
}
function lockText(s) { return s.in_cabinet ? ' · Locked: ' + (s.price ? s.price.toLocaleString() + ' points' : 'a Curio Cabinet unlock') + (s.rank_req ? ', ' + s.rank_req.replace(/^./, (c) => c.toUpperCase()) + ' rank' : '') + ' in the Curio Cabinet' : ' · Coming soon to the Curio Cabinet'; }
function paintStations() {
  const list = $('#tt-list'); if (!list) return;
  list.innerHTML = pack.stations.map((s) => {
    const open = owns(s), cur = s.id === station().id;
    return '<button type="button" role="radio" aria-checked="' + cur + '" class="tt-st' + (cur ? ' on' : '') + '" data-s="' + esc(s.id) + '"' + (open ? '' : ' disabled') + '><b>' + esc(s.name) + (s.is_default ? ' <em>default</em>' : '') + '</b><small>' + esc(s.tagline) + (open ? '' : lockText(s)) + '</small></button>';
  }).join('') || '<p>Stations are loading…</p>';
  list.querySelectorAll('[data-s]').forEach((b) => { b.onclick = async () => { if (b.disabled) return; const sel = pack.stations.find((x) => x.id === b.dataset.s); if (sel && !(sel.free || sel.is_default || pack.all_open) && !(await serverOk(sel.id))) { paintStations(); return; } P.station = b.dataset.s; saveP(); recent = []; ctxUntil = 0; paintStations(); if (gesture && wantPlay && P.music) { stationId(); nextTrack(); } paint(); }; });
  const note = $('#tt-note'); if (note) note.innerHTML = (pack.all_open ? 'Every station is open right now. ' : 'Twysted Tales Radio is free. The other stations open in the <a href="../study/#cabinet">Curio Cabinet</a>. ') + 'Tales are told only from each place’s verified Scroll.';
  const m = $('#tt-music'); if (m) m.checked = !!P.music;
  document.querySelectorAll('#tt-stations [data-v]').forEach((b) => b.classList.toggle('on', Math.abs(Number(b.dataset.v) - P.vol) < 0.01));
}
function paint() {
  if (!build_ui()) return;
  const on = $('#tt-on'); if (!on) return;
  const enabledNow = pack.enabled !== false && P.on;
  on.textContent = 'Twysted Tales: ' + (enabledNow ? 'On' : 'Off'); on.setAttribute('aria-pressed', String(enabledNow));
  $('#tt-st').textContent = station().name;
  const sk = $('#tt-skip'); sk.disabled = !enabledNow;
  let line = '';
  if (!enabledNow) line = 'Radio off.';
  else if (!gesture) line = 'Tap anywhere to start the radio.';
  else if (speaking) line = speaking.kind === 'tale' ? 'Telling: ' + speaking.title : speaking.kind === 'dj' ? 'On the air: ' + speaking.title : station().name;
  else if (curTrack && P.music) line = '♪ ' + curTrack.title + ' · ' + curTrack.year;
  else line = (pack.tales.length ? 'Listening for places on your road.' : 'Loading tales…');
  $('#tt-now').textContent = line;
}
setInterval(paint, 2500);

// the test and the next builder can reach the machinery here
window.TDTales = {
  get pack() { return pack; }, get settings() { return P; }, load, findTale, findDjCandidate, djLine, pickTrack, setContext, station,
  get told() { return [...told]; }, get playing() { return playing; }, get track() { return curTrack; }, get speaking() { return speaking; },
  tellTale, tellDj, stationId, get ducks() { return ducks; }, get gain() { return master ? master.gain.value : null; }, get gesture() { return gesture; },
  setStation(id) { P.station = id; saveP(); recent = []; ctxUntil = 0; paint(); }, nextTrack,
};
load(); paint();
})();
