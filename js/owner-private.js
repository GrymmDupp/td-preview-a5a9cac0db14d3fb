// Owner-only family files (e.g. a private family record kept for one account).
// Nothing about these records is bundled in the site: rows are read from public.owner_private_records,
// whose RLS returns them only to the one owner account, and the plate image lives in the private
// 'owner-private' Storage bucket with the same owner-only read policy. For everyone else (signed out,
// or any other account) the query returns nothing and the app is exactly as before.
import { normalize } from './feed.js';
import { client } from './passport.js';

export const OWNER_BADGE = 'Private · Gussy & Grymm';
const state = { uid: undefined, rows: [], listings: [], urls: new Map(), ids: new Set() };

async function signedImage(sb, card) {
  const path = card && card.image_path;
  if (!path) return '';
  const bucket = card.image_bucket || 'owner-private';
  const key = bucket + '/' + path;
  const hit = state.urls.get(key);
  if (hit && hit.exp > Date.now()) return hit.url;
  try {
    const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return '';
    state.urls.set(key, { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 });
    return data.signedUrl;
  } catch { return ''; }
}

async function fetchRows() {
  const sb = await client();
  if (!sb) return { uid: null, rows: [], sb: null };
  let uid = null;
  try { const { data } = await sb.auth.getSession(); uid = data?.session?.user?.id || null; } catch { uid = null; }
  if (!uid) return { uid: null, rows: [], sb };
  try {
    const { data, error } = await sb.from('owner_private_records')
      .select('id,name,style_theme,card,place,scroll,dossier,dossier_md,full_dossier_md,theme');
    if (error || !Array.isArray(data)) return { uid, rows: [], sb };
    return { uid, rows: data, sb };
  } catch { return { uid, rows: [], sb }; }
}

function toListing(row, img) {
  const card = { ...(row.card || {}) };
  const place = row.place || {};
  const lat = Number(card.map_lat ?? place.map_lat), lon = Number(card.map_lon ?? place.map_lon);
  delete card.images;
  const raw = {
    ...card,
    id: row.id,
    name: row.name,
    status: 'Archive',
    collection: 'archive',
    shelf: 'archive',
    price: card.price || 'Not for sale',
    summary: card.summary || '',
    loreTeaser: card.loreTeaser || '',
    aliases: place.aliases || [],
    addressSearch: place.address_search || [],
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    images: img ? [{ src: img, url: img, rights: 'illustration', image_type: 'illustration', caption: card.image_caption || 'Illustration, not a photograph' }] : [],
  };
  const l = normalize(raw);
  // Owner-only family file: the illustration plate is kept (it is a drawing, not a photo of the house),
  // and the map shows a neighborhood area circle, never an exact pin.
  l.ownerPrivate = true;
  l.ownerRow = row;
  l.privateBadge = OWNER_BADGE;
  if (img) l.images = raw.images;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    l.lat = lat; l.lon = lon;
    l.areaOnly = true; l.privateHome = true;
    l.privacyRadiusM = 402; l.radiusM = 402; l.circle_mi = 0.5;
    l.geo_precision = 'neighborhood'; l.areaPrecision = 'neighborhood';
  }
  l.searchOnly = false;
  return l;
}

function removeMerged(feed) {
  if (!state.ids.size) return;
  const drop = (arr) => (arr || []).filter((l) => !state.ids.has(l.id));
  feed.theArchive = drop(feed.theArchive);
  feed.listings = drop(feed.listings);
  feed.catalog = drop(feed.catalog);
  feed.archive = drop(feed.archive);
  for (const id of state.ids) feed.byId.delete(id);
  feed.ownerPrivate = [];
  state.ids = new Set();
}

// Loads (or reloads after a sign-in / sign-out) the owner-only records and merges them into the
// in-memory Archive shelf and id map. Returns true when the merged set changed.
export async function syncOwnerPrivate(feed) {
  const { uid, rows, sb } = await fetchRows();
  const before = [...state.ids].sort().join('|');
  removeMerged(feed);
  state.uid = uid;
  state.rows = rows;
  state.listings = [];
  if (rows.length) {
    for (const row of rows) {
      const img = await signedImage(sb, row.card);
      const l = toListing(row, img);
      if (!l.id || feed.byId.has(l.id)) continue;
      state.listings.push(l);
      state.ids.add(l.id);
      feed.byId.set(l.id, l);
    }
    feed.theArchive = [...state.listings, ...(feed.theArchive || [])];
    feed.ownerPrivate = [...state.listings];
  }
  return before !== [...state.ids].sort().join('|');
}

export const ownerPrivateListings = () => state.listings;
export const ownerPrivateRow = (id) => state.rows.find((r) => r.id === id) || null;
export async function ownerPrivateImage(id) {
  const row = ownerPrivateRow(id);
  if (!row) return '';
  const sb = await client();
  return sb ? signedImage(sb, row.card) : '';
}
export function ownerPrivateMatches(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return [];
  const words = t.split(/\s+/).filter(Boolean);
  return state.listings.filter((l) => {
    const hay = [l.name, l.place, l.facts, l.preview?.summary, l.preview?.teaser, ...(l.aliases || []), ...(l.addressSearch || []), String(l.id).replace(/-/g, ' ')].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
