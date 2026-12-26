// Town Dossiers (2026-12-25): whole-town books, e.g. Milan, Michigan.
// Data-driven: data/town-dossiers/index.json lists the towns; data/town-dossiers/<town_id>.json is one book.
// To add a town, drop its book JSON in that folder and add one entry to index.json.
// Routes: #/towns (the shelf) and #/town/<town_id> (the book, read in the shared Tome reader, js/tome.js).
import { esc } from './util.js';
import { bookShell, bookCover, roman } from './tome.js';

const BASE = 'data/town-dossiers/';
let indexP = null;
const books = new Map();
export function loadTownIndex() {
  if (!indexP) indexP = fetch(BASE + 'index.json').then((r) => { if (!r.ok) throw new Error('Town Dossiers index unavailable'); return r.json(); })
    .then((j) => (j.towns || []).filter((t) => t && t.town_id)).catch((e) => { indexP = null; throw e; });
  return indexP;
}
export function loadTownBook(id) {
  if (!books.has(id)) books.set(id, loadTownIndex().then((towns) => {
    const t = towns.find((x) => x.town_id === id);
    if (!t) return null;
    return fetch(BASE + encodeURIComponent(t.file || id + '.json')).then((r) => { if (!r.ok) throw new Error('Town book unavailable'); return r.json(); });
  }).catch((e) => { books.delete(id); throw e; }));
  return books.get(id);
}

