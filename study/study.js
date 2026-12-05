// The Study and the Curio Cabinet (t448u-t450u, Gussy & Grymm).
// Souvenirs come only from the server's own records (study_souvenirs): finished trails, cemetery stamps, first-to-find
// seals, Twisted Deed stamps (generic once sold, never a private address) and Scrolls read. Nothing here is sample art
// standing in for travels. The cabinet sells cosmetic designs through cabinet_buy, which checks rank and balance on
// the server; spending lowers the balance only, never lifetime points or rank.
import * as P from '../js/passport.js';
import * as T from '../js/points.js';
import * as C from '../js/cosmetics.js';
import { moonPhase } from '../js/world.js';

const $ = (s) => document.querySelector(s), esc = P.esc;
const say = (t, ms = 5200) => { const el = $('#st-toast'); el.textContent = t; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { el.hidden = true; }, ms); };
let ITEMS = [], ME = null, S = null, CAT = new Map(), tab = 'theme', status = 'local', armed = '';

const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const passportHref = (id) => '../passport/#open=' + encodeURIComponent(id);
const scrollHref = (id) => '../#/l/' + encodeURIComponent(id);
const placeLine = (x) => [x.town, x.state].filter(Boolean).join(', ');
const fmt = (d) => (d ? P.fmtDate(d) : '');
const rankOrd = { wanderer: 1, seeker: 2, keeper: 3, warden: 4 };

async function rpc(name, args) { const sb = await P.backend(); if (!sb) throw new Error('The study is offline right now.'); const r = await sb.rpc(name, args || {}); if (r.error) throw new Error(r.error.message); return r.data; }

/* ---------------------------------------------------------------- data */
function scrollsRead() {
  if (!S) return [];
  const sc = S.scrolls || {}, ids = [...new Set([...(sc.opened || []), ...(sc.saved || []), ...(sc.unlocked || [])])];
  return ids.map((id) => { const m = CAT.get(id) || P.RAW.get(id); return m && m.name ? { id, name: P.noAddr(m.name), layer: m.layer || m._shelf } : null; })
    .filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}
const owned = (id) => !!(ME && (ME.owned || []).includes(id));
const equipped = (it) => !!(ME && ME.loadout && ME.loadout[it.slot] === it.id);
const coverColor = { 'cover-oxblood': '#4a0f12', 'cover-funeral': '#0e0d0d', 'cover-verdigris': '#24453a', 'cover-iron': '#38393c' };

