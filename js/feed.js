// Loads the public listings feed and normalizes each listing. Tolerant by design:
// missing fields get defaults, unknown grades/layers/statuses get neutral labels,
// unknown keys are kept on the object and otherwise ignored.
import { CONFIG } from './config.js';
import { gradeInfo, layerInfo, GRADES, LAYERS } from './taxonomy.js';
import { applyArchivePrivacy } from './privacy.js';

const SEEN_KEY = 'td-feed-seen-v1';     // last price/status this browser saw, per listing
const EVENTS_KEY = 'td-feed-events-v1'; // detected changes (price, status, new)

// Default catalog = for-sale leads only (Active + Pending). Sold, Off market, Stale and any other
// status stay viewable in the Sold & Off market archive (#/archive) and by direct link.
export const OPEN_STATUSES = ['Active', 'Pending'];
export const isOpen = (l) => OPEN_STATUSES.includes(l?.status);
// The Archive shelf (2026-11-16): verified dark-history places that are NOT for sale (haunted TV leads, sold listings that moved here).
// A separate collection like Heritage Homes: feed/archive.json, advertised by the core envelope as archive: {count, url} once it has records.
// It is NOT the "Sold & Off market" list (feed.archive): those are former listings that never moved to the shelf.
export const isArchiveShelf = (l) => l?.shelf === 'archive';
export const isArchived = (l) => !!l && !isOpen(l) && !isArchiveShelf(l);

// listings/catalog/archive = CORE only (Twisted Deeds + Strong Stories). Heritage Homes are a separate
// collection: feed.heritage = heritage-only listings (feed/heritage.json) + core listings that also qualify.
// byId holds both, so listing pages and unlocks work for every id.
export const feed = { meta: null, listings: [], catalog: [], archive: [], theArchive: [], heritage: [], byId: new Map(), source: '', events: [], fullLocal: new Map() };

// ---- access split: FREE PREVIEW vs FULL FILE
// Feed schema v3 (2026-10-30) is preview-only: summary, loreTeaser, basic facts and
// cleared sample images. Full files never come from the public feed:
//  - Supabase mode: from the RLS-gated listing_full table (backend/supabase.js).
//  - Local preview mode: from data/listings_full.local.json, a private copy of
//    _build/listings_full.json that is git-ignored and only fetched when the site
//    runs on localhost (see loadFullLocal below). Never deploy that file.
// splitAccess() below is kept only for older v2 feeds/snapshots that still carry
// full text: it derives the preview and strips the full text off the listing.
export function sentences(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t) return [];
  return t.split(/(?<!\b(?:v|Sr|Jr|Dr|St|Mr|Mrs|Mt|Co|No|Gov|Gen|Bros|[A-Z])\.)(?<=[.!?])\s+(?=[A-Z"“(])/);
}
const cut = (t, n) => { t = String(t || '').trim(); return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:–-]+$/, '') + '…'; };
const LORE_RE = /ghost|haunt|legend|lore|spirit|apparition|said to|reported|rumou?r|curse|myth|tale|claim/i;
const FULL_KEYS = ['hook', 'story', 'history', 'citation', 'citations', 'notes', 'photo', 'sources', 'links', 'timeline', 'ownershipChain', 'storyFields', 'dossier_md'];
const FULL_EXTRA = ['sources', 'links', 'architecturalNotes', 'vacancyYears', 'folkloreType', 'failureReason', 'ownershipChainSummary', 'significanceNote', 'masterSheet'];
const isLocalHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);

// One listing_full row (DB shape, also the shape of listings_full.json) -> the
// shape the full-file view renders. Shared by both backends.
export function fullFromRow(row, listing) {
  const sf = row.story_fields || {};
  return {
    story: row.story || '', history: row.history || '', citation: row.citations || '',
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
    lore: String(row.lore || '').split('\n').map((x) => x.trim()).filter(Boolean),
    ownershipChain: row.ownership_chain || '',
    storyFields: { architecturalNotes: sf.architectural_notes, vacancyYears: sf.vacancy_years, failureReason: sf.failure_reason, significanceNote: sf.significance },
    sources: Array.isArray(row.sources) ? row.sources : [], references: [],
    dossier: row.dossier_md || !!listing?.dossier,
    dossier_md: row.dossier_md || '',
    is_public_venue: row.is_public_venue === true,
  };
}