/* ---------------- text ---------------- */
// Minimal inline markdown from the research payload: **bold**, *italic*, `code`.
function md(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/`([^`]+)`/g, '<span class="tdw-route">$1</span>');
}
// Trailing status marks such as *(Confirmed: ...)* get their own quiet style.
function para(p) {
  const m = String(p).match(/^(.*?)\s*(\*\((?:Confirmed|Reported|Folklore)[^*]*\)\*)\s*$/s);
  const body = m ? m[1] : String(p);
  const cite = m ? `<span class="tdw-cite">${md(m[2].slice(1, -1))}</span>` : '';
  const thread = /^\*The thread continues/i.test(body.trim());
  const lead = body.length < 70 && !thread ? ' tdw-lead' : '';
  return `<p class="tdw-p${lead}${thread ? ' tdw-thread' : ''}">${md(body)}${cite ? ' ' + cite : ''}</p>`;
}
const safeHref = (h) => (typeof h === 'string' && /^(#\/|live\/|passport\/|study\/|points\/)/.test(h) ? h : null);
function appLinks(links = []) {
  const live = links.filter((l) => safeHref(l.href));
  const notes = links.filter((l) => !safeHref(l.href) && l.note);
  return (live.length ? `<div class="tdw-links">${live.map((l) => `<a class="tdw-btn" href="${esc(safeHref(l.href))}">${esc(l.label || l.feature)} <span aria-hidden="true">→</span></a>`).join('')}</div>` : '')
    + notes.map((l) => `<p class="tdw-note"><b>${esc(l.feature)}:</b> ${esc(l.note)}</p>`).join('');
}
function stepBox(s) {
  if (!s) return '';
  return `<aside class="tdw-step"><p class="tdw-step-h">${esc(s.heading || 'Step Into the App')}</p>${s.text ? `<p class="tdw-step-t">${md(s.text)}</p>` : ''}${appLinks(s.links)}</aside>`;
}
// Wikimedia originals for this book are 3–17 MB and up to ~5000px wide. Decoding those on a phone
// stalls the main thread and can blank the page. Ask Commons for a 960px thumbnail instead; the
// frame is a fixed 4/3 box, so the smaller file does not change pagination. If the thumb 404s,
// fall back to the original once.
function displayPhoto(url) {
  try {
    const u = new URL(url, location.href);
    if (u.hostname !== 'upload.wikimedia.org' || u.pathname.includes('/thumb/')) return url;
    const m = u.pathname.match(/^(\/wikipedia\/commons)\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/i);
    if (!m || /\.svg$/i.test(m[4])) return url;
    return `${u.origin}${m[1]}/thumb/${m[2]}/${m[3]}/${m[4]}/960px-${m[4]}`;
  } catch { return url; }
}
function plate(ph) {
  if (!ph) return '';
  const src = displayPhoto(ph.url);
  const fallback = src !== ph.url ? ` data-full="${esc(ph.url)}" onerror="if(this.dataset.full){this.src=this.dataset.full;this.removeAttribute('data-full')}"` : '';
  return `<figure class="tdw-plate"><div class="tdw-frame"><img src="${esc(src)}" alt="${esc(ph.title)}" decoding="async" loading="lazy" referrerpolicy="no-referrer" draggable="false"${fallback}></div>
    <figcaption><span class="pc">${esc(ph.title)}</span><span class="pcr">${esc([ph.credit, ph.license, 'Wikimedia Commons'].filter(Boolean).join(' · '))}${ph.file_page ? ` · <a href="${esc(ph.file_page)}" target="_blank" rel="noopener">file page</a>` : ''}</span></figcaption></figure>`;
}
const head = (left, right) => `<header class="pg-head ink"><span>${esc(left)}</span><span>${esc(right)}</span></header>`;
const blk = (h) => `<div class="tdw-blk">${h}</div>`;

/* ---------------- sections (each is paginated to fit the page) ---------------- */
function sectionsFor(B) {
  const townName = `${B.town}, ${B.state === 'MI' ? 'Michigan' : B.state}`;
  const fm = B.front_matter || {};
  const S = [];
  const chapters = B.chapters || [];
  const toc = [
    ['title', 'Title & How to Read This Book'],
    ['companion', 'In-App Companion Guide'],
    ...chapters.map((c) => [c.id, `${c.number && c.number !== c.title ? c.number + ': ' : ''}${c.title}${c.era ? ` (${c.era})` : ''}`]),
    ['timeline', 'Master Chronology'],
    ['landmarks', 'Directory of Public Landmarks'],
    ['sources', 'Sources & Citations'],
  ];
  const coverPlate = (chapters[0]?.plates || [])[0] || (B.photos || [])[0];
  if (coverPlate) S.push({ id: 'plate', label: 'Plate', head: null, blocks: [blk(plate(coverPlate))] });
  const how = fm.how_to_read || {};
  S.push({ id: 'title', label: 'Title', blocks: [
    blk(`<div class="tdw-title"><div class="tdw-kick">${esc(B.subtitle || 'A Twysted Deeds Town Dossier')}</div><h2>${esc(B.title)}</h2><p class="tdw-by">${esc(B.byline || 'Gussy & Grymm')} · ${esc((B.counties || []).join(' & '))}${(B.counties || []).length > 1 ? ' Counties' : ''}</p></div>`),
    blk('<h3 class="tdw-h">Contents</h3>'),
    ...toc.map(([id, t], i) => blk(`<ol class="tdw-toc" start="${i + 1}"><li><button type="button" data-town-goto="${esc(id)}">${esc(t)}</button></li></ol>`)),
    ...((how.confirmed || how.reported || how.folklore) ? [blk(`<h3 class="tdw-h">How to Read This Book</h3><dl class="tdw-how">${[['Confirmed', how.confirmed], ['Reported', how.reported], ['Folklore', how.folklore]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`)] : []),
  ] });
  const comp = fm.companion_guide || [];
  if (comp.length) S.push({ id: 'companion', label: 'Companion', blocks: [
    blk('<h3 class="tdw-h">In-App Companion Guide</h3><p class="tdw-p tdw-small">Where each part of the story lives in Twysted Deeds.</p>'),
    ...comp.map((c) => blk(`<div class="tdw-comp"><p class="tdw-comp-f">${esc(c.feature)}</p>${safeHref(c.href) ? `<a class="tdw-btn" href="${esc(safeHref(c.href))}">${esc(c.label || c.feature)} <span aria-hidden="true">→</span></a>` : ''}${c.note ? `<p class="tdw-note">${esc(c.note)}</p>` : ''}</div>`)),
  ] });
  for (const c of chapters) {
    const label = c.kind === 'prologue' ? 'Prologue' : (c.number || 'Chapter');
    const blocks = [blk(`<div class="tdw-ch"><p class="tdw-chn">${esc(label)}</p><h3 class="tdw-cht">${esc(c.title)}</h3>${c.era ? `<p class="tdw-era">${esc(c.era)}</p>` : ''}</div>`)];
    const plates = (c.plates || []).filter((p) => !(c === chapters[0] && p.url === coverPlate?.url));
    (c.paragraphs_md || []).forEach((p, i) => {
      blocks.push(blk(para(p)));
      if (i === 0 && plates[0]) blocks.push(blk(plate(plates[0])));
    });
    plates.slice(1).forEach((p) => blocks.push(blk(plate(p))));
    if (c.step_into_the_app) blocks.push(blk(stepBox(c.step_into_the_app)));
    S.push({ id: c.id, label, head: [townName, label], blocks });
  }
  if ((B.timeline || []).length) S.push({ id: 'timeline', label: 'Chronology', head: [townName, 'Chronology'], blocks: [
    blk('<h3 class="tdw-h">Master Chronology</h3>'),
    ...B.timeline.map((t) => blk(`<div class="tdw-tl"><b>${esc(t.date)}</b><span>${esc(t.event)}${t.status ? ` <small>${esc(t.status)}</small>` : ''}</span></div>`)),
  ] });
  if ((B.landmarks || []).length) S.push({ id: 'landmarks', label: 'Landmarks', head: [townName, 'Landmarks'], blocks: [
    blk('<h3 class="tdw-h">Directory of Public Landmarks</h3>'),
    ...B.landmarks.map((l) => blk(`<div class="tdw-lm"><b>${esc(l.name)}</b>${l.address ? `<span class="tdw-lm-a">${esc(l.address)}</span>` : ''}<span>${esc(l.significance || '')}</span>${l.in_app_now ? `<small>In the app now: ${esc(l.in_app_now)}</small>` : ''}</div>`)),
  ] });
  const src = B.sources || [], photos = B.photos || [];
  if (src.length || photos.length) S.push({ id: 'sources', label: 'Sources', head: [townName, 'Sources'], blocks: [
    blk('<h3 class="tdw-h">Verified Sources &amp; Citations</h3>'),
    ...src.map((s) => blk(`<div class="tdw-src"><b>${esc(s.n)}.</b> <span>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.citation)}</a>` : esc(s.citation)}${s.used_for ? ` <small>${esc(s.used_for)}</small>` : ''}</span></div>`)),
    ...(photos.length ? [blk('<h3 class="tdw-h">Photographs</h3>' + (B.photos_note ? `<p class="tdw-p tdw-small">${esc(B.photos_note)}</p>` : '')),
      ...photos.map((p) => blk(`<div class="tdw-src"><span>${p.file_page ? `<a href="${esc(p.file_page)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)} <small>${esc([p.credit, p.license].filter(Boolean).join(' · '))}</small></span></div>`))] : []),
  ] });
  const cl = B.closing || {};
  S.push({ id: 'finis', label: 'Finis', blocks: [blk(`<div class="tdw-fin"><p class="tdw-fin-t">${esc(cl.text || '')}</p>${appLinks(cl.links)}<p class="tdw-sig">${esc(cl.signature || 'Gussy & Grymm · Twysted Deeds')}</p><button type="button" class="tdw-btn ghost" data-town-goto="title">Back to the contents</button></div>`)] });
  return S;
}

