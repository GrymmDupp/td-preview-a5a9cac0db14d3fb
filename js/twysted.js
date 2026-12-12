// Twysted History Tours: Sandusky, OH + Ypsilanti, MI (t477u, t478u, t523u). PUBLIC since 2026-12-11 (Grymm: researched layers public).
// Everyone reads the scrubbed copy in public.twysted_public_records (RLS: published rows, anon + authenticated).
// That copy never holds tour_notes, opening_script or tour_fit_note, and residential stops ship area-only
// (private_home + area circle, no address, no house photo). Signed-in project admins also get their
// admin_project_records rows merged in (Gussy's field notes, Grymm's opening scripts, stops held for a privacy
// scrub): those stay admin-only and are never written to localStorage.
import { html, raw, esc } from './util.js';
import { plate } from './components.js';
import { scrollShell, wordmark, rule } from './tome.js';

export const TWYSTED = { key: 'twysted_sandusky', label: 'Twysted History Tours', color: '#A6894A' };
// t523u: the admin shelf + Dossier read every Twysted city project (route keys unchanged).
export const TWYSTED_PROJECTS = [['twysted_sandusky', 'Sandusky'], ['twysted_ypsilanti', 'Ypsilanti']];
const cityOf = (r) => (r && (r._city || r.town)) || 'Sandusky';

export const twystedAdmin = (ctx) => !!(ctx && ctx.me && ctx.me.is_admin && !ctx.visitor && ctx.be && typeof ctx.be.adminProjectRecords === 'function');

// Private residences (js/privacy.js rules): area label + circle only, no street address, no exact pin, no house photo.
export const isPrivTw = (r) => !!(r && (r.private_home === true || r.privateHome === true));
export const placeTw = (r) => isPrivTw(r) ? (r.area_label || r.town || 'An area of town') + ' · a private home: sidewalk view only' : (r.address || r.place || '');
// Admin rows keep their house-number IDs as DB keys; the public copy uses scrubbed slugs (no house numbers).
export const pubIdOf = (id) => id === 'aa-andres-home-423-jackson' ? 'aa-andres-home-jackson-st' : String(id || '').replace(/^(ypsi-uh-\d\d-)(.*)$/, (m, a, b) => a + b.replace(/-\d+(?=-|$)/g, ''));
let cache = null, cacheKey = null;
export async function twystedRecords(ctx) {
  const admin = twystedAdmin(ctx), key = admin ? 'a:' + ctx.me.id : 'p';
  if (cache && cacheKey === key) return cache;
  let pub = [];
  try { if (ctx && ctx.be && typeof ctx.be.twystedPublic === 'function') pub = (await ctx.be.twystedPublic()).map((x) => Object.assign(x, { _city: x.city || (x.project === 'twysted_ypsilanti' ? 'Ypsilanti' : 'Sandusky') })); } catch { pub = []; }
  let out = pub;
  if (admin) {
    try {
      const parts = await Promise.all(TWYSTED_PROJECTS.map(([p, c]) => ctx.be.adminProjectRecords(p).then((rows) => rows.map((x) => Object.assign(x, { _city: c }))).catch(() => [])));
      const adm = new Map(parts.flat().map((x) => [pubIdOf(x.id), x]));
      out = pub.map((x) => { const a = adm.get(x.id); if (!a) return x; adm.delete(x.id); return Object.assign({}, x, { opening_script: a.opening_script, tour_notes: a.tour_notes, tour_fit_note: a.tour_fit_note, _admin: true, _src_id: a.id }); });
      for (const a of adm.values()) out.push(Object.assign(a, { _admin: true, _held: true, _src_id: a.id }));
    } catch { /* admin extras are optional */ }
  }
  cache = out; cacheKey = key;
  return out;
}

const asPlate = (r) => ({ id: r.id, name: r.name, kind: /cemetery/i.test(r.kind || '') ? 'church' : (r.kind === 'saloon' || r.kind === 'theater') ? 'commercial' : r.kind, city: r.town || 'Sandusky', state: r.state || 'OH', layerI: { color: TWYSTED.color } });
const basisCls = (b) => /lore/i.test(b || '') ? 'lore' : /oral|lead/i.test(b || '') ? 'lead' : 'doc';
const basisTag = (b) => html`<span class="tw-basis ${basisCls(b)}">${b || 'Documented record'}</span>`;
// Tour offerings (t491u-t493u): the five titled downtown walking tours + the Tales & Ales pub series.
export const OFFERINGS = [['downtown-dare', 'Downtown Dare'], ['brothels-bootleggers', 'Brothels & Bootleggers'], ['boats-bastards', 'Boats & Bastards'], ['ashes-alibis', 'Ashes & Alibis'], ['deeds-dead-men', 'Deeds & Dead Men'], ['depot-town-dark', 'Depot Town: Tracks, Tunnels & the River'], ['uptown-haunts', 'Uptown Haunts'], ['tales-and-ales', 'Tales & Ales']];
const OFFL = Object.fromEntries(OFFERINGS);
export const themesOf = (r) => { const t = (Array.isArray(r.tour_themes) ? r.tour_themes : []).filter((x) => OFFL[x]); return t.length ? t : ['tales-and-ales']; };
const offIc = (k) => (typeof window !== 'undefined' && window.TDH && window.TDH.offIcon) ? raw(window.TDH.offIcon(k, 14)) : '';
const offTint = (k) => (typeof window !== 'undefined' && window.TDH && window.TDH.offTint) ? window.TDH.offTint(k) : '#A6894A';
const fitTags = (r) => { const t = themesOf(r); return html`<span class="tw-fits">${t.length > 1 ? html`<span class="tw-fit tw-split">Crossover · ${t.length}</span>` : ''}${t.map((k) => html`<span class="tw-fit tw-off" data-off="${k}" style="--off:${offTint(k)}">${offIc(k)} ${OFFL[k]}</span>`)}</span>`; };