function splitAccess(l) {
  const hookS = sentences(l.hook), storyS = sentences(l.story);
  const summary = cut(hookS[0] || storyS[0] || '', 240);
  let teaser = '';
  if (l.extra.folkloreType) teaser = 'Lore: ' + cut(l.extra.folkloreType, 160);
  else teaser = cut(storyS.find((s) => LORE_RE.test(s)) || (l.tier === 2 ? hookS[1] : '') || storyS.find((s) => !summary.startsWith(s.slice(0, 30))) || '', 160);
  const full = {
    story: [l.hook, l.story].filter(Boolean).join('\n\n'), history: l.history || '', citation: l.citation || '',
    lore: [l.extra.folkloreType, ...[...hookS, ...storyS].filter((s) => LORE_RE.test(s))].filter(Boolean),
    storyFields: { architecturalNotes: l.extra.architecturalNotes, vacancyYears: l.extra.vacancyYears, failureReason: l.extra.failureReason, significanceNote: l.extra.significanceNote },
    ownershipChain: l.extra.ownershipChainSummary || '',
    sources: [...(l.extra.sources || []), ...(l.extra.links || [])], references: l.images.filter((i) => i.rights === 'reference'),
    dossier: !!l.dossier,
  };
  full.timeline = [...new Set([...hookS, ...storyS, ...sentences(l.history), ...sentences(full.ownershipChain)])]
    .map((s) => ({ year: +(s.match(/\b(1[6-9]\d\d|20[0-2]\d)\b/) || [])[1], text: s })).filter((x) => x.year).sort((a, b) => a.year - b.year).slice(0, 14);
  for (const k of FULL_KEYS) delete l[k];
  for (const k of FULL_EXTRA) delete l.extra[k];
  l.images = l.images.filter((i) => i.rights !== 'reference');   // broker/press photo pages are sources, not preview photos
  l.preview = { summary, teaser };
  return full;
}

export function parsePrice(text) {
  const t = String(text || '');
  const m = t.match(/\$\s*([\d,.]+)\s*(m|million|k)?/i);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/,/g, ''));
  if (isNaN(n)) return null;
  const u = (m[2] || '').toLowerCase();
  if (u === 'm' || u === 'million') n *= 1e6; else if (u === 'k') n *= 1e3;
  return Math.round(n);
}

function deriveTier(l) {
  const t = Number(l.tier);
  if (t === 1 || t === 2) return t;
  if (t === 3 || l.collection === 'heritage') return 3;   // Heritage Homes: separate collection, never core
  if (GRADES[l.grade]) return GRADES[l.grade].tier;
  if (l.grade == null && LAYERS[l.layer]) return LAYERS[l.layer].tier;
  return 2; // unknown grade: neutral, never outranks tier 1 (Twisted Deed)
}

// Public-text guard (display only; the published feed is NOT edited). A few preview lines in the feed are
// working notes ("listed this morning", "The sheet prints ...") or were cut mid-name at an initial ("where J.L.").
// Visitors never see those: the line is dropped and the page falls back to the lore teaser or nothing.
const NOTE_RE = /\b(this morning|the sheet|still listed|unconfirmed)\b/i;
const CUT_RE = /\b[A-Z]\.$/;
export const publicLine = (s) => { s = String(s || '').trim(); return !s || NOTE_RE.test(s) || CUT_RE.test(s) ? '' : s; };
const publicName = (s) => String(s || '').replace(/\s*\([^)]*\b(unconfirmed|unverified|match)\b[^)]*\)\s*$/i, '').trim() || String(s || '');
const publicFacts = (s) => String(s || '').split('·').map((x) => x.trim()).filter((x) => x && !/\bunconfirmed\b|^(sheet|copy)\b/i.test(x)).join(' · ');

