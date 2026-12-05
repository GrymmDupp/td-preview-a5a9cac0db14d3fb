// #/dossier/<id>: a place's research dossier (t259u). Index + images are public; the text comes from
// public.place_dossiers (Supabase, RLS). Public venues are free to everyone; other dossiers stay staff-only during the preview.

// Wikipedia text is rewritten in our voice and attributed (CC BY-SA 4.0); news is summaries + short quotes with links;
// lore is labelled as lore. Nothing here touches for-sale data.
// t395u: named sources, markdown links and bare http(s) URLs are clickable (new tab, rel=noopener).
// Timeline labels such as "Oregon Encyclopedia" are matched to the dossier's sources, news, documents
// and Wikipedia entry. Unverifiable names stay plain text. Future dossiers pick this up automatically.
import { html, raw, esc, safeUrl, fmtDate } from '../util.js';
import { freeMode } from '../pricing.js';
import { loadDossierIndex, dossierEntry } from '../dossiers.js';
import { fieldReportsHtml } from '../field-covers.js';
import { loadAlbums, albumForDossier } from '../albums.js';
import { communityGalleryHtml } from '../community-photos.js';

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'for', 'to', 'at', 'on', 'by', 'from', 'via', 'with']);
const SELF = /^(twisted history tours|twisted deeds archive record|state marker(?:\s*\(.*\))?|public film credits)$/i;

const norm = (s) => String(s || '').toLowerCase()
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u2013\u2014]/g, '-')
  .replace(/\(adapted[^)]*\)/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const tokens = (s) => norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w));

export const ext = (u, t) => {
  const s = safeUrl(u || '');
  return s ? html`<a href="${s}" target="_blank" rel="noopener noreferrer">${t || s}</a>` : (t || '');
};

const credit = (g) => html`${g.author ? html`${g.author} · ` : ''}${ext(g.license_url, g.license)} · ${ext(g.source_url, g.origin || 'source')}`;
const fig = (g, cls = '') => g.type === 'video'
  ? html`<figure class="dz-fig dz-vid ${cls}">
      <video controls playsinline preload="none" poster="${g.poster}" width="${g.w}" height="${g.h}">
        <source src="${g.src}" type="video/mp4">
      </video>
      <figcaption>${g.caption && g.caption.length < 160 ? html`${linkify(g.caption)}<br>` : ''}<span class="dz-cred">${credit(g)}</span></figcaption>
    </figure>`
  : html`<figure class="dz-fig ${cls}"><img src="${g.src}" alt="${g.caption || ''}" width="${g.w}" height="${g.h}" loading="lazy" decoding="async">
  <figcaption>${g.caption && g.caption.length < 160 ? html`${linkify(g.caption)}<br>` : ''}<span class="dz-cred">${credit(g)}</span></figcaption></figure>`;

/** Markdown links and bare http(s) URLs become dossier links. Everything else is escaped. */
export function linkify(text) {
  if (text == null || text === false) return '';
  if (typeof text !== 'string') return text;
  const re = /\[([^\]]+)\]\((https?:[^)\s]+)\)|(https?:\/\/[^\s<>"'\]\)]+)/g;
  const parts = [];
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] != null) {
      parts.push(ext(m[2], m[1]));
    } else {
      let url = m[3];
      const trail = url.match(/[.,;:!?]+$/);
      if (trail) url = url.slice(0, -trail[0].length);
      parts.push(ext(url, url));
      if (trail) parts.push(trail[0]);
    }
    last = m.index + m[0].length;
  }
  if (!parts.length) return text;
  if (last < text.length) parts.push(text.slice(last));
  return html`${parts}`;
}

function nrhpIds(...vals) {
  const ids = new Set();
  for (const v of vals) {
    if (!v) continue;
    const s = String(v);
    for (const m of s.matchAll(/NRHP[\s\/_-]*(\d{8})/gi)) ids.add(m[1]);
    for (const m of s.matchAll(/NRIS[\/_\s-]*(\d{8,})/gi)) ids.add(m[1].slice(-8).padStart(8, '0'));
    for (const m of s.matchAll(/\/(\d{8})(?:_text|\b)/g)) ids.add(m[1]);
  }
  return ids;
}

function orgName(title) {
  const t = String(title || '').replace(/\s*\(adapted[^)]*\)/g, '').trim();
  const i = t.indexOf(':');
  let org = (i > 0 && i < 90 ? t.slice(0, i) : t).trim();
  org = org.replace(/,?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+\d{1,2},\s*\d{4}(?:\s*\([^)]*\))?$/i, '')
    .replace(/,?\s+\d{4}-\d{2}-\d{2}$/, '')
    .replace(/,?\s+\d{4}$/, '')
    .trim();
  return org;
}

