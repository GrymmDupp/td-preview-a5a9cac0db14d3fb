// Something strange near you, on the live navigator and in Driving mode.
// Gussy & Grymm, 2026-12-04.
import * as W from '../js/weekly.js';

(() => {
  if (!document.querySelector('link[href="../assets/css/weekly.css"]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../assets/css/weekly.css'; document.head.appendChild(l);
  }
})();

const $ = (s) => document.querySelector(s);
let api = null, data = null;

function gpsOrigin() {
  const me = api && api.me;
  if (me && Number.isFinite(me[0]) && Number.isFinite(me[1])) return { lat: me[0], lon: me[1], label: 'Near you', source: 'gps' };
  return null;
}

function goTo(p) {
  if (!p || !api) return;
  const map = api.map;
  if (map && Number.isFinite(p.lat) && Number.isFinite(p.lon)) {
    try { api.unfollow && api.unfollow(); } catch { /* ignore */ }
    map.setView([p.lat, p.lon], 15);
  }
  const stop = String(p.id || '').startsWith('trail:') || p.is_trail;
  if (stop && window.TDTrails && typeof window.TDTrails.card === 'function') {
    const t = (window.TDTrails.places || []).find((x) => x.id === p.id);
    if (t) { window.TDTrails.card(t); return; }
  }
  if (api.showDetails) api.showDetails(p.id);
  try { const pin = (api.pins || []).find((x) => x.id === p.id); if (pin && pin.cat && api.show && !api.show[pin.cat] && api.setShowChip) api.setShowChip(pin.cat, true); } catch (e) { /* t506u: deep link turns on just that pin's layer */ }
}

function sheet() {
  if (!api) return;
  const body = data && data.picks && data.picks.length
    ? W.sectionHtml(data, { base: '../', id: 'tdwk-sheet-h' })
    : '<p class="note">Looking for this week’s strange…</p>';
  api.openSheet('weekly', 'This week', body);
  const el = $('#sh-body');
  if (!el) return;
  el.querySelectorAll('.tdwk-pick').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const p = (data.picks || []).find((x) => x.id === card.dataset.id);
      if (p) goTo(p);
    });
  });
  el.querySelectorAll('a[href^="live/"], a[href^="../live/"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const p = (data.picks || []).find((x) => a.href.includes(encodeURIComponent(x.id)) || a.href.includes(x.id));
      if (p) { e.preventDefault(); goTo(p); }
    });
  });
}

function chip() {
  const mini = $('#dock .mini'); if (!mini || $('#tdwk-btn')) return;
  const b = document.createElement('button');
  b.id = 'tdwk-btn';
  b.innerHTML = 'This week <span class="tdwk-chip-n" id="tdwk-n"></span>';
  b.setAttribute('aria-label', 'Something strange near you');
  b.onclick = sheet;
  const after = $('#nearby');
  if (after && after.parentNode === mini) mini.insertBefore(b, after.nextSibling);
  else mini.appendChild(b);
}
function paintChip() {
  const n = $('#tdwk-n');
  if (n) n.textContent = data && data.picks && data.picks.length ? String(data.picks.length) : '';
}

function liveCard(expanded) {
  let el = $('#tdwk-live');
  if ((window.TDDrive && window.TDDrive.on()) || (W.dismissed() && !expanded)) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'tdwk-live';
    ($('#stage') || document.body).appendChild(el);
  }
  if (!data || !data.picks || !data.picks.length) { el.hidden = true; return; }
  el.hidden = false;
  const compact = !expanded && (data.picks.length > 1);
  if (!expanded) {
    el.className = 'tdwk tdwk-compact mini';
    const first = data.picks[0];
    el.innerHTML = `<button type="button" class="tdwk-x" aria-label="Dismiss for now">×</button>
      <div class="tdwk-head"><p class="tdwk-kicker">This week’s drive</p><h2>Something strange near you</h2></div>
      <p class="tdwk-one">${W.esc(first.name)} <span>${W.esc(W.kindLabel(first.kind))}${first.meters != null ? ' · ' + W.esc(W.miLabel(first.meters)) : ''} · ${data.picks.length} this week</span></p>`;
    el.onclick = (e) => { if (e.target.closest('.tdwk-x')) return; liveCard(true); };
  } else {
    el.className = 'tdwk tdwk-compact';
    el.innerHTML = W.sectionHtml(data, { compact: true, base: '../', dismiss: true, id: 'tdwk-live-h' });
    el.querySelectorAll('a[href^="../live/"], a[href^="live/"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const p = (data.picks || []).find((x) => a.getAttribute('href').includes(encodeURIComponent(x.id)) || a.getAttribute('href').includes(x.id));
        if (p) { e.preventDefault(); goTo(p); }
      });
    });
  }
  const x = el.querySelector('.tdwk-x');
  if (x) x.onclick = (e) => { e.stopPropagation(); W.dismiss(); el.remove(); };
}

