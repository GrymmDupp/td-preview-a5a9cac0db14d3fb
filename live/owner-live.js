// Owner-only family files on the Live map. Rows come only from public.owner_private_records (RLS: the
// one owner account). For signed-out visitors and every other account nothing is added or shown.
import { syncOwnerPrivate, ownerPrivateListings, OWNER_BADGE } from '../js/owner-private.js';
import { feed } from '../js/feed.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const added = new Set();

function waitApi() {
  return new Promise((res) => { if (window.__tdLiveApi) return res(window.__tdLiveApi); window.addEventListener('td-live-api', () => res(window.__tdLiveApi), { once: true }); });
}

function toPin(l) {
  const img = (l.images || [])[0];
  return {
    id: l.id, cat: 'archive', label: 'The Archive', name: l.name, addr: '', lat: l.lat, lon: l.lon,
    layer: l.layer || 'record', status: 'Archive', price: 'Not for sale', hook: l.preview?.summary || '', src: [], app: true,
    approx: true, privateHome: true, area: l.areaLabel || l.place || '', radiusM: l.privacyRadiusM || 402, circle_mi: 0.5,
    photo: img ? (img.src || img.url) : '', photo_cap: img ? (img.caption || 'Illustration, not a photograph') : '',
    ownerPrivate: true, off: false, aliases: l.aliases || [],
  };
}

function place(api) {
  const pins = api.pins;
  for (let i = pins.length - 1; i >= 0; i--) if (added.has(pins[i].id) && !ownerPrivateListings().some((l) => l.id === pins[i].id)) { pins.splice(i, 1); added.delete(pins[i].id); }
  for (const l of ownerPrivateListings()) {
    if (!Number.isFinite(l.lat) || !Number.isFinite(l.lon)) continue;
    if (pins.some((p) => p.id === l.id)) continue;
    pins.push(toPin(l)); added.add(l.id);
  }
  api.redraw();
}

function decorateSheet() {
  const body = document.getElementById('sh-body');
  if (!body) return;
  for (const l of ownerPrivateListings()) {
    const link = body.querySelector('a[href="../#/l/' + encodeURIComponent(l.id) + '"]');
    if (!link || body.querySelector('.owner-badge')) continue;
    const b = document.createElement('p');
    b.innerHTML = '<span class="owner-badge">' + esc(OWNER_BADGE) + '</span>';
    link.closest('.row')?.before(b) || body.prepend(b);
    link.textContent = 'Open the Book & Scroll';
    const img = body.querySelector('img');
    if (img && !body.querySelector('.owner-illus')) { const n = document.createElement('p'); n.className = 'note owner-illus'; n.textContent = 'Illustration, not a photo'; img.parentElement?.after(n); }
  }
}

async function boot() {
  const api = await waitApi();
  // Pins load asynchronously; place ours once they exist and again shortly after.
  const run = async () => { await syncOwnerPrivate(feed).catch(() => {}); place(api); };
  await run();
  [1500, 4000, 8000].forEach((ms) => setTimeout(run, ms));
  const body = document.getElementById('sh-body');
  if (body) new MutationObserver(decorateSheet).observe(body, { childList: true, subtree: true });
  try {
    const { client } = await import('../js/passport.js');
    const sb = await client();
    sb?.auth?.onAuthStateChange(() => { setTimeout(run, 300); });
  } catch { /* ignore */ }
}
boot().catch(() => {});