export function sourceCatalog(d) {
  const cat = [];
  const add = (title, url, extra = []) => {
    const u = safeUrl(url || '');
    if (!title && !u) return;
    const aliases = new Set([title, orgName(title), ...extra].filter(Boolean));
    if (/wikipedia/i.test(title || '')) {
      aliases.add('Wikipedia');
      const wm = String(title).match(/Wikipedia:\s*(.+?)(?:\s*\(|$)/i);
      if (wm) { aliases.add('Wikipedia: ' + wm[1].trim()); aliases.add(wm[1].trim()); }
    }
    if (/forest service|\busfs\b/i.test(title || '')) aliases.add('USFS');
    if (/united states v\.?\s*sioux nation/i.test(title || '')) aliases.add('Wikipedia: U.S. v. Sioux Nation');
    if (/fort laramie treaty|treaty of fort laramie/i.test(title || '')) {
      aliases.add('Wikipedia: Treaty of Fort Laramie');
      aliases.add('Wikipedia: Fort Laramie Treaty');
      aliases.add('Treaty of Fort Laramie');
    }
    if (/governor'?s office of economic development/i.test(title || '')) {
      aliases.add("South Dakota Governor's Office of Economic Development news release");
      aliases.add("South Dakota Governor's Office of Economic Development");
    }
    const nums = nrhpIds(title, url);
    for (const id of nums) {
      aliases.add('NRHP ' + id);
      aliases.add('NPS NPGallery, NRHP ' + id);
    }
    cat.push({ title: title || u, url: u, aliases: [...aliases], nums });
  };
  for (const s of d.sources || []) add(s.title || s.label, s.url);
  for (const n of d.news || []) {
    const extra = [n.outlet];
    if (n.outlet && n.date) extra.push(`${n.outlet}, ${String(n.date).slice(0, 4)}`);
    add(n.title, n.url, extra);
  }
  for (const x of d.documents || []) add(x.title, x.url || x.pdf_url, [x.source]);
  const W = d.wikipedia;
  if (W) add(W.title || 'Wikipedia', W.oldid_url || W.url, ['Wikipedia', W.title ? `Wikipedia: ${W.title}` : '']);
  return cat.filter((e) => e.url);
}

function scoreLabel(label, entry) {
  const ln = norm(label);
  if (!ln) return 0;
  const names = [norm(entry.title), ...entry.aliases.map(norm)].filter(Boolean);
  let best = 0;
  const nums = ln.match(/\b\d{8}\b/g) || [];
  if (nums.some((n) => entry.nums.has(n))) best = 95;
  const lt = new Set(tokens(label));
  for (const tn of names) {
    if (ln === tn) { best = Math.max(best, 100); continue; }
    if (tn.startsWith(ln) || ln.startsWith(tn)) {
      const shorter = Math.min(ln.length, tn.length), longer = Math.max(ln.length, tn.length);
      const shortTok = Math.min(tokens(ln).length, tokens(tn).length);
      if (shorter >= 12 && shortTok >= 3 && shorter / longer >= 0.45) best = Math.max(best, 70 + Math.min(shorter, 20));
    }
    const tt = new Set(tokens(tn));
    if (lt.size >= 2 && [...lt].every((t) => tt.has(t))) best = Math.max(best, 45 + 6 * lt.size);
  }
  return best;
}

function primaryWikipedia(d, cat) {
  if (d.wikipedia && (d.wikipedia.oldid_url || d.wikipedia.url)) {
    return { title: 'Wikipedia', url: d.wikipedia.oldid_url || d.wikipedia.url };
  }
  const wikis = cat.filter((e) => /^wikipedia\b/.test(norm(e.title)));
  if (wikis.length === 1) return wikis[0];
  const place = new Set([...tokens(d.name || ''), ...tokens(String(d.id || '').replace(/-/g, ' '))]);
  const scored = wikis.map((e) => [[...place].filter((t) => new Set(tokens(e.title)).has(t)).length, e])
    .sort((a, b) => b[0] - a[0]);
  if (scored.length && scored[0][0] >= 2 && (scored.length === 1 || scored[0][0] > scored[1][0])) return scored[0][1];
  return null;
}

function uniqueByUrl(rows) {
  const urls = [...new Set(rows.map((e) => e.url).filter(Boolean))];
  return urls.length === 1 ? rows.find((e) => e.url === urls[0]) : null;
}

function uniqueNrhp(cat, prefer) {
  const rows = cat.filter((e) => e.nums.size || /nrhp|national register/i.test(e.title));
  const one = uniqueByUrl(rows);
  if (one) return one;
  const nums = new Set(rows.flatMap((e) => [...e.nums]));
  if (nums.size !== 1) return null;
  if (prefer === 'gallery') return rows.find((e) => /AssetDetail/i.test(e.url)) || rows[0];
  return rows.find((e) => /_text|GetAsset/i.test(e.url)) || rows[0];
}

export function matchSourceLabel(label, cat, d) {
  const rawLabel = String(label || '').trim();
  const n = norm(rawLabel);
  if (!n || SELF.test(rawLabel) || n.startsWith('state marker')) return null;
  if (n === 'wikipedia') return primaryWikipedia(d, cat);
  if (n === 'usfs' || n === 'u s forest service' || n === 'forest service') {
    const usfs = cat.filter((e) => /forest service|\busfs\b/i.test(e.title));
    return uniqueByUrl(usfs);
  }
  if (/^(nrhp nomination|nrhp inventory form|nrhp inventory)$/.test(n)) return uniqueNrhp(cat, 'text');
  if (n === 'nps npgallery') return uniqueNrhp(cat, 'gallery');
  if (n === 'tvmaze') {
    const tv = cat.filter((e) => /tvmaze/i.test(e.title));
    const urls = [...new Set(tv.map((e) => e.url))];
    return urls.length === 1 ? tv[0] : null;
  }
  if (n === 'nps' || n === 'national park service') {
    const nps = cat.filter((e) => /\bnps\b|national park service/i.test(e.title) && !/wikipedia/i.test(e.title));
    const urls = [...new Set(nps.map((e) => e.url))];
    return urls.length === 1 ? nps[0] : null;
  }
  const scored = cat.map((e) => [scoreLabel(rawLabel, e), e]).filter((x) => x[0] >= 45).sort((a, b) => b[0] - a[0]);
  const trimmed = rawLabel.replace(/\s+(history|website|page|article)$/i, '');
  if (!scored.length) {
    const m = rawLabel.match(/\b(\d{8})\b/);
    if (m) return cat.find((e) => e.nums.has(m[1])) || null;
    if (trimmed !== rawLabel) return matchSourceLabel(trimmed, cat, d);
    return null;
  }
  const top = scored[0][0];
  const ties = scored.filter((x) => x[0] === top).map((x) => x[1]);
  const urls = [...new Set(ties.map((e) => e.url).filter(Boolean))];
  if (urls.length === 1) return ties[0];
  const exact = ties.filter((e) => norm(orgName(e.title)) === n || norm(e.title) === n);
  const exactUrls = [...new Set(exact.map((e) => e.url))];
  if (exactUrls.length === 1) return exact[0];
  if (trimmed !== rawLabel) return matchSourceLabel(trimmed, cat, d);
  return null;
}

function splitSourceParts(label, catalog, d) {
  const semi = String(label).split(';').map((s) => s.trim()).filter(Boolean);
  return semi.map((part) => {
    if (matchSourceLabel(part, catalog, d)) return { group: [part] };
    if (/,\s*via\b/i.test(part)) return { group: [part] };
    const dated = /,\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+\d|\d{4}|NRHP\b)/i.test(part);
    if (/,/.test(part) && !dated) {
      const subs = part.split(',').map((s) => s.trim()).filter(Boolean);
      if (subs.length > 1) return { group: subs };
    }
    return { group: [part] };
  });
}

