// Deep-link sharing for a listing, Archive place, Trails stop or dossier (t432u / t434u).
// Prefer a static /s/<slug>/ page (og tags + noindex) so Facebook can preview it.
// If that page is not built yet, fall back to our own in-app link — never an external site.
// Trails stops always share a Twisted Deeds URL (live/?stop=… or /s/…), never the venue's maps link.

export function shareSlug(id) {
  return String(id || '').replace(/:/g, '--');
}

export function isTrailId(id) {
  return String(id || '').startsWith('trail:');
}

// Origin + app folder, whether we are on the home page, /live/, /s/<id>/, or a file URL.
export function appBase() {
  let path = location.pathname || '/';
  const cut = path.search(/\/(live|s|passport|points|design-lab)(\/|$)/);
  if (cut >= 0) path = path.slice(0, cut);
  const last = path.split('/').pop() || '';
  if (/\.[a-zA-Z0-9]+$/.test(last)) path = path.replace(/\/[^/]+$/, '');
  if (!path.endsWith('/')) path += '/';
  return location.origin + path;
}

// In-app deep link: Trails open the live-map card; everything else opens the listing.
export function inAppUrl(id) {
  const base = appBase();
  if (!id) return base;
  if (isTrailId(id)) return base + 'live/?stop=' + encodeURIComponent(id);
  return base + '#/l/' + encodeURIComponent(id);
}

export function staticShareUrl(id) {
  const slug = shareSlug(id);
  if (!slug) return appBase();
  return appBase() + 's/' + encodeURIComponent(slug) + '/';
}

let shareIds = new Set();
let idsPromise = null;

export function loadShareIds() {
  if (!idsPromise) {
    idsPromise = fetch(appBase() + 's/ids.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : []))
      .then((a) => { shareIds = new Set(Array.isArray(a) ? a : []); return shareIds; })
      .catch(() => { shareIds = new Set(); return shareIds; });
  }
  return idsPromise;
}

export async function hasSharePage(id) {
  await loadShareIds();
  return shareIds.has(shareSlug(id));
}

// /s/<slug>/ when we have a preview page; otherwise our in-app deep link.
export async function shareUrl(id) {
  if (!id) return appBase();
  if (await hasSharePage(id)) return staticShareUrl(id);
  return inAppUrl(id);
}

// Share the place link with its name as the text. navigator.share when the
// device has a share sheet; otherwise copy the URL and return 'copied'.
export async function sharePlace({ id, name } = {}) {
  const title = name ? `${name} · Twisted Deeds` : 'Twisted Deeds';
  const url = await shareUrl(id);
  const payload = { title, text: name || title, url };
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (e) {
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return 'dismissed';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    try { window.prompt('Copy this link:', url); } catch { /* ignore */ }
    return 'prompt';
  }
}
