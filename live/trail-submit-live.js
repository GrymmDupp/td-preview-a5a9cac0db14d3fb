// Community submissions for Twisted Trails (t428u): signed-in travelers can propose
// a public metaphysical shop, occult or used bookstore, or spiritual supply. Nothing
// is public until a keeper approves it. Private homes are not accepted.
import * as P from '../js/passport.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = P.esc;
const CATS = [
  { key: 'metaphysical', label: 'Metaphysical & occult' },
  { key: 'bookstore', label: 'Bookstore (occult or used)' },
  { key: 'spiritual_supply', label: 'Spiritual supply' },
];
const CATL = Object.fromEntries(CATS.map((c) => [c.key, c.label]));
let api = null, pin = null, preview = null, lastGeo = 0;

function signedIn() { return P.remote.status === 'on' && !!P.remote.uid; }
function toast(m, ms) { api && api.toast(m, ms || 4000); }

function clearPin() {
  if (pin && api && api.map) { try { api.map.removeLayer(pin); } catch { /* */ } }
  pin = null; preview = null;
}

function placePin(lat, lon, cat) {
  if (!api || !api.map || !window.L) return;
  clearPin();
  const svg = (window.__tdTrailsDebug && window.__tdTrailsDebug.pinSvg)
    ? window.__tdTrailsDebug.pinSvg(cat || 'metaphysical', 22)
    : '';
  const html = '<div class="trl-pin trl-preview" style="--c:#7b4fa6">' + (svg || '✦') + '</div>';
  pin = L.marker([lat, lon], { icon: L.divIcon({ className: '', html, iconSize: [32, 40], iconAnchor: [16, 38] }), zIndexOffset: 800, keyboard: false, title: 'Proposed shop' });
  pin.addTo(api.map);
  api.map.setView([lat, lon], Math.max(api.map.getZoom(), 16), { animate: true });
}

async function geocode(q) {
  const wait = lastGeo + 1150 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGeo = Date.now();
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&countrycodes=us,ca&q=' + encodeURIComponent(q);
  const j = api.getJson ? await api.getJson(url, 10000) : await (await fetch(url, { headers: { Accept: 'application/json' } })).json();
  const hit = Array.isArray(j) ? j[0] : null;
  if (!hit || !isFinite(+hit.lat)) throw new Error('We could not find that address. Check the street and town, then try again.');
  const a = hit.address || {};
  const iso = String(a['ISO3166-2-lvl4'] || a['ISO3166-2-lvl3'] || '');
  const state = (iso.split('-')[1] || '').toUpperCase() || '';
  const town = a.city || a.town || a.village || a.hamlet || a.municipality || a.county || '';
  const num = a.house_number || '', road = a.road || a.pedestrian || a.neighbourhood || '';
  const line = [num, road].filter(Boolean).join(' ') || hit.display_name.split(',')[0];
  return { lat: +hit.lat, lon: +hit.lon, town, state, line, display: hit.display_name };
}

function myListHtml(rows) {
  if (!rows.length) return '';
  return '<h4>Your lanterns</h4><ul class="trl-mine">' + rows.slice(0, 8).map((r) => {
    const st = r.status === 'approved' ? 'On the map' : r.status === 'rejected' ? 'Turned back' : 'Waiting for a keeper';
    return '<li><b>' + esc(r.name) + '</b> · ' + esc(st)
      + (r.status === 'rejected' && r.reject_reason ? '<span class="muted"> — ' + esc(r.reject_reason) + '</span>' : '')
      + (r.status === 'approved' && r.trail_id ? ' · <button type="button" class="btn sm" data-open-trail="' + esc(r.trail_id) + '">Open</button>' : '')
      + '</li>';
  }).join('') + '</ul>';
}