function nearestPick() {
  const me = api && api.me;
  if (!me || !data || !data.picks) return data && data.picks && data.picks[0];
  let best = null, d = Infinity;
  for (const p of data.picks) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    const r = Math.PI / 180, x = Math.sin((p.lat - me[0]) * r / 2) ** 2 + Math.cos(me[0] * r) * Math.cos(p.lat * r) * Math.sin((p.lon - me[1]) * r / 2) ** 2;
    const m = 2 * 6371000 * Math.asin(Math.sqrt(x));
    if (m < d) { d = m; best = p; }
  }
  return best;
}

function driveCard() {
  if (!window.TDDrive || !window.TDDrive.on()) {
    const el = $('#tdwk-drive'); if (el) el.remove();
    return;
  }
  if (W.dismissed() || !data || !data.picks || !data.picks.length) {
    const el = $('#tdwk-drive'); if (el) el.remove();
    return;
  }
  let el = $('#tdwk-drive');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tdwk-drive';
    ($('#drive') || $('#stage') || document.body).appendChild(el);
  }
  const p = nearestPick() || data.picks[0];
  el.className = 'tdwk';
  el.innerHTML = `<button type="button" class="tdwk-x" aria-label="Dismiss">×</button>
    <div class="tdwk-head"><p class="tdwk-kicker">This week’s drive</p><h2>Something strange near you</h2>
    <p class="tdwk-intro">${W.esc(data.picks.length + ' on this week’s list. A new set arrives Monday.')}</p></div>
    <p class="tdwk-one">${W.esc(p.name)} <span>${W.esc(W.kindLabel(p.kind))}${p.meters != null ? ' · ' + W.esc(W.miLabel(p.meters)) : ''} · ${W.esc(W.ptsLine(p))}</span></p>`;
  el.querySelector('.tdwk-x').onclick = (e) => { e.stopPropagation(); W.dismiss(); el.remove(); };
  el.onclick = (e) => { if (e.target.closest('.tdwk-x')) return; goTo(p); };
}

function onPlaceQuery() {
  const id = new URLSearchParams(location.search).get('place') || new URLSearchParams(location.search).get('weekly');
  if (!id) return;
  const open = () => {
    const p = (data && data.picks || []).find((x) => x.id === id) || { id };
    goTo(p);
  };
  if (api && api.pins && api.pins.length) open();
  else window.addEventListener('td-arch-toggle', open, { once: true });
}

async function boot() {
  api = window.__tdLiveApi;
  chip();
  try {
    data = await W.load({ gps: gpsOrigin() });
  } catch { data = W.peek(); }
  paintChip();
  if (!W.dismissed()) liveCard(false);
  onPlaceQuery();
  window.addEventListener('td-drive', () => driveCard());
  // Driving mode does not fire a custom event on every build; watch the button group.
  const obs = new MutationObserver(() => { if (window.TDDrive && window.TDDrive.on()) { const peek = $('#tdwk-live'); if (peek) peek.remove(); } driveCard(); });
  const drv = $('#drive'); if (drv) obs.observe(drv, { attributes: true, attributeFilter: ['hidden'] });
  window.TDWeekly = { load: () => W.load({ gps: gpsOrigin(), force: true }).then((d) => { data = d; paintChip(); if (!W.dismissed()) liveCard(false); return d; }), sheet, goTo, get data() { return data; } };
}

if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