const pageHTML = (sec, blocks, n, cont) => `<div class="pg tdw-pg" data-sec="${esc(sec.id)}">${sec.head ? head(sec.head[0], cont ? sec.head[1] + ' · continued' : sec.head[1]) : ''}<div class="tdw-flow">${blocks.join('')}</div><footer class="folio">— ${roman(n)} —</footer></div>`;

/* ---------------- views ---------------- */
export async function townsIndex() {
  let towns = [];
  try { towns = await loadTownIndex(); } catch { /* shown below */ }
  return `<div class="page-head tdw-head"><p class="tdw-kicker">Twysted Deeds · Town Books</p><h1>Town Dossiers</h1>
    <p class="muted">Whole towns, told as one continuous story: the roads, fires, frauds and quiet grounds that tie a town's places together, with the sources behind every claim and links that step straight into the app.</p></div>
  <div class="tdw-shelf">${towns.length ? towns.map((t) => `<a class="tdw-card" href="#/town/${encodeURIComponent(t.town_id)}" data-theme="${esc(t.theme || '')}">
      ${t.cover?.url ? `<span class="tdw-card-img"><img src="${esc(t.cover.url)}" alt="${esc(t.cover.title || t.name)}" loading="lazy" referrerpolicy="no-referrer"></span>` : ''}
      <span class="tdw-card-b"><span class="tdw-card-k">${esc(t.subtitle || 'A Twysted Deeds Town Dossier')}</span><b>${esc(t.name || t.title)}</b><span class="tdw-card-t">${esc(t.title)}</span>${t.blurb ? `<span class="tdw-card-d">${esc(t.blurb)}</span>` : ''}<span class="tdw-card-go">Open the Town Book →</span></span></a>`).join('')
    : '<p class="muted">The Town Dossier shelf is being catalogued.</p>'}</div>
  <p class="small muted tdw-back"><a href="#/browse">← Browse the shelves</a> · <a href="#/archive">The Archive</a></p>`;
}

