// Community photos (t369u): signed-in travelers add their own photos to a listing or archive entry.
// Each photo is re-drawn on a canvas before upload (EXIF and GPS are gone), capped in size, and sent
// to the Keeper's Desk as a 'community_photo' submission. Nothing is public until a keeper approves it.
// A photo hangs on its listing only: it never carries a location and never adds a pin. On a private
// home the photos stay in the gallery and are never shown on the map card.
import { compressImage } from './capture.js';
import { isPrivateHome } from './privacy.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX_FILES = 6, MAX_IN = 30 * 1024 * 1024, MAX_OUT = 4 * 1024 * 1024;
let H = { getCtx: () => null, rerender: () => {}, toast: (m) => console.warn(m) };
let countsP = null, countsAt = 0;

export const GUIDANCE = `<ul class="cph-rules">
  <li><b>Public vantage only.</b> The street, the sidewalk, a public road or open public grounds. Never the porch.</li>
  <li><b>No trespassing.</b> No fences climbed, no gates opened, no lenses pressed to windows.</li>
  <li><b>No faces of strangers, no license plates, no occupants.</b> Crop them out before you send.</li>
  <li><b>Your own photos only.</b> Nothing copied from a listing, a news site or someone else's feed.</li></ul>`;

export function initCommunityPhotos(hooks) {
  H = { ...H, ...hooks };
  injectCss();
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cphoto]');
    if (!b) return;
    e.preventDefault(); openUpload(b.dataset.cphoto);
  });
}

// listing_id -> approved count. Cached for five minutes.
export function communityCounts(ctx, fresh = false) {
  if (!ctx?.be?.communityPhotoCounts) return Promise.resolve(new Map());
  if (!countsP || fresh || Date.now() - countsAt > 300000) { countsAt = Date.now(); countsP = ctx.be.communityPhotoCounts().catch(() => new Map()); }
  return countsP;
}

const fig = (p) => `<figure class="cph-item${p.status && p.status !== 'approved' ? ' cph-' + esc(p.status) : ''}">
  ${p.src ? `<a href="${esc(p.src)}" target="_blank" rel="noopener"><img src="${esc(p.src)}" alt="${esc(p.caption || 'Community photo')}" loading="lazy"></a>` : '<div class="cph-missing">photo</div>'}
  <figcaption>${p.caption ? `<span class="cap">${esc(p.caption)}</span>` : ''}
  <span class="cph-cred">Photo: ${esc(p.credit || 'you')}${p.year_visited ? ` · visited ${esc(p.year_visited)}` : ''}</span>
  ${p.status === 'pending' ? '<span class="cph-state">Waiting at the Keeper’s Desk. Only you can see it.</span>' : ''}
  ${p.status === 'rejected' ? `<span class="cph-state">Turned away by a keeper${p.mod_note ? `: ${esc(p.mod_note)}` : '.'} Only you can see this.</span>` : ''}</figcaption></figure>`;

// Gallery section for a listing page or a dossier.
export function communityGalleryHtml(l, data) {
  const approved = data?.approved || [], mine = data?.mine || [];
  const priv = isPrivateHome(l);
  return `<section class="cph" id="community-photos"><h2>Community photos <small class="muted">${approved.length}</small></h2>
    <p class="muted small">What travelers brought back from ${esc(l.name)}, taken from public ground and approved by a keeper.${priv ? ' This is a private home: these photos live in this gallery only and never put a pin on the house.' : ''}</p>
    ${approved.length || mine.length ? `<div class="cph-grid">${mine.map(fig).join('')}${approved.map(fig).join('')}</div>` : '<p class="cph-empty">No one has brought back a photo of this place yet.</p>'}
    <p><button class="btn" type="button" data-cphoto="${esc(l.id)}">Add your photos</button></p></section>`;
}