export function normalize(raw) {
  const l = { ...raw };
  l.id = String(l.id || '').trim();
  l.name = publicName(l.name) || 'Untitled property';
  if (l.facts) l.facts = publicFacts(l.facts);
  l.place = l.place || '';
  const st = (l.place.match(/,\s*([A-Z]{2})\s*$/) || [])[1] || '';
  l.state = st;
  l.city = l.place.split(',')[0]?.trim() || '';
  l.tier = deriveTier(l);
  l.heritage = cleanHeritage(raw.heritage);
  l.collection = raw.collection === 'heritage' || l.tier === 3 ? 'heritage' : raw.collection === 'archive' ? 'archive' : 'core';
  if (l.collection === 'heritage') l.tier = 3;
  l.gradeI = l.tier === 2 && !GRADES[l.grade] ? { ...gradeInfo('story'), label: 'Story' } : gradeInfo(l.grade);
  l.layerI = layerInfo(l.layer || 'record');
  l.priceNum = parsePrice(l.price);
  l.auction = /bid|auction|opening/i.test(l.price || '');
  l.status = l.status || 'Active';
  l.shelf = l.collection === 'archive' || raw.shelf === 'archive' || l.status === 'Archive' ? 'archive' : 'sale';
  l.media = cleanMedia(raw.media);
  l.crewFeatured = raw.crew_featured === true || raw.crewFeatured === true;
  l.roadOnly = raw.roadOnly === true || raw.public_road_only === true;
  l.privateHome = raw.private_home === true || raw.privateHome === true;
  if (raw.area || raw.areaLabel) l.areaLabel = raw.area || raw.areaLabel;
  l.images = Array.isArray(l.images) ? l.images.filter((i) => i && typeof i === 'object') : [];
  l.extra = l.extra && typeof l.extra === 'object' ? l.extra : {};
  l.priority = Number.isFinite(+l.priority) ? +l.priority : 50;
  l.lat = Number.isFinite(+l.lat) && l.lat !== null && l.lat !== '' ? +l.lat : null;
  l.lon = Number.isFinite(+l.lon) && l.lon !== null && l.lon !== '' ? +l.lon : null;
  const yr = String(l.facts || '').match(/built\s*(?:c\.\s*)?(\d{4})/i) || String(l.name).match(/\b(1[6-9]\d\d)\b/);
  l.year = yr ? +yr[1] : null;
  l.storyCategory = l.storyCategory || l.extra.storyCategory || '';
  // addedAt = first date this id appeared in the published feed (feed-repo/baseline/added_at.json).
  // Older feeds/snapshots without it fall back to 'logged' (Master Sheet date logged).
  l.addedAt = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.addedAt || '')) ? raw.addedAt : (/^\d{4}-\d{2}-\d{2}$/.test(String(l.logged || '')) ? l.logged : '');
  l.hasStoryFields = !!(l.extra.architecturalNotes || l.extra.ownershipChainSummary || l.extra.folkloreType);
  if ('summary' in raw || 'loreTeaser' in raw) {            // schema v3: preview only
    l.preview = { summary: publicLine(l.summary), teaser: publicLine(l.loreTeaser) };
    for (const k of FULL_KEYS) delete l[k];                  // defensive: never keep locked text on the listing
    for (const k of FULL_EXTRA) delete l.extra[k];
  } else {                                                   // legacy v2 feed/snapshot
    const full = splitAccess(l);
    if (CONFIG.backend !== 'supabase' && isLocalHost()) feed.fullLocal.set(l.id, full);
  }
  delete l.summary; delete l.loreTeaser; delete l.crew_featured;
  l.blurb = l.preview.summary;
  if (l.shelf === 'archive' || l.privateHome) applyArchivePrivacy(l);
  return l;
}

