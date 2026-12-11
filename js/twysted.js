// Twysted History Tours: Sandusky, OH (t477u, t478u). ADMIN-ONLY ghost-tour research.
// Records live only in public.admin_project_records (strict RLS: admin_emails only) and are fetched
// through the admin_project_records_list RPC into memory. They are never merged into ctx.feed, the
// static feeds, search, share pages, counts, "Pulled at random" or This Week's Drive, never written to
// localStorage, and nothing here renders for visitors, standard users, or an admin in View as visitor.
import { html, raw, esc } from './util.js';
import { plate } from './components.js';
import { scrollShell, wordmark, rule } from './tome.js';

export const TWYSTED = { key: 'twysted_sandusky', label: 'Twysted History (Sandusky)', color: '#A6894A' };

export const twystedAdmin = (ctx) => !!(ctx && ctx.me && ctx.me.is_admin && !ctx.visitor && ctx.be && typeof ctx.be.adminProjectRecords === 'function');

let cache = null, cacheUid = null;
export async function twystedRecords(ctx) {
  if (!twystedAdmin(ctx)) { cache = null; cacheUid = null; return []; }
  if (cache && cacheUid === ctx.me.id) return cache;
  try { cache = await ctx.be.adminProjectRecords(TWYSTED.key); cacheUid = ctx.me.id; }
  catch { cache = null; cacheUid = null; return []; }
  return cache;
}

const asPlate = (r) => ({ id: r.id, name: r.name, kind: /cemetery/i.test(r.kind || '') ? 'church' : (r.kind === 'saloon' || r.kind === 'theater') ? 'commercial' : r.kind, city: r.town || 'Sandusky', state: r.state || 'OH', layerI: { color: TWYSTED.color } });
const basisCls = (b) => /lore/i.test(b || '') ? 'lore' : /oral|lead/i.test(b || '') ? 'lead' : 'doc';
const basisTag = (b) => html`<span class="tw-basis ${basisCls(b)}">${b || 'Documented record'}</span>`;
// Tour offerings (t491u-t493u): the five titled downtown walking tours + the Tales & Ales pub series.
export const OFFERINGS = [['downtown-dare', 'Downtown Dare'], ['brothels-bootleggers', 'Brothels & Bootleggers'], ['boats-bastards', 'Boats & Bastards'], ['ashes-alibis', 'Ashes & Alibis'], ['deeds-dead-men', 'Deeds & Dead Men'], ['tales-and-ales', 'Tales & Ales']];
const OFFL = Object.fromEntries(OFFERINGS);
export const themesOf = (r) => { const t = (Array.isArray(r.tour_themes) ? r.tour_themes : []).filter((x) => OFFL[x]); return t.length ? t : ['tales-and-ales']; };
const offIc = (k) => (typeof window !== 'undefined' && window.TDH && window.TDH.offIcon) ? raw(window.TDH.offIcon(k, 14)) : '';
const offTint = (k) => (typeof window !== 'undefined' && window.TDH && window.TDH.offTint) ? window.TDH.offTint(k) : '#A6894A';
const fitTags = (r) => { const t = themesOf(r); return html`<span class="tw-fits">${t.length > 1 ? html`<span class="tw-fit tw-split">Crossover · ${t.length}</span>` : ''}${t.map((k) => html`<span class="tw-fit tw-off" data-off="${k}" style="--off:${offTint(k)}">${offIc(k)} ${OFFL[k]}</span>`)}</span>`; };
const adminNote = () => html`<p class="tw-admin-note small" role="note"><b>Admin only.</b> Twysted History Tours research. Not part of the public collection, never shown to visitors or members, and kept out of every count.</p>`;