// Map card strip (never for a private home).
export async function fillMapCard(ctx, l, el) {
  if (!el || !ctx?.be?.listCommunityPhotos) return;
  const counts = await communityCounts(ctx);
  const n = counts.get(l.id) || 0;
  if (!n) return;
  if (isPrivateHome(l)) { el.innerHTML = `<p class="small muted">📷 ${n} community ${n === 1 ? 'photo' : 'photos'} in the <a href="#/l/${encodeURIComponent(l.id)}">gallery</a>. Private home: never on the map.</p>`; return; }
  const d = await ctx.be.listCommunityPhotos(l.id).catch(() => null);
  const rows = (d?.approved || []).slice(0, 4);
  if (!rows.length) return;
  el.innerHTML = `<div class="cph-strip">${rows.map((p) => `<a href="#/l/${encodeURIComponent(l.id)}#community-photos" title="${esc(p.caption || '')}"><img src="${esc(p.src)}" alt="${esc(p.caption || 'Community photo')}" loading="lazy"></a>`).join('')}</div>
    <p class="small muted cph-cred">Photo: ${esc([...new Set(rows.map((p) => p.credit))].join(', '))}${n > rows.length ? ` · ${n} in the gallery` : ''}</p>`;
}

function findPlace(ctx, id) { return ctx.feed.byId.get(id) || (ctx.feed.theArchive || []).find((x) => x.id === id); }

function openUpload(id) {
  const ctx = H.getCtx(); if (!ctx) return;
  const l = findPlace(ctx, id); if (!l) return;
  document.getElementById('cph-dlg')?.remove();
  const d = document.createElement('dialog'); d.id = 'cph-dlg'; d.className = 'cph-dlg';
  const yr = new Date().getFullYear();
  d.innerHTML = !ctx.me ? `<div class="cph-sheet"><button class="cph-x" type="button" aria-label="Close" data-cph-close>×</button><h2>Add your photos</h2><p>Sign in to bring back photos of ${esc(l.name)}.</p><button class="btn" type="button" data-signin data-cph-close>Sign in</button></div>`
  : `<form class="cph-sheet form" method="dialog"><button class="cph-x" type="button" aria-label="Close" data-cph-close>×</button>
    <h2>Add your photos</h2><p class="muted small">For <b>${esc(l.name)}</b>, ${esc(l.place || '')}.</p>
    ${isPrivateHome(l) ? '<p class="cph-priv small">Someone lives here. Your photos will hang in the gallery only and never put a pin on the house.</p>' : ''}
    <label>Photos (up to ${MAX_FILES}; JPG, PNG or WEBP)<input type="file" name="files" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple required></label>
    <div class="cph-thumbs" data-cph-thumbs></div>
    <label>Caption<textarea name="caption" rows="2" required minlength="3" maxlength="500" placeholder="What the lens caught, and from where you stood."></textarea></label>
    <label>Year visited (optional)<input name="year" type="number" inputmode="numeric" min="1900" max="${yr}" placeholder="${yr}"></label>
    <section class="cph-guide"><h3>Before you send</h3>${GUIDANCE}</section>
    <label class="check"><input type="checkbox" name="ok" required> <span>I took these myself from public ground, and they follow the rules above. Twisted Deeds may show them with my display name.</span></label>
    <p class="small muted">Location data is stripped on your device before upload. Every photo waits at the Keeper’s Desk until a keeper approves it. An approved photo earns 15 points, up to five per place (10 approved contributions a day). Rejections earn none.</p>
    <p class="cph-status small" data-cph-status aria-live="polite"></p>
    <button class="btn" type="submit">Send for review</button></form>`;
  document.body.appendChild(d);
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-cph-close]')) d.close(); });
  d.addEventListener('close', () => d.remove());
  const f = d.querySelector('form');
  if (f) {
    const inp = f.querySelector('input[type=file]'), th = f.querySelector('[data-cph-thumbs]');
    inp.onchange = () => { th.innerHTML = [...inp.files].slice(0, MAX_FILES).map((x) => `<img src="${URL.createObjectURL(x)}" alt="">`).join(''); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const st = f.querySelector('[data-cph-status]'), btn = f.querySelector('button[type=submit]');
      const files = [...inp.files];
      const caption = f.caption.value.trim(), year = f.year.value.trim();
      if (files.length > MAX_FILES) { st.textContent = `Six photos at a time, at most.`; return; }
      if (year && !(+year >= 1900 && +year <= yr)) { st.textContent = 'That year looks wrong.'; return; }
      btn.disabled = true; let sent = 0; const fails = [];
      for (const [i, file] of files.entries()) {
        st.textContent = `Developing photo ${i + 1} of ${files.length}…`;
        try {
          if (!/^image\//.test(file.type || 'image/')) throw new Error('not an image');
          if (file.size > MAX_IN) throw new Error('larger than 30 MB');
          const clean = await compressImage(file);
          if (!clean) throw new Error('not an image');
          if (clean.size > MAX_OUT) throw new Error('still too large after shrinking');
          await ctx.be.createCommunityPhoto({ listing_id: l.id, file: clean, caption, year_visited: year || null });
          sent++;
        } catch (x) { fails.push(`${file.name || 'photo ' + (i + 1)}: ${x.message}`); }
      }
      btn.disabled = false;
      if (sent && !fails.length) { d.close(); H.toast(`${sent} ${sent === 1 ? 'photo' : 'photos'} sent to the Keeper’s Desk. Only you can see ${sent === 1 ? 'it' : 'them'} until approved.`); H.rerender(); }
      else st.textContent = `${sent ? `${sent} sent. ` : ''}Not sent: ${fails.join('; ')}`;
    };
  }
  d.showModal();
}