// Archive: "As seen on" credits. Credit only (show, network, season/episode, title, year, link to where to watch); never footage.
// Anything odd is dropped; links must be https and never a listing portal.
const PORTAL_RE = /zillow|redfin|realtor\.com|trulia|homes\.com|movoto|mls/i;
export function cleanMedia(list) {
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || typeof m !== 'object' || !String(m.show || '').trim()) continue;
    const num = (v) => { const n = parseInt(v, 10); return n > 0 && n < 5000 ? n : null; };
    const url = /^https:\/\//i.test(String(m.url || '')) && !PORTAL_RE.test(String(m.url)) ? String(m.url) : '';
    out.push({ show: String(m.show).trim().slice(0, 80), network: String(m.network || '').trim().slice(0, 60), season: num(m.season), episode: num(m.episode),
      title: String(m.title || '').trim().slice(0, 120), year: num(m.year), url });
  }
  return out;
}
// Defence in depth (the publisher enforces this too): a private home never shows a street
// address, an exact pin or photos of the house, whatever the feed says. See js/privacy.js
// (neighborhood circle when the pin is still precise; a town-area circle when only a town
// centroid was published).
// Optional Heritage Homes object: { tier, since, years, family?, structureType, sourceCount }. Anything odd -> null.
const H_TIERS = ['century', 'sesquicentennial', 'bicentennial'];
function cleanHeritage(h) {
  if (!h || typeof h !== 'object') return null;
  const since = parseInt(h.since, 10), years = parseInt(h.years, 10) || (since ? new Date().getFullYear() - since : NaN);
  if (!(years >= 100)) return null;
  const tier = H_TIERS.includes(h.tier) ? h.tier : years >= 200 ? 'bicentennial' : years >= 150 ? 'sesquicentennial' : 'century';
  return { tier, since: since || null, years, family: typeof h.family === 'string' ? h.family.slice(0, 60) : '',
    structureType: ['residence', 'farm', 'commercial'].includes(h.structureType) ? h.structureType : 'residence',
    sourceCount: parseInt(h.sourceCount, 10) || 0 };
}
export const isHeritageOnly = (l) => l?.collection === 'heritage';

// Tier 1 (Twisted Deed) first, always. Then the chosen key.
export function sortListings(list, key = 'featured') {
  const cmp = {
    featured: (a, b) => b.priority - a.priority,
    newest: (a, b) => String(b.addedAt).localeCompare(String(a.addedAt)) || b.priority - a.priority,
    priceAsc: (a, b) => (a.priceNum ?? 9e12) - (b.priceNum ?? 9e12),
    priceDesc: (a, b) => (b.priceNum ?? -1) - (a.priceNum ?? -1),
    name: (a, b) => a.name.localeCompare(b.name),
  }[key] || ((a, b) => b.priority - a.priority);
  const statusRank = (s) => (s === 'Active' ? 0 : s === 'Pending' ? 1 : 2);
  return [...list].sort((a, b) => a.tier - b.tier || statusRank(a.status) - statusRank(b.status) || cmp(a, b));
}

async function fetchJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

export async function loadFeed() {
  let data, source = 'live';
  try { data = await fetchJson(CONFIG.feedUrl); }
  catch (e) {
    console.warn('Live feed unavailable, using bundled snapshot', e);
    data = await fetchJson(CONFIG.feedFallback); source = 'snapshot';
  }
  const all = (Array.isArray(data?.listings) ? data.listings : [])
    .map(normalize).filter((l) => l.id);
  // Defensive: a heritage-only listing must never enter core counts, lists, the map or packs.
  const nonHeritage = all.filter((l) => !isHeritageOnly(l));
  const listings = nonHeritage.filter((l) => !isArchiveShelf(l));   // Archive records never enter core counts, lists, packs or ranks
  const shelf = [...new Map([...nonHeritage.filter(isArchiveShelf), ...(await loadArchiveShelf(data, source))].map((l) => [l.id, l])).values()];
  const hOnly = [...all.filter(isHeritageOnly), ...(await loadHeritage(data, source))];
  feed.meta = { version: data.version, schema_version: data.schema_version, generated_at: data.generated_at, count: listings.length, geo_attribution: data.geo_attribution, scouting: cleanScouting(data.scouting) };
  feed.listings = sortListings(listings);
  feed.theArchive = sortShelf(shelf);
  feed.byId = new Map([...hOnly, ...shelf, ...listings].map((l) => [l.id, l]));
  feed.heritage = sortHeritage([...new Map([...hOnly, ...listings.filter((l) => l.heritage)].map((l) => [l.id, l])).values()]);
  feed.catalog = feed.listings.filter(isOpen);
  feed.archive = feed.listings.filter(isArchived);
  feed.source = source;
  if (CONFIG.backend !== 'supabase') await loadFullLocal();
  detectChanges();
  return feed;
}

