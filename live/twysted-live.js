// Twysted History (Sandusky) on the Live map: ADMIN-ONLY (t477u, t478u). Offering pins, split crossover pins,
// the offering legend and the 5 titled offerings + Tales & Ales filter (t493u) exist only after the admin RPC returns rows.
// Nothing is rendered or fetched for signed-out visitors or standard users. After sign-in, the
// admin_project_records_list RPC (strict RLS, admin_emails only) is the gate: only when it returns
// rows is the chip created in the DOM. Records stay in memory on their own Leaflet layer: never in
// PINS, nearby lists, drive alerts, trips, counts or storage. Turning the chip on isolates them.
const KEY = 'twysted_sandusky', LABEL = 'Twysted History (Sandusky)', COLOR = '#6E1E24';   // Faded Heirloom: oxblood tags; pins are the brass teardrop with the double-ring TH seal
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let api = null, recs = [], lay = null, chip = null, on = false, pendingDeep = null;
const params = new URLSearchParams(location.search);
if (params.get('tw')) pendingDeep = params.get('tw');
const visitorView = () => { try { return localStorage.getItem('td-visitor') === '1'; } catch (e) { return false; } };

function waitApi() { return new Promise((res) => { if (window.__tdLiveApi) return res(window.__tdLiveApi); window.addEventListener('td-live-api', () => res(window.__tdLiveApi), { once: true }); }); }
// Tour offerings (t493u): each pin carries its offering medallion; a stop on 2+ offerings gets the split pin.
const OFFS = ['downtown-dare', 'brothels-bootleggers', 'boats-bastards', 'ashes-alibis', 'deeds-dead-men', 'tales-and-ales'];
const OFFL = { 'downtown-dare': 'Downtown Dare', 'brothels-bootleggers': 'Brothels & Bootleggers', 'boats-bastards': 'Boats & Bastards', 'ashes-alibis': 'Ashes & Alibis', 'deeds-dead-men': 'Deeds & Dead Men', 'tales-and-ales': 'Tales & Ales' };
const themesOf = (r) => { const t = (Array.isArray(r.tour_themes) ? r.tour_themes : []).filter((x) => OFFL[x]); return t.length ? t : ['tales-and-ales']; };
let offF = '', bar = null;
function icon(r) {
  const t = themesOf(r), split = t.length > 1;
  if (window.TDH && window.TDH.offeringPin) return L.divIcon({ className: '', html: '<div class="pin tw hl tw-off' + (split ? ' tw-split' : '') + '" data-themes="' + t.join(' ') + '" title="' + esc(t.map((x) => OFFL[x]).join(' + ')) + '">' + window.TDH.offeringPin(t, 38) + '</div>', iconSize: [38, 51], iconAnchor: [19, 50] });
  return L.divIcon({ className: '', html: '<div class="pin tw" style="background:' + COLOR + ';border-color:#A6894A;color:#E5D9C3">T</div>', iconSize: [34, 34], iconAnchor: [17, 17] });
}
const offBadge = (k) => '<span class="tag tw-offtag" style="background:#141417;border:1px solid ' + (window.TDH ? window.TDH.offTint(k) : '#A6894A') + ';color:#E5D9C3">' + (window.TDH ? window.TDH.offIcon(k, 14) + ' ' : '') + esc(OFFL[k]) + '</span>';
function offerHead(r) {
  const t = themesOf(r);
  return '<p class="tw-offhead">' + (t.length > 1 ? '<span class="tag tw-splittag">Crossover \u00b7 ' + t.length + ' offerings</span> ' : '') + t.map(offBadge).join(' ') + '</p>'
    + (t.length === 1 && t[0] === 'tales-and-ales' && r.tour_theme && OFFL[r.tour_theme] && r.tour_theme !== 'tales-and-ales' ? '<p class="note">Beyond the walkable downtown loop. Story flavor: ' + esc(OFFL[r.tour_theme]) + '.</p>' : '');
}
function legendHtml() {
  const T = window.TDH; if (!T || !T.offeringPin) return '';
  const row = (pinSvg, lbl) => '<button type="button" class="tw-lg-row" data-off="' + lbl[0] + '" aria-pressed="' + (offF === lbl[0] ? 'true' : 'false') + '"><span class="tw-lg-pin">' + pinSvg + '</span><span>' + lbl[1] + '</span></button>';
  return '<div class="tw-lg-h">' + T.thSeal(16) + ' <b>Sandusky offerings</b> <span class="tw-lg-adm">admin</span></div>'
    + '<div class="tw-lg-chips" role="group" aria-label="Offering filter">' + ['', ...OFFS].map((k) => '<button type="button" class="tw-chip' + (offF === k ? ' on' : '') + '" data-off="' + k + '" aria-pressed="' + (offF === k ? 'true' : 'false') + '">' + (k ? (T.offIcon(k, 13) + ' ' + esc(OFFL[k])) : 'All') + ' <i>' + countOf(k) + '</i></button>').join('') + '</div>'
    + '<details class="tw-lg-key"' + (window.innerWidth > 600 ? ' open' : '') + '><summary>Pin key</summary>' + OFFS.map((k) => row(T.offeringPin([k], 20), [k, esc(OFFL[k]) + (k === 'tales-and-ales' ? ' <small>(pub series, beyond the loop)</small>' : '')])).join('')
    + '<div class="tw-lg-row tw-lg-split"><span class="tw-lg-pin">' + T.offeringPin(['downtown-dare', 'tales-and-ales'], 20) + '</span><span><b>Split crossover pin</b> <small>one wedge per offering; the seal counts them</small></span></div></details>';
}
const pinned = (r) => r.lat != null && r.lon != null && isFinite(Number(r.lat)) && isFinite(Number(r.lon));
const countOf = (k) => recs.filter((r) => pinned(r) && (!k || themesOf(r).includes(k))).length;
function mountBar() {
  if (bar || !api || !L || !L.control) return;
  const C = L.Control.extend({ options: { position: 'topright' }, onAdd() { const d = L.DomUtil.create('div', 'tw-legend leaflet-control'); d.setAttribute('aria-label', 'Sandusky tour offerings (admin only)'); L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d); return d; } });
  bar = new C(); bar.addTo(api.map); paintBar();
}
function paintBar() {
  if (!bar) return; const d = bar.getContainer(); d.innerHTML = legendHtml();
  d.querySelectorAll('[data-off]').forEach((b) => b.addEventListener('click', () => { const k = b.getAttribute('data-off'); offF = offF === k && k ? '' : k; draw(); paintBar(); }));
}
function dropBar() { if (bar) { try { bar.remove(); } catch (e) { /* */ } bar = null; } }
const tag = (b) => '<span class="tag" style="background:' + (/lore/i.test(b || '') ? '#3a2a4a' : /oral|lead/i.test(b || '') ? '#3a3226' : '#2f3a2c') + ';color:#efe6d6">' + esc(b || 'Documented record') + '</span>';
// Pin card = the basics (t496u): lead photo + photo-count pill, offerings, tier, teaser, and a click-through
// to the Full Twysted Dossier (../#/twysted/<id>?from=live). The long Scroll lives in the Dossier, not the map.
function details(r) {
  const I = (Array.isArray(r.images) ? r.images : []).filter((m) => m && typeof m === 'object' && /^https?:\/\//.test(m.url || ''));
  const im0 = I[0] || null, ph = im0 ? im0.url : '';
  const cap = im0 ? [im0.caption, im0.credit].filter(Boolean).join(' \u00b7 ') : '';
  const hasPin = r.lat != null && r.lon != null && isFinite(Number(r.lat)) && isFinite(Number(r.lon));
  const tier = (String(r.tour_notes || '').match(/Story class:\s*(Anchor Tale|Twysted Tidbit)/i) || [])[1] || (/anchor/i.test(r.status || '') ? 'Anchor Tale' : /tidbit/i.test(r.status || '') ? 'Twysted Tidbit' : '');
  const teaser = String(r.summary || '').length > 260 ? String(r.summary).slice(0, 257).replace(/\s+\S*$/, '') + '\u2026' : String(r.summary || '');
  const pill = I.length > 1 ? '<span class="tw-pcount" style="position:absolute;top:8px;right:8px;z-index:2;background:rgba(12,12,14,.85);color:#A6894A;border:1px solid #A6894A;border-radius:999px;padding:2px 9px;font-size:12px;letter-spacing:.04em">' + I.length + ' photos</span>' : '';
  const dossier = '../#/twysted/' + encodeURIComponent(r.id) + '?from=live';
  return '<div class="tw-banner" style="position:relative">' + pill + (window.TDH ? window.TDH.banner(r.private_home ? '' : ph, cap, 'twysted') : '') + '</div>'
    + '<div><span class="tag" style="background:' + COLOR + ';color:#fff">' + LABEL + '</span> <span class="tag off">Admin only</span>' + (tier ? ' <span class="tag" style="background:#141417;color:#A6894A;border:1px solid #A6894A">' + tier + '</span>' : '') + '</div>'
    + '<div class="addr" style="margin-top:8px">' + esc(r.name) + '</div><p class="muted">' + esc(r.address || r.place || '') + '</p>'
    + '<a class="tw-dossier-btn" href="' + dossier + '" style="display:block;text-align:center;margin:8px 0 10px;padding:11px 14px;border-radius:999px;background:#6E1E24;border:1.5px solid #A6894A;color:#E5D9C3;font-weight:700;letter-spacing:.03em;text-decoration:none">Open Full Twysted Dossier \u2192</a>'
    + offerHead(r)
    + '<p>' + esc(teaser) + '</p>' + (r.lore_teaser ? '<p class="note"><i>' + esc(r.lore_teaser) + '</i></p>' : '')
    + (hasPin ? '<div class="row"><a class="btn g" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lon + '&travelmode=walking">Directions</a></div>' : '<p class="note">Not pinned: a storytelling stop with no single site on the map.</p>');
}
function draw() {
  if (!lay) lay = L.layerGroup();
  lay.clearLayers();
  for (const r of recs) {
    if (r.lat == null || r.lon == null) continue;
    const la = Number(r.lat), lo = Number(r.lon); if (!isFinite(la) || !isFinite(lo)) continue;
    if (offF && !themesOf(r).includes(offF)) continue;
    L.marker([la, lo], { icon: icon(r), keyboard: false, title: r.name }).on('click', () => api.openSheet('details', LABEL, details(r))).addTo(lay);
  }
}
function setOn(v) {
  on = !!v && recs.length > 0;
  if (chip) { chip.classList.toggle('on', on); chip.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (api && api.setIsolate) api.setIsolate(on);
  if (on) { draw(); lay.addTo(api.map); mountBar(); const pts = recs.filter((r) => r.lat != null && r.lon != null && isFinite(Number(r.lat))).map((r) => [Number(r.lat), Number(r.lon)]); if (pts.length) api.map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 }); }
  else { if (lay) api.map.removeLayer(lay); dropBar(); offF = ''; }
}
function mountChip() {
  if (chip) return;
  const row = document.getElementById('lyr-places') || document.getElementById('chips'); if (!row) return;
  chip = document.createElement('button');
  chip.type = 'button'; chip.className = 'chip c-tw'; chip.dataset.tw = KEY;
  chip.setAttribute('aria-label', LABEL + ' (admin only)'); chip.setAttribute('aria-pressed', 'false');
  chip.innerHTML = (window.TDH ? '<i class="legend-ic tw-seal">' + window.TDH.thSeal(18) + '</i>' : '<i style="background:' + COLOR + ';color:#fff">T</i>') + '<span>' + LABEL + '</span>';
  chip.addEventListener('click', () => setOn(!on));
  row.appendChild(chip);
}
function drop() { if (on) setOn(false); dropBar(); if (chip) { chip.remove(); chip = null; } recs = []; if (lay) lay.clearLayers(); }
async function check(sb) {
  try {
    if (visitorView()) { drop(); return; }
    const s = await sb.auth.getSession();
    if (!s || !s.data || !s.data.session) { drop(); return; }
    const r = await sb.rpc('admin_project_records_list', { p_project: KEY });
    if (r.error || !Array.isArray(r.data) || !r.data.length) { drop(); return; }
    recs = r.data; mountChip();
    if (pendingDeep) {
      const id = pendingDeep; pendingDeep = null; setOn(true);
      const r1 = recs.find((x) => x.id === id);
      if (r1) { if (r1.lat != null && r1.lon != null && isFinite(Number(r1.lat)) && isFinite(Number(r1.lon))) api.map.setView([Number(r1.lat), Number(r1.lon)], 16); api.openSheet('details', LABEL, details(r1)); }
    } else if (on) { draw(); paintBar(); }
  } catch (e) { drop(); }
}
(async function () {
  api = await waitApi();
  try {
    const { client } = await import('../js/passport.js');
    const sb = await client(); if (!sb) return;
    await check(sb);
    sb.auth.onAuthStateChange(() => { check(sb); });
  } catch (e) { drop(); }
})();
window.__tdTwysted = { get count() { return chip ? recs.length : 0; }, get on() { return on; }, get filter() { return offF; }, setFilter(k) { offF = OFFL[k] ? k : ''; if (on) { draw(); paintBar(); } } };