export async function townBook(ctx, q, id) {
  let B = null;
  try { B = await loadTownBook(id); } catch { return `<div class="empty-state"><p>This Town Dossier could not be opened just now.</p><p><a href="#/towns">Back to Town Dossiers</a></p></div>`; }
  if (!B) return `<div class="empty-state"><p>No Town Dossier is filed under that name.</p><p><a href="#/towns">See all Town Dossiers</a></p></div>`;
  const secs = sectionsFor(B);
  const cv = B.reader?.cover || {};
  const cover = bookCover({ kicker: cv.kicker || 'A Twysted Deeds Town Dossier', name: cv.name || `${B.town}, ${B.state}`, place: cv.place || B.title, era: cv.era || '' });
  // First paint: one page per section. mountTownDossier() then measures and splits long sections to fit.
  const pages = secs.map((s, i) => pageHTML(s, s.blocks, i + 1, false));
  const labels = secs.map((s) => s.label);
  const shell = bookShell({ id: 'town-' + B.town_id, name: cv.name || B.title, pages, labels, cover, leather: B.reader?.leather || '#2B2621', band: B.reader?.band || '#6E1E24' });
  const tocNav = secs.filter((s) => s.id !== 'plate').map((s) => `<button type="button" data-town-goto="${esc(s.id)}">${esc(s.id === 'title' ? 'Contents' : s.label)}</button>`).join('');
  return `<div class="tdw-book" data-town-book="${esc(B.town_id)}" data-theme="${esc(B.style_theme?.id || '')}">
    <div class="tdw-bar"><a class="small" href="#/towns">← Town Dossiers</a><span class="tdw-bar-t">${esc(B.subtitle || 'Town Dossier')} · ${esc(B.town)}, ${esc(B.state)}</span></div>
    <h1 class="sr-only">${esc(B.title)}</h1>
    <nav class="tdw-chapnav" aria-label="Chapters">${tocNav}</nav>
    ${shell.replace('class="tome th tome-book"', 'class="tome th tome-book tome-town"')}
    <template data-town-sections>${secs.map((s) => `<section data-sec="${esc(s.id)}" data-label="${esc(s.label)}"${s.head ? ` data-head="${esc(JSON.stringify(s.head))}"` : ''}>${s.blocks.join('')}</section>`).join('')}</template>
    <p class="small muted tdw-hint">Turn pages with the arrows, a swipe, or the ← → keys. The chapter buttons above jump straight to a chapter.</p>
  </div>`;
}