/* ---------------------------------------------------------------- the room (one SVG) */
function lantern(x, y, i, t) {
  const glow = ['#f3c45a', '#e8a048', '#f0d27a', '#e07a3a'][i % 4];
  return `<a href="#" data-souv="trail:${i}" aria-label="${esc(t.name)}, finished ${esc(fmt(t.at))}"><title>${esc(t.name)}</title>`
    + `<g transform="translate(${x} ${y})"><circle cx="0" cy="-26" r="26" fill="${glow}" opacity=".16"/>`
    + `<path d="M-6-62h12M0-66v4" stroke="#c9a227" stroke-width="2" stroke-linecap="round"/><path class="hl" d="M-12-56h24l-4 6v34l4 6h-24l4-6v-34z" fill="#1d1408" stroke="#c9a227" stroke-width="1.6" stroke-linejoin="round"/>`
    + `<path d="M-6-48h12v30h-12z" fill="${glow}" opacity=".75"/><path d="M0-40q4 6 0 12q-4-6 0-12z" fill="#fff4cc"/><path d="M-16-6h32" stroke="#8a6a2c" stroke-width="3"/></g></a>`;
}
function room() {
  const W = 1200, H = 720, m = moonPhase(), l = (ME && ME.loadout) || {};
  const ink = C.INKS[l.ink] || '#1e1712', cover = coverColor[l.cover] || '#3a2216';
  const books = scrollsRead(), trails = (S && S.trails) || [], cems = (S && S.cemeteries) || [], firsts = (S && S.firsts) || [], deeds = (S && S.deeds) || [];
  const miles = ((S && S.milestones) || []).filter((x) => x.reached);
  let g = `<svg class="st-scene" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your study" xmlns="http://www.w3.org/2000/svg"><defs>`
    + `<pattern id="dmk" width="60" height="80" patternUnits="userSpaceOnUse"><rect width="60" height="80" fill="#1d1315"/><path d="M30 6c10 10 14 20 0 34c-14-14-10-24 0-34zM30 46c10 10 14 20 0 30c-14-10-10-20 0-30z" fill="#26191b"/><path d="M0 40c8-6 14-6 22 0c-8 6-14 6-22 0zM38 40c8-6 14-6 22 0c-8 6-14 6-22 0z" fill="#241719"/></pattern>`
    + `<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2414"/><stop offset="1" stop-color="#1e120a"/></linearGradient>`
    + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1022"/><stop offset="1" stop-color="#1b1830"/></linearGradient>`
    + `<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8e0c8" stop-opacity=".08"/><stop offset=".5" stop-color="#e8e0c8" stop-opacity=".02"/><stop offset="1" stop-color="#e8e0c8" stop-opacity=".1"/></linearGradient>`
    + `<radialGradient id="lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f3c45a" stop-opacity=".45"/><stop offset="1" stop-color="#f3c45a" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="vig" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>`
    + `</defs><rect width="${W}" height="${H}" fill="url(#dmk)"/>`
    // wainscot
    + `<rect x="0" y="560" width="${W}" height="160" fill="url(#wood)"/><path d="M0 560h${W}" stroke="#6e5224" stroke-width="3"/>`
    + [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${20 + i * 200}" y="585" width="160" height="110" rx="4" fill="none" stroke="#120a06" stroke-width="3"/>`).join('');
  // window with tonight's real moon
  const mx = 600, my = 150, mr = 34, off = (m.waxing ? -1 : 1) * mr * 2 * m.lit;
  g += `<g><path d="M470 330V150a130 120 0 0 1 260 0v180z" fill="url(#sky)" stroke="#6e5224" stroke-width="10"/>`
    + `<clipPath id="mclip"><circle cx="${mx}" cy="${my}" r="${mr}"/></clipPath><circle cx="${mx}" cy="${my}" r="${mr}" fill="#efe4c8"/>`
    + `<circle cx="${(mx + off).toFixed(1)}" cy="${my}" r="${mr}" fill="#14142a" clip-path="url(#mclip)"/>`
    + `<path d="M600 32v298M470 200h260" stroke="#3a2414" stroke-width="6"/><path d="M470 330V150a130 120 0 0 1 260 0v180z" fill="none" stroke="#c9a227" stroke-width="1.2" opacity=".5"/>`
    + `<path d="M456 336h288" stroke="#4a2e18" stroke-width="12" stroke-linecap="round"/><title>${esc(m.name)} tonight</title></g>`;
  // bookshelf
  g += `<g><rect x="30" y="50" width="330" height="510" fill="#1a0f08" stroke="#4a2e18" stroke-width="12"/><rect x="30" y="40" width="330" height="18" fill="#3a2414"/>`;
  const shelfY = [170, 290, 410, 530];
  shelfY.forEach((y) => { g += `<rect x="36" y="${y}" width="318" height="10" fill="#3a2414"/>`; });
  let si = 0, x = 48, shown = 0;
  for (const b of books) {
    if (si >= shelfY.length) break;
    const h = hash(b.id), w = 14 + (h % 9), ht = 76 + ((h >> 4) % 28);
    if (x + w > 340) { si++; x = 48; if (si >= shelfY.length) break; }
    const y = shelfY[si], hue = ['#4a0f12', '#1f2b3a', '#2a3a22', '#3a2a14', '#2b1a33', '#3d1010', '#1d1d1d'][h % 7];
    g += `<a href="${scrollHref(b.id)}" aria-label="${esc(b.name)}"><title>${esc(b.name)}</title><rect class="hl" x="${x}" y="${y - ht}" width="${w}" height="${ht}" rx="1.5" fill="${hue}" stroke="#0c0705" stroke-width="1"/>`
      + `<path d="M${x + 2} ${y - ht + 10}h${w - 4}M${x + 2} ${y - 12}h${w - 4}" stroke="#c9a227" stroke-width="1.2" opacity=".8"/><rect x="${x + w / 2 - 1.5}" y="${y - ht + 22}" width="3" height="${Math.max(8, ht - 46)}" fill="#c9a227" opacity=".35"/></a>`;
    x += w + 2; shown++;
  }
  if (!books.length) g += `<text x="195" y="262" text-anchor="middle" font-family="IM Fell English, Georgia, serif" font-style="italic" font-size="17" fill="#7d6f58">The shelves wait for the</text><text x="195" y="284" text-anchor="middle" font-family="IM Fell English, Georgia, serif" font-style="italic" font-size="17" fill="#7d6f58">first Scroll you read.</text>`;
  if (books.length > shown) g += `<a href="#" data-souv="books" aria-label="All ${books.length} Scrolls"><text x="340" y="548" text-anchor="end" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="#e6c352">+${books.length - shown} more</text></a>`;
  // milestone plaques on the crown
  miles.forEach((ms, i) => { g += `<a href="#" data-souv="books" aria-label="${ms.need} ${ms.need === 1 ? 'Scroll' : 'Scrolls'} read"><title>${ms.need} ${ms.need === 1 ? 'Scroll' : 'Scrolls'} read</title><rect class="hl" x="${44 + i * 62}" y="8" width="56" height="26" rx="3" fill="#8a6a2c" stroke="#e6c352" stroke-width="1"/><text x="${72 + i * 62}" y="26" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-size="12" fill="#1a1004">${ms.need} read</text></a>`; });
  g += `</g>`;
  // key rack (first to find)
  g += `<g><rect x="380" y="80" width="76" height="20" rx="3" fill="#3a2414" stroke="#6e5224"/>`;
  firsts.slice(0, 12).forEach((f, i) => {
    const kx = 388 + (i % 6) * 12, ky = 102 + Math.floor(i / 6) * 70;
    g += `<a href="${passportHref(f.id)}" aria-label="First to find: ${esc(P.noAddr(f.name || 'a place'))}"><title>First to find: ${esc(P.noAddr(f.name || ''))}</title><g transform="translate(${kx} ${ky}) rotate(${(hash(f.id) % 14) - 7})"><path d="M0 0v6" stroke="#8a6a2c"/><circle class="hl" cx="0" cy="12" r="5" fill="none" stroke="#d7b36c" stroke-width="2.2"/><path d="M0 17v34M0 40h5M0 47h4" stroke="#d7b36c" stroke-width="2.4"/></g></a>`;
  });
  if (firsts.length) g += `<a href="#" data-souv="firsts" aria-label="All ${firsts.length} first-to-find keys"><text x="418" y="${firsts.length > 6 ? 250 : 180}" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="#e6c352">${firsts.length} ${firsts.length === 1 ? 'key' : 'keys'}</text></a>`;
  g += `</g>`;
  // grave rubbings (cemeteries)
  cems.slice(0, 3).forEach((c, i) => {
    const fy = 80 + i * 86;
    g += `<a href="${passportHref(c.id)}" aria-label="Rubbing from ${esc(P.noAddr(c.name || 'a cemetery'))}"><title>${esc(P.noAddr(c.name || ''))}</title><rect class="hl" x="748" y="${fy}" width="66" height="76" fill="#1a0f08" stroke="#8a6a2c" stroke-width="4"/><rect x="756" y="${fy + 8}" width="50" height="60" fill="#d9cfb8"/>`
      + `<path d="M767 ${fy + 62}v-26a14 14 0 0 1 28 0v26z" fill="none" stroke="#2e2e33" stroke-width="2.4"/><path d="M781 ${fy + 34}v16M775 ${fy + 40}h12" stroke="#2e2e33" stroke-width="2"/></a>`;
  });
  if (cems.length) g += `<a href="#" data-souv="cems" aria-label="All ${cems.length} cemetery rubbings"><text x="781" y="${80 + Math.min(3, cems.length) * 86 + 14}" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="#e6c352">${cems.length} ${cems.length === 1 ? 'rubbing' : 'rubbings'}</text></a>`;
  // mantel shelf with a lantern per finished trail
  g += `<rect x="440" y="378" width="320" height="12" fill="#3a2414" stroke="#6e5224"/>`;
  trails.slice(0, 7).forEach((t, i) => { g += lantern(470 + i * 44, 378, i, t); });
  if (trails.length > 7) g += `<a href="#" data-souv="trails"><text x="760" y="410" text-anchor="end" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="#e6c352">+${trails.length - 7}</text></a>`;
  // desk
  g += `<ellipse cx="430" cy="440" rx="120" ry="80" fill="url(#lamp)"/>`
    + `<rect x="370" y="470" width="460" height="22" rx="3" fill="#4a2e18" stroke="#6e5224"/><rect x="390" y="492" width="420" height="200" fill="url(#wood)" stroke="#120a06" stroke-width="3"/>`
    + `<rect x="420" y="520" width="160" height="60" rx="3" fill="none" stroke="#6e5224"/><rect x="620" y="520" width="160" height="60" rx="3" fill="none" stroke="#6e5224"/><circle cx="500" cy="550" r="4" fill="#c9a227"/><circle cx="700" cy="550" r="4" fill="#c9a227"/>`
    // lamp
    + `<path d="M420 470v-60" stroke="#8a6a2c" stroke-width="4"/><path d="M396 412h48l-10-34h-28z" fill="#5a1a12" stroke="#c9a227" stroke-width="1.4"/><rect x="408" y="466" width="24" height="6" fill="#8a6a2c"/>`
    // passport on the desk in the equipped cover
    + `<a href="../passport/" aria-label="Your Twisted Passport"><title>Your Twisted Passport</title><g transform="translate(470 438) rotate(-8)"><rect class="hl" width="58" height="34" rx="2" fill="${cover}" stroke="#8a6a2c" stroke-width="1.2"/><rect x="6" y="5" width="46" height="24" fill="none" stroke="#c9a227" stroke-width=".8" opacity=".7"/><text x="29" y="21" text-anchor="middle" font-family="Cinzel, serif" font-size="6.5" fill="#e0c27c" letter-spacing="1">PASSPORT</text></g></a>`
    // inkwell in the equipped ink
    + `<g><path d="M560 470v-18h24v18z" fill="#111" stroke="#8a6a2c"/><rect x="565" y="452" width="14" height="5" fill="${ink}"/><path d="M574 454l18-40" stroke="#e8dcc0" stroke-width="2"/><path d="M592 414l6-8-2 10z" fill="#e8dcc0"/><title>Inkwell</title></g>`;
  // tarot deck with the equipped back
  const back = C.BACKS[l.cardback];
  g += `<a href="#cabinet" data-tab="cardback" aria-label="Your card deck"><title>Your card deck</title><g transform="translate(612 420) rotate(6)"><rect width="34" height="50" rx="3" fill="#120d0b" stroke="#7a5a18"/>`
    + (back ? `<svg x="0" y="0" width="34" height="50" viewBox="0 0 120 180" preserveAspectRatio="none">${back.replace(/id="tdbl"/g, 'id="tdbl2"').replace(/url\(#tdbl\)/g, 'url(#tdbl2)')}</svg>` : `<rect x="3" y="3" width="28" height="44" rx="2" fill="#3a0c10" stroke="#c9a227" stroke-width=".8"/><circle cx="17" cy="25" r="6" fill="none" stroke="#c9a227" stroke-width=".8"/>`)
    + `</g></a>`;
  // deed scrolls, each sealed with the red D
  deeds.slice(0, 4).forEach((d, i) => {
    const dx = 680 + i * 30, lbl = d.sold ? 'A Twisted Deed, since sold' : d.home ? 'A Twisted Deed neighborhood' : P.noAddr(d.name || 'A Twisted Deed');
    g += `<a href="#" data-souv="deed:${i}" aria-label="${esc(lbl)}, ${esc(placeLine(d))}"><title>${esc(lbl)} · ${esc(placeLine(d))}</title><g transform="translate(${dx} 458) rotate(${-12 + i * 6})"><rect class="hl" x="-4" y="-6" width="40" height="12" rx="6" fill="#e8dcc0" stroke="#8a7a5a"/><circle cx="16" cy="0" r="7" fill="#9c1b1b" stroke="#5e0d0d"/><text x="16" y="3.2" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="9" fill="#f6e3cf">D</text></g></a>`;
  });
  // candle
  g += `<g><rect x="796" y="436" width="12" height="34" fill="#e8dcc0"/><path d="M802 436q6-10 0-20q-6 10 0 20z" fill="#f3c45a"/><circle cx="802" cy="426" r="26" fill="#f3c45a" opacity=".12"/></g>`;
  // radio, only when a station is unlocked
  const st = (ME && ME.stations) || [];
  if (st.length) g += `<a href="#" data-souv="radio" aria-label="Your radio"><title>Your radio</title><g transform="translate(726 404)"><path class="hl" d="M0 64V24a26 22 0 0 1 52 0v40z" fill="#3a2414" stroke="#c9a227" stroke-width="1.4"/><path d="M8 50V28a18 16 0 0 1 36 0v22z" fill="#1a0f08" stroke="#8a6a2c"/><path d="M14 30h24M12 36h28M12 42h28" stroke="#6e5224"/><circle cx="18" cy="58" r="3" fill="#c9a227"/><circle cx="34" cy="58" r="3" fill="#c9a227"/></g></a>`;
  // the Curio Cabinet
  g += `<a href="#cabinet" aria-label="The Curio Cabinet"><title>The Curio Cabinet</title><g><path class="hl" d="M840 560V70q0-30 30-30h270q30 0 30 30v490z" fill="#1a0f08" stroke="#4a2e18" stroke-width="12"/>`
    + `<path d="M860 548V80q0-18 18-18h254q18 0 18 18v468z" fill="#0d0807"/><path d="M1005 62v486" stroke="#4a2e18" stroke-width="6"/>`
    + [170, 290, 410].map((y) => `<rect x="860" y="${y}" width="290" height="8" fill="#3a2414"/>`).join('')
    + `<text x="1005" y="30" text-anchor="middle" font-family="IM Fell English SC, Cinzel, serif" font-size="18" fill="#e6c352" letter-spacing="3">CURIO CABINET</text>`;
  const ownedItems = ITEMS.filter((it) => owned(it.id));
  const bySlot = (s) => ownedItems.filter((it) => it.slot === s);
  const place = (list, y, draw) => list.slice(0, 5).forEach((it, i) => { g += draw(it, 880 + i * 54, y); });
  place([...bySlot('theme'), ...bySlot('ink')], 168, (it, x, y) => it.slot === 'theme'
    ? `<g><title>${esc(it.name)}</title><path d="M${x + 6} ${y}v-36q0-8 8-8h12q8 0 8 8v36z" fill="${(C.THEMES[it.id] || {}).gold || '#888'}" opacity=".85" stroke="#e8e0c8" stroke-opacity=".4"/><rect x="${x + 10}" y="${y - 50}" width="20" height="8" fill="#6e5224"/></g>`
    : `<g><title>${esc(it.name)}</title><path d="M${x + 6} ${y}v-22h28v22z" fill="${C.INKS[it.id] || '#222'}" stroke="#8a6a2c"/><rect x="${x + 14}" y="${y - 30}" width="12" height="8" fill="#2a1a10"/></g>`);
  place([...bySlot('map'), ...bySlot('cover')], 288, (it, x, y) => it.slot === 'map'
    ? `<g><title>${esc(it.name)}</title><rect x="${x}" y="${y - 22}" width="44" height="14" rx="7" fill="#d9c9a8" style="filter:${C.MAPS[it.id] || 'none'}"/><path d="M${x + 6} ${y - 15}h32" stroke="#6b5a40"/></g>`
    : `<g><title>${esc(it.name)}</title><rect x="${x + 4}" y="${y - 50}" width="34" height="48" rx="2" fill="${coverColor[it.id] || '#3a2216'}" stroke="#c9a227" stroke-width="1"/></g>`);
  place(bySlot('cardback'), 408, (it, x, y) => `<g><title>${esc(it.name)}</title><svg x="${x + 6}" y="${y - 56}" width="34" height="50" viewBox="0 0 120 180" preserveAspectRatio="none">${C.BACKS[it.id].replace(/tdbl/g, 'tdbl' + x)}</svg></g>`);
  place([...bySlot('title'), ...bySlot('radio')], 540, (it, x, y) => it.slot === 'title'
    ? `<g><title>${esc(it.name)}</title><rect x="${x}" y="${y - 22}" width="46" height="16" rx="2" fill="#8a6a2c" stroke="#e6c352"/><path d="M${x + 8} ${y - 14}h30" stroke="#1a1004" stroke-width="1.4"/></g>`
    : `<g><title>${esc(it.name)}</title><path d="M${x + 4} ${y - 6}v-26a18 16 0 0 1 36 0v26z" fill="#3a2414" stroke="#c9a227"/><circle cx="${x + 22}" cy="${y - 16}" r="5" fill="none" stroke="#c9a227"/></g>`);
  if (!ownedItems.length) g += `<text x="1005" y="250" text-anchor="middle" font-family="IM Fell English, Georgia, serif" font-style="italic" font-size="16" fill="#7d6f58">Empty shelves behind the glass.</text>`;
  g += `<rect x="860" y="62" width="290" height="486" fill="url(#glass)"/></g></a>`;
  g += `<rect width="${W}" height="${H}" fill="url(#vig)" pointer-events="none"/></svg>`;
  return g;
}
function paintRoom() {
  $('#st-room').innerHTML = room() + `<button type="button" class="st-nyx" data-nyx="study" aria-label="A small spider"><i></i><img src="../assets/th/nyx.svg" alt="" draggable="false"></button>`;
  const n = (S && ((S.trails || []).length + (S.cemeteries || []).length + (S.firsts || []).length + (S.deeds || []).length)) || 0;
  $('#st-hint').textContent = status !== 'on' ? 'Sign in on the Account page and your study fills with what you have earned on the road.'
    : n ? 'Tap a keepsake to open the place it came from.' : 'Nothing on the walls yet. Finish a trail, stamp a cemetery or be first to find a place, and its keepsake comes home here.';
}

/* ---------------------------------------------------------------- souvenirs list + drawers */
const chip = (href, text, sub) => href ? `<a class="st-chip" href="${href}">${esc(text)}${sub ? ' <small>· ' + esc(sub) + '</small>' : ''}</a>` : `<span class="st-chip dim">${esc(text)}${sub ? ' · ' + esc(sub) : ''}</span>`;
const deedChip = (d) => d.sold ? chip('', 'A Twisted Deed, since sold', placeLine(d)) : d.home ? chip(scrollHref(d.id), 'A Twisted Deed neighborhood', placeLine(d)) : chip(scrollHref(d.id), P.noAddr(d.name || 'A Twisted Deed'), placeLine(d));
function grp(title, list, render, empty) {
  return `<div class="st-grp"><h3>${esc(title)} <small>${list.length}</small></h3>${list.length ? '<div class="st-chips">' + list.map(render).join('') + '</div>' : '<p class="st-empty">' + esc(empty) + '</p>'}</div>`;
}
function paintSouv() {
  if (status !== 'on' || !S) { $('#st-souv').innerHTML = '<p class="st-empty">Sign in to see your souvenirs. <a href="../#/account">Open Account</a></p>'; return; }
  const books = scrollsRead();
  $('#st-souv').innerHTML = grp('Finished trails', S.trails || [], (t, i) => `<a class="st-chip" href="#" data-souv="trail:${i}">${esc(t.name)}</a>`, 'Check in at every stop of a trail to bring its lantern home.')
    + grp('Cemeteries', S.cemeteries || [], (c) => chip(passportHref(c.id), P.noAddr(c.name || 'A cemetery'), c.town), 'No rubbings yet. Stamp a cemetery from the live map.')
    + grp('First to find', S.firsts || [], (f) => chip(passportHref(f.id), P.noAddr(f.name || 'A place'), f.town), 'Be the first traveler to check in at a public place.')
    + grp('Twisted Deeds', S.deeds || [], deedChip, 'Drive past a Twisted Deed while it is for sale.')
    + `<div class="st-grp"><h3>Scrolls read <small>${books.length}</small></h3>${(S.milestones || []).some((x) => x.reached) ? '<div class="st-chips" style="margin-bottom:8px">' + S.milestones.filter((x) => x.reached).map((x) => `<span class="st-chip">${x.need} ${x.need === 1 ? 'Scroll' : 'Scrolls'} read</span>`).join('') + '</div>' : ''}`
    + (books.length ? '<div class="st-chips">' + books.map((b) => chip(scrollHref(b.id), b.name)).join('') + '</div>' : '<p class="st-empty">Open a Scroll in the archive and it takes a place on your shelves.</p>') + '</div>';
}
function drawer(html) { $('#st-dlg-body').innerHTML = html; const d = $('#st-dlg'); if (!d.open) d.showModal(); }
function openSouv(key) {
  if (!S) return;
  const [k, i] = key.split(':');
  if (k === 'trail') { const t = S.trails[+i]; if (!t) return;
    drawer(`<h3>${esc(t.name)}</h3><p>Finished ${esc(fmt(t.at))}. Every stop on it:</p><div class="st-chips">${(t.stops || []).map((s) => chip(passportHref(s.id), P.noAddr(s.name), s.town)).join('')}</div>`); }
  else if (k === 'trails') drawer(`<h3>Finished trails</h3><div class="st-chips">${S.trails.map((t, j) => `<a class="st-chip" href="#" data-souv="trail:${j}">${esc(t.name)}</a>`).join('')}</div>`);
  else if (k === 'cems') drawer(`<h3>Grave rubbings</h3><p>One for each cemetery in your passport.</p><div class="st-chips">${S.cemeteries.map((c) => chip(passportHref(c.id), P.noAddr(c.name || 'A cemetery'), c.town)).join('')}</div>`);
  else if (k === 'firsts') drawer(`<h3>Keys of the first to find</h3><p>You were the first traveler to check in at each of these.</p><div class="st-chips">${S.firsts.map((f) => chip(passportHref(f.id), P.noAddr(f.name || 'A place'), f.town)).join('')}</div>`);
  else if (k === 'deed') { const d = S.deeds[+i]; if (!d) return;
    drawer(d.sold ? `<h3>A Twisted Deed, since sold</h3><p>${esc(placeLine(d) || 'A town')}. Stamped ${esc(fmt(d.at))}. Once a deed sells, its keepsake keeps only the town.</p>`
      : `<h3>${esc(d.home ? 'A Twisted Deed neighborhood' : P.noAddr(d.name || 'A Twisted Deed'))}</h3><p>${esc(placeLine(d))}. Stamped ${esc(fmt(d.at))}.${d.home ? ' A private home: the keepsake is for the neighborhood only.' : ''}</p><p><a class="st-btn" href="${scrollHref(d.id)}">Open its page</a></p>`); }
  else if (k === 'books') { const b = scrollsRead(); drawer(`<h3>Scrolls on your shelves</h3><p>${b.length} read or kept.</p><div class="st-chips">${b.map((x) => chip(scrollHref(x.id), x.name)).join('')}</div>`); }
  else if (k === 'radio') { const names = ITEMS.filter((it) => it.slot === 'radio' && owned(it.id)).map((it) => it.name); drawer(`<h3>Your radio</h3><p>${esc(names.join(' and '))} ${names.length === 1 ? 'is' : 'are'} yours on the Twisted Tales radio.</p>`); }
}

/* ---------------------------------------------------------------- the cabinet */
function preview(it) {
  if (it.slot === 'theme') { const t = C.THEMES[it.id] || {}; return `<div class="st-swatch">${[t.bg, t.panel2, t.line, t.crimson, t.gold, t.gold2].map((c) => `<i style="background:${c}"></i>`).join('')}</div>`; }
  if (it.slot === 'map') return `<svg viewBox="0 0 200 120" width="200" height="120" style="filter:${C.MAPS[it.id]}" aria-hidden="true"><rect width="200" height="120" fill="#f2efe9"/><path d="M0 30h200M0 78h200M46 0v120M120 0v120M160 0v120" stroke="#fff" stroke-width="7"/><path d="M0 30h200M0 78h200M46 0v120M120 0v120M160 0v120" stroke="#e0d8c8" stroke-width="1"/><path d="M0 104q60-36 110-20t90-30" fill="none" stroke="#f7c873" stroke-width="6"/><rect x="60" y="40" width="44" height="28" fill="#c8e0b4"/><path d="M128 88h26v22h-26z" fill="#aad3df"/><circle cx="86" cy="54" r="5" fill="#b21226"/></svg>`;
  if (it.slot === 'cardback') return C.backSvg(it.id, 78);
  if (it.slot === 'cover') return `<div class="td-cover" style="background:${C.COVERS[it.id]}">TWISTED<br>PASSPORT</div>`;
  if (it.slot === 'ink') return `<svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true"><g fill="none" stroke="${C.INKS[it.id]}" stroke-width="3"><circle cx="60" cy="60" r="52"/><circle cx="60" cy="60" r="45" stroke-width="1.4"/><path d="M53 70V59a7 7 0 0 1 14 0v11z" stroke-width="2"/><path d="M60 56v9M57 59h6M49 70h22" stroke-width="1.8"/></g><text x="60" y="38" text-anchor="middle" font-family="Cinzel, serif" font-size="9" fill="${C.INKS[it.id]}" letter-spacing="1.5">${esc(it.name.toUpperCase())}</text><text x="60" y="94" text-anchor="middle" font-family="Special Elite, monospace" font-size="8" fill="${C.INKS[it.id]}">INK STAMP</text></svg>`;
  if (it.slot === 'title') return `<div class="st-title"><b>${esc((ME && ME.alias) || 'Your traveler name')}</b>${esc(it.name)}</div>`;
  if (it.slot === 'radio') return `<svg viewBox="0 0 120 110" width="120" height="110" aria-hidden="true"><path d="M14 104V46a46 40 0 0 1 92 0v58z" fill="#3a2414" stroke="#c9a227" stroke-width="2"/><path d="M28 80V50a32 28 0 0 1 64 0v30z" fill="#1a0f08" stroke="#8a6a2c"/><path d="M36 52h48M32 60h56M32 68h56" stroke="#6e5224"/><rect x="30" y="86" width="60" height="10" rx="2" fill="#f3e3bd"/><path d="M${40 + (hash(it.id) % 40)} 84v14" stroke="#b21226" stroke-width="2"/></svg>`;
  return '';
}
function itemCard(it) {
  const have = owned(it.id), on = equipped(it), bal = (ME && ME.balance) || 0, myRank = ME && ME.rank && ME.rank.id;
  const gated = it.rank_req && (!myRank || rankOrd[myRank] < rankOrd[it.rank_req]);
  let act = '';
  if (status !== 'on') act = '<p class="st-msg" style="color:var(--muted)">Sign in to take things from the cabinet.</p>';
  else if (have && it.slot === 'radio') act = '<p class="st-msg" style="color:var(--gold2)">Yours. It plays on the Twisted Tales radio.</p>';
  else if (have) act = `<div class="st-row">${on ? `<button class="st-btn ghost" data-unequip="${esc(it.slot)}">Take it off</button>` : `<button class="st-btn" data-equip="${esc(it.id)}">Use it</button>`}</div>`;
  else if (gated) act = `<button class="st-btn" disabled>${esc(C.RANK_NAME[it.rank_req])} and above</button>`;
  else if (bal < it.price) act = `<button class="st-btn" disabled>Take it · ${it.price.toLocaleString()}</button><p class="st-msg">You need ${(it.price - bal).toLocaleString()} more to spend.</p>`;
  else act = `<button class="st-btn${armed === it.id ? ' arm' : ''}" data-buy="${esc(it.id)}">${armed === it.id ? `Tap again to spend ${it.price.toLocaleString()}` : `Take it · ${it.price.toLocaleString()}`}</button>`;
  return `<article class="st-item${on ? ' on' : ''}" data-item="${esc(it.id)}"><div class="st-prev">${preview(it)}</div><h4>${esc(it.name)}</h4>`
    + `<div class="st-meta"><span>${it.price.toLocaleString()} points</span>${it.rank_req ? `<span class="st-gate${gated ? ' no' : ''}">${esc(C.RANK_NAME[it.rank_req])}</span>` : ''}${have ? '<span class="st-gate">Yours</span>' : ''}${on ? '<span class="st-gate">In use</span>' : ''}</div>`
    + `<p>${esc(it.blurb)}</p>${act}<div class="st-msg" data-msg></div></article>`;
}
function paintCabinet() {
  const me = ME;
  $('#st-bal').innerHTML = me ? `<span><b>${(me.balance || 0).toLocaleString()}</b> to spend</span><span><b>${(me.earned || 0).toLocaleString()}</b> lifetime</span><span><b>${esc((me.rank && me.rank.name) || 'Wanderer')}</b> rank</span>` : '';
  $('#st-tabs').innerHTML = C.SLOTS.filter(([k]) => ITEMS.some((it) => it.slot === k)).map(([k, t]) => `<button role="tab" data-slot="${k}" aria-selected="${k === tab}">${esc(t)}</button>`).join('');
  const list = ITEMS.filter((it) => it.slot === tab);
  const def = tab !== 'radio' && status === 'on' && me && me.loadout && me.loadout[tab] ? `<article class="st-item"><div class="st-prev"><p class="st-empty">The house finish</p></div><h4>House default</h4><p>Go back to the Twisted Deeds original.</p><button class="st-btn ghost" data-unequip="${tab}">Use the default</button></article>` : '';
  $('#st-items').innerHTML = list.length ? list.map(itemCard).join('') + def : '<p class="st-empty">This drawer is empty.</p>';
}
function paintWho() {
  const me = ME;
  $('#st-who').innerHTML = status !== 'on' ? '<span>Not signed in. <a href="../#/account">Open Account</a></span>'
    : `<span><b>${esc(me && me.alias ? me.alias : 'Traveler')}</b>${me && me.title_name ? ` <span class="t">${esc(me.title_name)}</span>` : ''}</span><span>${esc((me && me.rank && me.rank.name) || 'Wanderer')}</span><span>${((me && me.balance) || 0).toLocaleString()} points to spend</span>`;
}
const paint = () => { paintWho(); paintRoom(); paintSouv(); paintCabinet(); };

/* ---------------------------------------------------------------- events */
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-souv],[data-slot],[data-buy],[data-equip],[data-unequip],[data-close],[data-nyx],[data-tab]');
  if (!t) return;
  if (t.dataset.souv) { e.preventDefault(); openSouv(t.dataset.souv); return; }
  if ('close' in t.dataset) { $('#st-dlg').close(); return; }
  if (t.dataset.tab) { tab = t.dataset.tab; paintCabinet(); return; }
  if (t.dataset.slot) { tab = t.dataset.slot; armed = ''; paintCabinet(); return; }
  if (t.dataset.nyx) {
    try { const k = 'td-nyx', a = JSON.parse(localStorage.getItem(k) || '[]'); if (!a.includes('study')) { a.push('study'); localStorage.setItem(k, JSON.stringify(a)); } } catch { /* ignore */ }
    say('Nyx has been reading over your shoulder. She has opinions about your shelving.'); return;
  }
  const card = t.closest('[data-item]'), msg = card && card.querySelector('[data-msg]');
  try {
    if (t.dataset.buy) {
      if (armed !== t.dataset.buy) { armed = t.dataset.buy; paintCabinet(); return; }
      armed = ''; t.disabled = true;
      const r = await rpc('cabinet_buy', { p_item: t.dataset.buy });
      ME = await rpc('cabinet_me'); C.accept(ME);
      const it = ITEMS.find((x) => x.id === r.item);
      say(`${it ? it.name : 'It'} is yours. ${r.spent.toLocaleString()} points spent; your lifetime points and rank are untouched.`);
      paint();
    } else if (t.dataset.equip) {
      const it = ITEMS.find((x) => x.id === t.dataset.equip); t.disabled = true;
      ME = await rpc('cabinet_equip', { p_slot: it.slot, p_item: it.id }); C.accept(ME); say(`${it.name} is in use.`); paint();
    } else if (t.dataset.unequip) {
      t.disabled = true; ME = await rpc('cabinet_equip', { p_slot: t.dataset.unequip, p_item: null }); C.accept(ME); say('Back to the house finish.'); paint();
    }
  } catch (err) { armed = ''; if (msg) msg.textContent = err.message; else say(err.message); t.disabled = false; }
});
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.st-scene a[data-souv]')) { e.preventDefault(); openSouv(e.target.dataset.souv); } });

(async () => {
  paint();
  await T.ready(); status = P.remote.status;
  const sb = await P.backend();
  if (sb) { const r = await sb.from('cosmetic_items').select('id,slot,name,blurb,price,rank_req,station_id,sort').eq('active', true).order('sort'); ITEMS = r.error ? [] : (r.data || []); }
  if (location.hash === '#cabinet') { const m = location.hash; setTimeout(() => { const el = document.querySelector(m); if (el) el.scrollIntoView(); }, 50); }
  paint();
  CAT = await P.loadCatalog('../').catch(() => new Map());
  if (status === 'on') {
    const [me, so] = await Promise.all([rpc('cabinet_me').catch(() => null), rpc('study_souvenirs').catch(() => null)]);
    ME = me; S = so; if (ME) C.accept(ME);
  } else C.refresh();
  paint();
  document.documentElement.dataset.ready = '1';
})();
