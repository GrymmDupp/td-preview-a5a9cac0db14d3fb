import { html, esc } from '../util.js';
import { allPlaces, placeLine, wirePlacePickers } from '../places.js';
import { loadVisited, visitFor } from '../visited.js';

// Staff-only editor for the sealed Scroll (public.listing_full). Opens already
// bound to the place when reached from a listing page. Saving goes through
// staff_upsert_listing_full (admins and moderators only). Public UI is unchanged.

const STORY_FIELD_KEYS = [
  ['architecturalNotes', 'architectural_notes', 'Architectural notes'],
  ['vacancyYears', 'vacancy_years', 'Vacancy years'],
  ['failureReason', 'failure_reason', 'Failure reason'],
  ['significanceNote', 'significance', 'Significance'],
];

function sourcesToText(src) {
  if (!Array.isArray(src)) return '';
  return src.map((s) => {
    if (!s) return '';
    if (typeof s === 'string') return s;
    const url = s.url || s.href || '';
    const label = s.label || s.title || '';
    if (label && url) return `${label} | ${url}`;
    return url || label;
  }).filter(Boolean).join('\n');
}

function parseSources(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const m = line.split(/\s+\|\s+/);
    if (m.length >= 2) {
      const url = m[m.length - 1].trim();
      const label = m.slice(0, -1).join(' | ').trim();
      return { url, label: label || url };
    }
    if (/^https?:\/\//i.test(line)) return { url: line, label: line };
    return { url: '', label: line };
  });
}

function timelineToText(tl) {
  if (!Array.isArray(tl)) return '';
  return tl.map((t) => {
    const year = t?.year ?? '';
    const text = String(t?.text || '').trim();
    if (!text && year === '') return '';
    return year === '' ? text : `${year} — ${text}`;
  }).filter(Boolean).join('\n');
}

function parseTimeline(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(\d{3,4})\s*[—–:\-]\s*(.+)$/);
    if (m) return { year: +m[1], text: m[2].trim() };
    const y = line.match(/^(\d{3,4})\s+(.*)$/);
    if (y && y[2]) return { year: +y[1], text: y[2].trim() };
    return { year: null, text: line };
  }).filter((x) => x.text);
}

function loreToText(lore) {
  if (Array.isArray(lore)) return lore.map((x) => String(x || '').trim()).filter(Boolean).join('\n');
  return String(lore || '');
}

function fieldsFromFile(f) {
  const sf = f?.storyFields || {};
  return {
    story: f?.story || '',
    history: f?.history || '',
    lore: loreToText(f?.lore),
    citations: f?.citation || f?.citations || '',
    sources: sourcesToText(f?.sources),
    timeline: timelineToText(f?.timeline),
    ownership: f?.ownershipChain || '',
    architecturalNotes: sf.architecturalNotes || '',
    vacancyYears: sf.vacancyYears || '',
    failureReason: sf.failureReason || '',
    significanceNote: sf.significanceNote || '',
    dossier_md: typeof f?.dossier_md === 'string' ? f.dossier_md : (typeof f?.dossier === 'string' ? f.dossier : ''),
  };
}

function payloadFromForm(d) {
  const storyFields = {};
  for (const [js, db] of STORY_FIELD_KEYS) {
    const v = String(d[js] || '').trim();
    if (v) storyFields[db] = v;
  }
  const timeline = parseTimeline(d.timeline).map((t) => (t.year == null ? { text: t.text } : t));
  return {
    story: d.story || '',
    history: d.history || '',
    lore: d.lore || '',
    citations: d.citations || '',
    sources: parseSources(d.sources),
    timeline,
    ownership_chain: d.ownership || '',
    story_fields: storyFields,
    dossier_md: d.dossier_md || '',
  };
}

export function staffScrollHref(id) {
  return `#/staff-scroll/${encodeURIComponent(id)}`;
}