/* ---------------- pagination ---------------- */
let current = null;
function readSections(root) {
  const tpl = root.querySelector('[data-town-sections]');
  return [...tpl.content.querySelectorAll('section[data-sec]')].map((s) => ({
    id: s.dataset.sec, label: s.dataset.label, head: s.dataset.head ? JSON.parse(s.dataset.head) : null,
    blocks: [...s.children].map((b) => b.outerHTML),
  }));
}
const isHeading = (b) => /class="tdw-(ch|h)"/.test(b) || /<h3 class="tdw-h"/.test(b);
function paginate(root, book) {
  const { W, H } = book.size;
  if (!W || !H) return null;
  const secs = readSections(root);
  const m = document.createElement('div');
  m.className = 'tome th tome-book tome-town tdw-measure';
  m.style.cssText = `position:absolute;left:-10000px;top:0;width:${W}px;height:${H}px;--pw:${W}px;--ph:${H}px;visibility:hidden;pointer-events:none`;
  m.innerHTML = '<div class="face paper" style="position:relative;width:100%;height:100%"></div>';
  document.body.appendChild(m);
  const face = m.firstElementChild;
  const pages = [], labels = [], anchors = {};
  const fits = (sec, blocks, cont) => {
    face.innerHTML = pageHTML(sec, blocks, 1, cont);
    const pg = face.firstElementChild, flow = pg.querySelector('.tdw-flow');
    const kids = [...flow.children];
    if (!kids.length) return true;
    const last = kids[kids.length - 1];
    const limit = pg.getBoundingClientRect().bottom - parseFloat(getComputedStyle(pg).paddingBottom);
    return last.getBoundingClientRect().bottom <= limit + 0.5 && flow.scrollWidth <= flow.clientWidth + 1;
  };
  const splitBlock = (sec, b, cont, cur = []) => {
    const tmp = document.createElement('div'); tmp.innerHTML = b;
    const p = tmp.firstElementChild?.matches('p') ? tmp.firstElementChild : null;
    if (!p) return null;
    const words = p.innerHTML.split(/\s+/);
    if (words.length < 6) return null;
    let lo = 1, hi = words.length - 1, best = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (fits(sec, [...cur, `<div class="tdw-blk"><p class="${p.className}">${words.slice(0, mid).join(' ')}</p></div>`], cont)) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    if (best < 3 || best >= words.length) return null;
    return [`<div class="tdw-blk"><p class="${p.className}">${words.slice(0, best).join(' ')}</p></div>`, `<div class="tdw-blk"><p class="${p.className}">${words.slice(best).join(' ')}</p></div>`];
  };
  try {
    for (const sec of secs) {
      let cur = [], cont = false;
      const flush = () => {
        if (!cur.length) return;
        if (!(sec.id in anchors)) anchors[sec.id] = pages.length;
        pages.push(pageHTML(sec, cur, pages.length + 1, cont));
        labels.push(cont ? sec.label + ' (cont.)' : sec.label);
        cur = []; cont = true;
      };
      const queue = [...sec.blocks];
      let guard = 0;
      while (queue.length && guard++ < 2000) {
        const b = queue.shift();
        if (fits(sec, [...cur, b], cont)) { cur.push(b); continue; }
        if (cur.length) {
          const part = splitBlock(sec, b, cont, cur);
          if (part) { cur.push(part[0]); flush(); queue.unshift(part[1]); continue; }
          const moved = [];
          while (cur.length > 1 && isHeading(cur[cur.length - 1])) moved.unshift(cur.pop());
          if (moved.length && cur.length === 0) { cur.push(...moved); flush(); queue.unshift(b); continue; }
          flush(); queue.unshift(b, ...moved); continue;
        }
        const sp = splitBlock(sec, b, cont);
        if (sp) { cur.push(sp[0]); flush(); queue.unshift(sp[1]); continue; }
        cur.push(b); flush();
      }
      flush();
    }
  } finally { m.remove(); }
  return { pages, labels, anchors };
}

