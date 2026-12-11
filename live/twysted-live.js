// Twysted History (Sandusky) on the Live map: ADMIN-ONLY (t477u, t478u).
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
function icon() { if (window.TDH) return L.divIcon({ className: '', html: '<div class="pin tw hl" title="' + LABEL + '">' + window.TDH.pin('twysted', 'twysted') + '</div>', iconSize: [30, 40], iconAnchor: [15, 39] }); return L.divIcon({ className: '', html: '<div class="pin tw" style="background:' + COLOR + ';border-color:#A6894A;color:#E5D9C3">T</div>', iconSize: [34, 34], iconAnchor: [17, 17] }); }
const tag = (b) => '<span class="tag" style="background:' + (/lore/i.test(b || '') ? '#3a2a4a' : /oral|lead/i.test(b || '') ? '#3a3226' : '#2f3a2c') + ';color:#efe6d6">' + esc(b || 'Documented record') + '</span>';
function details(r) {
  const paras = (t) => String(t || '').split(/\n{2,}|\n/).filter(Boolean).map((x) => '<p>' + esc(x) + '</p>').join('');
  const ph = r.photo || r.photo_url || r.image_url || r.image || (Array.isArray(r.images) && r.images[0] ? (r.images[0].url || r.images[0].src || (typeof r.images[0] === 'string' ? r.images[0] : '')) : '');
  const im0 = Array.isArray(r.images) && r.images[0] && typeof r.images[0] === 'object' ? r.images[0] : null;
  const cap = im0 ? [im0.caption, im0.credit].filter(Boolean).join(' \u00b7 ') : (r.photo_cap || r.photo_credit || '');   // credit line travels with the photo (CC BY-SA attribution)
  const hasPin = r.lat != null && r.lon != null && isFinite(Number(r.lat)) && isFinite(Number(r.lon));
  let h = (window.TDH ? window.TDH.banner(r.private_home ? '' : ph, cap, 'twysted') : '') + '<div><span class="tag" style="background:' + COLOR + ';color:#fff">' + LABEL + '</span> <span class="tag off">Admin only</span></div>'
    + '<div class="addr" style="margin-top:8px">' + esc(r.name) + '</div><p class="muted">' + esc(r.address || r.place || '') + '</p>'
    + ((r.tour_fit || []).length ? '<p>' + r.tour_fit.map((t) => '<span class="tag" style="background:' + (/walk/i.test(t) ? '#2f3a2c' : '#5a3a1c') + ';color:#efe6d6">' + (/walk/i.test(t) ? '🚶 ' : '🍺 ') + esc(t) + '</span>').join(' ') + '</p>' + (r.tour_fit_note ? '<p class="note">' + esc(r.tour_fit_note) + '</p>' : '') : '')
    + '<p>' + esc(r.summary || '') + '</p>' + (r.lore_teaser ? '<p class="note"><i>' + esc(r.lore_teaser) + '</i></p>' : '')
    + '<div class="row"><a class="btn g" href="../#/twysted/' + encodeURIComponent(r.id) + '">Open the Scroll</a>'
    + (hasPin ? '<a class="btn g" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lon + '&travelmode=walking">Directions</a>' : '') + '</div>' + (hasPin ? '' : '<p class="note">Not pinned: a storytelling stop with no single site on the map.</p>')
    + '<details class="tw-scroll" open><summary><b>The Scroll</b></summary>'
    + '<h4>The Story</h4>' + paras(r.story)
    + (r.history ? '<h4>Documented history ' + tag('Documented record') + '</h4>' + paras(r.history) : '')
    + '<h4>Ghost lore &amp; oral tradition</h4>' + ((r.lore || []).length ? '<ul>' + r.lore.map((x) => '<li>' + tag(x.basis) + ' ' + esc(x.text) + (x.source ? ' <span class="muted">(' + esc(x.source) + ')</span>' : '') + '</li>').join('') + '</ul><p class="note">Lore and sightings are claims, not fact.</p>' : '<p class="muted">No lore gathered yet.</p>')
    + (r.tour_notes ? '<h4>On the walk</h4>' + paras(r.tour_notes) : '')
    + '<h4>Sources</h4><ul>' + (r.sources || []).map((s) => '<li>' + tag(s.basis) + ' <a target="_blank" rel="noopener nofollow" href="' + esc(s.url) + '">' + esc(s.label) + '</a></li>').join('') + '</ul></details>';
  return h;
}
function draw() {
  if (!lay) lay = L.layerGroup();
  lay.clearLayers();
  for (const r of recs) {
    if (r.lat == null || r.lon == null) continue;
    const la = Number(r.lat), lo = Number(r.lon); if (!isFinite(la) || !isFinite(lo)) continue;
    L.marker([la, lo], { icon: icon(), keyboard: false, title: r.name }).on('click', () => api.openSheet('details', LABEL, details(r))).addTo(lay);
  }
}
function setOn(v) {
  on = !!v && recs.length > 0;
  if (chip) { chip.classList.toggle('on', on); chip.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (api && api.setIsolate) api.setIsolate(on);
  if (on) { draw(); lay.addTo(api.map); const pts = recs.filter((r) => r.lat != null && r.lon != null && isFinite(Number(r.lat))).map((r) => [Number(r.lat), Number(r.lon)]); if (pts.length) api.map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 }); }
  else if (lay) { api.map.removeLayer(lay); }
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
function drop() { if (on) setOn(false); if (chip) { chip.remove(); chip = null; } recs = []; if (lay) lay.clearLayers(); }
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
    } else if (on) draw();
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
window.__tdTwysted = { get count() { return chip ? recs.length : 0; }, get on() { return on; } };