// Stop labels (t531u) + clickable next stop (t532u). Walk order is read from the record's own tour_notes
// ("walk order, stop N of M", "Walk order: stop N of M", "Stop N of M | Tour:", "stop N of M.").
// Off-loop Tales & Ales stops never get a number; older downtown stops outside the numbered loop read "Bonus Stop".
const SHORT = { 'downtown-dare': 'Downtown Dare', 'brothels-bootleggers': 'Brothels & Bootleggers', 'boats-bastards': 'Boats & Bastards', 'ashes-alibis': 'Ashes & Alibis', 'deeds-dead-men': 'Deeds & Dead Men', 'depot-town-dark': 'Depot Town', 'uptown-haunts': 'Uptown Haunts', 'tales-and-ales': 'Tales & Ales' };
export function walkPos(r) {
  if (r && r.walk_n && r.walk_of) return { n: +r.walk_n, of: +r.walk_of };
  const tn = String((r && r.tour_notes) || '');
  const m = tn.match(/walk order[:,]?\s*stop\s*(\d+)\s*of\s*(\d+)/i) || tn.match(/\bstop\s*(\d+)\s*of\s*(\d+)\s*(?:\.|\|\s*Tour)/i);
  return m ? { n: +m[1], of: +m[2] } : null;
}
const walkThemesOf = (r) => themesOf(r).filter((k) => k !== 'tales-and-ales');
const projOf = (r) => (r && r.project) || (/^ypsi-/.test((r && r.id) || '') ? 'twysted_ypsilanti' : 'twysted_sandusky');
export function stopLabel(r) {
  const p = walkPos(r), wt = walkThemesOf(r);
  if (p) { const k = wt.includes(r.tour_theme) ? r.tour_theme : wt[0]; return { kind: 'stop', text: 'Stop ' + p.n + ' of ' + p.of + (k && SHORT[k] ? ' \u00b7 ' + SHORT[k] : ''), n: p.n, of: p.of }; }
  if (!wt.length) return { kind: 'ta', text: 'Tales & Ales' };
  return { kind: 'bonus', text: 'Bonus Stop \u00b7 ' + wt.map((k) => SHORT[k]).join(' \u00b7 ') };
}
const stopPill = (r) => { const s = stopLabel(r); return html`<span class="tw-stop tw-stop-${s.kind}">${s.text}</span>`; };
// Next stop on the same numbered loop: same project, same primary tour_theme, walk number + 1.
function nextStopOf(r, all) {
  const p = walkPos(r); if (!p || p.n >= p.of) return null;
  if (r.next_stop_id) { const h = (all || []).find((x) => x.id === r.next_stop_id); if (h) return { rec: h, n: p.n + 1, of: p.of }; }
  const hit = (all || []).find((x) => x.id !== r.id && projOf(x) === projOf(r) && x.tour_theme === r.tour_theme && (walkPos(x) || {}).n === p.n + 1);
  return hit ? { rec: hit, n: p.n + 1, of: p.of } : null;
}
let dossierAll = [];
// Admins only: a quiet note that they also see the field notes, scripts and held stops. Visitors see nothing here.
const adminNote = (ctx) => twystedAdmin(ctx) ? html`<p class="tw-admin-note small" role="note"><b>Admin view.</b> You also see Gussy’s field notes, Grymm’s opening scripts and any stop held back for a privacy scrub (marked Held). Visitors see only the published stops.</p>` : '';