const cardPhoto = (r) => {
  const m = Array.isArray(r.images) && r.images[0] && typeof r.images[0] === 'object' ? r.images[0] : null;
  if (!m || !/^https?:\/\//.test(m.url || '')) return null;
  return raw('<img src="' + esc(m.url) + '" alt="' + esc(m.caption || r.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="width:100%;height:100%;min-height:200px;max-height:260px;object-fit:cover;display:block">' + (m.credit ? '<span class="small tw-credit" style="display:block;padding:.3em .5em;color:#9B8F7E">' + esc(m.credit) + '</span>' : ''));
};
export function twystedCard(r) {
  const href = '#/twysted/' + encodeURIComponent(r.id);
  const nl = (r.lore || []).length;
  return html`<article class="card t1 tw-card" style="--c:${TWYSTED.color}">
  <a class="card-media" href="${href}" aria-label="${r.name}">${cardPhoto(r) || plate(asPlate(r))}</a>
  <div class="card-body">
    <div class="card-badges"><span class="layer" style="--c:${TWYSTED.color}" data-hl="twysted"><span class="dot"></span>${TWYSTED.label}</span> <span class="status arch">${r.status || 'Ghost tour research'}</span></div>
    <div class="tw-fitrow">${fitTags(r)}</div>
    <h3><a href="${href}">${r.name}</a></h3>
    <div class="card-place">${r.address || r.place || ''}</div>
    <p class="card-story">${r.summary || ''}</p>
    ${r.tour_fit_note ? html`<p class="small tw-fitnote">${r.tour_fit_note}</p>` : ''}
    ${r.lore_teaser ? html`<p class="card-facts tw-teaser"><i>${r.lore_teaser}</i></p>` : ''}
    <div class="card-foot"><span class="posted">${nl ? nl + (nl === 1 ? ' lore line' : ' lore lines') : 'History only'} · ${(r.sources || []).length} sources</span>
      <a class="file-state open" href="${href}">Open the Scroll</a></div>
  </div></article>`;
}

export async function twystedBrowse(ctx, q) {
  const ALLR = await twystedRecords(ctx); let fit = (q && q.get('fit')) || ''; if (!OFFL[fit]) fit = '';
  const has = (r, k) => themesOf(r).includes(k);
  const R = fit ? ALLR.filter((r) => has(r, fit)) : ALLR;
  const fl = (k, t, n) => html`<a class="btn sm tw-offchip ${fit === k ? '' : 'ghost'}" data-off="${k || 'all'}" href="#/browse?project=${TWYSTED.key}${k ? '&fit=' + k : ''}" aria-pressed="${fit === k ? 'true' : 'false'}">${k ? offIc(k) : ''} ${t} (${n})</a>`;
  return html`<div class="page-head tw-head"><h1>${TWYSTED.label}</h1>
    <p class="muted">Downtown walking-tour offerings and Tales &amp; Ales research for Twysted History Tours. Each Scroll keeps the documented record apart from local ghost lore and oral tradition.</p>
    ${adminNote()}
    <p class="small"><a href="#/browse">← Back to Browse</a> · <a href="live/?tw=1">See these on the Live map →</a></p></div>
  <div class="tw-fitbar" role="group" aria-label="Tour offering">${fl('', 'All', ALLR.length)} ${OFFERINGS.map(([k, t]) => fl(k, t, ALLR.filter((r) => has(r, k)).length))}</div>
  <p class="small muted tw-offnote">The five titled tours are tight, walkable 1.5–2 hour downtown loops; Tales &amp; Ales gathers the pub series and the far-flung Erie County tales. Crossover stops appear under every offering they belong to.</p>
  <div class="result-bar" id="results"><strong>${R.length} ${R.length === 1 ? 'research record' : 'research records'}</strong></div>
  ${R.length ? html`<div class="grid tw-grid">${R.map(twystedCard)}</div>` : html`<div class="empty-state"><p class="se-h">Nothing filed yet</p><p>The Sandusky research shelf is empty.</p></div>`}`;
}

const lines = (t) => String(t || '').split(/\n{2,}|\n/).filter(Boolean).map((x) => '<p class="line">' + esc(x) + '</p>').join('');
function scrollContent(r) {
  const story = String(r.story || '').split(/\n{2,}|\n/).filter(Boolean);
  const first = story.shift() || '';
  const lore = Array.isArray(r.lore) ? r.lore : [];
  const src = Array.isArray(r.sources) ? r.sources : [];
  return '<div class="sc-in">' + wordmark('line sc-brand')
    + '<div class="line sc-kick">Twysted History Tours · Sandusky · Admin research</div>'
    + '<h2 class="line">' + esc(r.name) + '</h2><div class="line sc-place">' + esc(r.address || r.place || '') + '</div>' + rule('line')
    + ((r.tour_fit || []).length ? '<p class="line">' + String(fitTags(r)) + '</p>' + (r.tour_fit_note ? '<p class="line sc-small">' + esc(r.tour_fit_note) + '</p>' : '') : '')
    + (first ? '<h3 class="line">The Story</h3><p class="line sc-hook"><span class="drop">' + esc(first[0]) + '</span>' + esc(first.slice(1)) + '</p>' + story.map((x) => '<p class="line">' + esc(x) + '</p>').join('') : '')
    + (r.history ? '<h3 class="line">Documented history ' + String(basisTag('Documented record')) + '</h3>' + lines(r.history) : '')
    + (Array.isArray(r.timeline) && r.timeline.length ? '<h3 class="line">Timeline</h3><ol class="sc-tl">' + r.timeline.map((t) => '<li class="line"><b>' + esc(t.year) + '</b> ' + esc(t.text) + '</li>').join('') + '</ol>' : '')
    + '<h3 class="line">Ghost lore &amp; oral tradition</h3>' + (lore.length ? '<ul class="sc-lore tw-lore">' + lore.map((x) => '<li class="line">' + String(basisTag(x.basis)) + ' ' + esc(x.text) + (x.source ? ' <span class="sc-host">' + esc(x.source) + '</span>' : '') + '</li>').join('') + '</ul><p class="line sc-small">Lore, sightings and tour leads are told as stories and claims, not as fact. Only the documented history above is drawn from the written record.</p>' : '<p class="line sc-empty">No lore gathered for this place yet.</p>')
    + (r.tour_notes ? '<h3 class="line">On the walk</h3>' + lines(r.tour_notes) : '')
    + '<h3 class="line">Citations &amp; sources</h3><ul class="sc-src">' + src.map((s) => '<li class="line">' + String(basisTag(s.basis)) + ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener nofollow">' + esc(s.label) + '</a></li>').join('') + '</ul>'
    + '<p class="line sc-note">View from public ground only. Never trespass, and ask before bringing a group inside a working business, library or museum.</p>'
    + '<div class="line sc-btns"><a class="bk-btn gold" href="#/browse?project=' + TWYSTED.key + '">Back to the Sandusky shelf</a><button class="bk-btn ghost" type="button" data-reroll>Roll it back up</button></div></div>';
}

export async function twystedView(ctx, q, id) {
  if (!twystedAdmin(ctx)) return html`<div class="empty-state"><p class="se-h">Nothing here</p><p>This page has slipped out of the record. <a href="#/">Back home</a>.</p></div>`;
  const r = (await twystedRecords(ctx)).find((x) => x.id === id);
  if (!r) return html`<div class="empty-state"><p class="se-h">Not on the shelf</p><p><a href="#/browse?project=${TWYSTED.key}">Back to ${TWYSTED.label}</a></p></div>`;
  return html`<div class="page-head tw-head"><p class="small"><a href="#/browse?project=${TWYSTED.key}">← ${TWYSTED.label}</a></p>
    <h1>${r.name}</h1><p class="muted">${r.address || r.place || ''}</p>${adminNote()}</div>
  <div class="grid tw-grid tw-one">${twystedCard(r)}</div>
  <p class="small"><a href="live/?tw=${encodeURIComponent(r.id)}">Show on the Live map →</a></p>
  <div id="file">${raw(scrollShell({ id: r.id, kind: 'file', name: r.name, free: true, content: scrollContent(r) }))}</div>`;
}
