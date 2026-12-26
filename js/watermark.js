// Twysted Deeds passport-stamp watermark for approved community and field photos (2026-12-25).
// The stamp (assets/td-passport-stamp.png: TD monogram, "Twysted Deeds" arc, "Passport Archive", antique brass,
// vellum and oxblood on a dark disc) is baked into the image itself when a keeper approves it, and the watermarked
// copy is stored beside the original (the original is kept). Photos whose stored path ends in "-tdwm.jpg" carry the
// baked stamp. Any approved photo that is not baked yet gets the same stamp as a CSS overlay, so nothing public
// shows unmarked.

export const WM_SUFFIX = '-tdwm.jpg';
export const STAMP_URL = new URL('../assets/td-passport-stamp.png', import.meta.url).href;
export const isBaked = (path) => /-tdwm\.jpe?g$/i.test(String(path || ''));

let stampP = null;
function loadStamp() {
  if (!stampP) stampP = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('stamp failed to load')); i.src = STAMP_URL; });
  return stampP;
}
function loadBlob(blob) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(blob);
    const i = new Image();
    i.onload = () => { URL.revokeObjectURL(url); res(i); };
    i.onerror = () => { URL.revokeObjectURL(url); rej(new Error('photo could not be read')); };
    i.src = url;
  });
}

// Returns a JPEG Blob of the photo with the stamp in the bottom-right corner.
export async function watermarkBlob(blob, { opacity = 0.88 } = {}) {
  const [img, stamp] = await Promise.all([loadBlob(blob), loadStamp()]);
  const W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H) throw new Error('photo has no size');
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const s = Math.max(72, Math.round(Math.min(W, H) * 0.22));
  const m = Math.round(Math.min(W, H) * 0.03);
  g.save(); g.globalAlpha = opacity;
  g.drawImage(stamp, W - s - m, H - s - m, Math.min(s, W - m), Math.min(s, H - m));
  g.restore();
  const out = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
  if (!out) throw new Error('watermark could not be drawn');
  return out;
}

export function watermarkedPath(path) {
  const p = String(path || '');
  return p.replace(/\.[a-z0-9]+$/i, '') + WM_SUFFIX;
}

// ---- CSS overlay fallback for photos that are not baked yet.
const SEL = '.cph-item, .cph-strip a, .td-fr-item, figure.community, .media-card, .sc-frame, .mod-img-link, .ph';
function mark(img) {
  if (!(img instanceof HTMLImageElement) || img.dataset.tdwm) return;
  const src = img.getAttribute('src') || '';
  if (!/\/contributions\//.test(src) || /\/seals\//.test(src)) return;
  img.dataset.tdwm = '1';
  if (/-tdwm\.jpe?g/i.test(decodeURIComponent(src))) return;   // already baked in
  const host = img.closest(SEL) || img.parentElement;
  if (!host) return;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const o = document.createElement('img');
  o.className = 'td-wm'; o.src = STAMP_URL; o.alt = ''; o.setAttribute('aria-hidden', 'true');
  // place over the image box, not the figure caption
  const put = () => {
    const hr = host.getBoundingClientRect(), ir = img.getBoundingClientRect();
    if (!ir.width) return;
    const sz = Math.max(40, Math.round(Math.min(ir.width, ir.height) * 0.22)), m = Math.round(Math.min(ir.width, ir.height) * 0.03);
    o.style.width = sz + 'px'; o.style.height = sz + 'px';
    o.style.left = (ir.right - hr.left - sz - m) + 'px'; o.style.top = (ir.bottom - hr.top - sz - m) + 'px';
  };
  host.appendChild(o);
  if (img.complete) put(); else img.addEventListener('load', put, { once: true });
  if (window.ResizeObserver) new ResizeObserver(put).observe(img);
}
function scan(root) {
  if (root instanceof HTMLImageElement) mark(root);
  (root.querySelectorAll ? root.querySelectorAll('img') : []).forEach(mark);
}
export function watchWatermarks() {
  if (typeof document === 'undefined' || document.getElementById('td-wm-css')) return;
  const st = document.createElement('style'); st.id = 'td-wm-css';
  st.textContent = '.td-wm{position:absolute;pointer-events:none;object-fit:contain!important;padding:0!important;margin:0!important;border:0!important;background:none!important;box-sizing:border-box;aspect-ratio:auto;'
    + 'opacity:.9;z-index:2;filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))}';
  document.head.appendChild(st);
  scan(document);
  new MutationObserver((recs) => { for (const r of recs) { r.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); }); if (r.type === 'attributes' && r.target instanceof HTMLImageElement) { delete r.target.dataset.tdwm; r.target.parentElement?.querySelectorAll(':scope > .td-wm').forEach((x) => x.remove()); mark(r.target); } } })
    .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
}