// Heritage Homes collection: feed/heritage.json, advertised by the core envelope as heritage: {count, url}
// only once it has listings. Missing/failed -> empty collection (the #/heritage page shows its empty state).
async function loadHeritage(data, source) {
  const h = data?.heritage;
  if (source !== 'live' || !h || !(h.count > 0) || !/^https:\/\/grymmdupp\.github\.io\//.test(String(h.url || ''))) return [];
  try {
    const d = await fetchJson(h.url);
    return (Array.isArray(d?.listings) ? d.listings : []).map((x) => normalize({ ...x, collection: 'heritage' })).filter((l) => l.id && l.heritage);
  } catch (e) { console.info('Heritage collection unavailable', e.message); return []; }
}
// The Archive shelf: feed/archive.json, advertised by the core envelope as archive: {count, url} only once it has records.
// Missing / failed -> an empty shelf (the #/archive page shows its glass-case empty state). Never invents anything.
async function loadArchiveShelf(data, source) {
  const a = data?.archive;
  if (source !== 'live' || !a || !(a.count > 0) || !/^https:\/\/grymmdupp\.github\.io\//.test(String(a.url || ''))) return [];
  try {
    const d = await fetchJson(a.url);
    return (Array.isArray(d?.listings) ? d.listings : []).map((x) => normalize({ ...x, collection: 'archive', shelf: 'archive' })).filter((l) => l.id);
  } catch (e) { console.info('Archive shelf unavailable', e.message); return []; }
}
// Crew-featured and TV-credited places first, then A to Z.
export function sortShelf(list) {
  return [...list].sort((a, b) => (b.crewFeatured - a.crewFeatured) || (b.media.length - a.media.length) || a.name.localeCompare(b.name));
}
// Oldest family tenure first; Active before Pending before anything else.
export function sortHeritage(list) {
  const statusRank = (s) => (s === 'Active' ? 0 : s === 'Pending' ? 1 : 2);
  return [...list].sort((a, b) => statusRank(a.status) - statusRank(b.status) || (b.heritage?.years || 0) - (a.heritage?.years || 0) || a.name.localeCompare(b.name));
}

// Local preview only: full files from the private, git-ignored local copy. Only
// fetched on localhost, so a stray deploy of the site folder cannot serve them
// through this code path (and the file must not be deployed at all).
async function loadFullLocal() {
  if (!isLocalHost() || !CONFIG.fullLocalUrl) return;
  try {
    const data = await fetchJson(CONFIG.fullLocalUrl);
    for (const row of data.files || []) {
      const l = feed.byId.get(row.listing_id); if (!l) continue;
      const f = fullFromRow(row, l);
      feed.fullLocal.set(l.id, f);
      l.hasStoryFields = !!(f.ownershipChain || Object.values(f.storyFields).some(Boolean));
    }
  } catch (e) { console.info('No local full files (data/listings_full.local.json); unlocked files will show as unavailable.', e.message); }
}

// Compare the feed against what this browser saw last time. Produces events for
// (no longer shown on the site; follows and the activity stream were removed). (In Supabase mode the same events should
// be produced server-side; not built.)
function detectChanges() {
  let seen = null, events = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null'); events = JSON.parse(localStorage.getItem(EVENTS_KEY) || '[]'); } catch {}
  const now = new Date().toISOString();
  if (seen && seen.listings) {
    for (const l of feed.listings) {
      const s = seen.listings[l.id];
      if (!s) { events.push({ id: `new:${l.id}:${feed.meta.version}`, type: 'new', listing_id: l.id, at: now, detected: true }); continue; }
      if (s.price !== l.price) {
        const drop = l.priceNum != null && s.priceNum != null && l.priceNum < s.priceNum;
        events.push({ id: `price:${l.id}:${l.price}`, type: drop ? 'price-drop' : 'price', listing_id: l.id, from: s.price, to: l.price, at: now, detected: true });
      }
      if (s.status !== l.status) events.push({ id: `status:${l.id}:${l.status}`, type: 'status', listing_id: l.id, from: s.status, to: l.status, at: now, detected: true });
    }
  }
  const map = {};
  for (const l of feed.listings) map[l.id] = { price: l.price, priceNum: l.priceNum, status: l.status };
  const uniq = [...new Map(events.map((e) => [e.id, e])).values()].slice(-300);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ version: feed.meta.version, at: now, listings: map }));
    localStorage.setItem(EVENTS_KEY, JSON.stringify(uniq));
  } catch {}
  feed.events = uniq;
}

