// Twysted History Tours (Sandusky + Ypsilanti) on the Live map. PUBLIC since 2026-12-11 (Grymm: researched layers public).
// Everyone loads the scrubbed public.twysted_public_records (RLS: published rows, anon + authenticated); signed-in project
// admins also get admin_project_records merged in (field notes, held stops). Offering pins, split crossover pins, the Tours
// dropdown (t502u) and the offering filters (t493u). Records live on their own Leaflet layer beside the other public layers.
// Private homes (private_home): block-level pin inside a dashed neighborhood circle, no Directions, no house photo, no Veil.
const KEY = 'twysted_sandusky', LABEL = 'Twysted History Tours', COLOR = '#6E1E24';
// t523u: Ypsilanti (Depot Town) joins Sandusky. Each record is tagged with its city in memory only.
const PROJECTS = [['twysted_sandusky', 'sandusky'], ['twysted_ypsilanti', 'ypsilanti']];
const CITIES = { sandusky: { label: 'Sandusky', offs: ['downtown-dare', 'brothels-bootleggers', 'boats-bastards', 'ashes-alibis', 'deeds-dead-men', 'tales-and-ales'] }, ypsilanti: { label: 'Ypsilanti', offs: ['depot-town-dark', 'uptown-haunts', 'tales-and-ales'] } };
const cityOf = (r) => (r && r._city) || 'sandusky';
const cityLabel = (r) => (CITIES[cityOf(r)] || CITIES.sandusky).label;   // Faded Heirloom: oxblood tags; pins are the brass teardrop with the double-ring TH seal
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let api = null, recs = [], lay = null, chip = null, on = false, pendingDeep = null;
const params = new URLSearchParams(location.search);
if (params.get('tw')) pendingDeep = params.get('tw');
const visitorView = () => { try { return localStorage.getItem('td-visitor') === '1'; } catch (e) { return false; } };