export function staffScrollButton(id, { className = 'btn', label = 'Edit this Scroll' } = {}) {
  return `<a class="${className}" href="${staffScrollHref(id)}">${label}</a>`;
}

export function staffScrollEntry(id) {
  return `<div class="staff-scroll-entry"><p class="se-kicker" style="margin:0 0 .45em">Staff desk</p>
    <a class="btn" href="${staffScrollHref(id)}">Edit this Scroll</a>
    <span class="muted small">Opens already set to this place, with no picker.</span></div>`;
}

function gate(ctx) {
  if (!ctx.me) return html`<div class="empty-state se-page"><h1>A locked door</h1><p>This desk is kept by the keepers of the archive.</p><p><a class="btn" href="#/">Back home</a> <button class="btn ghost" data-signin>Keepers sign in</button></p></div>`;
  if (!ctx.canMod) return html`<div class="empty-state se-page"><h1>A locked door</h1><p>This desk is kept by the keepers of the archive, and the door stays shut to readers.</p><p><a class="btn" href="#/">Back home</a></p></div>`;
  return null;
}

function pickerPage(ctx) {
  return html`<div class="se-page">
    <div class="page-head"><h1>Edit a Scroll</h1>
      <p class="muted">Staff only. Type a name, town or state to open that place’s Scroll. Recently viewed places are listed first. On a place’s own page, use <b>Edit this Scroll</b> and this search is skipped.</p>
    </div>
    <form class="form se-form" data-scroll-pick>
      <div class="td-pp" data-place-picker data-pp-required="1">
        <label>Find a place
          <input type="search" data-pp-q placeholder="Type a name, town or state" autocomplete="off" enterkeyhint="search" aria-autocomplete="list">
        </label>
        <input type="hidden" name="listing_id" value="" required>
        <div class="td-pp-list" data-pp-list hidden role="listbox"></div>
        <p class="td-pp-chosen" data-pp-chosen hidden></p>
      </div>
      <p class="row"><button class="btn" type="submit">Open this Scroll</button></p>
    </form>
  </div>`;
}

function editorPage(l, fields, { saved = false, missing = false } = {}) {
  const vis = visitFor(l.id);
  const walked = vis ? `Walked by Gussy &amp; Grymm${vis.years ? ' · ' + esc(vis.years) : ''}` : '';
  return html`<div class="se-page">
    <div class="page-head se-head">
      <p class="se-kicker">Staff desk · the Scroll</p>
      <h1>${l.name}</h1>
      <p class="muted">${l.place || ''}${walked ? html`<br><span class="se-walked">${walked}</span>` : ''}</p>
      <p class="small"><a href="#/l/${encodeURIComponent(l.id)}?at=file">Back to the listing · open the Scroll</a></p>
    </div>
    ${saved ? html`<p class="se-saved" role="status">Sealed. The Scroll for this place now carries your changes. They are live for anyone who can open the file.</p>` : ''}
    ${missing ? html`<p class="se-note">This place did not yet have a Scroll row. Saving will bind one under <code>${l.id}</code>.</p>` : ''}
    <form class="form se-form" data-scroll-save="${l.id}">
      <label>The Story<textarea name="story" rows="8" maxlength="100000" placeholder="The sourced story, as it should appear on the Scroll.">${fields.story}</textarea></label>
      <label>History<textarea name="history" rows="6" maxlength="100000">${fields.history}</textarea></label>
      <label>Timeline <span class="muted">One event a line: 1889 — A sea captain built the brick block.</span>
        <textarea name="timeline" rows="6" maxlength="20000" placeholder="1889 — …">${fields.timeline}</textarea></label>
      <label>Lore <span class="muted">One claim a line. Lore is labeled as a claim on the Scroll.</span>
        <textarea name="lore" rows="5" maxlength="50000">${fields.lore}</textarea></label>
      <label>Citations<textarea name="citations" rows="4" maxlength="20000">${fields.citations}</textarea></label>
      <label>Sources <span class="muted">One a line: Label | https://…</span>
        <textarea name="sources" rows="5" maxlength="20000">${fields.sources}</textarea></label>
      <label>Ownership chain<textarea name="ownership" rows="3" maxlength="20000">${fields.ownership}</textarea></label>
      <details class="se-more">
        <summary>Story notes and dossier text</summary>
        <label>Architectural notes<input name="architecturalNotes" maxlength="2000" value="${fields.architecturalNotes}"></label>
        <label>Vacancy years<input name="vacancyYears" maxlength="200" value="${fields.vacancyYears}"></label>
        <label>Failure reason<input name="failureReason" maxlength="2000" value="${fields.failureReason}"></label>
        <label>Significance<textarea name="significanceNote" rows="3" maxlength="4000">${fields.significanceNote}</textarea></label>
        <label>Dossier notes (markdown)<textarea name="dossier_md" rows="6" maxlength="100000">${fields.dossier_md}</textarea></label>
      </details>
      <p class="small muted">These words go on the sealed Scroll as Gussy &amp; Grymm keep it. Write only what the record supports, and label legend as a claim.</p>
      <p class="row se-actions"><button class="btn" type="submit">Seal these changes</button>
        <a class="btn ghost" href="#/l/${encodeURIComponent(l.id)}?at=file">Cancel</a></p>
      <p class="se-status muted small" data-se-status hidden></p>
    </form>
  </div>`;
}

