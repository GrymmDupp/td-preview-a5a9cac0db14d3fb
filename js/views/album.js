// #/album/<city-slug>: one shared page for a city's photo album (t369u). Lightweight: static JSON + lazy images.
// t399u: album items may be short videos (type:"video", poster, src mp4). No autoplay.
import { html } from '../util.js';
import { loadAlbums, albumBySlug } from '../albums.js';
import { loadDossierIndex, dossierEntry } from '../dossiers.js';

const cred = (J, p, g) => p.credit || (g && g.credit) || J.credit;
const tally = (items) => {
  const vids = items.filter((p) => p.type === 'video').length;
  const photos = items.length - vids;
  const bits = [];
  if (photos) bits.push(`${photos} photo${photos === 1 ? '' : 's'}`);
  if (vids) bits.push(`${vids} clip${vids === 1 ? '' : 's'}`);
  return bits.join(' · ') || '0 photos';
};
const fig = (J, p, g) => p.type === 'video'
  ? html`<figure class="dz-fig dz-vid">
      <video controls playsinline preload="none" poster="${p.poster}" width="${p.w}" height="${p.h}">
        <source src="${p.src}" type="video/mp4">
      </video>
      <figcaption>${p.caption}<br><span class="dz-cred">${cred(J, p, g)} · ${p.year}</span></figcaption>
    </figure>`
  : html`<figure class="dz-fig"><img src="${p.src}" alt="${p.caption}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async">
      <figcaption>${p.caption}<br><span class="dz-cred">${cred(J, p, g)} · ${p.year}</span></figcaption></figure>`;

export async function album(ctx, q, slug) {
  slug = decodeURIComponent(slug || '');
  const J = await loadAlbums(); await loadDossierIndex();
  const a = albumBySlug(slug);
  if (!a) return html`<div class="empty-state"><h1>No album here yet</h1><p>We haven't put together photos for that place.</p><p><a class="btn" href="#/archive">The Archive</a></p></div>`;
  document.title = `${a.name} · Photo album · ${ctx.config.siteName}`;
  const ds = (a.dossiers || []).map((id) => dossierEntry(id)).filter(Boolean);
  return html`<nav class="crumbs"><a href="#/archive">The Archive</a> › Photo album</nav>
  <article class="dossier album">
    <header class="dz-head"><p class="dz-kicker">Twisted History Tours photo album</p><h1>${a.name}</h1><p class="muted">${tally(a.photos)} · ${a.years.join(', ')}</p></header>
    <p class="dz-lede">${a.blurb}</p>
    ${ds.length ? html`<section class="dz-sec"><h2>Research dossiers from here</h2><ul class="alb-links">${ds.map((e) => html`<li><a href="#/dossier/${encodeURIComponent(e.id)}">${e.name}</a></li>`)}</ul></section>` : ''}
    ${(a.groups || []).length ? a.groups.map((g) => {
      const items = a.photos.filter((p) => p.g === g.id);
      return html`<section class="dz-sec alb-group" id="g-${g.id}"><h2>${g.name}</h2><p class="muted small">${g.place} · ${tally(items)} · ${g.year}</p><p>${g.blurb}</p>${g.dossier && dossierEntry(g.dossier) ? html`<p><a class="btn sm" href="#/dossier/${encodeURIComponent(g.dossier)}">Research dossier</a></p>` : ''}
      <div class="dz-gal alb-gal">${items.map((p) => fig(J, p, g))}</div></section>`;
    })
      : html`<section class="dz-sec"><h2>Photographs</h2><div class="dz-gal alb-gal">${a.photos.map((p) => fig(J, p, a))}</div></section>`}
    <p class="small muted">${a.license || J.license}. Strangers’ faces, license plates and private homes are cropped or left out. Year of visit only. <a href="#/map?albums=1&focusAlbum=${encodeURIComponent(a.slug)}">Show on the map</a></p>
  </article>`;
}
