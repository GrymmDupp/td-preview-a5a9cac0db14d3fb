// Photo albums on the live map (t390u): Gussy & Grymm's own photos, one camera pin per city album and one per located
// cemetery group (data/albums.json, the same public file the main map uses). Chip starts off like every other live layer.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SHOW = 'td-albums-show', BASE = '../';
let api = null, lyr = null, on = false, pins = null, J = null;
try { on = localStorage.getItem(SHOW) === '1'; } catch { /* */ }
const CAM = (s) => '<svg viewBox="0 0 20 16" width="' + s + '" height="' + Math.round(s * 0.8) + '" aria-hidden="true"><path d="M2 4h4l1.5-2h5L14 4h4v10H2z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
async function load() {
  if (pins) return pins;
  J = await fetch(BASE + 'data/albums.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { albums: [] })).catch(() => ({ albums: [] }));
  pins = (J.albums || []).flatMap((a) => a.groups
    ? a.groups.filter((g) => g.pin && g.lat != null).map((g) => ({ id: 'alb:' + a.slug + ':' + g.id, slug: a.slug, album: a, name: g.name, place: g.place, lat: g.lat, lon: g.lon, blurb: g.blurb, years: [g.year], photos: a.photos.filter((p) => p.g === g.id), group: true }))
    : [{ id: 'alb:' + a.slug, slug: a.slug, album: a, name: a.name, place: [a.city, a.state].filter(Boolean).join(', '), lat: a.lat, lon: a.lon, blurb: a.blurb, years: a.years || [], photos: a.photos, group: false }]);
  return pins;
}
function card(p) {
  const cred = p.album.credit || J.credit || '';
  const thSrc = (x) => x.poster || (x.type === 'video' ? '' : x.src);
  const th = p.photos.slice(0, 6).map((x) => { const s = thSrc(x); return s ? '<figure style="margin:0 0 10px"><img src="' + esc(BASE + s) + '" alt="' + esc(x.caption) + '" loading="lazy" style="width:100%;border-radius:6px;display:block"><figcaption class="muted" style="font-size:.8em;margin-top:3px">' + esc(x.caption) + '</figcaption></figure>' : ''; }).join('');
  const more = p.photos.length > 6 ? '<p class="muted">+ ' + (p.photos.length - 6) + ' more in the album.</p>' : '';
  api.openSheet('album', p.group ? 'Cemetery photos' : 'Photo album',
    '<div class="addr">' + esc(p.name) + '</div><p class="muted" style="margin:2px 0">' + esc(p.place) + ' · ' + p.photos.length + ' photo' + (p.photos.length === 1 ? '' : 's') + ' · ' + esc((p.years || []).join(', ')) + '</p>'
    + '<p>' + esc(p.blurb || '') + '</p>' + th + more
    + '<p class="muted" style="font-size:.8em">' + esc(cred) + '</p>'
    + '<div class="row"><a class="btn p g" href="' + BASE + '#/album/' + encodeURIComponent(p.slug) + '">Open the album</a></div>');
}
async function draw() {
  if (!lyr) lyr = L.layerGroup().addTo(api.map);
  lyr.clearLayers();
  if (!on) return;
  for (const p of await load()) {
    const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: '<div class="alb-lpin">' + CAM(16) + '</div>', iconSize: [28, 28], iconAnchor: [14, 14] }), keyboard: false, title: 'Photos: ' + p.name, zIndexOffset: -150 });
    m.on('click', () => card(p)); lyr.addLayer(m);
  }
}
function chip() {
  const row = $('#lyr-gg') || $('#chips'); if (!row || document.querySelector('[data-k="albums"]')) return;
  const b = document.createElement('button'); b.id = 'alb-chip'; b.dataset.k = 'albums'; b.className = 'chip lchip' + (on ? ' on' : ''); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', 'Photo albums');
  b.innerHTML = CAM(16) + '<span>Photos</span>';
  b.onclick = () => { on = !on; try { localStorage.setItem(SHOW, on ? '1' : '0'); } catch { /* */ } b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); draw(); api.toast(on ? 'Photo albums on: tap a camera to see our photos' : 'Photo albums hidden', 1800); };
  row.appendChild(b);
}
function css() {
  if ($('style#alb-css')) return;
  const s = document.createElement('style'); s.id = 'alb-css';
  s.textContent = '.alb-lpin{width:26px;height:26px;border-radius:50%;background:#1c1710;color:#f2d27a;border:2px solid #c9a24a;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px rgba(0,0,0,.5)}#alb-chip svg{margin-right:2px;opacity:.7;filter:none}#alb-chip.on{border-color:#c9a24a}';
  document.head.appendChild(s);
}
function boot() { api = window.__tdLiveApi; css(); chip(); draw(); window.TDAlbums = { card, load, get pins() { return pins; }, get on() { return on; } }; }
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
