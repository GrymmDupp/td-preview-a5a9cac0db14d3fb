// Points on the live map (2026-12-04, Gussy & Grymm). Rides on the passport's own fix handler (live/passport-live.js calls
// window.TDPoints.onFix for every GPS fix) and its place list, so a place that can be stamped is the same place that can earn points.
// This file only REPORTS where you are to the server (points_ping). The server checks the place, the distance, how long you stayed,
// how fast you travelled and your daily caps, and decides every award. Nothing here can write points.
import * as P from '../js/passport.js';
import * as T from '../js/points.js';
import * as C from '../js/cosmetics.js';
(() => { if (!document.querySelector('link[href="../points/points.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../points/points.css'; document.head.appendChild(l); } })();
const $ = (s) => document.querySelector(s), esc = T.esc;
const MAX_ACC = 100, PING_EVERY = 4000, REACH = 150 + 25;     // ask only when within the server's check-in distance (+ a little for GPS noise)
const OK_LAYERS = new Set(['archive', 'marker', 'cemetery', 'trail', 'listing']);
let api = null, state = 'init', mine = null, busy = 0, rules = null;
const last = new Map(), skip = new Set();      // place id -> last ping time; places the server said are not eligible or already done
let pending = [];                               // awards earned while Driving mode is on, shown when you slow down
const R = 6371000;
const meters = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const driveMode = () => !!(window.TDDrive && window.TDDrive.on());

function candidates(here) {
  const out = [], seen = new Set();
  const consider = (m) => {
    if (!m || !m.id || seen.has(m.id) || skip.has(m.id)) return;
    if (!OK_LAYERS.has(m.layer)) return;
    if (m.offMarket || m.off) return;     // off-market deeds are not eligible
    if (m.deedHome || (m.layer === 'listing' && m.priv && m.circle)) {
      const c = m.circle || { lat: m.lat, lon: m.lon, rad_m: m.area || 201.17 };
      if (!isFinite(c.lat) || !isFinite(c.lon) || meters(here[0], here[1], c.lat, c.lon) > (c.rad_m || 201.17) + 25) return;
      seen.add(m.id); out.push(m); return;
    }
    if (m.priv || m.area || m.exact === false) return;     // never a private home or an area-only record for regular check-ins
    if (!isFinite(m.lat) || !isFinite(m.lon) || meters(here[0], here[1], m.lat, m.lon) > REACH + (m.rad || 0)) return;
    seen.add(m.id); out.push(m);
  };
  const tp = window.TDPassport;
  for (const m of (tp && tp.targets ? tp.targets() : [])) consider(m);
  for (const p of ((window.TDTrails && window.TDTrails.places) || [])) if (p.category !== 'event' || (window.TDTrails.eventActive && window.TDTrails.eventActive(p))) consider({ id: p.id, name: p.name, layer: 'trail', lat: +p.lat, lon: +p.lon, rad: 0 });
  return out;
}
function onFix(pos) {
  if (state !== 'on' || !pos || !pos.coords) return;
  const c = pos.coords, acc = c.accuracy || 999; if (acc > MAX_ACC) return;
  const now = Date.now(), here = [c.latitude, c.longitude];
  for (const m of candidates(here)) {
    if (busy >= 3 || now - (last.get(m.id) || 0) < PING_EVERY) continue;
    last.set(m.id, now); busy++;
    T.ping(m.id, here[0], here[1], acc, c.speed).then((r) => handle(m, r)).catch(() => {}).finally(() => { busy--; });
  }
}
function handle(m, r) {
  if (!r) return;
  if (r.status === 'not_eligible' || r.status === 'off' || r.status === 'done') { skip.add(m.id); return; }
  if (r.status === 'daily_cap') { skip.add(m.id); toast('Daily limit reached for today. Your stamps still count.'); return; }
  if (r.earned != null) { if (mine) { mine.earned = r.earned; mine.balance = r.balance; mine.streak = r.streak; mine.rank = r.rank; } paintChip(); }
  if (r.status === 'rate_limited') { skip.add(m.id); return; }
  if (r.checked_in && (r.sealed || r.road_only)) skip.add(m.id);
  if (r.awards && r.awards.length) {
    const up = mine ? T.rankLevelUp(mine) : null;
    if (driveMode()) { pending.push({ place: r.place, awards: r.awards, up }); paintChip(); toast('+' + r.gained + ' · ' + (r.awards[0].label || '')); }
    else pop(r, up);
    refresh();
  }
}
let popT = null;
function pop(r, up) {
  let el = $('#tdpt-pop'); if (!el) { el = document.createElement('div'); el.id = 'tdpt-pop'; el.setAttribute('role', 'status'); ($('#stage') || document.body).appendChild(el); }
  el.innerHTML = `<div class="k">${up ? 'New rank' : 'Points'}</div><div class="t">${up ? esc(up) : '+' + r.gained}</div><div class="s">${esc(T.awardLine(r.awards))}${r.place ? ' · ' + esc(P.noAddr(r.place)) : ''}</div>`;
  el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  clearTimeout(popT); popT = setTimeout(() => { el.hidden = true; }, 6500);
  el.onclick = () => { el.hidden = true; };
}
const toast = (t) => { try { api.toast(t, 3500); } catch { /* ignore */ } };
async function refresh() { const m = await T.me().catch(() => null); if (m) { mine = m; paintChip(); } }
function paintChip() { const n = $('#tdpt-n'); if (n) n.textContent = mine ? (mine.earned || 0).toLocaleString() : ''; }
function sheet() {
  const sign = '<p class="note">' + esc(T.NEED) + '</p><div class="row"><a class="btn p g" href="../#/account">Open Account</a><a class="btn g" href="../points/">How points work</a></div>';
  if (state === 'signed-out' || state === 'local') { api.openSheet('points', 'Rank & Points', sign); return; }
  if (state === 'off') { api.openSheet('points', 'Rank & Points', '<p class="note">Points are switched off for now.</p>'); return; }
  const flush = pending; pending = [];
  api.openSheet('points', 'Rank & Points', '<p class="note">Loading…</p>');
  Promise.all([T.me(), T.leaderboard(null, 5)]).then(([m, rows]) => {
    if (m) { mine = m; paintChip(); }
    const body = $('#sh-body'); if (!body || !m) return;
    body.innerHTML = T.panelHtml(m, { base: '../', compact: true })
      + (flush.length ? '<p class="note">On the road you earned: ' + esc(flush.map((x) => T.awardLine(x.awards)).join(' · ')) + '</p>' : '')
      + '<p class="note">Public places only. Stay about 3 minutes at a place on foot for a wax seal. Never leave the road for points.</p>'
      + '<h4 style="margin:12px 0 4px">Leaderboard</h4>' + T.boardHtml(rows, { emptyNote: 'Nobody is on the board yet. Pick a traveler name on the Points page to be first.' })
      + '<div class="row" style="margin-top:10px"><a class="btn p g" href="../points/">Spend points, trails &amp; boards</a><a class="btn g" href="../passport/">Passport</a></div>';
    T.nyxBind(body, (t) => api.toast(t, 5000));
  });
}
function chip() {
  const mini = $('#dock .mini'); if (!mini || $('#tdpt-btn')) return;
  const b = document.createElement('button'); b.id = 'tdpt-btn'; b.innerHTML = 'Points <span id="tdpt-n" class="tdpt-chip-n"></span>'; b.onclick = sheet;
  const after = $('#tdp-btn'); if (after && after.parentNode === mini) mini.insertBefore(b, after.nextSibling); else mini.insertBefore(b, mini.firstChild);
}
async function boot() {
  api = window.__tdLiveApi;
  let tags = null;
  const ptsTag = (p) => T.ptsTagHtml(p, tags);
  window.TDPoints = { onFix, onStop() { last.clear(); if (pending.length && !driveMode()) toast('You earned ' + pending.reduce((n, x) => n + x.awards.reduce((a, b) => a + b.points, 0), 0) + ' points on that drive. Tap Points to see them.'); }, sheet, ptsTag, get tags() { return tags; }, get state() { return state; } };
  chip();
  state = await T.ready();
  if (state === 'on') { rules = await T.rules(); if (rules && rules.enabled === false) state = 'off'; }
  if (state === 'on') await refresh();
  try {
    tags = await T.nearbyTags();
    if (api && api.refreshNearby) api.refreshNearby();
  } catch { /* tags optional */ }
  window.__tdPointsDebug = { get state() { return { state, mine, pending: pending.length, skip: skip.size }; } };
}
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
C.refresh();
