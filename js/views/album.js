// #/album/<city-slug>: one shared page for a city's photo album (t369u). Lightweight: static JSON + lazy images.
import { html } from '../util.js';
import { loadAlbums, albumBySlug } from '../albums.js';
import { loadDossierIndex, dossierEntry } from '../dossiers.js';

export async function album(ctx, q, slug) {
  slug = decodeURIComponent(slug || '');
  const J = await loadAlbums(); await loadDossierIndex();
  const a = albumBySlug(slug);
  if (!a) return html`<div class="empty-state"><h1>No album here yet</h1><p>We haven't put together photos for that place.</p><p><a class="btn" href="#/archive">The Archive</a></p></div>`;
  document.title = `${a.name} · Photo album · ${ctx.config.siteName}`;
  const ds = (a.dossiers || []).map((id) => dossierEntry(id)).filter(Boolean);
  return html`<nav class="crumbs"><a href="#/archive">The Archive</a> › Photo album</nav>
  <article class="dossier album">
    <header class="dz-head"><p class="dz-kicker">Twisted History Tours photo album</p><h1>${a.name}</h1><p class="muted">${a.count} photos · ${a.years.join(', ')}</p></header>
    <p class="dz-lede">${a.blurb}</p>
    ${ds.length ? html`<section class="dz-sec"><h2>Research dossiers from here</h2><ul class="alb-links">${ds.map((e) => html`<li><a href="#/dossier/${encodeURIComponent(e.id)}">${e.name}</a></li>`)}</ul></section>` : ''}
    <section class="dz-sec"><h2>Photographs</h2><div class="dz-gal alb-gal">${a.photos.map((p) => html`<figure class="dz-fig"><img src="${p.src}" alt="${p.caption}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async">
      <figcaption>${p.caption}<br><span class="dz-cred">${J.credit} · ${p.year}</span></figcaption></figure>`)}</div></section>
    <p class="small muted">${J.license}. Faces, license plates and private homes are cropped or left out. Year of visit only. <a href="#/map?albums=1&focusAlbum=${encodeURIComponent(a.slug)}">Show on the map</a></p>
  </article>`;
}