const cardPhoto = (r) => {
  if (isPrivTw(r)) return null;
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
    <div class="card-badges"><span class="layer" style="--c:${TWYSTED.color}" data-hl="twysted"><span class="dot"></span>${TWYSTED.label}</span> <span class="status arch">${r.status || 'Tour stop'}</span>${r._held ? html` <span class="status off" title="Admin only: held for a privacy scrub">Held</span>` : ''}</div>
    <div class="tw-stoprow">${stopPill(r)}</div>
    <div class="tw-fitrow">${fitTags(r)}</div>
    <h3><a href="${href}">${r.name}</a></h3>
    <div class="card-place">${placeTw(r)}</div>
    <p class="card-story">${r.summary || ''}</p>
    ${r.tour_fit_note ? html`<p class="small tw-fitnote">${r.tour_fit_note}</p>` : ''}
    ${r.lore_teaser ? html`<p class="card-facts tw-teaser"><i>${r.lore_teaser}</i></p>` : ''}
    <div class="card-foot"><span class="posted">${nl ? nl + (nl === 1 ? ' lore line' : ' lore lines') : 'History only'} · ${(r.sources || []).length} sources</span>
      <a class="file-state open" href="${href}">Open the Scroll</a></div>
  </div></article>`;
}

export async function twystedBrowse(ctx, q) {
  ensureCss();   // t531u: stop-pill styles on the admin shelf cards
  const ALLR = await twystedRecords(ctx); let fit = (q && q.get('fit')) || ''; if (!OFFL[fit]) fit = '';
  const has = (r, k) => themesOf(r).includes(k);
  const R = fit ? ALLR.filter((r) => has(r, fit)) : ALLR;
  const fl = (k, t, n) => html`<a class="btn sm tw-offchip ${fit === k ? '' : 'ghost'}" data-off="${k || 'all'}" href="#/browse?project=${TWYSTED.key}${k ? '&fit=' + k : ''}" aria-pressed="${fit === k ? 'true' : 'false'}">${k ? offIc(k) : ''} ${t} (${n})</a>`;
  return html`<div class="page-head tw-head"><h1>${TWYSTED.label}</h1>
    <p class="muted">Downtown walking-tour offerings and Tales &amp; Ales research for Twysted History Tours. Each Scroll keeps the documented record apart from local ghost lore and oral tradition.</p>
    ${adminNote(ctx)}
    <p class="small"><a href="#/browse">← Back to Browse</a> · <a href="live/?tw=1">See these on the Live map →</a></p></div>
  <div class="tw-fitbar" role="group" aria-label="Tour offering">${fl('', 'All', ALLR.length)} ${OFFERINGS.map(([k, t]) => fl(k, t, ALLR.filter((r) => has(r, k)).length))}</div>
  <p class="small muted tw-offnote">The five titled tours are tight, walkable 1.5–2 hour downtown loops; Tales &amp; Ales gathers the pub series and the far-flung Erie County tales. Crossover stops appear under every offering they belong to.</p>
  <div class="result-bar" id="results"><strong>${R.length} ${R.length === 1 ? 'tour stop' : 'tour stops'}</strong></div>
  ${R.length ? html`<div class="grid tw-grid">${R.map(twystedCard)}</div>` : html`<div class="empty-state"><p class="se-h">Nothing filed yet</p><p>No Twysted History tour stops have been published yet.</p></div>`}`;
}

const lines = (t) => String(t || '').split(/\n{2,}|\n/).filter(Boolean).map((x) => '<p class="line">' + esc(x) + '</p>').join('');
function scrollContent(r) {
  const story = String(r.story || '').split(/\n{2,}|\n/).filter(Boolean);
  const first = story.shift() || '';
  const lore = Array.isArray(r.lore) ? r.lore : [];
  const src = Array.isArray(r.sources) ? r.sources : [];
  return '<div class="sc-in">' + wordmark('line sc-brand')
    + '<div class="line sc-kick">Twysted History Tours · Sandusky & Ypsilanti</div>'
    + '<h2 class="line">' + esc(r.name) + '</h2><div class="line sc-place">' + esc(placeTw(r)) + '</div>' + rule('line')
    + ((r.tour_fit || []).length ? '<p class="line">' + String(fitTags(r)) + '</p>' + (r.tour_fit_note ? '<p class="line sc-small">' + esc(r.tour_fit_note) + '</p>' : '') : '')
    + (first ? '<h3 class="line">The Story</h3><p class="line sc-hook"><span class="drop">' + esc(first[0]) + '</span>' + esc(first.slice(1)) + '</p>' + story.map((x) => '<p class="line">' + esc(x) + '</p>').join('') : '')
    + (r.history ? '<h3 class="line">Documented history ' + String(basisTag('Documented record')) + '</h3>' + lines(r.history) : '')
    + (Array.isArray(r.timeline) && r.timeline.length ? '<h3 class="line">Timeline</h3><ol class="sc-tl">' + r.timeline.map((t) => '<li class="line"><b>' + esc(t.year) + '</b> ' + esc(t.text) + '</li>').join('') + '</ol>' : '')
    + '<h3 class="line">Ghost lore &amp; oral tradition</h3>' + (lore.length ? '<ul class="sc-lore tw-lore">' + lore.map((x) => '<li class="line">' + String(basisTag(x.basis)) + ' ' + esc(x.text) + (x.source ? ' <span class="sc-host">' + esc(x.source) + '</span>' : '') + '</li>').join('') + '</ul><p class="line sc-small">Lore, sightings and tour leads are told as stories and claims, not as fact. Only the documented history above is drawn from the written record.</p>' : '<p class="line sc-empty">No lore gathered for this place yet.</p>')
    + (r._admin && r.tour_notes ? '<h3 class="line">On the walk (admin notes)</h3>' + lines(r.tour_notes) : '')
    + '<h3 class="line">Citations &amp; sources</h3><ul class="sc-src">' + src.map((s) => '<li class="line">' + String(basisTag(s.basis)) + ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener nofollow">' + esc(s.label) + '</a></li>').join('') + '</ul>'
    + '<p class="line sc-note">View from public ground only. Never trespass, and ask before bringing a group inside a working business, library or museum.</p>'
    + '<div class="line sc-btns"><a class="bk-btn gold" href="#/browse?project=' + TWYSTED.key + '">Back to the Twysted History shelf</a><button class="bk-btn ghost" type="button" data-reroll>Roll it back up</button></div></div>';
}

// ---- Full Twysted Dossier (t496u, t497u): #/twysted/<id>[?from=live]. Public for every published stop; the opening
// script and field-notes editors render only for project admins (twystedAdmin).
const DOSSIER_CSS = '.twd{--ob:#0C0C0E;--cd:#141417;--hb:#2B2621;--ox:#6E1E24;--br:#A6894A;--vg:#4D6B63;--vl:#E5D9C3;--ash:#9B8F7E;color:var(--vl);max-width:980px;margin:0 auto}'
 + '.twd-bar.twd-top{position:sticky;top:var(--head-h,64px);z-index:18;margin:0 -4px .8em;padding:.45em .4em;background:linear-gradient(180deg,#0C0C0E 82%,rgba(12,12,14,.92));border-bottom:1px solid #2B2621;box-shadow:0 6px 14px rgba(0,0,0,.35)}'
 + '.twd-bar.twd-top a.live{background:#6E1E24;border:1.5px solid #A6894A;color:#E5D9C3;font-weight:700;letter-spacing:.03em;min-height:40px;padding:.5em 1.1em;box-shadow:inset 0 1px 0 rgba(229,217,195,.12)}'
 + '.twd-bar{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin:.4em 0 1em}.twd-bar a{display:inline-flex;align-items:center;gap:.3em;padding:.45em .9em;border:1.5px solid var(--hb);border-radius:999px;background:var(--cd);color:var(--vl);text-decoration:none;font-size:.92em}.twd-bar a.live{border-color:var(--br);color:var(--br)}'
 + '.twd h1{font-family:var(--serif,Georgia,serif);color:var(--vl);margin:.1em 0 .15em;line-height:1.15}.twd .twd-kick{color:var(--br);letter-spacing:.14em;text-transform:uppercase;font-size:.72em}.twd .twd-place{color:var(--ash);margin:0 0 .6em}'
 + '.twd-card{background:var(--cd);border:1.5px solid var(--hb);border-radius:10px;padding:1em 1.1em;margin:1em 0}.twd-card h2,.twd-card h3{font-family:var(--serif,Georgia,serif);color:var(--br);font-weight:600;margin:.2em 0 .5em;font-size:1.15em}.twd-card p{line-height:1.6;margin:.45em 0}'
 + '.twd-hero{position:relative;margin:0;background:var(--ob);border:1.5px solid var(--br);border-radius:10px;overflow:hidden;cursor:zoom-in}.twd-hero img{display:block;width:100%;aspect-ratio:16/10;height:auto;max-height:520px;object-fit:contain;background:#0C0C0E}.twd-hero figcaption{padding:.55em .8em;font-size:.85em;color:var(--vl);border-top:1px solid var(--hb);background:#141417}.twd-hero figcaption small{display:block;color:var(--ash);margin-top:.2em}'
 + '.twd-count{position:absolute;top:.6em;right:.6em;background:rgba(12,12,14,.82);color:var(--br);border:1px solid var(--br);border-radius:999px;padding:.15em .65em;font-size:.78em;letter-spacing:.05em}'
 + '.twd-strip{display:flex;gap:.5em;overflow-x:auto;padding:.6em 0 .2em;scroll-snap-type:x mandatory}.twd-strip button{flex:0 0 auto;width:92px;height:68px;padding:0;border:1.5px solid var(--hb);border-radius:6px;overflow:hidden;background:var(--ob);cursor:pointer;scroll-snap-align:start}.twd-strip button[aria-current="true"]{border-color:var(--br);box-shadow:0 0 0 1px var(--br)}.twd-strip img{width:100%;height:100%;object-fit:cover;display:block;filter:none}'
 + '.twd-nophoto{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4em;min-height:180px;background:var(--ob);border:1.5px solid var(--br);border-radius:10px;color:var(--ash);font-style:italic}'
 + '.twd-cue{background:linear-gradient(180deg,#1a1712,#141417);border:2px solid var(--br);border-radius:12px;padding:1.1em 1.2em;margin:1.1em 0;box-shadow:inset 0 0 0 4px #141417,inset 0 0 0 5px rgba(166,137,74,.35)}.twd-cue h2{font-family:var(--serif,Georgia,serif);color:var(--br);margin:0 0 .5em;font-size:1.1em;letter-spacing:.04em}.twd-cue .twd-cue-t{font-family:var(--serif,Georgia,serif);font-size:1.28em;line-height:1.6;color:var(--vl);white-space:pre-wrap}'
 + '.twd textarea{width:100%;box-sizing:border-box;min-height:9em;background:var(--ob);color:var(--vl);border:1.5px solid var(--hb);border-radius:8px;padding:.7em;font:inherit;font-size:1.02em;line-height:1.55}.twd textarea:focus{outline:none;border-color:var(--br)}.twd-cue textarea{font-family:var(--serif,Georgia,serif);font-size:1.15em}'
 + '.twd-btns{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin-top:.6em}.twd-btn{appearance:none;border:1.5px solid var(--br);background:var(--ox);color:var(--vl);padding:.5em 1.05em;border-radius:999px;font:inherit;font-weight:600;cursor:pointer}.twd-btn.ghost{background:transparent;color:var(--br)}.twd-btn[disabled]{opacity:.55;cursor:wait}.twd-msg{font-size:.88em;color:var(--ash)}.twd-msg.ok{color:#8fb3a8}.twd-msg.err{color:#d9a0a0}'
 + '.twd-meta{display:flex;flex-wrap:wrap;gap:.4em .9em;align-items:center;color:var(--ash);font-size:.9em}.twd-meta a{color:var(--br)}.twd .tw-basis{margin-left:.3em}.twd ol.twd-tl{padding-left:1.1em}.twd ol.twd-tl li{margin:.3em 0}.twd ul{padding-left:1.1em}.twd ul li{margin:.4em 0;line-height:1.5}.twd a{color:var(--br)}'
 + '.twd-look{display:flex;flex-wrap:wrap;gap:.45em}.twd-look a{padding:.35em .75em;border:1px solid var(--vg);border-radius:999px;color:var(--vl);text-decoration:none;font-size:.85em;background:rgba(77,107,99,.18)}'
 + '.twd-lb{position:fixed;inset:0;z-index:9999;background:rgba(12,12,14,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1em;color:#E5D9C3}.twd-lb img{max-width:96vw;max-height:72vh;object-fit:contain;border:1.5px solid #A6894A;border-radius:6px;background:#0C0C0E}.twd-lb .cap{max-width:760px;margin-top:.7em;font-size:.9em;text-align:center;line-height:1.5}.twd-lb .cap small{display:block;color:#9B8F7E;margin-top:.25em}.twd-lb .cap a{color:#A6894A}.twd-lb .nav{display:flex;gap:.6em;margin-top:.7em}.twd-lb button{appearance:none;border:1.5px solid #A6894A;background:#141417;color:#E5D9C3;border-radius:999px;padding:.4em .95em;font:inherit;cursor:pointer}'
 + '.tw-stop{display:inline-block;padding:.2em .8em;border-radius:999px;font-size:.76em;font-weight:700;letter-spacing:.08em;line-height:1.5}' + '.tw-stop-stop{background:#6E1E24;border:1.5px solid #A6894A;color:#E5D9C3;box-shadow:inset 0 0 0 1px #2B2621}' + '.tw-stop-bonus{background:#141417;border:1.5px dashed #A6894A;color:#E5D9C3}' + '.tw-stop-ta{background:#141417;border:1.5px solid #A6894A;color:#A6894A}' + '.tw-stoprow{margin:.1em 0 .45em}.twd-stoprow{margin:.2em 0 .5em}.twd-stoprow .tw-stop{font-size:.82em}' + '.twd-nextrow{margin:.9em 0 .2em;padding-top:.7em;border-top:1px solid #2B2621}' + '.twd a.twd-next{display:inline-block;padding:.5em 1em;border-radius:999px;background:#6E1E24;border:1.5px solid #A6894A;color:#E5D9C3;font-weight:700;text-decoration:none;letter-spacing:.02em;line-height:1.4}' + '.twd a.twd-next:hover,.twd a.twd-next:focus{background:#141417;color:#A6894A;outline:none}' + '@media (max-width:600px){.twd-cue .twd-cue-t{font-size:1.18em}.twd h1{font-size:1.5em}.twd-strip button{width:78px;height:58px}}';
function ensureCss() { if (typeof document === 'undefined' || document.getElementById('twd-css')) return; const s = document.createElement('style'); s.id = 'twd-css'; s.textContent = DOSSIER_CSS; document.head.appendChild(s); }
const imgsOf = (r) => isPrivTw(r) ? [] : (Array.isArray(r.images) ? r.images : []).filter((m) => m && typeof m === 'object' && /^https?:\/\//.test(m.url || ''));
const srcOf = (m) => m.source_url || m.source_page || '';
const capHtml = (m) => esc(m.caption || '') + '<small>' + esc([m.credit, m.license].filter(Boolean).join(' · ')) + (srcOf(m) ? ' · <a href="' + esc(srcOf(m)) + '" target="_blank" rel="noopener nofollow">Source</a>' : '') + '</small>';
const LOOKUPS = (n, city) => { const ypsi = /ypsilanti/i.test(city || ''); const qs = encodeURIComponent(String(n || '').split(/[:(]/)[0].replace(/['"‘’“”]/g, ' ').replace(/\s+/g, ' ').trim() + (ypsi ? ' Ypsilanti' : ' Sandusky')); return ypsi ? [
  ['AADL Old News', 'https://aadl.org/search/community/' + qs],
  ['Ypsilanti Historical Society', 'https://www.google.com/search?q=site%3Aypsihistory.org+' + qs],
  ['Chronicling America (LOC)', 'https://chroniclingamerica.loc.gov/search/pages/results/?state=Michigan&proxtext=' + qs],
  ['Wikimedia Commons', 'https://commons.wikimedia.org/w/index.php?search=' + qs + '&title=Special:MediaSearch&type=image'],
  ['DPLA', 'https://dp.la/search?q=' + qs]] : [
  ['Sandusky Library Archives', 'https://www.google.com/search?q=site%3Asanduskylib.org+' + qs],
  ['Chronicling America (LOC)', 'https://chroniclingamerica.loc.gov/search/pages/results/?state=Ohio&proxtext=' + qs],
  ['Wikimedia Commons', 'https://commons.wikimedia.org/w/index.php?search=' + qs + '&title=Special:MediaSearch&type=image'],
  ['Erie County Historical Society', 'https://www.google.com/search?q=Erie+County+Historical+Society+Ohio+' + qs],
  ['DPLA', 'https://dp.la/search?q=' + qs]]; };

// Twyst Back Time (t535u, t538u): the Dossier hands its photos to the shared camera overlay (js/beyond-the-veil.js).
const btvPhotos = (r) => imgsOf(r).map((m) => ({ url: m.url, caption: m.caption || '', credit: [m.credit, m.license].filter(Boolean).join(' · ') }));
const btvEye = '<svg class="btv-eye" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M5 20.2c4.2-1.6 9.8-1.6 14 0" opacity=".7"/></svg>';
const btvRow = () => '<div class="btv-row"><button type="button" class="btv-btn" data-twd-btv aria-label="Twyst Back Time: layer the old photo over the street with your camera">' + btvEye + '<span>Twyst Back Time</span></button></div>';
function openVeilFor(r) {
  if (!r || typeof window.openBeyondTheVeil !== 'function') return;
  const w = (window.BeyondTheVeil && window.BeyondTheVeil.ordered) ? window.BeyondTheVeil.ordered(btvPhotos(r)) : btvPhotos(r);
  window.openBeyondTheVeil({ title: r.name, subtitle: [stopLabel(r).text, placeTw(r)].filter(Boolean).join(' \u00b7 '), photos: w });
}
let dossierCtx = null, dossierRec = null, lbIdx = 0;
function gallery(r) {
  const I = imgsOf(r);
  if (isPrivTw(r)) return '<div class="twd-nophoto" role="img" aria-label="No photograph shown"><span style="font-size:1.6em;color:#A6894A">✦</span>Someone lives here, so no photograph of the house is shown</div>';
  if (!I.length) return '<div class="twd-nophoto" role="img" aria-label="No photograph on file"><span style="font-size:1.6em;color:#A6894A">✦</span>No photograph on file</div>';
  const pairHero = (window.BeyondTheVeil && window.BeyondTheVeil.heroHtml) ? window.BeyondTheVeil.heroHtml(btvPhotos(r), r.name, 'data-twd-btv') : '';
  if (pairHero) return pairHero + btvRow() + (I.length > 2 || I.length === 2 ? '<div class="twd-strip" role="list" aria-label="All photos">' + I.map((m, i) => '<button type="button" role="listitem" data-twd-thumb="' + i + '" aria-label="Photo ' + (i + 1) + ' of ' + I.length + '"><img src="' + esc(m.url) + '" alt="' + esc(m.caption || '') + '" loading="lazy" referrerpolicy="no-referrer"></button>').join('') + '</div>' : '');
  return '<figure class="twd-hero" data-twd-open="0"><img id="twd-hero-img" src="' + esc(I[0].url) + '" alt="' + esc(I[0].caption || r.name) + '" decoding="async" referrerpolicy="no-referrer">'
    + (I.length > 1 ? '<span class="twd-count">' + I.length + ' photos</span>' : '')
    + '<figcaption id="twd-hero-cap">' + capHtml(I[0]) + '</figcaption></figure>'
    + (I.length > 1 ? '<div class="twd-strip" role="list" aria-label="All photos">' + I.map((m, i) => '<button type="button" role="listitem" data-twd-thumb="' + i + '" aria-current="' + (i ? 'false' : 'true') + '" aria-label="Photo ' + (i + 1) + ' of ' + I.length + '"><img src="' + esc(m.url) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>').join('') + '</div>' : '');
}
// t549u: the Twyst Back Time button only when the stop has a historic EXTERIOR photograph (no interiors, signs or modern-only).
const btvOk = (r) => !isPrivTw(r) && !!(window.BeyondTheVeil && window.BeyondTheVeil.hasVeil && window.BeyondTheVeil.hasVeil(btvPhotos(r)));
const galleryWithBtv = (r) => { const g = gallery(r); return g.indexOf('btv-hero') >= 0 || !btvOk(r) ? g : g + btvRow(); };
function setHero(i) {
  const I = imgsOf(dossierRec || {}); const m = I[i]; if (!m) return;
  const im = document.getElementById('twd-hero-img'), cp = document.getElementById('twd-hero-cap'), fg = document.querySelector('.twd-hero');
  if (im) { im.src = m.url; im.alt = m.caption || ''; } if (cp) cp.innerHTML = capHtml(m); if (fg) fg.dataset.twdOpen = String(i);
  document.querySelectorAll('[data-twd-thumb]').forEach((b) => b.setAttribute('aria-current', b.dataset.twdThumb === String(i) ? 'true' : 'false'));
}
function lightbox(i) {
  const I = imgsOf(dossierRec || {}); if (!I.length) return; lbIdx = (i + I.length) % I.length; const m = I[lbIdx];
  let d = document.getElementById('twd-lb');
  if (!d) { d = document.createElement('div'); d.id = 'twd-lb'; d.className = 'twd-lb'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); document.body.appendChild(d); }
  d.innerHTML = '<img src="' + esc(m.url) + '" alt="' + esc(m.caption || '') + '" referrerpolicy="no-referrer"><div class="cap">' + capHtml(m) + (m.license ? '<small>License: ' + esc(m.license) + '</small>' : '') + '</div><div class="nav">' + (I.length > 1 ? '<button type="button" data-twd-lb="prev">← Prev</button><span style="align-self:center;color:#9B8F7E">' + (lbIdx + 1) + ' / ' + I.length + '</span><button type="button" data-twd-lb="next">Next →</button>' : '') + '<button type="button" data-twd-lb="close">Close ✕</button></div>';
}
function nextLinkOf(r) {
  const nx = nextStopOf(r, dossierAll);
  return nx ? '<a class="twd-next" href="#/twysted/' + encodeURIComponent(nx.rec.id) + (typeof location !== 'undefined' && /[?&]from=live/.test(location.hash) ? '?from=live' : '') + '">\u2192 Stop ' + nx.n + ' of ' + nx.of + ': ' + esc(nx.rec.name) + '</a>' : '';
}
function cueView(r, editing) {
  const t = r.opening_script || '';
  const nextLink = nextLinkOf(r);
  return '<h2>Grymm\u2019s Opening Script \u2014 Set the Tone</h2>' + (editing
    ? '<textarea id="twd-script" aria-label="Opening script">' + esc(t) + '</textarea><div class="twd-btns"><button class="twd-btn" type="button" data-twd-save="script">Save Script</button><button class="twd-btn ghost" type="button" data-twd-edit="cancel">Cancel</button><span class="twd-msg" id="twd-script-msg" role="status"></span></div>'
    : '<div class="twd-cue-t">' + (t ? esc(t) : '<i style="color:#9B8F7E">No opening script yet. Tap Edit to write one.</i>') + '</div>' + (nextLink ? '<p class="twd-nextrow">' + nextLink + '</p>' : '') + '<div class="twd-btns"><button class="twd-btn ghost" type="button" data-twd-edit="script">Edit</button><span class="twd-msg" id="twd-script-msg" role="status"></span></div>');
}
async function saveField(which) {
  const r = dossierRec, ctx = dossierCtx; if (!r || !twystedAdmin(ctx) || typeof ctx.be.adminProjectRecordSave !== 'function') return;
  const ta = document.getElementById(which === 'script' ? 'twd-script' : 'twd-notes'), msg = document.getElementById(which === 'script' ? 'twd-script-msg' : 'twd-notes-msg');
  const btn = document.querySelector('[data-twd-save="' + which + '"]'); if (!ta) return;
  const val = ta.value; if (btn) btn.disabled = true; if (msg) { msg.className = 'twd-msg'; msg.textContent = 'Saving…'; }
  try {
    await ctx.be.adminProjectRecordSave(r._src_id || r.id, which === 'script' ? { opening_script: val } : { tour_notes: val });
    if (which === 'script') r.opening_script = val; else r.tour_notes = val;
    if (which === 'script') { const c = document.getElementById('twd-cue'); if (c) c.innerHTML = cueView(r, false); }
    const m2 = document.getElementById(which === 'script' ? 'twd-script-msg' : 'twd-notes-msg'); if (m2) { m2.className = 'twd-msg ok'; m2.textContent = 'Saved ✓ ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  } catch (e) { if (msg) { msg.className = 'twd-msg err'; msg.textContent = 'Not saved: ' + (e && e.message ? e.message : 'error') + '. Your text is still here.'; } }
  finally { if (btn) btn.disabled = false; }
}
if (typeof document !== 'undefined' && !window.__twdBound) {
  window.__twdBound = true;
  document.addEventListener('click', (e) => {
    if (!dossierRec || !document.querySelector('.twd')) return;
    const bv = e.target.closest('[data-twd-btv]'); if (bv) { e.preventDefault(); openVeilFor(dossierRec); return; }
    const t = e.target.closest('[data-twd-thumb],[data-twd-open],[data-twd-lb],[data-twd-save],[data-twd-edit]'); if (!t) { const lb = document.getElementById('twd-lb'); if (lb && e.target === lb) lb.remove(); return; }
    if (t.dataset.twdThumb != null) { if (document.querySelector('.twd .btv-hero')) lightbox(Number(t.dataset.twdThumb)); else setHero(Number(t.dataset.twdThumb)); return; }
    if (t.dataset.twdLb) { const a = t.dataset.twdLb; if (a === 'close') document.getElementById('twd-lb').remove(); else lightbox(lbIdx + (a === 'next' ? 1 : -1)); return; }
    if (t.dataset.twdOpen != null && !e.target.closest('a')) { lightbox(Number(t.dataset.twdOpen)); return; }
    if (t.dataset.twdSave) { saveField(t.dataset.twdSave); return; }
    if (t.dataset.twdEdit) { const c = document.getElementById('twd-cue'); if (c) { c.innerHTML = cueView(dossierRec, t.dataset.twdEdit === 'script'); const ta = document.getElementById('twd-script'); if (ta) ta.focus(); } }
  });
  document.addEventListener('keydown', (e) => { const lb = document.getElementById('twd-lb'); if (!lb) return; if (e.key === 'Escape') lb.remove(); else if (e.key === 'ArrowRight') lightbox(lbIdx + 1); else if (e.key === 'ArrowLeft') lightbox(lbIdx - 1); });
  window.addEventListener('hashchange', () => { const lb = document.getElementById('twd-lb'); if (lb) lb.remove(); });
}
function dossierHtml(r) {
  const lore = Array.isArray(r.lore) ? r.lore : [], src = Array.isArray(r.sources) ? r.sources : [];
  const hasPin = r.lat != null && r.lon != null && isFinite(Number(r.lat)) && isFinite(Number(r.lon));
  const t = themesOf(r), walk = t.some((k) => k !== 'tales-and-ales');
  const liveHref = 'live/?return=1';   // t503u: return to the saved map spot, zoom, layers and tour filter
  const para = (x) => String(x || '').split(/\n{2,}|\n/).filter(Boolean).map((p) => '<p>' + esc(p) + '</p>').join('');
  const adm = twystedAdmin(dossierCtx), priv = isPrivTw(r), nextLink = nextLinkOf(r);
  const tierTag = r.tier || (String(r.tour_notes || '').match(/Story class:\s*(Anchor Tale|Twysted Tidbit)/i) || [])[1] || (/anchor/i.test(r.status || '') ? 'Anchor Tale' : /tidbit/i.test(r.status || '') ? 'Twysted Tidbit' : '');
  const nav = '<nav class="twd-bar twd-top" aria-label="Dossier navigation"><a class="live" href="' + liveHref + '">← Back to Live Map</a><a href="#/browse?project=' + TWYSTED.key + '">← Twysted History Shelf</a></nav>';
  return '<div class="twd">' + nav
   + '<div class="twd-kick">Twysted Dossier · Twysted History Tours · ' + esc(cityOf(r)) + (r._held ? ' · Held for a privacy scrub (admin only)' : '') + '</div>'
   + '<p class="twd-stoprow">' + String(stopPill(r)) + '</p>'
   + '<h1>' + esc(r.name) + '</h1><p class="twd-place">' + esc(placeTw(r)) + '</p>'
   + '<p>' + String(fitTags(r)) + (tierTag ? ' <span class="tw-fit" style="--off:#A6894A">' + tierTag + '</span>' : '') + '</p>'
   + galleryWithBtv(r)
    + (adm ? '<section class="twd-cue" id="twd-cue" aria-label="Opening script">' + cueView(r, false) + '</section>' : (nextLink ? '<p class="twd-nextrow">' + nextLink + '</p>' : ''))
   + '<section class="twd-card"><div class="twd-meta"><span>' + (walk ? '🚶 Walkable ' + esc(cityOf(r)) + ' loop (1.5–2 hr offering)' : '🍺 Tales &amp; Ales (beyond the walkable loop)') + '</span>'
     + (priv ? '<span>A private home: shown at block level only, with no house number and no exact pin. Please stay on the public sidewalk.</span>' : hasPin ? '<span>' + Number(r.lat).toFixed(5) + ', ' + Number(r.lon).toFixed(5) + '</span><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lon + '&travelmode=walking">Directions ↗</a>' : '<span>Not pinned: a storytelling stop with no single site.</span>')
     + '</div>' + (adm && r.tour_fit_note ? '<p class="twd-msg" style="margin-top:.5em">' + esc(r.tour_fit_note) + '</p>' : '') + (r.summary ? '<p><i>' + esc(r.summary) + '</i></p>' : '') + '</section>'
   + (r.story ? '<section class="twd-card"><h2>The Story</h2>' + para(r.story) + '</section>' : '')
   + (r.history ? '<section class="twd-card"><h2>Documented History ' + String(basisTag('Documented record')) + '</h2>' + para(r.history) + '</section>' : '')
   + (Array.isArray(r.timeline) && r.timeline.length ? '<section class="twd-card"><h2>Timeline</h2><ol class="twd-tl">' + r.timeline.map((x) => '<li><b>' + esc(x.year) + '</b> ' + esc(x.text) + '</li>').join('') + '</ol></section>' : '')
   + '<section class="twd-card"><h2>Local Ghost Lore &amp; Tour Leads</h2>' + (lore.length ? '<ul>' + lore.map((x) => '<li>' + String(basisTag(x.basis)) + ' ' + esc(x.text) + (x.source ? ' <span class="twd-msg">(' + esc(x.source) + ')</span>' : '') + '</li>').join('') + '</ul><p class="twd-msg">Lore, sightings and tour leads are stories and claims, not fact. Only the documented history is drawn from the written record.</p>' : '<p class="twd-msg">No lore gathered for this place yet.</p>') + '</section>'
    + (!adm ? '' : '<section class="twd-card"><h2>Gussy\u2019s Field Notes &amp; Script</h2><textarea id="twd-notes" aria-label="Field notes" placeholder="Delivery hooks, timing, contacts, new leads…">' + esc(r.tour_notes || '') + '</textarea><div class="twd-btns"><button class="twd-btn" type="button" data-twd-save="notes">Save Notes</button><span class="twd-msg" id="twd-notes-msg" role="status"></span></div></section>')
   + '<section class="twd-card"><h2>Sources &amp; Citations</h2>' + (src.length ? '<ul>' + src.map((s) => '<li>' + String(basisTag(s.basis)) + ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener nofollow">' + esc(s.label || s.url) + '</a></li>').join('') + '</ul>' : '<p class="twd-msg">No sources listed yet.</p>') + (r.citations ? '<p class="twd-msg">' + esc(r.citations) + '</p>' : '')
     + '<h3>Quick Archive Lookups</h3><div class="twd-look">' + LOOKUPS(r.name, cityOf(r)).map(([l, u]) => '<a href="' + u + '" target="_blank" rel="noopener nofollow">' + l + ' ↗</a>').join('') + '</div></section>'
   + '<p class="twd-msg">View from public ground only. Never trespass, and ask before bringing a group inside a working business, library or museum.</p>'
   + nav.replace('twd-bar twd-top', 'twd-bar') + '</div>';
}

export async function twystedView(ctx, q, id) {
  dossierRec = null; dossierCtx = null;
  const r = (await twystedRecords(ctx)).find((x) => x.id === id);
  if (!r) return raw('<div class="empty-state"><p class="se-h">Not on the shelf</p><p><a href="#/browse?project=' + TWYSTED.key + '">Back to ' + esc(TWYSTED.label) + '</a></p></div>');
  ensureCss(); dossierRec = r; dossierCtx = ctx; dossierAll = await twystedRecords(ctx);
  if (typeof document !== 'undefined') document.title = r.name + ' · Twysted History Tours';
  return raw(dossierHtml(r));
}