// Where the reader is: the section on the current page and how many pages into that section.
function readerPlace(book) {
  if (!book || book.k === 0) return null;
  const idx = book.mode === 'spread' ? (book.k - 1) * 2 : book.k - 1;
  const tpl = book.root.querySelector('[data-book-pages]');
  const secs = [...tpl.content.querySelectorAll('[data-p]')].map((d) => d.querySelector('[data-sec]')?.dataset.sec || '');
  const sec = secs[idx];
  let off = 0;
  for (let i = idx - 1; i >= 0 && secs[i] === sec; i--) off++;
  return { sec, off, idx };
}
function pageSections(pages) { return pages.map((h) => (h.match(/data-sec="([^"]+)"/) || [])[1] || ''); }
function placeIndex(place, pages) {
  const secs = pageSections(pages);
  let target = -1, seen = 0;
  for (let i = 0; i < secs.length; i++) {
    if (secs[i] !== place.sec) continue;
    target = i;
    if (seen === place.off) break;
    seen++;
  }
  return target < 0 ? Math.min(place.idx, pages.length - 1) : target;
}

export function mountTownDossier(main) {
  const root = main.querySelector('[data-town-book]');
  current = null;
  if (!root) return;
  const bookEl = root.querySelector('[data-book]');
  const state = { root, anchors: {}, key: '', done: false, width: innerWidth };
  current = state;
  const run = () => {
    const book = window.TD_TOMES?.book;
    if (!book || book.root !== bookEl || !bookEl.isConnected || !book.setPages) return;
    const key = `${book.size.W}x${book.size.H}`;
    if (key === state.key) return;
    const t0 = performance.now();
    const out = paginate(root, book);
    if (!out) return;
    const place = state.done ? readerPlace(book) : null;
    state.key = key; state.done = true; state.anchors = out.anchors;
    book.setPages(out.pages, out.labels);
    // Keep the reader in the same section (page counts shift when the page size changes).
    if (place && book.jumpTo) { const i = placeIndex(place, out.pages); if (i >= 0) book.jumpTo(i, { scroll: false }); }
    root.dataset.pages = String(out.pages.length);
    root.dataset.paginateMs = String(Math.round(performance.now() - t0));
  };
  const fontsAgain = () => {
    // Fonts change text metrics, so measure once more when they are ready (keeping the reader's place).
    // If they are already loaded, a second pass would rebuild the book for nothing.
    // Photographs sit in fixed aspect-ratio frames, so their arrival never changes pagination.
    if (!document.fonts || document.fonts.status === 'loaded') return;
    document.fonts.ready.then(() => { if (current === state && root.isConnected) { state.key = ''; run(); } });
  };
  let restored = 0;
  try { restored = +(sessionStorage.getItem('td-book-' + (bookEl.dataset.book || '')) || 0) || 0; } catch { /* private mode */ }
  if (restored > 0) { run(); fontsAgain(); }
  else {
    // Let the closed cover paint before the synchronous pagination pass (hundreds of ms on a phone).
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (current !== state || !root.isConnected) return;
      run();
      fontsAgain();
    }));
  }
  state.run = run;
  window.TD_TOWN = state;
}
let townRT;
addEventListener('resize', () => {
  const st = current;
  if (!st?.root.isConnected) return;
  // Height-only resizes (Android URL bar showing/hiding on scroll) never re-paginate.
  if (Math.abs(innerWidth - st.width) <= 12) return;
  clearTimeout(townRT);
  townRT = setTimeout(() => {
    if (current !== st || !st.root.isConnected) return;
    if (Math.abs(innerWidth - st.width) <= 12) return;
    st.width = innerWidth;
    st.run?.();
  }, 280);
});

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-town-goto]');
  if (!b || !current?.root.isConnected) return;
  e.preventDefault();
  const book = window.TD_TOMES?.book;
  const i = current.anchors[b.dataset.townGoto];
  if (book?.jumpTo && i != null) book.jumpTo(i);
});

/* ---------------- discovery: search hits + shelf doors ---------------- */
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export async function townMatches(qtext) {
  const q = norm(qtext);
  if (q.length < 3) return [];
  const towns = await loadTownIndex().catch(() => []);
  return towns.filter((t) => {
    const names = [t.town, t.name, `${t.town} ${t.state}`, ...(t.keywords || [])].map(norm).filter((n) => n.length >= 3);
    return names.some((n) => n === q || n.startsWith(q) || q.startsWith(n + ' ') || q.endsWith(' ' + n) || q.includes(' ' + n + ' '));
  });
}
export async function townSearchHit(qtext) {
  const hits = await townMatches(qtext);
  if (!hits.length) return '';
  return `<section class="tdw-hit" aria-label="Town Dossier">${hits.map((t) => `<a class="tdw-hit-a" href="#/town/${encodeURIComponent(t.town_id)}"><span class="tdw-hit-k">Town Dossier</span><b>${esc(t.name || t.title)}</b><span>${esc(t.title)}</span><span class="tdw-hit-go">Open the Town Book →</span></a>`).join('')}</section>`;
}
export async function townDoor(where = '') {
  const towns = await loadTownIndex().catch(() => []);
  if (!towns.length) return '';
  const names = towns.map((t) => t.name || t.title).join(' · ');
  return `<section class="tdw-door" aria-labelledby="tdw-door-h${esc(where)}"><div><p class="tdw-kicker">Town Books</p><h2 id="tdw-door-h${esc(where)}">Town Dossiers</h2><p>A whole town told as one continuous story, chapter by chapter, with sources and links into the app. Now on the shelf: <b>${esc(names)}</b>.</p></div><a class="btn ghost" href="#/towns">Open Town Dossiers →</a></section>`;
}
