// Something strange near you (2026-12-04, Gussy & Grymm). A Monday–Sunday set,
// America/Detroit, of 3–5 verified public places near the traveler's home town,
// current location, or the featured Horton region. The server freezes a signed-in
// set so it does not reshuffle mid-week. Guests are frozen in localStorage the
// same way. Private homes are never featured with a location. Teasers come from
// real Scroll facts or Trails blurbs — never invented.
import * as P from './passport.js';
import * as Prefs from './prefs.js';
import { sentences } from './feed.js';

export const esc = P.esc;
const CACHE = 'td-weekly-v1';
const SEED = 'td-weekly-seed';
const DISMISS = 'td-weekly-dismiss';
export const HORTON = { lat: 42.15029, lon: -84.518919, label: 'Horton, Michigan', source: 'featured' };
const KIND_LABEL = { trail: 'Twisted Trails', archive: 'The Archive', cemetery: 'Cemetery', deed: 'For sale' };
const R = 6371000;
const meters = (a, b, c, d) => {
  const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function weekStartISO(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[get('weekday')] ?? 1;
  const date = new Date(Date.UTC(+get('year'), +get('month') - 1, +get('day')));
  date.setUTCDate(date.getUTCDate() - ((wd + 6) % 7));
  return date.toISOString().slice(0, 10);
}
export function weekEndISO(start = weekStartISO()) {
  const d = new Date(start + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
}
export function formatWeek(start, end) {
  const fmt = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return fmt(start) + ' – ' + fmt(end);
}

function deviceSeed() {
  try {
    let s = localStorage.getItem(SEED);
    if (!s) { s = (crypto.randomUUID && crypto.randomUUID()) || ('s' + Math.random().toString(36).slice(2) + Date.now().toString(36)); localStorage.setItem(SEED, s); }
    return s;
  } catch { return 'anon'; }
}
function cacheGet() {
  try {
    const x = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (x && x.week_start === weekStartISO() && Array.isArray(x.picks) && x.picks.length) return x;
  } catch { /* ignore */ }
  return null;
}
function cacheSet(data) { try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch { /* ignore */ } }

export function originFromPrefs() {
  const a = Prefs.current().area || {};
  if (a.lat != null && a.lon != null && Number.isFinite(+a.lat) && Number.isFinite(+a.lon)) {
    return { lat: +a.lat, lon: +a.lon, label: a.label || 'Your usual area', source: 'home' };
  }
  return null;
}
export function resolveOrigin(gps) {
  const home = originFromPrefs();
  if (home) return home;
  if (gps && Number.isFinite(+gps.lat) && Number.isFinite(+gps.lon)) {
    return { lat: +gps.lat, lon: +gps.lon, label: gps.label || 'Near you', source: 'gps' };
  }
  return { ...HORTON };
}

export function kindLabel(k) { return KIND_LABEL[k] || 'Place'; }
export function miLabel(m) {
  if (m == null || !Number.isFinite(m)) return '';
  const mi = m / 1609.34;
  if (mi < 0.1) return 'here';
  if (mi < 10) return (Math.round(mi * 10) / 10) + ' mi';
  return Math.round(mi) + ' mi';
}
export function dirUrl(p) {
  if (!p || p.lat == null || p.lon == null) return '';
  return 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lon + '&travelmode=driving';
}
export function scrollHref(p) {
  if (!p) return '';
  if (p.has_scroll) return '#/l/' + encodeURIComponent(p.id) + '?at=file';
  if (p.is_trail || (p.id && String(p.id).startsWith('trail:'))) return 'live/?stop=' + encodeURIComponent(p.id);
  return p.id ? '#/l/' + encodeURIComponent(p.id) : '';
}
export function liveHref(p) {
  if (!p) return 'live/';
  if (p.is_trail || (p.id && String(p.id).startsWith('trail:'))) return 'live/?stop=' + encodeURIComponent(p.id);
  return 'live/?place=' + encodeURIComponent(p.id);
}
export function ptsLine(p) {
  if (!p) return '';
  const parts = [];
  parts.push((p.checkin_pts || 10) + ' pts');
  if (p.seal_pts) parts.push('+' + p.seal_pts + ' seal');
  if (p.weekly_pts && !p.bonus_earned) parts.push('+' + p.weekly_pts + ' this week');
  else if (p.bonus_earned) parts.push('this week’s bonus earned');
  return parts.join(' · ');
}

function teaserFromListing(l) {
  if (!l) return '';
  const lore = (l.preview && l.preview.teaser) || '';
  const sum = (l.preview && l.preview.summary) || l.blurb || '';
  const raw = String(lore || sum || '').replace(/^(Claim|Note|Fact)\s*:\s*/i, '').trim();
  if (raw.length >= 20) {
    const s = sentences(raw)[0] || raw;
    return s.length > 200 ? s.slice(0, 197).replace(/\s+\S*$/, '') + '…' : s;
  }
  return '';
}
function isCemName(n) { return /cemetery|burial ground|graveyard|mausoleum|poor farm cemetery/i.test(n || ''); }

// Client fallback when the RPC is off or unreachable. Same rules: real teasers only,
// no private homes, mix of kinds, deterministic for this device and week.
function clientPick(feed, origin, seed, stamped) {
  const ws = weekStartISO();
  const sale = (feed && feed.catalog) || [];
  const arch = (feed && feed.theArchive) || [];
  const trails = (window.TDTrails && window.TDTrails.places) || [];
  const stampedSet = stamped instanceof Set ? stamped : new Set(((P.stamps && P.stamps()) || []).map((s) => s.id));
  const out = [];
  const seen = new Set();
  const add = (id, kind, name, town, state, lat, lon, teaser, extra) => {
    if (!id || seen.has(id) || !teaser || teaser.length < 20) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    seen.add(id);
    const m = meters(origin.lat, origin.lon, lat, lon);
    out.push({
      id, kind, name, town: town || '', state: state || '', lat, lon, meters: Math.round(m), teaser,
      stamped: stampedSet.has(id), bonus_earned: false, weekly_pts: 10, checkin_pts: 10,
      seal_pts: kind === 'deed' ? 0 : 25, has_scroll: kind !== 'trail', is_trail: kind === 'trail',
      road_only: kind === 'deed', ...extra,
    });
  };
  for (const l of arch) {
    if (!l || l.privateHome || l.private_home) continue;
    const bucket = isCemName(l.name) ? 'cemetery' : 'archive';
    add(l.id, bucket, l.name, l.place || l.town || '', l.state, +l.lat, +l.lon, teaserFromListing(l));
  }
  for (const l of sale) {
    if (!l || l.privateHome || l.private_home || l.kind === 'house') continue;
    if (l.status && !/^(Active|Pending)$/i.test(l.status)) continue;
    add(l.id, 'deed', l.name, l.place || l.town || '', l.state, +l.lat, +l.lon, teaserFromListing(l), { has_scroll: true, seal_pts: 0, road_only: true });
  }
  for (const t of trails) {
    if (!t || t.status && t.status !== 'live') continue;
    add(t.id, 'trail', t.name, t.town || '', t.state, +t.lat, +t.lon, String(t.blurb || '').replace(/\s+/g, ' ').trim(), { has_scroll: false, is_trail: true });
  }
  const hash = (id) => {
    let h = 0; const s = seed + '|' + ws + '|' + id;
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h) / 2147483648;
  };
  const score = (p) => (p.stamped ? 0 : 100) + (p.meters < 200000 ? Math.max(0, 40 - (p.meters / 1609.34) * 0.25) : -50) + hash(p.id) * 8;
  const ranked = out.filter((p) => p.meters <= 320000).sort((a, b) => score(b) - score(a) || a.meters - b.meters || (a.id < b.id ? -1 : 1));
  const picked = [], have = new Set();
  for (const p of ranked) {
    if (have.has(p.kind)) continue;
    picked.push(p); have.add(p.kind);
    if (picked.length >= 4) break;
  }
  for (const p of ranked) {
    if (picked.some((x) => x.id === p.id)) continue;
    picked.push(p);
    if (picked.length >= 5) break;
  }
  return picked.slice(0, picked.length >= 3 ? Math.min(5, picked.length) : picked.length);
}

let inflight = null, last = null;
export async function load({ gps, feed, force } = {}) {
  const ws = weekStartISO();
  if (!force && last && last.week_start === ws && last.picks && last.picks.length) return last;
  if (!force) {
    const cached = cacheGet();
    // A signed-in frozen set from the server wins over a guest cache; still show the cache immediately.
    if (cached && cached.frozen) { last = cached; return cached; }
    if (cached && !inflight) { last = cached; }
  }
  if (inflight) return inflight;
  inflight = (async () => {
    const origin = resolveOrigin(gps);
    let data = null;
    try {
      const sb = await P.backend();
      if (sb) {
        const r = await sb.rpc('weekly_strange_near', {
          p_lat: origin.lat, p_lon: origin.lon, p_label: origin.label, p_source: origin.source, p_seed: deviceSeed(),
        });
        if (!r.error && r.data && Array.isArray(r.data.picks)) data = r.data;
      }
    } catch { /* fall back */ }
    if (!data || !data.picks || data.picks.length < 3) {
      const stamped = new Set(((P.stamps && P.stamps()) || []).map((s) => s.id));
      const picks = clientPick(feed || (window.TD && window.TD.feed), origin, deviceSeed(), stamped);
      if (picks.length >= 3) {
        const cached = cacheGet();
        data = cached && cached.week_start === ws && cached.picks && cached.picks.length >= 3
          ? cached
          : { week_start: ws, week_end: weekEndISO(ws), origin, bonus: 10, cap: 5, frozen: false, signed_in: false, picks, fallback: true };
      } else if (data && data.picks && data.picks.length) {
        /* keep short server list */
      } else {
        data = { week_start: ws, week_end: weekEndISO(ws), origin, bonus: 10, cap: 5, frozen: false, signed_in: false, picks: picks || [], empty: true };
      }
    }
    if (data && data.picks && data.picks.length) cacheSet(data);
    last = data;
    return data;
  })();
  try { return await inflight; } finally { inflight = null; }
}
export function peek() { return last || cacheGet(); }

export function originCopy(data) {
  const o = (data && data.origin) || HORTON;
  if (o.source === 'home') return o.label ? 'near ' + o.label : 'near your usual area';
  if (o.source === 'gps') return 'near where you are';
  return 'near Horton, Michigan';
}
export function intro(data) {
  const n = data && data.picks ? data.picks.length : 0;
  if (!n) return 'Nothing strange enough to feature near this area yet. A new set arrives Monday.';
  const week = formatWeek(data.week_start, data.week_end);
  const bonus = data.bonus && data.signed_in ? ' Visit one this week and the passport adds a modest +' + data.bonus + '.' : (data.bonus ? ' Sign in and a visit this week is worth a modest +' + data.bonus + ' on top of the usual stamp.' : '');
  return n + ' places from our files, ' + originCopy(data) + ', for the week of ' + week + '.' + bonus + ' A new set arrives Monday.';
}

export function cardHtml(p, { compact = false, base = '' } = {}) {
  const scroll = scrollHref(p);
  const live = base + liveHref(p);
  const go = dirUrl(p);
  const scrollUrl = scroll && scroll.startsWith('#') ? (base ? base + scroll : scroll) : (scroll ? base + scroll : '');
  const where = [p.town, p.state].filter(Boolean).join(', ');
  return `<article class="tdwk-pick${compact ? ' compact' : ''}${p.stamped ? ' stamped' : ''}" data-id="${esc(p.id)}">
    <div class="tdwk-k">${esc(kindLabel(p.kind))}${p.meters != null ? ' · ' + esc(miLabel(p.meters)) : ''}${p.stamped ? ' · stamped' : ''}</div>
    <h3 class="tdwk-n">${esc(p.name)}</h3>
    ${where ? `<div class="tdwk-where">${esc(where)}</div>` : ''}
    ${p.teaser ? `<p class="tdwk-teaser">${esc(p.teaser)}</p>` : ''}
    <div class="tdwk-pts">${esc(ptsLine(p))}</div>
    <div class="tdwk-actions">
      ${go ? `<a class="btn p g tdwk-go" href="${esc(go)}" target="_blank" rel="noopener">Go</a>` : ''}
      <a class="btn g" href="${esc(live)}">On the map</a>
      ${scrollUrl ? `<a class="btn g" href="${esc(scrollUrl)}">${p.has_scroll ? 'Open the Scroll' : 'Open the stop'}</a>` : ''}
    </div>
  </article>`;
}

export function sectionHtml(data, { compact = false, id = 'tdwk-h', base = '', dismiss = false } = {}) {
  const picks = (data && data.picks) || [];
  const title = 'Something strange near you';
  const close = dismiss ? '<button type="button" class="tdwk-x" aria-label="Dismiss for now">×</button>' : '';
  if (!picks.length) {
    return `<section class="tdwk" aria-labelledby="${id}">${close}<div class="tdwk-head"><p class="tdwk-kicker">This week’s drive</p><h2 id="${id}">${title}</h2><p class="tdwk-intro">${esc(intro(data))}</p></div></section>`;
  }
  return `<section class="tdwk${compact ? ' tdwk-compact' : ''}" aria-labelledby="${id}">${close}
    <div class="tdwk-head">
      <p class="tdwk-kicker">This week’s drive</p>
      <h2 id="${id}">${title}</h2>
      <p class="tdwk-intro">${esc(intro(data))}</p>
    </div>
    <div class="tdwk-grid">${picks.map((p) => cardHtml(p, { compact, base })).join('')}</div>
    <p class="tdwk-fine"><a href="${base}#/weekly">See the week’s list</a> · Gussy &amp; Grymm</p>
  </section>`;
}

export function homeSlot() {
  return `<section class="tdwk tdwk-home" id="tdwk-home" aria-labelledby="tdwk-h" data-tdwk="home"><p class="tdwk-wait">Looking for something strange near you…</p></section>`;
}

export async function mount(root, { feed, gps } = {}) {
  const slots = root && root.querySelectorAll ? root.querySelectorAll('[data-tdwk]') : [];
  if (!slots.length) return;
  const data = await load({ feed, gps });
  slots.forEach((el) => {
    const compact = el.dataset.tdwk === 'compact';
    el.outerHTML = sectionHtml(data, { compact, id: el.id || 'tdwk-h', base: el.dataset.base || '' });
  });
}

export function dismissed() {
  try { return sessionStorage.getItem(DISMISS) === weekStartISO(); } catch { return false; }
}
export function dismiss() { try { sessionStorage.setItem(DISMISS, weekStartISO()); } catch { /* ignore */ } }
