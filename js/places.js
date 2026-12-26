// Shared place index and type-to-search picker (t391u).
// Public contribute forms and the staff Scroll editor both use this so Archive
// entries (e.g. palace-hotel-port-townsend) can be found the same way as for-sale listings.
// Recents live in this browser only.

const RECENT_KEY = 'td-recent-places';
const RECENT_CAP = 8;

export function allPlaces(feed) {
  const map = new Map();
  for (const l of [...(feed?.listings || []), ...(feed?.theArchive || []), ...(feed?.heritage || [])]) {
    if (l?.id && !map.has(l.id)) map.set(l.id, l);
  }
  if (feed?.byId) for (const l of feed.byId.values()) if (l?.id && !map.has(l.id)) map.set(l.id, l);
  return [...map.values()];
}

export function placeLine(l) {
  if (!l) return '';
  return [l.name, l.place || [l.city, l.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
}

export function placeHaystack(l) {
  return [l.name, l.place, l.city, l.county, l.state, l.id, String(l.id || '').replace(/-/g, ' ')]
    .filter(Boolean).join(' ').toLowerCase();
}

export function filterPlaces(list, q) {
  const parts = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return list;
  return list.filter((l) => {
    const h = placeHaystack(l);
    return parts.every((p) => h.includes(p));
  });
}

export function recentIds() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(v) ? v.map(String).filter(Boolean) : [];
  } catch { return []; }
}

export function rememberViewed(id) {
  if (!id) return;
  const next = [String(id), ...recentIds().filter((x) => x !== String(id))].slice(0, RECENT_CAP);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* private mode */ }
}

export function recentPlaces(feed) {
  const byId = feed?.byId || new Map();
  return recentIds().map((id) => byId.get(id)).filter(Boolean);
}

function rowHtml(l, { recent = false, selected = false } = {}) {
  const sub = l.place || [l.city, l.state].filter(Boolean).join(', ') || '';
  return `<button type="button" class="td-pp-item${selected ? ' on' : ''}" data-pp-id="${esc(l.id)}" role="option" aria-selected="${selected ? 'true' : 'false'}">`
    + `<span class="td-pp-name">${esc(l.name)}</span>`
    + (sub ? `<span class="td-pp-sub">${esc(sub)}</span>` : '')
    + (recent ? '<span class="td-pp-tag">Recent</span>' : '')
    + `</button>`;
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// After the page is painted: turn every [data-place-picker] into a type-to-search list.
export function wirePlacePickers(root, ctx) {
  const places = allPlaces(ctx.feed);
  root.querySelectorAll('[data-place-picker]').forEach((box) => {
    if (box.dataset.wired) return;
    box.dataset.wired = '1';
    const hidden = box.querySelector('input[name="listing_id"], input[data-pp-value]');
    const q = box.querySelector('[data-pp-q]');
    const list = box.querySelector('[data-pp-list]');
    const chosen = box.querySelector('[data-pp-chosen]');
    const required = box.dataset.ppRequired !== '0';
    if (!hidden || !q || !list) return;

    const recents = recentPlaces(ctx.feed);
    let active = -1;
    let shown = [];

    const setChosen = (l, { close = true } = {}) => {
      hidden.value = l ? l.id : '';
      if (chosen) {
        if (l) {
          chosen.hidden = false;
          chosen.innerHTML = `<b>${esc(l.name)}</b>${l.place ? ` · ${esc(l.place)}` : ''}`;
        } else {
          chosen.hidden = true;
          chosen.textContent = '';
        }
      }
      if (l) q.value = placeLine(l);
      if (close) { list.hidden = true; list.innerHTML = ''; active = -1; }
    };

    const openList = (query) => {
      const recSet = new Set(recents.map((x) => x.id));
      const qEmpty = !String(query || '').trim();
      const recMatch = qEmpty ? recents : filterPlaces(recents, query);
      const rest = filterPlaces(places, query).filter((l) => !recMatch.some((r) => r.id === l.id));
      shown = [...recMatch.map((l) => ({ l, recent: recSet.has(l.id) })), ...rest.map((l) => ({ l, recent: false }))].slice(0, 40);
      if (!shown.length) {
        list.hidden = false;
        list.innerHTML = `<p class="td-pp-empty">${qEmpty ? 'Type a name, town or state.' : 'No place matches that search. Try another name, town or state.'}</p>`;
        active = -1;
        return;
      }
      const label = qEmpty && recMatch.length ? `<p class="td-pp-head">Recently viewed</p>` : '';
      list.innerHTML = label + shown.map((row, i) => rowHtml(row.l, { recent: row.recent && qEmpty, selected: i === 0 && !qEmpty && shown.length === 1 })).join('');
      list.hidden = false;
      active = (!qEmpty && shown.length === 1) ? 0 : -1;
    };

    const pre = hidden.value || box.dataset.ppSelected || '';
    if (pre) {
      const l = ctx.feed.byId.get(pre) || places.find((x) => x.id === pre);
      if (l) setChosen(l);
    }

    q.addEventListener('focus', () => openList(q.value && hidden.value && placeLine(ctx.feed.byId.get(hidden.value)) === q.value ? '' : q.value));
    const onTyped = () => {
      if (hidden.value) hidden.value = '';
      if (chosen) { chosen.hidden = true; chosen.textContent = ''; }
      openList(q.value);
    };
    // Android IME: leave the suggestion list alone until the composed word is committed.
    let ppComposing = false;
    q.addEventListener('input', (e) => { if (ppComposing || e.isComposing) return; onTyped(); });
    q.addEventListener('compositionstart', () => { ppComposing = true; });
    q.addEventListener('compositionend', () => { ppComposing = false; onTyped(); });
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pp-id]'); if (!btn) return;
      const l = ctx.feed.byId.get(btn.dataset.ppId) || places.find((x) => x.id === btn.dataset.ppId);
      if (l) setChosen(l);
    });
    q.addEventListener('keydown', (e) => {
      if (list.hidden && (e.key === 'ArrowDown' || e.key === 'Enter')) { openList(q.value); e.preventDefault(); return; }
      if (e.key === 'Escape') { list.hidden = true; return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!shown.length) return;
        active = e.key === 'ArrowDown' ? Math.min(shown.length - 1, active + 1) : Math.max(0, active < 0 ? shown.length - 1 : active - 1);
        list.querySelectorAll('.td-pp-item').forEach((el, i) => el.classList.toggle('on', i === active));
        list.querySelectorAll('.td-pp-item')[active]?.scrollIntoView({ block: 'nearest' });
      }
      if (e.key === 'Enter' && active >= 0 && shown[active]) { e.preventDefault(); setChosen(shown[active].l); }
    });
    if (!document.documentElement.dataset.ppDoc) {
      document.documentElement.dataset.ppDoc = '1';
      document.addEventListener('click', (e) => {
        document.querySelectorAll('[data-place-picker]').forEach((b) => {
          const lst = b.querySelector('[data-pp-list]');
          if (lst && !b.contains(e.target)) lst.hidden = true;
        });
      });
    }
    if (required) {
      const form = box.closest('form');
      form?.addEventListener('submit', (e) => {
        if (!hidden.value) {
          e.preventDefault();
          q.focus();
          openList(q.value);
          q.setCustomValidity('Choose a place from the list.');
          q.reportValidity();
        } else q.setCustomValidity('');
      });
    }
  });
}