// Preview helper: pretend the next feed changed a listing, so Grymm can see what
// a follower notification looks like. Writes only this browser's preview events.
export function simulateFeedChange(listingId) {
  const l = feed.byId.get(listingId); if (!l) return;
  const to = l.priceNum ? '$' + Math.round(l.priceNum * 0.92).toLocaleString('en-US') : l.price;
  const ev = { id: `sim:${l.id}:${Date.now()}`, type: 'price-drop', listing_id: l.id, from: l.price, to, at: new Date().toISOString(), simulated: true };
  feed.events.push(ev);
  try { localStorage.setItem(EVENTS_KEY, JSON.stringify(feed.events)); } catch {}
  return ev;
}

// ---- "New this week": ACTIVE listings first added to the feed in the last CONFIG.newDays days
// (today counts as day 0, so 7 = today and the six days before it). Content, not users.
const localDay = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
export function daysSince(ymd, now = new Date()) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return Infinity;
  return Math.round((localDay(now) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 864e5);
}
// Only Active listings count as new: Pending, Sold, Off market and Stale never get the New tag.
export const isNew = (l, now = new Date()) => { if (l?.status !== 'Active') return false; const d = daysSince(l.addedAt, now); return d >= 0 && d < CONFIG.newDays; };
export const newThisWeek = (list, now = new Date()) => sortListings(list.filter((l) => isNew(l, now)), 'newest');

// Scouting focus from the feed envelope: { focus: ['MI','OH'], label, since }. Optional.
function cleanScouting(s) {
  if (!s || typeof s !== 'object') return null;
  const focus = (Array.isArray(s.focus) ? s.focus : []).map((x) => String(x).trim().toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x));
  if (!focus.length) return null;
  return { focus, label: String(s.label || focus.join(' & ')).slice(0, 80), since: /^\d{4}-\d{2}-\d{2}$/.test(String(s.since || '')) ? s.since : '' };
}

// ---- "Recently updated": listings with community submissions APPROVED in the last
// CONFIG.newDays days. Only the fact and the kinds are used (never submission content), so
// preview viewers see "New community photos added", not what's in the locked file.
// updates: [{ listing_id, kinds: ['photo', ...], last_approved_at }] from backend.recentUpdates().
export function updatesMap(updates = [], now = new Date()) {
  const m = new Map();
  for (const u of updates || []) {
    if (!u?.listing_id || !feed.byId.has(u.listing_id)) continue;
    const t = new Date(u.last_approved_at); if (isNaN(t)) continue;
    const d = Math.round((localDay(now) - localDay(t)) / 864e5);
    if (!(d >= 0 && d < CONFIG.newDays)) continue;
    m.set(u.listing_id, { at: u.last_approved_at, kinds: [...new Set(u.kinds || [])] });
  }
  return m;
}
const KIND_PHRASE = { photo: 'community photos', lore: 'community lore', info: 'community research', link: 'community links' };
export const updateLine = (u) => {
  if (!u) return '';
  const k = u.kinds.filter((x) => KIND_PHRASE[x]);
  if (!k.length) return 'New community additions';
  const parts = k.map((x) => KIND_PHRASE[x].replace('community ', ''));
  return 'New community ' + (parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1)) + ' added';
};
export const displayableImages = (l) => (l.images || []).filter((i) => i && CONFIG.displayableRights.includes(i.rights) && /^https?:/.test(i.src || i.url || ''));
// Map-card image: feed photos first; if a public Archive row has none (e.g. Stinger Saloon),
// fall back to the dossier hero. Private homes never get a map photo.
export function mapCardImage(l, dossier) {
  if (!l || l.privateHome || l.private_home) return null;
  const i = displayableImages(l)[0];
  if (i) return i;
  const hero = dossier && dossier.hero;
  if (!hero || !hero.src) return null;
  const src = hero.src;
  return { src, url: src, caption: hero.caption || l.name, author: hero.author, license: hero.license, license_url: hero.license_url, source_url: hero.source_url, rights: 'permission', origin: hero.origin };
}

