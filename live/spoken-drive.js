/* Twysted Deeds · Spoken Live Drive (2026-12-25).
 * Trip Planner -> Spoken Live Drive: a hands-free talking tour guide.
 *  - Curated driving tours from data/live-drives/index.json (e.g. the Milan in-town loop), or
 *  - any custom Trip Planner route: the places along the route become spoken stops with generated
 *    approach cues, narration and road bridges.
 * Speech uses the browser's own speechSynthesis only. Long narration is split into sentence-sized
 * utterances so Android Chrome's long-utterance cutoff never truncates a story. Tour lines are never
 * passed through drive.js clean() and never expire. While a Spoken Live Drive is active, ordinary
 * proximity alerts, Driving mode alerts and Twysted Tales Radio stay silent (window.__tdSpokenDriveActive). */
(function () {
'use strict';

const $ = (s, r) => (r || document).querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RAD = Math.PI / 180;
const M_PER_MI = 1609.344;
function havM(a, b, c, d) { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 6371000 * 2 * Math.asin(Math.sqrt(x)); }
const canTalk = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const MANIFEST = '../data/live-drives/index.json';

// ------------------------------------------------------------------ curated tours
let manifestPromise = null;
async function fetchJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
function loadManifest() {
  if (!manifestPromise) manifestPromise = fetchJson(MANIFEST).then(async (m) => {
    const list = Array.isArray(m && m.tours) ? m.tours : [];
    const out = [];
    for (const t of list) {
      if (!t || !t.file) continue;
      if (t.optional && t.published === false) continue;   // listed but not yet published: don't request it
      try { const raw = await fetchJson('../data/live-drives/' + t.file); const tour = normalizeTour(raw, t); if (tour.stops.length) out.push({ meta: t, tour }); }
      catch (e) { /* not published yet (e.g. a route still being written) */ }
    }
    return out;
  }).catch(() => []);
  return manifestPromise;
}
const txt = (v) => (v && typeof v === 'object' ? (v.spoken_text || v.text || '') : (v || '')).toString().trim();
function normStop(s, i, optional) {
  const lat = Number(s.lat), lon = Number(s.lng != null ? s.lng : s.lon);
  if (!isFinite(lat) || !isFinite(lon)) return null;
  const trig = Number(s.trigger_radius_m || s.radius_m) || 0;
  return {
    id: s.stop_id || s.id || ('stop-' + (i + 1)),
    n: s.stop_number != null ? s.stop_number : i + 1,
    title: s.title || s.name || ('Stop ' + (i + 1)),
    lat, lon,
    trigger: trig || 0,
    approachR: Number(s.approach_radius_m) || 0,
    approach: txt(s.spoken_approach || s.approach),
    story: txt(s.spoken_narration || s.narration || s.story || s.spoken_text),
    bridge: txt(s.spoken_bridge_out || s.bridge_out || s.bridge || s.spoken_bridge || s.spoken_closing),
    direction: String(s.trigger_direction || '').toLowerCase(),
    optional: optional || !!s.optional,
    road: s.trigger_road || '',
  };
}
function normalizeTour(raw, meta) {
  meta = meta || {};
  const core = (Array.isArray(raw.stops) ? raw.stops : []).map((s, i) => normStop(s, i, false)).filter(Boolean);
  const opt = (Array.isArray(raw.optional_stops) ? raw.optional_stops : []).map((s, i) => normStop(s, core.length + i, true)).filter(Boolean);
  const mode = String(raw.mode || '');
  const seqNote = String((raw.trigger_policy && raw.trigger_policy.sequence) || '');
  const sequential = raw.sequential != null ? !!raw.sequential : (/next unplayed/i.test(seqNote) || /guided|tour|loop|point_to_point/i.test(mode) || true);
  const st = raw.start || {}, fi = raw.finish || {};
  return {
    id: raw.tour_id || meta.id || meta.file,
    title: meta.title || raw.title || 'Driving tour',
    subtitle: meta.subtitle || raw.subtitle || '',
    curated: true,
    sequential,
    welcome: txt(raw.welcome || raw.launch),
    outro: txt(raw.closing || raw.outro),
    start: isFinite(Number(st.lat)) ? { lat: Number(st.lat), lon: Number(st.lng != null ? st.lng : st.lon) } : null,
    finish: isFinite(Number(fi.lat)) ? { lat: Number(fi.lat), lon: Number(fi.lng != null ? fi.lng : fi.lon), radius: Number(fi.radius_m) || Number(raw.trigger_policy && raw.trigger_policy.arrival_radius_m) || 150 } : (isFinite(Number(st.lat)) ? { lat: Number(st.lat), lon: Number(st.lng != null ? st.lng : st.lon), radius: 150 } : null),
    stops: core,
    optionalStops: opt,
    safety: Array.isArray(raw.safety) ? raw.safety : [],
    miles: raw.route_summary && (raw.route_summary.core_miles || raw.route_summary.total_miles),
  };
}

// ------------------------------------------------------------------ custom Trip Planner routes
function pinFor(id) {
  const api = window.__tdLiveApi; if (!api) return null;
  const p = (api.pins || []).find((x) => x.id === id); if (p) return p;
  return null;
}
function storyFor(it) {
  const id = String(it.id);
  if (id.startsWith('T:')) {
    const tr = window.TDTrails && window.TDTrails.places;
    const p = tr && tr.find((x) => 'T:' + x.id === id);
    return p && p.blurb ? String(p.blurb) : '';
  }
  const p = pinFor(it.id);
  if (p && p.hook) return String(p.hook);
  return '';
}
function distPhrase(m) {
  const mi = m / M_PER_MI;
  if (mi < 0.2) return 'just ahead';
  if (mi < 0.4) return 'about a quarter mile ahead';
  if (mi < 0.75) return 'about half a mile ahead';
  if (mi < 1.4) return 'about a mile ahead';
  return 'about ' + Math.round(mi) + ' miles ahead';
}
function buildCustomTour() {
  const api = window.__tdLiveApi, st = window.__tdTrip && window.__tdTrip.state;
  if (!api || !st || !st.T) return null;
  const T = st.T;
  const shown = (st.items || []).filter((i) => !(T.off || []).includes(i.g));
  const cand = [];
  for (const it of shown) {
    if (it.g === 'leads') continue;                       // unverified leads are not narrated as history
    const p = pinFor(it.id);
    if (p && p.ownerPrivate) continue;                    // owner-only family files are never spoken on a drive
    cand.push(it);
  }
  // keep stops that are close to the road first, spaced so stories don't pile up
  const picked = [];
  const sorted = cand.slice().sort((a, b) => a.at - b.at);
  for (const it of sorted) {
    if (it.off > 0.6 && !storyFor(it)) continue;
    const last = picked[picked.length - 1];
    if (last && (it.at - last.at) * M_PER_MI < 250) { if (storyFor(it) && !storyFor(last)) picked[picked.length - 1] = it; continue; }
    picked.push(it);
    if (picked.length >= 40) break;
  }
  const stops = picked.map((it, i) => {
    const story = storyFor(it);
    const where = it.priv ? (it.tag || 'a neighborhood nearby') : (it.off < 0.15 ? 'right along the road' : 'a short way off the road');
    return {
      id: String(it.id), n: i + 1, title: it.name, lat: it.lat, lon: it.lon, at: it.at,
      trigger: 350, approachR: 1100,
      approach: 'Coming up, ' + distPhrase(1100) + ': ' + it.name + '.',
      story: story ? it.name + '. ' + story : it.name + '. ' + (it.tag ? it.tag.replace(/\s*·\s*/g, ', ') + ', ' : '') + where + '.',
      bridge: '',
      custom: true,
    };
  });
  for (let i = 0; i < stops.length; i++) {
    const nx = stops[i + 1];
    stops[i].bridge = nx ? 'Next along the way, ' + nx.title + ', ' + distPhrase(Math.max(0, (nx.at - stops[i].at) * M_PER_MI)) + '.' : 'That was the last stop on this route.';
  }
  const a = T.pts[0], b = T.pts[T.pts.length - 1];
  return {
    id: 'custom-' + (T.at || Date.now()),
    title: a.name + ' → ' + b.name,
    subtitle: 'Your planned trip',
    curated: false, sequential: false,
    welcome: 'Spoken Live Drive is on for your trip from ' + a.name + ' to ' + b.name + '. ' + (stops.length ? 'There ' + (stops.length === 1 ? 'is one stop' : 'are ' + stops.length + ' stops') + ' along the way. Keep your eyes on the road. We’ll do the talking.' : 'No stops were found along this route, so we’ll just keep you company.'),
    outro: 'You’ve reached the end of this Spoken Live Drive. Thanks for riding along with Twysted Deeds.',
    start: { lat: a.lat, lon: a.lon }, finish: { lat: b.lat, lon: b.lon, radius: 200 },
    stops, optionalStops: [], safety: [], line: T.line,
  };
}

// ------------------------------------------------------------------ speech engine (sentence chunks, Android-safe)
const Speech = {
  queue: [], current: null, paused: false, muted: false, gen: 0, voice: null, deep: false, keep: null, watchdog: null, startedAt: 0, onChange: null,
  pickVoice() {
    if (!canTalk) return;
    try {
      const vs = speechSynthesis.getVoices().filter((v) => /^en(-|_)/i.test(v.lang));
      if (!vs.length) return;
      const deep = vs.find((v) => /UK English Male|Daniel|Arthur|Oliver|Google UK English Male|en-GB/i.test(v.name + ' ' + v.lang) && /male|daniel|arthur|oliver|gb/i.test(v.name + v.lang));
      this.voice = deep || vs.find((v) => /Google US English/i.test(v.name)) || vs.find((v) => v.localService) || vs[0];
      this.deep = !!deep;
    } catch (e) { /* ignore */ }
  },
  unlock() {
    if (!canTalk) return;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); this.pickVoice(); } catch (e) { /* ignore */ }
  },
  chunks(text) {
    const out = [];
    const sentences = String(text || '').replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+["'”’)]*\s*|[^.!?]+$/g) || [];
    let buf = '';
    const push = (s) => { s = s.trim(); if (s) out.push(s); };
    for (let s of sentences) {
      s = s.trim();
      while (s.length > 200) {                       // very long sentence: split at commas / semicolons
        let cut = Math.max(s.lastIndexOf(', ', 200), s.lastIndexOf('; ', 200), s.lastIndexOf(': ', 200));
        if (cut < 60) cut = s.lastIndexOf(' ', 200);
        if (cut < 20) cut = 200;
        push(s.slice(0, cut + 1)); s = s.slice(cut + 1).trim();
      }
      if ((buf + ' ' + s).trim().length > 180 && buf) { push(buf); buf = s; }
      else buf = (buf + ' ' + s).trim();
    }
    push(buf);
    return out;
  },
  // item: { text, kind, stopId, onstart, onend }
  say(item) {
    if (!item || !String(item.text || '').trim()) { if (item && item.onend) item.onend(); return; }
    item.parts = this.chunks(item.text); item.i = 0;
    this.queue.push(item);
    this.pump();
  },
  pump() {
    if (this.current || this.paused || !this.queue.length) { this.changed(); return; }
    const it = this.queue.shift();
    this.current = it;
    try { if (it.onstart) it.onstart(it); } catch (e) { /* */ }
    this.changed();
    this.speakPart(it, this.gen);
  },
  speakPart(it, gen) {
    if (gen !== this.gen || this.current !== it) return;
    if (it.i >= it.parts.length) { this.finishItem(it); return; }
    const part = it.parts[it.i];
    if (!canTalk || this.muted) {                     // muted or no speech: pace the text on screen instead
      this.startedAt = Date.now();
      clearTimeout(this.watchdog);
      this.watchdog = setTimeout(() => { if (gen !== this.gen || this.paused) return; it.i++; this.speakPart(it, gen); }, this.muted ? 60 : 1500 + part.length * 55);
      this.changed();
      return;
    }
    try {
      this.pickVoice();
      const u = new SpeechSynthesisUtterance(part);
      u.lang = 'en-US'; u.rate = 0.92; u.pitch = this.deep ? 1 : 0.8; u.volume = 1;
      if (this.voice) u.voice = this.voice;
      const next = () => { if (gen !== this.gen || this.current !== it) return; clearTimeout(this.watchdog); it.i++; setTimeout(() => this.speakPart(it, gen), 90); };
      u.onend = next; u.onerror = next;
      it.utter = u;                                   // keep a reference (Chrome GC bug)
      this.startedAt = Date.now();
      speechSynthesis.speak(u);
      // watchdog: some Android builds never fire onend
      clearTimeout(this.watchdog);
      this.watchdog = setTimeout(next, 4000 + part.length * 120);
      this.startKeep();
    } catch (e) { it.i++; this.speakPart(it, gen); }
    this.changed();
  },
  startKeep() {
    if (this.keep) return;
    this.keep = setInterval(() => {
      if (!canTalk || this.paused || !this.current) return;
      try {
        if (speechSynthesis.paused) speechSynthesis.resume();
        // Chrome sometimes silently stops speaking; if nothing is speaking well after a chunk began, move on
        if (!speechSynthesis.speaking && !speechSynthesis.pending && Date.now() - this.startedAt > 2500) {
          const it = this.current; clearTimeout(this.watchdog); it.i++; this.speakPart(it, this.gen);
        }
      } catch (e) { /* */ }
    }, 4000);
  },
  finishItem(it) {
    if (this.current !== it) return;
    this.current = null;
    try { if (it.onend) it.onend(it); } catch (e) { /* */ }
    this.changed();
    setTimeout(() => this.pump(), 150);
  },
  clear() {
    this.gen++;
    clearTimeout(this.watchdog);
    const pending = this.queue.splice(0);
    const cur = this.current; this.current = null;
    try { if (canTalk) speechSynthesis.cancel(); } catch (e) { /* */ }
    return { cur, pending };
  },
  pause() {
    this.paused = true;
    clearTimeout(this.watchdog);
    try { if (canTalk) speechSynthesis.pause(); } catch (e) { /* */ }
    this.pausedAt = Date.now();
    this.changed();
  },
  resume() {
    this.paused = false;
    if (this.current) {
      try { if (canTalk) speechSynthesis.resume(); } catch (e) { /* */ }
      const it = this.current, gen = this.gen;
      // Android sometimes drops a paused utterance; if nothing resumes, re-speak the current chunk
      setTimeout(() => {
        if (this.paused || this.current !== it || gen !== this.gen) return;
        if (!canTalk || this.muted || (!speechSynthesis.speaking && !speechSynthesis.pending)) this.speakPart(it, gen);
        else { clearTimeout(this.watchdog); this.watchdog = setTimeout(() => { if (gen === this.gen && this.current === it) { it.i++; this.speakPart(it, gen); } }, 4000 + (it.parts[it.i] || '').length * 120); }
      }, 700);
    } else this.pump();
    this.changed();
  },
  skipCurrent() {
    const it = this.current;
    this.gen++; clearTimeout(this.watchdog);
    try { if (canTalk) speechSynthesis.cancel(); } catch (e) { /* */ }
    this.current = null;
    if (it) { try { if (it.onend) it.onend(it, true); } catch (e) { /* */ } }
    this.changed();
    setTimeout(() => this.pump(), 120);
    return it;
  },
  busy() { return !!this.current || this.queue.length > 0; },
  changed() { if (this.onChange) try { this.onChange(); } catch (e) { /* */ } },
};
if (canTalk) { try { speechSynthesis.addEventListener('voiceschanged', () => Speech.pickVoice()); } catch (e) { /* */ } }

// ------------------------------------------------------------------ drive session + GPS state machine
const S = {
  active: false, tour: null, stops: [], finale: false, idx: 0, pos: null, acc: null, watch: null, wake: null,
  welcomeDone: false, outroDone: false, leftStart: false, lastSeg: null, previewing: false, startedAt: 0, status: '', gpsMsg: '',
};

function fmtDist(m) {
  if (m == null || !isFinite(m)) return '—';
  const mi = m / M_PER_MI;
  if (m < 160) return Math.round(m / 10) * 10 + ' m';
  return (mi < 10 ? Math.round(mi * 10) / 10 : Math.round(mi)) + ' mi';
}
function activeStops() { return S.stops; }
function nextStop() { return S.stops.find((s) => !s.done) || null; }
function lastDone() { for (let i = S.stops.length - 1; i >= 0; i--) if (S.stops[i].done) return S.stops[i]; return null; }

function startDrive(tour, opts) {
  opts = opts || {};
  if (S.active) endDrive(true);
  S.active = true; S.tour = tour; S.finale = !!opts.finale; S.idx = 0; S.welcomeDone = false; S.outroDone = false; S.leftStart = false;
  S.lastSeg = null; S.previewing = false; S.startedAt = Date.now(); S.gpsMsg = 'Finding GPS…';
  S.stops = tour.stops.concat(S.finale ? tour.optionalStops : []).map((s) => Object.assign({}, s, { approached: false, told: false, bridged: false, done: false, minD: Infinity }));
  window.__tdSpokenDriveActive = true;
  // silence anything else that might be talking
  try { if (window.TDDrive && window.TDDrive.cutSpeech) window.TDDrive.cutSpeech(); if (canTalk) speechSynthesis.cancel(); } catch (e) { /* */ }
  Speech.muted = false; Speech.paused = false;
  Speech.unlock();
  lockScreen();
  showHud();
  try { if (window.__tdLiveApi && !window.__tdLiveApi.running) window.__tdLiveApi.start(); } catch (e) { /* */ }
  startWatch();
  if (tour.welcome) {
    Speech.say({ text: tour.welcome, kind: 'welcome', onend: () => { S.welcomeDone = true; evaluate(); } });
    S.lastSeg = { text: tour.welcome, kind: 'welcome' };
  } else S.welcomeDone = true;
  paint();
}

function startWatch() {
  stopWatch();
  if (!navigator.geolocation) { S.gpsMsg = 'This browser has no GPS.'; paint(); return; }
  try {
    S.watch = navigator.geolocation.watchPosition((p) => {
      S.pos = { lat: p.coords.latitude, lon: p.coords.longitude, heading: p.coords.heading, speed: p.coords.speed }; S.acc = p.coords.accuracy; S.gpsMsg = '';
      evaluate(); paint();
    }, (e) => { S.gpsMsg = e && e.code === 1 ? 'Location is blocked. Allow location for this site, or use Test / Play Now.' : 'Waiting for GPS…'; paint(); },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  } catch (e) { S.gpsMsg = 'GPS unavailable.'; }
}
function stopWatch() { if (S.watch != null) { try { navigator.geolocation.clearWatch(S.watch); } catch (e) { /* */ } S.watch = null; } }

async function lockScreen() {
  try { if ('wakeLock' in navigator && S.active && document.visibilityState === 'visible' && !S.wake) { S.wake = await navigator.wakeLock.request('screen'); S.wake.addEventListener('release', () => { S.wake = null; }); } } catch (e) { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (S.active) { lockScreen(); if (!Speech.paused && canTalk) { try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch (e) { /* */ } } }
});

function queueStopPart(s, kind) {
  const text = kind === 'approach' ? s.approach : kind === 'story' ? s.story : s.bridge;
  if (kind === 'approach') s.approached = true;
  if (kind === 'story') s.told = true;
  if (kind === 'bridge') s.bridged = true;
  if (!text) { if (kind === 'bridge') s.done = true; return; }
  Speech.say({
    text, kind, stopId: s.id,
    onstart: () => { S.lastSeg = { text, kind, stopId: s.id }; paint(); },
    onend: () => { if (kind === 'bridge' || (kind === 'story' && !s.bridge)) s.done = true; if (kind === 'bridge') s.done = true; evaluate(); paint(); },
  });
}

function evaluate() {
  if (!S.active || !S.pos || !S.welcomeDone || S.previewing) return;
  const tour = S.tour, pos = S.pos;
  if (tour.sequential) evaluateSequential(pos); else evaluateFree(pos);
  checkOutro(pos);
}
// Honor trigger_direction (e.g. westbound) only when GPS gives a reliable heading while moving.
function headingOk(s) {
  const dir = s.direction || ''; if (!dir || !S.pos) return true;
  const h = S.pos.heading, sp = S.pos.speed;
  if (h == null || !isFinite(h) || (sp != null && isFinite(sp) && sp < 2)) return true;
  const want = /north/.test(dir) ? 0 : /east/.test(dir) ? 90 : /south/.test(dir) ? 180 : /west/.test(dir) ? 270 : null;
  if (want == null) return true;
  const diff = Math.abs(((h - want + 540) % 360) - 180);
  return diff <= 100;
}
function evaluateSequential(pos) {
  const s = nextStop();
  if (!s) return;
  const d = havM(pos.lat, pos.lon, s.lat, s.lon);
  s.dist = d;
  const trig = s.trigger || 120;
  const appr = s.approachR || 0;
  if (appr > trig && d <= appr && !s.approached && s.approach) { queueStopPart(s, 'approach'); }
  if (d <= trig && !s.told && headingOk(s)) {
    if (!s.approached) queueStopPart(s, 'approach');
    queueStopPart(s, 'story');
    queueStopPart(s, 'bridge');
  }
}
function evaluateFree(pos) {
  // custom routes: any not-yet-told stop can trigger, nearest first; never repeat
  const open = S.stops.filter((s) => !s.done);
  for (const s of open) {
    const d = havM(pos.lat, pos.lon, s.lat, s.lon);
    s.dist = d; if (d < s.minD) s.minD = d;
    const trig = s.trigger || 350, appr = s.approachR || 1000;
    if (!s.approached && !s.told && d <= appr && d > trig) queueStopPart(s, 'approach');
    if (!s.told && d <= trig) {
      if (!s.approached) s.approached = true;
      queueStopPart(s, 'story');
    }
    if (s.told && !s.bridged) {
      const leaving = d > trig * 1.3 || d > s.minD + 120;
      const storyQueued = (Speech.current && Speech.current.stopId === s.id) || Speech.queue.some((q) => q.stopId === s.id);
      if (leaving || !storyQueued) queueStopPart(s, 'bridge');
      if (!s.bridge) s.done = true;
    }
  }
}
function checkOutro(pos) {
  if (S.outroDone || !S.tour.outro) return;
  if (S.stops.some((s) => !s.done)) return;
  if (!S.stops.length && !S.tour.sequential) return;
  const f = S.tour.finish;
  let play = false;
  if (S.tour.sequential && f) {
    const d = havM(pos.lat, pos.lon, f.lat, f.lon);
    const last = S.stops[S.stops.length - 1];
    const away = last ? havM(pos.lat, pos.lon, last.lat, last.lon) > (last.trigger || 120) * 2 : true;
    if (d <= (f.radius || 150) && away) play = true;
  } else if (f) {
    if (havM(pos.lat, pos.lon, f.lat, f.lon) <= (f.radius || 200)) play = true;
  }
  if (play && !Speech.busy()) { S.outroDone = true; Speech.say({ text: S.tour.outro, kind: 'outro', onstart: () => { S.lastSeg = { text: S.tour.outro, kind: 'outro' }; } }); }
}

// ------------------------------------------------------------------ controls
function togglePause() {
  if (Speech.paused) Speech.resume(); else Speech.pause();
  paint();
}
function replay() {
  const seg = S.lastSeg; if (!seg) return;
  const wasPreview = S.previewing;
  Speech.clear(); Speech.paused = false;
  Speech.say({ text: seg.text, kind: seg.kind, stopId: seg.stopId, preview: wasPreview, onend: () => { if (wasPreview) S.previewing = false; evaluate(); paint(); } });
  paint();
}
function skip() {
  if (S.previewing) { Speech.clear(); S.previewing = false; evaluate(); paint(); return; }
  const it = Speech.current;
  if (!it) { // nothing speaking: skip the next stop entirely
    const s = nextStop(); if (s) { s.approached = s.told = s.bridged = s.done = true; }
    evaluate(); paint(); return;
  }
  // drop the rest of this segment and, for a stop, the rest of that stop's queued parts
  if (it.stopId) {
    for (let i = Speech.queue.length - 1; i >= 0; i--) if (Speech.queue[i].stopId === it.stopId) Speech.queue.splice(i, 1);
    const s = S.stops.find((x) => x.id === it.stopId);
    if (s) { s.approached = s.told = true; if (it.kind !== 'bridge' && s.bridge && !s.bridged && S.tour.sequential) { s.bridged = true; Speech.skipCurrent(); Speech.say({ text: s.bridge, kind: 'bridge', stopId: s.id, onstart: () => { S.lastSeg = { text: s.bridge, kind: 'bridge', stopId: s.id }; }, onend: () => { s.done = true; evaluate(); paint(); } }); paint(); return; } s.bridged = true; s.done = true; }
  }
  if (it.kind === 'welcome') S.welcomeDone = true;
  Speech.skipCurrent();
  evaluate(); paint();
}
function toggleMute() { Speech.muted = !Speech.muted; if (Speech.muted && canTalk) { /* let current chunk finish silently */ } paint(); }
function playNow() {
  // Preview the next stop's full narration right away (does not mark it as played on the road)
  const s = nextStop() || S.stops[S.stops.length - 1];
  if (!s) return;
  Speech.clear(); Speech.paused = false;
  S.previewing = true;
  const parts = [['approach', s.approach], ['story', s.story], ['bridge', s.bridge]].filter((p) => p[1]);
  parts.forEach((p, i) => Speech.say({ text: p[1], kind: p[0], stopId: s.id, preview: true, onstart: () => { S.lastSeg = { text: p[1], kind: p[0], stopId: s.id }; paint(); }, onend: () => { if (i === parts.length - 1) { S.previewing = false; evaluate(); } paint(); } }));
  paint();
}
function endDrive(silent) {
  if (!S.active) return;
  const tour = S.tour;
  const speakOutro = !silent && tour && tour.outro && !S.outroDone && S.stops.some((s) => s.told);
  Speech.clear(); Speech.paused = false;
  stopWatch();
  try { if (S.wake) S.wake.release(); } catch (e) { /* */ } S.wake = null;
  S.active = false; S.previewing = false;
  window.__tdSpokenDriveActive = false;
  hideHud();
  if (speakOutro && !Speech.muted) { Speech.say({ text: tour.outro, kind: 'outro' }); }
}

// ------------------------------------------------------------------ HUD
let hud = null;
function buildHud() {
  if (hud) return hud;
  hud = document.createElement('div');
  hud.id = 'ldv'; hud.hidden = true; hud.setAttribute('role', 'dialog'); hud.setAttribute('aria-label', 'Spoken Live Drive');
  hud.innerHTML = '<div class="ldv-top"><span class="ldv-brand">Twysted Deeds · Spoken Live Drive</span><span class="ldv-gps" id="ldv-gps"></span></div>'
    + '<div class="ldv-tour" id="ldv-tour"></div>'
    + '<div class="ldv-phase" id="ldv-phase" aria-live="polite">Waiting</div>'
    + '<div class="ldv-next"><div class="ldv-k" id="ldv-k">Next stop</div><div class="ldv-name" id="ldv-name">—</div><div class="ldv-dist" id="ldv-dist"></div></div>'
    + '<div class="ldv-text" id="ldv-text"></div>'
    + '<div class="ldv-prog" id="ldv-prog"></div>'
    + '<div class="ldv-ctrls">'
    + '<button type="button" id="ldv-pause">Pause</button><button type="button" id="ldv-replay">Replay</button><button type="button" id="ldv-skip">Skip</button>'
    + '<button type="button" id="ldv-mute">Mute</button><button type="button" id="ldv-test">Test / Play Now</button><button type="button" id="ldv-end" class="end">End Drive</button>'
    + '</div><p class="ldv-safe">Keep your eyes on the road. A passenger can use the buttons.</p>';
  document.body.appendChild(hud);
  $('#ldv-pause', hud).onclick = togglePause;
  $('#ldv-replay', hud).onclick = replay;
  $('#ldv-skip', hud).onclick = skip;
  $('#ldv-mute', hud).onclick = toggleMute;
  $('#ldv-test', hud).onclick = playNow;
  $('#ldv-end', hud).onclick = () => endDrive(false);
  return hud;
}
function showHud() { buildHud(); hud.hidden = false; document.body.classList.add('ldv-on'); }
function hideHud() { if (hud) hud.hidden = true; document.body.classList.remove('ldv-on'); }
const KIND = { welcome: 'Welcome', approach: 'Approach', story: 'Story', bridge: 'Road bridge', outro: 'Closing' };
function paint() {
  if (!hud || !S.active) return;
  const cur = Speech.current;
  $('#ldv-tour', hud).textContent = S.tour.title;
  let phase = 'Waiting for the next stop';
  if (Speech.paused) phase = 'Paused';
  else if (cur) phase = (cur.preview ? 'Preview · ' : '') + (KIND[cur.kind] || 'Speaking');
  else if (S.outroDone) phase = 'Drive complete';
  else if (!nextStop() && S.stops.length) phase = S.tour.sequential && S.tour.outro && !S.outroDone ? 'All stops told · closing plays back at the start' : 'All stops told';
  $('#ldv-phase', hud).textContent = phase + (Speech.muted ? ' · muted' : '');
  const s = (cur && cur.stopId && S.stops.find((x) => x.id === cur.stopId)) || nextStop();
  $('#ldv-k', hud).textContent = cur && cur.stopId && s && s.told && !s.done ? 'Now telling' : 'Next stop';
  $('#ldv-name', hud).textContent = s ? (s.n ? s.n + '. ' : '') + s.title : (S.stops.length ? 'All stops told' : 'No stops on this route');
  let dist = '';
  if (s && S.pos) dist = fmtDist(havM(S.pos.lat, S.pos.lon, s.lat, s.lon)) + ' away';
  else if (!S.pos) dist = S.gpsMsg || '';
  $('#ldv-dist', hud).textContent = dist;
  const part = cur ? (cur.parts ? cur.parts[Math.min(cur.i, cur.parts.length - 1)] : cur.text) : '';
  $('#ldv-text', hud).textContent = part || (s ? (s.road ? 'Listen for: ' + s.road : '') : '');
  const done = S.stops.filter((x) => x.done).length;
  $('#ldv-prog', hud).textContent = S.stops.length ? done + ' of ' + S.stops.length + ' stops told' + (S.tour.optionalStops.length && !S.finale ? ' · optional finale off' : '') : '';
  $('#ldv-gps', hud).textContent = S.pos ? 'GPS ±' + Math.round(S.acc || 0) + ' m' : (S.gpsMsg || 'GPS…');
  $('#ldv-pause', hud).textContent = Speech.paused ? 'Resume' : 'Pause';
  $('#ldv-mute', hud).textContent = Speech.muted ? 'Unmute' : 'Mute';
}
Speech.onChange = paint;

// ------------------------------------------------------------------ Trip Planner wiring
let curated = [];
function plannerBox() {
  const body = $('#sh-body'); if (!body) return;
  const trip = $('.trip', body); if (!trip) return;
  if ($('#ldv-planner', trip)) return;
  const isForm = !!$('#tp-go', trip), isResults = !!$('#tp-start', trip);
  if (!isForm && !isResults) return;
  const box = document.createElement('div');
  box.id = 'ldv-planner'; box.className = 'ldv-planner';
  if (isResults) {
    box.innerHTML = '<button type="button" class="btn ldv-go" id="ldv-custom">▶ Start Spoken Live Drive</button><p class="ldv-hint">Hands-free talking guide: approach cues, stories and road bridges as you drive.</p><div class="ldv-curated" id="ldv-list"></div>';
  } else {
    box.innerHTML = '<div class="ldv-curated" id="ldv-list"></div>';
  }
  if (isResults) { const row = $('#tp-start', trip).parentElement; row.insertAdjacentElement('afterend', box); }
  else trip.appendChild(box);
  if (isResults) $('#ldv-custom', box).onclick = () => {
    const t = buildCustomTour();
    if (!t) return;
    try { window.__tdLiveApi.closeSheet(); } catch (e) { /* */ }
    startDrive(t);
  };
  renderCurated($('#ldv-list', box));
}
function renderCurated(el) {
  if (!el) return;
  if (!curated.length) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="ldv-ch">Curated Driving Tours</div>' + curated.map((c, i) => {
    const t = c.tour;
    return '<div class="ldv-tour-card' + (c.meta && c.meta.featured ? ' featured' : '') + '" data-i="' + i + '">' + (c.meta && c.meta.featured ? '<span class="ldv-feat">Tonight</span>' : '') + '<b>' + esc(t.title) + '</b>' + (t.subtitle ? '<span>' + esc(t.subtitle) + '</span>' : '')
      + '<span>' + t.stops.length + ' stops' + (t.miles ? ' · about ' + t.miles + ' mi' : '') + (t.optionalStops.length ? ' · optional finale' : '') + '</span>'
      + (t.optionalStops.length ? '<label class="ldv-fin"><input type="checkbox" data-fin> Include the optional finale (' + esc(t.optionalStops.map((s) => s.title).join(', ')) + ')</label>' : '')
      + '<button type="button" class="btn ldv-go" data-go>▶ Start Spoken Live Drive</button></div>';
  }).join('');
  el.querySelectorAll('.ldv-tour-card').forEach((card) => {
    const c = curated[+card.dataset.i];
    $('[data-go]', card).onclick = () => {
      const fin = $('[data-fin]', card);
      try { window.__tdLiveApi.closeSheet(); } catch (e) { /* */ }
      startDrive(c.tour, { finale: !!(fin && fin.checked) });
    };
  });
}
function watchPlanner() {
  const body = $('#sh-body'); if (!body) return;
  new MutationObserver(() => plannerBox()).observe(body, { childList: true, subtree: true });
  plannerBox();
}
function boot() {
  watchPlanner();
  loadManifest().then((list) => { curated = list; const el = $('#ldv-list'); if (el) renderCurated(el); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

window.TDSpokenDrive = {
  start: startDrive, end: endDrive, buildCustomTour, normalizeTour,
  get active() { return S.active; },
  debug: {
    state: () => ({ active: S.active, pos: S.pos, previewing: S.previewing, paused: Speech.paused, muted: Speech.muted, welcomeDone: S.welcomeDone, outroDone: S.outroDone, finale: S.finale,
      tour: S.tour && { id: S.tour.id, sequential: S.tour.sequential }, current: Speech.current && { kind: Speech.current.kind, stopId: Speech.current.stopId, part: Speech.current.parts && Speech.current.parts[Speech.current.i] },
      queue: Speech.queue.map((q) => ({ kind: q.kind, stopId: q.stopId })),
      stops: S.stops.map((s) => ({ id: s.id, n: s.n, approached: s.approached, told: s.told, bridged: s.bridged, done: s.done, trigger: s.trigger })) }),
    fix: (lat, lon) => { S.pos = { lat, lon }; S.acc = 5; S.gpsMsg = ''; evaluate(); paint(); },
    curated: () => curated.map((c) => c.tour.id),
    chunks: (t) => Speech.chunks(t),
    finishSpeech: () => { Speech.clear(); },
  },
};
})();
