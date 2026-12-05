// Deep-link sharing for a listing, Archive place, Trails stop or dossier (t432u).
// Facebook and other crawlers ignore the hash in a URL, so we share a static
// /s/<slug>/ page (og tags + noindex) that redirects into the app.

export function shareSlug(id) {
  return String(id || '').replace(/:/g, '--');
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

export function shareUrl(id) {
  const slug = shareSlug(id);
  if (!slug) return appBase();
  return appBase() + 's/' + encodeURIComponent(slug) + '/';
}

// Share the place's /s/ link with its name as the text. navigator.share when the
// device has a share sheet; otherwise copy the URL and return 'copied'.
export async function sharePlace({ id, name } = {}) {
  const title = name ? `${name} · Twisted Deeds` : 'Twisted Deeds';
  const url = shareUrl(id);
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