function formHtml(mine) {
  const opts = CATS.map((c) => '<option value="' + c.key + '">' + esc(c.label) + '</option>').join('');
  return '<p class="note">Know a shop the road should not miss? A crystal counter, an occult or used bookstore, a spiritual supply? Tell us. A keeper reads every note before a lantern is lit on Twisted Trails.</p>'
    + '<p class="note"><b>Public storefronts only.</b> Private homes are not accepted, and we will not list a shop run from a residence.</p>'
    + '<form id="trl-add-form" class="tdp-form trl-add-form">'
    + '<label>Name of the shop<input name="name" required minlength="3" maxlength="160" placeholder="e.g. Moon &amp; Thistle" autocomplete="organization"></label>'
    + '<label>Street address<input name="address" required minlength="5" maxlength="200" placeholder="123 Main St, Horton, MI" autocomplete="street-address"></label>'
    + '<label>What kind of shop<select name="category" required>' + opts + '</select></label>'
    + '<label>Why you love it<textarea name="note" required minlength="20" maxlength="700" rows="4" placeholder="A short note. This will appear as a community pick, not as verified history."></textarea></label>'
    + '<label>Their website (optional)<input name="website" type="url" maxlength="300" placeholder="https://" inputmode="url"></label>'
    + '<label>Group name, for credit (optional)<input name="group_name" maxlength="80" placeholder="Your circle, shop, or gathering"></label>'
    + '<label class="check"><input type="checkbox" name="public_storefront" required> This is a public storefront business, not a private home.</label>'
    + '<input name="company" tabindex="-1" autocomplete="off" class="tdp-hp" aria-hidden="true">'
    + '<p class="trl-prev muted" id="trl-prev" hidden></p>'
    + '<div class="row"><button type="button" class="btn g" id="trl-find">Find it on the map</button>'
    + '<button type="submit" class="btn p g" id="trl-send" disabled>Send for review</button></div>'
    + '<p class="muted trl-chk">Find the shop on the map first, so a keeper can see the pin. Hours and dark history are not part of this form.</p>'
    + '</form>'
    + myListHtml(mine)
    + '<p class="muted trl-attrib">Address lookup © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors · Nominatim</p>';
}

async function loadMine() {
  try {
    const sb = await P.client(); if (!sb || !P.remote.uid) return [];
    const r = await sb.from('trail_submissions').select('id,name,status,reject_reason,trail_id,created_at').order('created_at', { ascending: false }).limit(12);
    if (r.error) return [];
    return r.data || [];
  } catch { return []; }
}

async function openForm() {
  if (!api) return;
  if (P.remote.status === 'off' || P.remote.status === 'local') {
    api.openSheet('trail-add', 'Add a place', '<p>Shop submissions open when you are signed in on the live map.</p>');
    return;
  }
  if (!signedIn()) {
    api.openSheet('trail-add', 'Add a place',
      '<p>Sign in to offer a favorite shop — a metaphysical counter, an occult or used bookstore, a spiritual supply. A keeper reads every note, and nothing is public until it is approved.</p>'
      + '<div class="row"><a class="btn p g" href="../#/account">Sign in</a></div>');
    return;
  }
  const mine = await loadMine();
  api.openSheet('trail-add', 'Add a place', formHtml(mine));
  wireForm();
}