export async function scrollEdit(ctx, q, id) {
  const blocked = gate(ctx);
  if (blocked) return blocked;
  const lid = id || q.get('listing') || '';
  await loadVisited();
  if (!lid) return pickerPage(ctx);
  const l = ctx.feed.byId.get(lid) || allPlaces(ctx.feed).find((x) => x.id === lid);
  if (!l) return html`<div class="empty-state se-page"><h1>Place not found</h1>
    <p>No listing or Archive entry uses the id <code>${lid}</code>.</p>
    <p><a class="btn" href="#/staff-scroll">Search for a place</a></p></div>`;
  let full = null, missing = false;
  try { full = await ctx.be.getFullFile(l.id); } catch { full = null; }
  if (!full) missing = true;
  const fields = fieldsFromFile(full || {});
  const saved = q.get('saved') === '1';
  return editorPage(l, fields, { saved, missing });
}

export function wireScrollEdit(root, ctx, { toast, route } = {}) {
  wirePlacePickers(root, ctx);
  root.querySelectorAll('form[data-scroll-pick]').forEach((f) => {
    if (f.dataset.wired) return;
    f.dataset.wired = '1';
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = new FormData(f).get('listing_id');
      if (!id) return;
      location.hash = staffScrollHref(id);
    });
  });
  root.querySelectorAll('form[data-scroll-save]').forEach((f) => {
    if (f.dataset.wired) return;
    f.dataset.wired = '1';
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!ctx.canMod) { toast?.('Staff only.'); return; }
      const id = f.dataset.scrollSave;
      const d = Object.fromEntries(new FormData(f).entries());
      const status = f.querySelector('[data-se-status]');
      const btn = f.querySelector('button[type=submit]');
      if (btn) btn.disabled = true;
      if (status) { status.hidden = false; status.textContent = 'Sealing the Scroll…'; }
      try {
        if (!ctx.be?.saveFullFile) throw new Error('This session cannot write the Scroll. Reload and sign in again as staff.');
        await ctx.be.saveFullFile(id, payloadFromForm(d));
        toast?.('Sealed. The Scroll is updated.');
        const next = `#/staff-scroll/${encodeURIComponent(id)}?saved=1`;
        if (location.hash === next) route?.();
        else location.hash = next;
      } catch (err) {
        if (status) status.textContent = err.message || 'Could not seal the Scroll.';
        toast?.(err.message || 'Could not seal the Scroll.');
        if (btn) btn.disabled = false;
      }
    });
  });
}