function injectCss() {
  if (document.getElementById('cph-css')) return;
  const s = document.createElement('style'); s.id = 'cph-css';
  s.textContent = `.cph{margin:1.5rem 0}.cph-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:.6rem 0}
.cph-item{margin:0;background:#141413;border:1px solid #3a3733;border-radius:8px;overflow:hidden}.cph-item img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.cph-item figcaption{padding:6px 8px;font-size:.82rem;display:flex;flex-direction:column;gap:2px}.cph-cred{color:#a19d95;font-size:.78rem}
.cph-state{color:#e6c352;font-size:.76rem}.cph-pending,.cph-rejected{opacity:.8;border-style:dashed}.cph-empty{color:#a19d95;font-style:italic}
.cph-strip{display:flex;gap:4px;margin:6px 0 2px}.cph-strip img{width:64px;height:48px;object-fit:cover;border-radius:4px;border:1px solid #4a4a47}
.cph-dlg{border:0;padding:0;background:transparent;max-width:min(560px,96vw);width:100%}.cph-dlg::backdrop{background:rgba(8,6,6,.75)}
.cph-sheet{position:relative;background:#141413;color:#f2efe8;border:1px solid #c9a227;border-radius:14px;padding:18px;max-height:90dvh;overflow:auto}
.cph-sheet h2{margin-top:0;font-family:"IM Fell English SC","Cinzel",Georgia,serif;color:#e6c352}
.cph-x{position:absolute;top:8px;right:8px;width:40px;height:40px;border-radius:50%;border:1px solid #4a4a47;background:#0008;color:#f2efe8;font-size:22px;cursor:pointer}
.cph-thumbs{display:flex;gap:6px;flex-wrap:wrap}.cph-thumbs img{width:64px;height:64px;object-fit:cover;border-radius:6px}
.cph-guide{border-left:3px solid #8b1a1a;padding:4px 10px;margin:10px 0;background:#1d1716}.cph-guide h3{margin:.2rem 0;font-size:1rem}.cph-rules{margin:.2rem 0 .4rem 1rem;padding:0;font-size:.85rem}
.cph-priv{border:1px dashed #a19d95;padding:6px 8px;border-radius:6px}.cph-status{color:#e6c352;min-height:1em}
.mc-cph:empty{display:none}`;
  document.head.appendChild(s);
}