function wireForm() {
  const form = $('#trl-add-form'); if (!form) return;
  const send = $('#trl-send'), prev = $('#trl-prev');
  const resetPreview = () => { clearPin(); preview = null; if (send) send.disabled = true; if (prev) { prev.hidden = true; prev.textContent = ''; } };
  form.address.addEventListener('input', resetPreview);
  $('#trl-find').onclick = async () => {
    const addr = String(form.address.value || '').trim();
    if (addr.length < 5) { toast('Add the street address first.'); return; }
    const btn = $('#trl-find'); btn.disabled = true;
    try {
      const g = await geocode(addr);
      preview = g;
      form.address.value = [g.line, g.town, g.state].filter(Boolean).join(', ');
      placePin(g.lat, g.lon, form.category.value);
      prev.hidden = false;
      prev.innerHTML = 'We set a lantern at <b>' + esc(g.display) + '</b>. If this is the shop, send it for review.';
      send.disabled = false;
    } catch (err) { toast(err.message, 5000); }
    finally { btn.disabled = false; }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d.company) { api.closeSheet(); toast('Thank you. It’s in the keeper’s queue.'); return; }
    if (!preview) { toast('Find the shop on the map first.'); return; }
    if (!d.public_storefront) { toast('Public storefronts only. Private homes are not accepted.'); return; }
    send.disabled = true;
    try {
      const sb = await P.client(); if (!sb || !P.remote.uid) throw new Error('Sign in first.');
      let website = String(d.website || '').trim();
      if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
      const row = {
        user_id: P.remote.uid,
        name: String(d.name || '').trim(),
        address: String(d.address || '').trim(),
        town: preview.town || 'Unknown',
        state: preview.state,
        category: d.category,
        note: String(d.note || '').trim(),
        website,
        group_name: String(d.group_name || '').trim(),
        lat: preview.lat,
        lon: preview.lon,
        public_storefront: true,
      };
      if (!row.state || !/^[A-Z]{2}$/.test(row.state)) throw new Error('We need a US or Canadian state or province on that address.');
      const r = await sb.from('trail_submissions').insert(row).select('id').single();
      if (r.error) throw new Error(r.error.message);
      clearPin();
      api.closeSheet();
      toast('It’s in the keeper’s queue. Nothing is public until a keeper approves it.', 7000);
    } catch (err) {
      toast(err.message, 6000);
      send.disabled = false;
    }
  };
  document.querySelectorAll('[data-open-trail]').forEach((b) => {
    b.onclick = () => {
      const id = b.getAttribute('data-open-trail');
      const p = window.TDTrails && (window.TDTrails.places || []).find((x) => x.id === id);
      if (p && window.TDTrails.card) window.TDTrails.card(p);
    };
  });
}

function entry() {
  const host = $('#lyr-trails');
  if (!host || host.parentElement.querySelector('#trl-add-btn')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'trl-add-btn';
  b.className = 'trl-add-btn';
  b.textContent = 'Add a place';
  b.setAttribute('aria-label', 'Add a favorite shop to Twisted Trails');
  b.onclick = () => openForm();
  const legend = host.parentElement.querySelector('.trl-legend');
  (legend || host).after(b);
}

function css() {
  if ($('style#trl-add-css')) return;
  const s = document.createElement('style'); s.id = 'trl-add-css';
  s.textContent = '.trl-add-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin:6px 0 10px;padding:0 12px;border:1.5px solid var(--gold,#c9a227);border-radius:8px;background:#1c1410;color:var(--gold2,#e6c352);font:700 .82rem/1 var(--sans,system-ui);letter-spacing:.04em}'
    + '.trl-add-btn:focus-visible{outline:2px solid var(--gold,#c9a227);outline-offset:2px}'
    + '.trl-add-form select{display:block;width:100%;margin-top:4px;padding:10px;border-radius:10px;border:1px solid var(--line,#3d3033);background:#100c0c;color:var(--bone,#f0e6d0);font:inherit}'
    + '.trl-prev{margin:10px 0;padding:8px 10px;border:1px solid var(--bronze,#9a6a2c);border-radius:10px;background:#1a1410}'
    + '.trl-mine{list-style:none;margin:0 0 10px;padding:0}.trl-mine li{margin:0 0 8px;padding:6px 0;border-bottom:1px solid var(--line,#3d3033)}'
    + '.trl-attrib{font-size:.75rem;margin-top:12px}'
    + '.trl-comm{margin:10px 0 12px;padding:10px 12px;border:1px solid #5a3d1a;border-radius:10px;background:#1a1410}'
    + '.trl-comm-k{font:700 .78rem var(--display,Cinzel,Georgia);letter-spacing:.1em;text-transform:uppercase;color:var(--gold2,#e6c352)}'
    + '.trl-comm-note{font-style:italic;margin:8px 0 4px;line-height:1.45}'
    + '.trl-comm-disc{font-size:.82em}';
  document.head.appendChild(s);
}

async function boot() {
  api = window.__tdLiveApi;
  css(); entry();
  window.TDTrailSubmit = { open: openForm };
  window.addEventListener('td-passport', () => entry());
  document.addEventListener('td-live-api', () => entry(), { once: true });
  const hash = (location.hash || '').replace(/^#/, '');
  if (hash === 'add-trail' || hash === 'add-place') {
    history.replaceState(null, '', location.pathname + location.search);
    openForm();
  }
}
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