export function renderSourceLabel(label, d, cat) {
  if (!label) return '';
  if (/\[[^\]]+\]\(https?:/.test(label) || /^https?:\/\//.test(String(label).trim())) return linkify(label);
  const catalog = cat || sourceCatalog(d);
  const rendered = [];
  const parts = splitSourceParts(label, catalog, d);
  parts.forEach((part, i) => {
    if (i) rendered.push('; ');
    const bits = [];
    part.group.forEach((p, j) => {
      if (j) bits.push(', ');
      const hit = matchSourceLabel(p, catalog, d);
      bits.push(hit && hit.url ? ext(hit.url, p) : p);
    });
    rendered.push(html`${bits}`);
  });
  return html`${rendered}`;
}

function sourceLine(s, d, cat) {
  if (s == null) return '';
  if (typeof s === 'string') {
    if (/\[[^\]]+\]\(https?:/.test(s) || /https?:\/\//.test(s)) return linkify(s);
    const hit = matchSourceLabel(s, cat, d);
    return hit && hit.url ? ext(hit.url, s) : s;
  }
  return ext(s.url, s.title || s.label || s.url) || (s.title || s.label || '');
}

function sourceMark(t, d, cat) {
  if (Array.isArray(t.source_links) && t.source_links.length) {
    const bits = t.source_links.flatMap((s, i) => [i ? '; ' : '', s.url ? ext(s.url, s.title || s.label) : (s.title || s.label || '')]);
    return html` <i class="dz-src">${bits}</i>`;
  }
  if ((t.url || t.source_url) && t.source && !/;/.test(t.source)) {
    return html` <i class="dz-src">${ext(t.url || t.source_url, t.source)}</i>`;
  }
  if (!t.source) return '';
  return html` <i class="dz-src">${renderSourceLabel(t.source, d, cat)}</i>`;
}

function gate(ctx, e) {
  const place = `#/l/${encodeURIComponent(e.id || '')}`;
  const msg = !ctx.adminBypass ? html`<p>This dossier is still being bound into the record. The place’s Scroll lies open in the meantime${e.id ? html`: <a href="${place}">read it here</a>` : ''}.</p>`
    : ctx.adminBypass ? html`<p>This dossier should be open on your account, but it didn’t load. Close and reopen the app, then try again.</p>`
    : '';
  return html`<section class="dz-gate" role="note"><h2>The dossier is still being bound</h2>${msg}
    <p class="small muted">${e.counts?.images || 0} credited photos · ${e.counts?.timeline || 0} dated events · ${e.counts?.news || 0} news summaries · ${e.counts?.documents || 0} documents</p></section>`;
}

export function dossierBody(d) {
  const W = d.wikipedia;
  const cat = sourceCatalog(d);
  return html`
  ${d.summary ? html`<p class="dz-lede">${linkify(d.summary)}</p>` : ''}
  ${(d.story || []).map((s) => html`<section class="dz-sec"><h2>${s.h}</h2>${(s.paras || []).map((p) => html`<p>${linkify(p)}</p>`)}</section>`)}
  ${d.timeline?.length ? html`<section class="dz-sec"><h2>Timeline</h2><ol class="dz-tl">${d.timeline.map((t) => html`<li><b>${t.date}</b><span>${linkify(t.text)}${sourceMark(t, d, cat)}</span></li>`)}</ol></section>` : ''}
  ${d.people?.length ? html`<section class="dz-sec"><h2>People</h2><ul class="dz-people">${d.people.map((p) => html`<li><b>${p.name}</b> · ${p.role}</li>`)}</ul></section>` : ''}
  ${d.gallery?.length ? html`<section class="dz-sec"><h2>Photographs</h2><div class="dz-gal">${d.gallery.map((g) => fig(g))}</div></section>` : ''}
  ${d.news?.length ? html`<section class="dz-sec"><h2>In the news</h2><p class="small muted">Summaries in our words, with short quotes. Read the full stories at the source.</p>${d.news.map((n) => html`<article class="dz-news">
      <h3>${ext(n.url, n.title)}</h3><p class="small muted">${n.outlet}${n.date ? html` · ${fmtDate(n.date) || n.date}` : ''}</p><p>${linkify(n.summary)}</p>
      ${n.quote ? html`<blockquote>“${n.quote}”${n.quote_by ? html` <cite>${n.quote_by}</cite>` : ''}</blockquote>` : ''}</article>`)}</section>` : ''}
  ${d.documents?.length ? html`<section class="dz-sec"><h2>Documents</h2>${d.documents.map((x) => html`<article class="dz-doc"><h3>${ext(x.url || x.pdf_url, x.title)}</h3>
      <p class="small muted">${x.source ? renderSourceLabel(x.source, d, cat) : ''}${x.date ? html` · ${x.date}` : ''}${x.license ? html` · ${linkify(x.license)}` : ''}</p>${x.note ? html`<p class="small">${linkify(x.note)}</p>` : ''}
      ${(x.facts || []).length ? html`<ul class="small">${x.facts.map((f) => html`<li>${linkify(f)}</li>`)}</ul>` : ''}
      ${x.pdf_url ? html`<p class="small">${ext(x.pdf_url, 'Open the original scan (PDF)')}</p>` : ''}
      ${x.transcript_pages?.length ? html`<details class="dz-tx"><summary>Read the transcript (${x.transcript_pages.length} pages)</summary>${x.transcript_note ? html`<p class="small muted">${linkify(x.transcript_note)}</p>` : ''}
        ${x.transcript_pages.map((p) => html`<div class="dz-page"><b>Page ${p.page}</b><p>${linkify(p.text)}</p></div>`)}</details>` : ''}</article>`)}</section>` : ''}
  ${d.lore?.length ? html`<section class="dz-sec dz-lore"><h2>Lore</h2><p class="small muted">Told by guests, staff and TV crews. Not verified.</p><ul>${d.lore.map((l) => html`<li>${linkify(typeof l === 'string' ? l : l.text)}</li>`)}</ul></section>` : ''}
  <section class="dz-sec dz-sources"><h2>Sources & credits</h2><ul>
    ${W ? html`<li>Parts of this dossier are adapted and rewritten from the Wikipedia article ${ext(W.oldid_url || W.url, W.title)} (revision ${W.revid}, retrieved ${W.retrieved}), ${ext(W.license_url, W.license)}. Our adaptation is shared under the same license.</li>` : ''}
    ${(d.sources || []).map((s) => html`<li>${sourceLine(s, d, cat)}</li>`)}</ul>
    <p class="small muted">${linkify(d.license_line)}</p><p class="small muted">Dossier updated ${fmtDate(d.updated) || d.updated}.</p></section>`;
}

export async function dossier(ctx, q, id) {
  id = decodeURIComponent(id || '');
  await loadDossierIndex(); await loadAlbums(); const alb = albumForDossier(id);
  let e = dossierEntry(id); const l = ctx.feed.byId.get(id) || (ctx.feed.theArchive || []).find((x) => x.id === id);
  const so = !e && !!l?.searchOnly;   // researched search-only place: no public index entry; text unseals after the research unlock
  if (so) e = { name: l.name, place: l.place || '', counts: {} };
  if (!e) return html`<div class="empty-state"><h1>No dossier yet</h1><p>No research dossier has been written for this place yet. The Archive holds plenty that have.</p><p><a class="btn" href="#/archive">The Archive</a></p></div>`;
  let d = null, err = '';
  if (so) {
    try {
      if (ctx.be.getDossier) d = await ctx.be.getDossier(id);
      if (!d && ctx.be.researchDossier) d = await ctx.be.researchDossier(id);
    } catch (x) { err = x.message; }
  }
  else if (ctx.be.getDossier) { try { d = await ctx.be.getDossier(id); } catch (x) { err = x.message; } }
  const reports = d && ctx.be.listFieldReports ? await ctx.be.listFieldReports(id).catch(() => []) : [];
  const cph = l && ctx.be.listCommunityPhotos ? await ctx.be.listCommunityPhotos(id).catch(() => null) : null;
  document.title = `${e.name} · Dossier · ${ctx.config.siteName}`;
  return html`<nav class="crumbs"><a href="#/archive">The Archive</a> › ${l ? html`<a href="#/l/${encodeURIComponent(id)}">${l.name}</a> › ` : ''}Dossier</nav>
  <article class="dossier">
    <header class="dz-head"><p class="dz-kicker">Twisted Deeds research dossier</p><h1>${e.name}</h1><p class="muted">${e.place}</p>
    <p class="dz-actions"><button class="btn ghost" type="button" data-share="${esc(id)}">Share</button>${l ? html` <a class="btn ghost" href="#/l/${encodeURIComponent(id)}">The place</a>` : ''}</p></header>
    ${e.hero ? fig({ ...e.hero, origin: e.hero.origin || (/wikimedia\.org/i.test(e.hero.source_url || '') ? 'Wikimedia Commons' : '') }, 'dz-hero') : ''}
    ${alb ? html`<p class="small"><a href="#/album/${alb.slug}">More photos from ${alb.name} →</a></p>` : ''}
    ${d ? dossierBody(d) : so ? html`<section class="dz-gate" role="note"><h2>The dossier is kept with its place</h2><p>This deep-dive dossier opens from the place’s own page. <a href="#/l/${encodeURIComponent(id)}#file">Go to the place</a>.</p></section>` : gate(ctx, { ...e, id: e.id || id })}
    ${d && reports.length ? raw(fieldReportsHtml(reports)) : ''}
    ${l && ctx.be.listCommunityPhotos ? raw(communityGalleryHtml(l, cph)) : ''}
    ${err ? html`<p class="small muted">Couldn't load the dossier: ${err}</p>` : ''}
  </article>`;
}
