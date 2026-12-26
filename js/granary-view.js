// Private family file renderer (Book + Scroll in the 'granary' theme). Shared by granary.html and the
// in-app listing page. No record content lives here: callers pass the row read from
// public.owner_private_records, which RLS returns only to the owner account.
import { esc } from './util.js';
import { bookShell, bookCover, pageHead, folio, rule, wordmark, scrollShell } from './tome.js';

const paras = (t, cls = 'line') => String(t || '').split(/\n{2,}|\n/).filter(Boolean).map((x) => '<p class="' + cls + '">' + esc(x) + '</p>').join('');
const wheat = (cls = 'line') => '<svg class="gr-wheat ' + cls + '" viewBox="0 0 120 28" aria-hidden="true"><use href="#wheat"/></svg>';
const safeHref = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const link = (u, label) => { const h = safeHref(u); return h ? '<a href="' + esc(h) + '" target="_blank" rel="noopener noreferrer">' + esc(label || h) + '</a>' : esc(label || ''); };

// The family plate (private Storage, signed URL fetched only for the owner account).
function plateFigure(url, row) {
  if (!url || !/^https:\/\//.test(url)) return '';
  const cap = row.card?.image_caption || 'Illustration, not a photograph';
  return '<figure class="gr-plate"><img src="' + esc(url) + '" alt="' + esc('Illustration, not a photo: ' + (row.name || '')) + '" decoding="async"><figcaption>' + esc(cap) + '</figcaption></figure>';
}

function scrollContent(row) {
  const s = row.scroll || {};
  const card = row.card || {};
  const story = String(s.story || '').split(/\n{2,}|\n/).filter(Boolean);
  const first = story.shift() || '';
  const sf = s.story_fields || {};
  const labels = { significanceNote: 'Significance', architecturalNotes: 'Architectural notes' };
  return '<div class="sc-in gr-ledger">'
    + wordmark('line sc-brand')
    + '<div class="line"><span class="gr-stamp">Family file · Gussy only</span></div>'
    + '<div class="line sc-kick">The full Scroll · ' + esc(row.theme?.label || 'The Granary') + '</div>'
    + '<h2 class="line">' + esc(row.name) + '</h2>'
    + '<div class="line sc-place">' + esc(card.place || '') + '</div>'
    + wheat()
    + (first ? '<h3 class="line">The Story</h3><p class="line sc-hook"><span class="drop">' + esc(first[0]) + '</span>' + esc(first.slice(1)) + '</p>' + story.map((x) => '<p class="line">' + esc(x) + '</p>').join('') : '')
    + (s.history ? '<h3 class="line">History</h3>' + paras(s.history) : '')
    + (s.timeline?.length ? '<h3 class="line">Timeline</h3><ol class="sc-tl">' + s.timeline.map((t) => '<li class="line"><b>' + esc(t.year) + '</b> ' + esc(t.text) + '</li>').join('') + '</ol>' : '')
    + '<h3 class="line">Lore</h3>' + (s.lore ? paras(s.lore) : '<p class="line sc-empty">No lore recorded.</p>')
    + (s.ownership_chain || Object.keys(sf).length ? '<h3 class="line">Ownership &amp; story notes</h3><dl class="sc-facts">' + (s.ownership_chain ? '<div class="line"><dt>Ownership chain</dt><dd>' + esc(s.ownership_chain) + '</dd></div>' : '') + Object.entries(sf).filter(([, v]) => v).map(([k, v]) => '<div class="line"><dt>' + esc(labels[k] || k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>' : '')
    + (s.citations ? '<h3 class="line">Citations</h3>' + paras(s.citations) : '')
    + (s.sources?.length ? '<h3 class="line">Sources</h3><ul class="sc-src">' + s.sources.map((x) => '<li class="line">' + link(x.url, x.label || x.title) + '</li>').join('') + '</ul>' : '')
    + rule('line')
    + '<div class="line sc-sign">Gussy &amp; Grymm</div>'
    + '</div>';
}

function bookPages(row, imageUrl) {
  const card = row.card || {};
  const d = row.dossier || {};
  const name = row.name;
  const plate = '<div class="pg-plate gr-ledger">'
    + wordmark('pg-brand ink')
    + '<div class="ink"><span class="gr-stamp">Private residence · Family file</span></div>'
    + '<h2 class="ink">' + esc(name) + '</h2>'
    + '<p class="ink">' + esc(card.place || '') + '</p>'
    + wheat('ink')
    + (imageUrl && /^https:\/\//.test(imageUrl) ? '<figure class="gr-plate gr-plate-book ink"><img src="' + esc(imageUrl) + '" alt="' + esc('Illustration, not a photo: ' + name) + '" decoding="async"></figure>' : '')
    + '<p class="ink">' + esc(card.facts || '') + '</p>'
    + folio(1) + '</div>';
  const summary = '<div class="gr-ledger">' + pageHead(name, 'The record')
    + '<h3 class="ink">Summary</h3>' + paras(d.summary || card.summary, 'ink')
    + (card.loreTeaser ? '<h3 class="ink">What the listing says</h3><p class="ink">' + esc(card.loreTeaser) + '</p>' : '')
    + folio(2) + '</div>';
  const sections = d.story || [];
  const storyPages = [];
  for (let i = 0; i < sections.length; i += 2) {
    storyPages.push('<div class="gr-ledger">' + pageHead(name, 'The dossier')
      + sections.slice(i, i + 2).map((sec) => '<h3 class="ink">' + esc(sec.h) + '</h3>' + (sec.paras || []).map((p) => '<p class="ink">' + esc(p) + '</p>').join('')).join('')
      + folio(3 + storyPages.length) + '</div>');
  }
  const n0 = 3 + storyPages.length;
  const timeline = '<div class="gr-ledger">' + pageHead(name, 'Timeline')
    + '<h3 class="ink">Timeline</h3>'
    + '<ol class="pg-tl">' + (d.timeline || []).map((t) => '<li class="ink"><b>' + esc(t.date) + '</b> ' + esc(t.text) + '</li>').join('') + '</ol>'
    + ((d.lore || []).length ? '<h3 class="ink">Lore</h3>' + d.lore.map((l) => '<p class="ink">' + esc(typeof l === 'string' ? l : l.text) + (l && l.status ? ' <i>(' + esc(l.status) + ')</i>' : '') + '</p>').join('') : '')
    + folio(n0) + '</div>';
  const sources = '<div class="gr-ledger">' + pageHead(name, 'Sources')
    + '<h3 class="ink">Sources</h3>'
    + '<ul>' + (d.sources || []).map((x) => '<li class="ink">' + link(x.url, x.title || x.label) + '</li>').join('') + '</ul>'
    + (d.license_line ? '<p class="ink small">' + esc(d.license_line) + '</p>' : '')
    + wheat('ink')
    + folio(n0 + 1) + '</div>';
  return [plate, summary, ...storyPages, timeline, sources];
}

function inline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, t, u) => link(u.replace(/&amp;/g, '&'), t));
}
function markdown(md) {
  const out = [];
  const lines = String(md || '').split('\n');
  let list = null, table = null, quote = [];
  const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
  const closeTable = () => { if (table) { out.push('</tbody></table>'); table = null; } };
  const closeQuote = () => { if (quote.length) { out.push('<blockquote>' + quote.map((q) => '<p>' + inline(q) + '</p>').join('') + '</blockquote>'); quote = []; } };
  for (const raw of lines) {
    const ln = raw.replace(/\s+$/, '');
    if (/^\s*>/.test(ln)) { closeList(); closeTable(); quote.push(ln.replace(/^\s*>\s?/, '')); continue; }
    closeQuote();
    if (/^\|/.test(ln)) {
      closeList();
      const cells = ln.split('|').slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      if (!table) { out.push('<table><thead><tr>' + cells.map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>'); table = true; }
      else out.push('<tr>' + cells.map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>');
      continue;
    }
    closeTable();
    const m = ln.match(/^\s*([-*]|\d+\.)\s+(.*)$/);
    if (m) { const kind = /^\d/.test(m[1]) ? 'ol' : 'ul'; if (list !== kind) { closeList(); out.push('<' + kind + '>'); list = kind; } out.push('<li>' + inline(m[2]) + '</li>'); continue; }
    closeList();
    if (!ln.trim()) continue;
    if (/^---+$/.test(ln.trim())) { out.push('<hr>'); continue; }
    const h = ln.match(/^(#{1,4})\s+(.*)$/);
    if (h) { const lvl = Math.min(h[1].length + 1, 4); out.push('<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>'); continue; }
    out.push('<p>' + inline(ln) + '</p>');
  }
  closeQuote(); closeList(); closeTable();
  return out.join('\n');
}

export function renderGranaryRecord(row, imageUrl = '') {
  const card = row.card || {};
  const cover = bookCover({ kicker: 'Private family file', name: row.name, place: card.place || '', era: 'Listed as built 1920' });
  const book = bookShell({ id: row.id, name: row.name, pages: bookPages(row, imageUrl), cover, leather: '#2B2621', band: '#6E1E24' });
  const scroll = scrollShell({ id: row.id, kind: 'file', name: row.name, content: scrollContent(row), hint: 'Tap the seal to unroll the family Scroll' });
  return '<article class="gr-record granary-theme" data-theme="granary">'
    + '<header class="gr-title">'
    + '<p class="gr-kicker">Twysted Deeds · Private family file</p>'
    + '<h1>' + esc(row.name) + '</h1>'
    + '<p class="gr-place">' + esc(card.place || '') + '</p>'
    + wheat()
    + plateFigure(imageUrl, row)
    + '<p class="gr-theme-label">' + esc(row.theme?.label || 'The Granary — Harvest Ledger & Concrete') + ' · Scroll &amp; Book</p>'
    + '</header>'
    + '<p class="gr-private-note">Kept for Gussy &amp; Grymm only. This family file is private: it never appears for anyone else, in the public archive, search, map, feed or shelves.</p>'
    + '<section class="gr-block" id="book"><h2>The Book · Research dossier</h2>' + book + '</section>'
    + '<section class="gr-block" id="scroll"><h2>The Scroll · Full file</h2>' + scroll + '</section>'
    + (row.full_dossier_md ? '<details class="gr-full" id="full-dossier"><summary>Full research dossier (family copy)</summary><div class="gr-md">' + markdown(row.full_dossier_md) + '</div></details>' : '')
    + '</article>';
}