function waitApi() { return new Promise((res) => { if (window.__tdLiveApi) return res(window.__tdLiveApi); window.addEventListener('td-live-api', () => res(window.__tdLiveApi), { once: true }); }); }
// Tour offerings (t493u): each pin carries its offering medallion; a stop on 2+ offerings gets the split pin.
const OFFS = ['downtown-dare', 'brothels-bootleggers', 'boats-bastards', 'ashes-alibis', 'deeds-dead-men', 'depot-town-dark', 'uptown-haunts', 'tales-and-ales'];
const OFFL = { 'downtown-dare': 'Downtown Dare', 'brothels-bootleggers': 'Brothels & Bootleggers', 'boats-bastards': 'Boats & Bastards', 'ashes-alibis': 'Ashes & Alibis', 'deeds-dead-men': 'Deeds & Dead Men', 'depot-town-dark': 'Depot Town: Tracks, Tunnels & the River', 'uptown-haunts': 'Uptown Haunts', 'tales-and-ales': 'Tales & Ales' };
// Filter value: '' (all tours) | '<city>:' (one city) | '<city>:<offering>'. Legacy plain offering keys mean Sandusky.
const normF = (f) => { f = String(f || ''); if (!f || f === 'all') return ''; if (!/:/.test(f)) f = 'sandusky:' + f; const [c, k] = f.split(':'); return CITIES[c] && (!k || CITIES[c].offs.includes(k)) ? c + ':' + (k || '') : ''; };
const matchF = (r, f) => { if (!f) return true; const [c, k] = f.split(':'); return cityOf(r) === c && (!k || themesOf(r).includes(k)); };
const fLabel = (f) => { if (!f) return 'Tours'; const [c, k] = f.split(':'); return CITIES[c].label + (k ? ' · ' + (k === 'tales-and-ales' ? 'Tales & Ales' : OFFL[k]) : ''); };
const themesOf = (r) => { const t = (Array.isArray(r.tour_themes) ? r.tour_themes : []).filter((x) => OFFL[x]); return t.length ? t : ['tales-and-ales']; };
let offF = '';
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
// Tour filter + pin key (t502u): the floating map legend is gone. The key and the offering filter live in a compact
// "Tours" dropdown on the bar above the map, beside Layers, so nothing sits over the map. Admin-only: the button and
// popover are created only after the admin RPC returns rows and only while the Sandusky layer is on.
let tbtn = null, tpop = null, tOpen = false;
function menuHtml() {
  const T = window.TDH; if (!T || !T.offeringPin) return '';
  const row = (f, pinSvg, name) => '<button type="button" class="tw-tm-row" role="menuitemradio" data-off="' + f + '" aria-checked="' + (offF === f ? 'true' : 'false') + '"><span class="tw-tm-pin">' + pinSvg + '</span><span class="tw-tm-name">' + name + '</span><span class="tw-tm-n">' + countOf(f) + '</span></button>';
  const groups = Object.keys(CITIES).filter((c) => recs.some((r) => cityOf(r) === c)).map((c) => {
    const C = CITIES[c];
    return '<div class="tw-tm-h">' + T.thSeal(16) + ' <b>' + C.label + ' tours</b></div>'
      + '<div class="tw-tm-list" role="group" aria-label="' + C.label + ' tour filter">'
      + row(c + ':', '<span class="tw-tm-seal">' + T.thSeal(20) + '</span>', 'All ' + C.label + ' <small>zoom there</small>')
      + C.offs.map((k) => row(c + ':' + k, T.offeringPin([k], 22), (k === 'tales-and-ales' ? esc(C.label + ' Tales & Ales') + ' <small>pub series, beyond the loop</small>' : esc(OFFL[k])))).join('')
      + '</div>';
  }).join('');
  return (groups.indexOf('tw-tm-h') !== groups.lastIndexOf('tw-tm-h') ? '<div class="tw-tm-list" role="group" aria-label="All tours">' + row('', '<span class="tw-tm-seal">' + T.thSeal(20) + '</span>', 'All tour cities') + '</div>' : '') + groups
    + '<p class="tw-tm-note"><span class="tw-tm-pin">' + T.offeringPin(['downtown-dare', 'tales-and-ales'], 18) + '</span><span>Split pin: a stop on 2+ tours, one wedge each; the oxblood seal counts them.</span></p>';
}
const pinned = (r) => r.lat != null && r.lon != null && isFinite(Number(r.lat)) && isFinite(Number(r.lon));
const countOf = (f) => recs.filter((r) => pinned(r) && matchF(r, f)).length;
function fitTo(f) { if (!api || !api.map) return; const pts = recs.filter((r) => pinned(r) && matchF(r, f)).map((r) => [Number(r.lat), Number(r.lon)]); if (pts.length) api.map.fitBounds(pts, { padding: [40, 40], maxZoom: 16 }); }
function paintBtn() {
  if (!tbtn) return;
  const lbl = fLabel(offF);
  tbtn.innerHTML = '<span class="tw-tb-lbl">' + esc(lbl) + '</span><span class="tw-tb-car" aria-hidden="true">\u25be</span>';
  tbtn.setAttribute('aria-label', 'Tours' + (offF ? ', showing ' + fLabel(offF) : ', all tour cities'));
  tbtn.classList.toggle('filtered', !!offF);
}
function placePop() {
  if (!tpop || !tbtn) return;
  const b = tbtn.getBoundingClientRect(), bar = document.querySelector('.lyrbar');
  const top = Math.round((bar ? bar.getBoundingClientRect().bottom : b.bottom) + 4);
  const w = tpop.offsetWidth || 280;
  let left = Math.round(b.left);
  left = Math.max(6, Math.min(left, window.innerWidth - w - 6));
  tpop.style.top = top + 'px'; tpop.style.left = left + 'px';
  tpop.style.maxHeight = Math.max(200, window.innerHeight - top - 12) + 'px';
}
function openMenu() {
  if (!tpop || tOpen) return;
  const lp = document.getElementById('lyr-panel');
  if (lp && !lp.hidden) { const c = document.getElementById('lyr-close'); if (c) c.click(); }
  tpop.innerHTML = menuHtml(); bindRows(); tpop.hidden = false; tOpen = true; tbtn.setAttribute('aria-expanded', 'true'); placePop();
}
function closeMenu(refocus) {
  if (!tpop || !tOpen) return;
  tOpen = false; tpop.hidden = true; if (tbtn) { tbtn.setAttribute('aria-expanded', 'false'); if (refocus) tbtn.focus(); }
}
function bindRows() {
  tpop.querySelectorAll('[data-off]').forEach((b) => b.addEventListener('click', () => { const k = normF(b.getAttribute('data-off')); offF = offF === k && k ? '' : k; draw(); paintBtn(); closeMenu(true); fitTo(offF); saveSoon(); }));
}
function onDocDown(e) { if (!tOpen) return; if (tpop.contains(e.target) || (tbtn && tbtn.contains(e.target))) return; closeMenu(false); }
function onKey(e) { if (tOpen && e.key === 'Escape') { e.preventDefault(); closeMenu(true); } }
function onLayersBtn(e) { if (tOpen) closeMenu(false); }
function mountBar() {
  if (tbtn || !api) return;
  const bar = document.querySelector('.lyrbar'), lb = document.getElementById('layers-btn'); if (!bar) return;
  tbtn = document.createElement('button');
  tbtn.type = 'button'; tbtn.id = 'tours-btn'; tbtn.className = 'tours-btn';
  tbtn.setAttribute('aria-expanded', 'false'); tbtn.setAttribute('aria-haspopup', 'true'); tbtn.setAttribute('aria-controls', 'tours-pop');
  tbtn.addEventListener('click', (e) => { e.stopPropagation(); if (tOpen) closeMenu(false); else openMenu(); });
  const trb = document.getElementById('trails-btn');   // t528u: Layers, Trails ▾, then Tours ▾
  if (trb && trb.parentNode === bar) trb.insertAdjacentElement('afterend', tbtn); else if (lb && lb.parentNode === bar) lb.insertAdjacentElement('afterend', tbtn); else bar.appendChild(tbtn);
  tpop = document.createElement('div');
  tpop.id = 'tours-pop'; tpop.className = 'tw-tmenu'; tpop.hidden = true; tpop.setAttribute('role', 'menu'); tpop.setAttribute('aria-label', 'Twysted History tour offerings');
  document.body.appendChild(tpop);
  document.addEventListener('pointerdown', onDocDown, true);
  document.addEventListener('keydown', onKey);
  if (lb) lb.addEventListener('click', onLayersBtn);
  window.addEventListener('resize', placePop);
  paintBtn();
}
function paintBar() { paintBtn(); if (tOpen && tpop) { tpop.innerHTML = menuHtml(); bindRows(); placePop(); } }
function dropBar() {
  closeMenu(false);
  document.removeEventListener('pointerdown', onDocDown, true);
  document.removeEventListener('keydown', onKey);
  const lb = document.getElementById('layers-btn'); if (lb) lb.removeEventListener('click', onLayersBtn);
  window.removeEventListener('resize', placePop);
  if (tpop) { tpop.remove(); tpop = null; }
  if (tbtn) { tbtn.remove(); tbtn = null; }
}
// Stop labels (t531u) + clickable next stop (t532u). Walk order is read from the record's own tour_notes
// ("walk order, stop N of M", "Walk order: stop N of M", "Stop N of M | Tour:", "stop N of M.").
// Off-loop Tales & Ales stops never get a number; older downtown stops outside the numbered loop read "Bonus Stop".
const SHORT = { 'downtown-dare': 'Downtown Dare', 'brothels-bootleggers': 'Brothels & Bootleggers', 'boats-bastards': 'Boats & Bastards', 'ashes-alibis': 'Ashes & Alibis', 'deeds-dead-men': 'Deeds & Dead Men', 'depot-town-dark': 'Depot Town', 'uptown-haunts': 'Uptown Haunts', 'tales-and-ales': 'Tales & Ales' };
function walkPos(r) {
  if (r && r.walk_n && r.walk_of) return { n: +r.walk_n, of: +r.walk_of };
  const tn = String((r && r.tour_notes) || '');
  const m = tn.match(/walk order[:,]?\s*stop\s*(\d+)\s*of\s*(\d+)/i) || tn.match(/\bstop\s*(\d+)\s*of\s*(\d+)\s*(?:\.|\|\s*Tour)/i);
  return m ? { n: +m[1], of: +m[2] } : null;
}
const walkThemesOf = (r) => themesOf(r).filter((k) => k !== 'tales-and-ales');
function stopLabel(r) {
  const p = walkPos(r), wt = walkThemesOf(r);
  if (p) { const k = wt.includes(r.tour_theme) ? r.tour_theme : wt[0]; return { kind: 'stop', text: 'Stop ' + p.n + ' of ' + p.of + (k && SHORT[k] ? ' \u00b7 ' + SHORT[k] : ''), n: p.n, of: p.of }; }
  if (!wt.length) return { kind: 'ta', text: 'Tales & Ales' };
  return { kind: 'bonus', text: 'Bonus Stop \u00b7 ' + wt.map((k) => SHORT[k]).join(' \u00b7 ') };
}
const STOP_PILL = 'display:inline-block;padding:3px 11px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.08em;line-height:1.5;';
function stopPill(r) {
  const s = stopLabel(r);
  const sty = s.kind === 'stop' ? 'background:#6E1E24;border:1.5px solid #A6894A;color:#E5D9C3;box-shadow:inset 0 0 0 1px #2B2621'
    : s.kind === 'bonus' ? 'background:#141417;border:1.5px dashed #A6894A;color:#E5D9C3'
    : 'background:#141417;border:1.5px solid #A6894A;color:#A6894A';
  return '<p class="tw-stoprow" style="margin:0 0 8px"><span class="tw-stop tw-stop-' + s.kind + '" style="' + STOP_PILL + sty + '">' + esc(s.text) + '</span></p>';
}
// Twyst Back Time (t535u): a compact button beside "Open Full Twysted Dossier" on every Twysted History card that has a photo.
const btvImgs = (r) => (Array.isArray(r.images) ? r.images : []).filter((m) => m && typeof m === 'object' && /^https?:\/\//.test(m.url || '')).map((m) => ({ url: m.url, caption: m.caption || '', credit: [m.credit, m.license].filter(Boolean).join(' \u00b7 ') }));
const BTV_EYE = '<svg class="btv-eye" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M5 20.2c4.2-1.6 9.8-1.6 14 0" opacity=".7"/></svg>';
const pubIdOf = (id) => id === 'aa-andres-home-423-jackson' ? 'aa-andres-home-jackson-st' : String(id || '').replace(/^(ypsi-uh-\d\d-)(.*)$/, (m, a, b) => a + b.replace(/-\d+(?=-|$)/g, ''));
const isPriv = (r) => !!(r && (r.private_home === true || r.privateHome === true));
const placeOf = (r) => isPriv(r) ? (r.area_label || r.town || 'An area of town') + ' · private home: sidewalk view only' : (r.address || r.place || '');
const btvBtn = (r) => (!isPriv(r) && window.BeyondTheVeil && window.BeyondTheVeil.hasVeil && window.BeyondTheVeil.hasVeil(btvImgs(r))) ?   // t549u: historic exterior plates only
   '<button type="button" class="btv-btn" data-btv-tw="' + esc(r.id) + '" aria-label="Twyst Back Time: layer the old photo over the street with your camera" style="flex:1 1 auto;min-height:44px">' + BTV_EYE + '<span>Twyst Back Time</span></button>' : '';
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-btv-tw]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const r = recs.find((x) => x.id === b.getAttribute('data-btv-tw')); if (!r || typeof window.openBeyondTheVeil !== 'function') return;
  const ph = btvImgs(r), ord = (window.BeyondTheVeil && window.BeyondTheVeil.ordered) ? window.BeyondTheVeil.ordered(ph) : ph;
  window.openBeyondTheVeil({ title: r.name, subtitle: [stopLabel(r).text, placeOf(r)].filter(Boolean).join(' \u00b7 '), photos: ord });
}, true);
const tag = (b) => '<span class="tag" style="background:' + (/lore/i.test(b || '') ? '#3a2a4a' : /oral|lead/i.test(b || '') ? '#3a3226' : '#2f3a2c') + ';color:#efe6d6">' + esc(b || 'Documented record') + '</span>';
// Pin card = the basics (t496u): lead photo + photo-count pill, offerings, tier, teaser, and a click-through
// to the Full Twysted Dossier (../#/twysted/<id>?from=live). The long Scroll lives in the Dossier, not the map.
function details(r) {
  const I = isPriv(r) ? [] : (Array.isArray(r.images) ? r.images : []).filter((m) => m && typeof m === 'object' && /^https?:\/\//.test(m.url || ''));
  const im0 = I[0] || null, ph = im0 ? im0.url : '';
  const cap = im0 ? [im0.caption, im0.credit].filter(Boolean).join(' \u00b7 ') : '';
  const hasPin = r.lat != null && r.lon != null && isFinite(Number(r.lat)) && isFinite(Number(r.lon));
  const tier = r.story_class || r.tier || (String(r.tour_notes || '').match(/Story class:\s*(Anchor Tale|Twysted Tidbit)/i) || [])[1] || (/anchor/i.test(r.status || '') ? 'Anchor Tale' : /tidbit/i.test(r.status || '') ? 'Twysted Tidbit' : '');
  const teaser = String(r.summary || '').length > 260 ? String(r.summary).slice(0, 257).replace(/\s+\S*$/, '') + '\u2026' : String(r.summary || '');
  const pill = I.length > 1 ? '<span class="tw-pcount" style="position:absolute;top:8px;right:8px;z-index:2;background:rgba(12,12,14,.85);color:#A6894A;border:1px solid #A6894A;border-radius:999px;padding:2px 9px;font-size:12px;letter-spacing:.04em">' + I.length + ' photos</span>' : '';
  const dossier = '../#/twysted/' + encodeURIComponent(r.id) + '?from=live';
  return stopPill(r)
    + '<div class="tw-banner" style="position:relative">' + pill + (window.TDH ? window.TDH.banner(isPriv(r) ? '' : ph, cap, 'twysted') : '') + '</div>'
    + '<div><span class="tag" style="background:' + COLOR + ';color:#fff">Twysted History · ' + esc(cityLabel(r)) + '</span> ' + (r._held ? '<span class="tag off">Held (admin only)</span>' : '') + (tier ? ' <span class="tag" style="background:#141417;color:#A6894A;border:1px solid #A6894A">' + tier + '</span>' : '') + '</div>'
    + '<div class="addr" style="margin-top:8px">' + esc(r.name) + '</div><p class="muted">' + esc(placeOf(r)) + '</p>'
    + '<div class="tw-actrow" style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 10px">' + '<a class="tw-dossier-btn" href="' + dossier + '" style="display:block;flex:1 1 auto;text-align:center;margin:0;padding:11px 14px;border-radius:999px;background:#6E1E24;border:1.5px solid #A6894A;color:#E5D9C3;font-weight:700;letter-spacing:.03em;text-decoration:none">Open Full Twysted Dossier \u2192</a>' + btvBtn(r) + '</div>'
    + offerHead(r)
    + '<p>' + esc(teaser) + '</p>' + (r.lore_teaser ? '<p class="note"><i>' + esc(r.lore_teaser) + '</i></p>' : '')
    + (isPriv(r) ? '<p class="note">A private home: shown at block level inside a neighborhood circle, not an exact pin. View from the public sidewalk only.</p>' : hasPin ? '<div class="row"><a class="btn g" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lon + '&travelmode=walking">Directions</a></div>' : '<p class="note">Not pinned: a storytelling stop with no single site on the map.</p>');
}
function draw() {
  if (!lay) lay = L.layerGroup();
  lay.clearLayers();
  for (const r of recs) {
    if (r.lat == null || r.lon == null) continue;
    const la = Number(r.lat), lo = Number(r.lon); if (!isFinite(la) || !isFinite(lo)) continue;
    if (!matchF(r, offF)) continue;
    if (isPriv(r)) L.circle([la, lo], { radius: Number(r.radius_m) || 201.17, color: '#A6894A', weight: 1.5, dashArray: '5 6', fillColor: '#A6894A', fillOpacity: 0.10, interactive: false }).addTo(lay);
    L.marker([la, lo], { icon: icon(r), keyboard: false, title: r.name }).on('click', () => api.openSheet('details', 'Twysted History · ' + cityLabel(r), details(r))).addTo(lay);
  }
}
let keepView = false;
function setOn(v) {
  on = !!v && recs.length > 0;
  if (chip) { chip.classList.toggle('on', on); chip.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (on) { draw(); lay.addTo(api.map); mountBar(); if (keepView) { saveSoon(); return; } fitTo(offF); }
  else { if (lay) api.map.removeLayer(lay); dropBar(); offF = ''; }
  saveSoon();
}
// Live Map memory (t503u): remember whether the Sandusky layer and which tour filter were on (this device).
const SK = 'td_live_map_state_v2';
let adminOk = false, restoredOnce = false;
function savedState() { try { const v = JSON.parse(localStorage.getItem(SK) || 'null'); return v && v.v === 2 ? v : null; } catch (e) { return null; } }
function saveSoon() { if (!adminOk) return;   // adminOk = layer loaded (any visitor) since 2026-12-11
 const m = window.__tdLiveMapState; if (m && m.save) m.save(); }
function restoreSandusky() {
  if (restoredOnce || pendingDeep || !window.__tdLiveMapState || !window.__tdLiveMapState.restoring) return;
  restoredOnce = true;
  const st = savedState(); if (!st || !st.sandusky) return;
  offF = normF(st.tourFilter);
  keepView = true; setOn(true); keepView = false; paintBtn();
  const c = st.center; if (Array.isArray(c) && isFinite(st.zoom)) api.map.setView(c, st.zoom, { animate: false });
}
function mountChip() {
  if (chip) return;
  const row = document.getElementById('lyr-places') || document.getElementById('chips'); if (!row) return;
  chip = document.createElement('button');
  chip.type = 'button'; chip.className = 'chip c-tw'; chip.dataset.tw = KEY;
  chip.setAttribute('aria-label', LABEL + ' (Sandusky & Ypsilanti)'); chip.setAttribute('aria-pressed', 'false');
  chip.innerHTML = (window.TDH ? '<i class="legend-ic tw-seal">' + window.TDH.thSeal(18) + '</i>' : '<i style="background:' + COLOR + ';color:#fff">T</i>') + '<span>' + LABEL + '</span>';
  chip.addEventListener('click', () => setOn(!on));
  row.appendChild(chip);
}
function drop() { adminOk = false; if (on) setOn(false); dropBar(); if (chip) { chip.remove(); chip = null; } recs = []; if (lay) lay.clearLayers(); }
async function check(sb) {
  try {
    const pr = await sb.from('twysted_public_records').select('*').eq('published', true).limit(2000);
    const all = (!pr.error && Array.isArray(pr.data) ? pr.data : []).map((x) => Object.assign(x, { _city: x.project === 'twysted_ypsilanti' ? 'ypsilanti' : 'sandusky' }));
    let s = null; try { s = await sb.auth.getSession(); } catch (e) { s = null; }
    if (!visitorView() && s && s.data && s.data.session) {   // project admins: merge field notes + held stops (RPC refuses everyone else)
      const rs = await Promise.all(PROJECTS.map(([p]) => sb.rpc('admin_project_records_list', { p_project: p })));
      const byId = new Map(all.map((x) => [x.id, x]));
      rs.forEach((r, i) => { if (!r.error && Array.isArray(r.data)) r.data.forEach((x) => { const p = byId.get(pubIdOf(x.id)); if (p) { p.tour_notes = x.tour_notes; p._admin = true; } else { x._city = PROJECTS[i][1]; x._held = true; x._admin = true; all.push(x); } }); });
    }
    if (!all.length) { drop(); return; }
    recs = all; adminOk = true; mountChip(); restoreSandusky();
    if (pendingDeep) {
      const id = pendingDeep; pendingDeep = null; setOn(true);
      const r1 = recs.find((x) => x.id === id);
      if (r1) { if (r1.lat != null && r1.lon != null && isFinite(Number(r1.lat)) && isFinite(Number(r1.lon))) api.map.setView([Number(r1.lat), Number(r1.lon)], 16); api.openSheet('details', 'Twysted History · ' + cityLabel(r1), details(r1)); }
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
window.__tdTwysted = { get admin() { return adminOk; }, get ready() { return adminOk; }, get count() { return chip ? recs.length : 0; }, get on() { return on; }, get filter() { return offF; }, setFilter(k) { offF = normF(k); if (on) { draw(); paintBar(); } saveSoon(); } };
