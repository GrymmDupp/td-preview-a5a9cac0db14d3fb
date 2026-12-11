// Tarot-card popup for Twisted Trails stops (t436u). Default on /live/.
// Hidden fallback: /live/?card=sheet restores the old slide-up. Share links (live/?stop=<id>) open the card.
import * as P from '../js/passport.js';

const $ = (s, r = document) => r.querySelector(s);
const BUSINESS = new Set(['metaphysical', 'bookstore', 'spiritual_supply', 'oddities', 'haunted_eats', 'dark_museum', 'haunted_venue', 'event']);
const ARCANA = {
  metaphysical: 'The Metaphysical',
  oddities: 'Oddities & Curiosities',
  dark_museum: 'The Dark Museum',
  spiritual: 'The Spiritual Place',
  haunted_eats: 'Haunted Eats & Drinks',
  haunted_venue: 'The Haunted Venue',
  crime_mayhem: 'Crime & Mayhem',
  cemetery: 'The Cemetery',
  cryptid: 'The Cryptid',
  bookstore: 'The Bookstore',
  spiritual_supply: 'Spiritual Supply',
  event: 'The Twysted Event',
};

let ctx = null, openPlace = null, flipped = false, prevFocus = null, sheetWatch = null;

function previewOn() {
  return new URLSearchParams(location.search).get('card') !== 'sheet';
}
function calm() {
  try { if (localStorage.getItem('td-rm') === '1' || localStorage.getItem('td-fx') === '0') return true; } catch { /* */ }
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const NYX = '<svg class="trl-tarot-nyx" viewBox="0 0 40 44" width="18" height="20" aria-hidden="true">'
  + '<g fill="none" stroke="#c9a227" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" opacity=".85">'
  + '<path d="M18 15 L12 9 L9 2"/><path d="M22 15 L28 9 L31 2"/>'
  + '<path d="M17.6 16.5 L10 13 L4 9.5"/><path d="M22.4 16.5 L30 13 L36 9.5"/>'
  + '<path d="M17.6 18 L9.5 19.5 L3.5 23.5"/><path d="M22.4 18 L30.5 19.5 L36.5 23.5"/>'
  + '<path d="M18 19.5 L12 25 L8.5 33"/><path d="M22 19.5 L28 25 L31.5 33"/>'
  + '</g>'
  + '<ellipse cx="20" cy="27.5" rx="5.6" ry="7.6" fill="#1a120c" stroke="#9a6a2c" stroke-width=".7"/>'
  + '<ellipse cx="20" cy="17.2" rx="3.3" ry="3.7" fill="#1a120c" stroke="#9a6a2c" stroke-width=".6"/>'
  + '<circle cx="20" cy="12.8" r="1.7" fill="#0b0909"/>'
  + '<circle cx="19.2" cy="12.3" r=".4" fill="#8a1a1a"/><circle cx="20.8" cy="12.3" r=".4" fill="#8a1a1a"/>'
  + '</svg>';

function css() {
  if ($('style#trl-tarot-css')) return;
  const s = document.createElement('style'); s.id = 'trl-tarot-css';
  s.textContent = `
.trl-tarot{position:fixed;inset:0;z-index:2300;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top) + 8px) 12px calc(env(safe-area-inset-bottom) + 8px);pointer-events:none}
.trl-tarot[hidden]{display:none!important}
.trl-tarot-scrim{position:absolute;inset:0;background:#0a0708;pointer-events:auto;border:0;padding:0;cursor:default}
.trl-tarot-ui{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;width:100%;max-width:390px;pointer-events:auto}
.trl-tarot-x{position:absolute;top:0;right:2px;z-index:3;width:44px;height:44px;border:1px solid rgba(230,195,82,.45);border-radius:22px;background:#1a120ce6;color:var(--gold2,#e6c352);font-size:1.6rem;line-height:1;cursor:pointer}
.trl-tarot-x:focus-visible{outline:2px solid var(--gold,#c9a227);outline-offset:2px}
.trl-tarot-stage{position:relative;margin:48px 0 12px;perspective:1400px;width:min(342px, calc(100vw - 28px))}
.trl-tarot-deck,.trl-tarot-deck::before{content:"";position:absolute;left:8px;right:8px;top:10px;height:100%;border-radius:8px;background:#1a1210;border:1px solid #7a5a18;box-shadow:0 8px 18px rgba(0,0,0,.45);transform:rotate(3.5deg);z-index:0;pointer-events:none}
.trl-tarot-deck::before{left:4px;right:12px;top:6px;transform:rotate(-2.5deg);border-color:#5a4010}
.trl-tarot-flip{position:relative;z-index:1;width:100%;height:min(580px, calc(100dvh - 150px));transform-style:preserve-3d;transition:transform .7s cubic-bezier(.2,.7,.2,1)}
.trl-tarot-flip.is-back{transform:rotateY(180deg)}
.trl-tarot-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:8px;overflow:hidden;background:
  radial-gradient(120% 80% at 50% 18%, rgba(201,162,39,.12), transparent 52%),
  linear-gradient(180deg, #221810 0%, #120c0e 58%, #0c090a 100%);
  box-shadow:0 0 0 1px #e6c352, 0 0 0 4px #1a120c, 0 0 0 6px #c9a227, 0 0 0 7px #6a4e14, 0 16px 40px rgba(0,0,0,.7)}
.trl-tarot-face.back{transform:rotateY(180deg);display:flex;flex-direction:column;background:
  radial-gradient(120% 70% at 50% 0%, rgba(201,162,39,.08), transparent 50%),
  linear-gradient(180deg, #1a1412 0%, #120c0e 100%)}
.trl-tarot.is-kept .trl-tarot-face{box-shadow:0 0 0 1px #f2d27a, 0 0 0 4px #2a1c10, 0 0 0 6px #e6c352, 0 0 0 8px #8a6a20, 0 0 22px rgba(230,195,82,.35), 0 16px 40px rgba(0,0,0,.7)}
.trl-tarot-in{position:absolute;inset:7px;border:1px solid rgba(230,195,82,.45);border-radius:4px;pointer-events:none;z-index:2}
.trl-tarot-nyx{position:absolute;left:50%;bottom:2px;transform:translateX(-50%);z-index:3;opacity:.3;pointer-events:none;filter:drop-shadow(0 0 1px #1a120c)}
.trl-tarot-front{display:flex;flex-direction:column;align-items:center;height:100%;padding:16px 14px 22px;text-align:center}
.trl-tarot-arcana{margin:4px 12px 0;font:650 .68rem/1.2 var(--display,Cinzel,Georgia);letter-spacing:.22em;text-transform:uppercase;color:var(--gold2,#e6c352)}
.trl-tarot-rule{width:42%;height:1px;margin:10px auto 0;background:linear-gradient(90deg,transparent,#c9a227,transparent);border:0}
.trl-tarot-art{flex:1;display:flex;align-items:center;justify-content:center;width:100%;margin:8px 0 4px;min-height:0}
.trl-tarot-medallion{position:relative;width:min(210px,58%);aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:50%;
  background:radial-gradient(circle at 50% 40%, rgba(242,210,122,.16), transparent 62%);
  box-shadow:inset 0 0 0 1px rgba(230,195,82,.55), inset 0 0 0 5px #1a120c, inset 0 0 0 6px rgba(201,162,39,.7), 0 0 28px color-mix(in srgb, var(--trl-c,#7b4fa6) 40%, transparent)}
.trl-tarot-medallion svg{width:72%;height:auto;filter:drop-shadow(0 2px 6px rgba(0,0,0,.7)) drop-shadow(0 0 10px var(--trl-c,#7b4fa6))}
.trl-tarot-banner{width:calc(100% + 4px);margin:0 -2px 8px;padding:10px 16px 8px;background:linear-gradient(180deg,#2c2216,#1a120c 55%,#140e0c);
  border-top:1px solid #e6c352;border-bottom:1px solid #c9a227;box-shadow:0 1px 0 #6a4e14, 0 -1px 0 #6a4e14}
.trl-tarot-name{margin:0;font:650 clamp(.95rem,4.8vw,1.22rem)/1.15 var(--display,Cinzel,Georgia);letter-spacing:.05em;color:var(--bone,#f0e6d0);text-wrap:balance}
.trl-tarot-town{margin:6px 12px 0;font:italic 500 .95rem/1.3 var(--serif,'Cormorant Garamond',Georgia);color:var(--parch,#d9c9a8)}
.trl-tarot-seal{margin-top:8px}
.trl-tarot-back-body{position:relative;z-index:1;flex:1;min-height:0;overflow:auto;padding:14px 14px 22px;-webkit-overflow-scrolling:touch}
.trl-tarot-k{margin:10px 0 3px;font:650 .68rem/1 var(--display,Cinzel,Georgia);letter-spacing:.14em;text-transform:uppercase;color:var(--gold,#c9a227)}
.trl-tarot-k:first-child{margin-top:0}
.trl-tarot-back .trl-blurb,.trl-tarot-tale{margin:0 0 6px;font:italic 500 .95rem/1.4 var(--serif,'Cormorant Garamond',Georgia);color:var(--bone,#f0e6d0)}
.trl-tarot-back .addr,.trl-tarot-where{margin:0;font-size:.88rem;color:var(--parch,#d9c9a8)}
.trl-tarot-back .trl-st{margin:0 0 6px}
.trl-tarot-back details.trl-hd{margin:2px 0 6px}
.trl-tarot-back details.trl-hd summary{min-height:36px;display:flex;align-items:center;cursor:pointer;color:var(--gold2,#e6c352);font-size:.88rem}
.trl-tarot-back .trl-h{width:100%;font-size:.8rem}
.trl-tarot-back .trl-h th,.trl-tarot-back .trl-h td{padding:1px 8px 1px 0}
.trl-tarot-back .trl-chk,.trl-tarot-back .muted{font-size:.78rem;color:var(--muted,#a3967f)}
.trl-tarot-back .trl-comm,.trl-tarot-back .trl-owner-words{margin:6px 0;padding:6px 0}
.trl-tarot-back .trl-comm-k{font:650 .68rem/1 var(--display,Cinzel,Georgia);letter-spacing:.1em;text-transform:uppercase;color:var(--gold2,#e6c352);margin:0 0 4px}
.trl-tarot-back .trl-comm-note{font:italic 500 .92rem/1.35 var(--serif,'Cormorant Garamond',Georgia);margin:0}
.trl-tarot-back .trl-own-photos{display:flex;gap:6px;overflow-x:auto;margin:6px 0}
.trl-tarot-back .trl-own-photos figure{flex:0 0 auto;margin:0}
.trl-tarot-back .trl-own-photos img{display:block;height:72px;width:auto;max-width:120px;object-fit:cover;border-radius:4px;border:1px solid var(--line,#3d3033)}
.trl-tarot-back .trl-events{margin:0 0 6px;padding-left:1.1em;font-size:.88rem}
.trl-tarot-acts{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.trl-tarot-acts .btn{flex:1 1 30%;min-height:44px;justify-content:center}
.trl-tarot-back .tdp-det{margin-top:8px;padding-top:8px;border-top:1px solid var(--line,#3d3033)}
.trl-tarot-back .tdp-det h4{margin:0 0 4px;font-size:.68rem;letter-spacing:.1em}
.trl-tarot-back .tdp-det .note,.trl-tarot-back .tdp-det p{font-size:.8rem;margin:0 0 6px}
.trl-tarot-back .tdp-det .tdp-row svg, .trl-tarot-back .tdp-det .tdp-row img{width:52px;height:auto}
.trl-tarot-turn{min-height:48px;margin:0 auto;padding:0 22px;border:1.5px solid var(--gold,#c9a227);border-radius:24px;background:#1c1410;color:var(--gold2,#e6c352);
  font:650 .82rem/1 var(--display,Cinzel,Georgia);letter-spacing:.1em;text-transform:uppercase;cursor:pointer}
.trl-tarot-turn:focus-visible{outline:2px solid var(--gold,#c9a227);outline-offset:2px}
body.trl-tarot-open #toast{z-index:2600}
body.trl-tarot-open #sheet.trl-tarot-over{z-index:2500}
.trl-tarot-draw .trl-tarot-stage{animation:trl-tarot-draw .7s cubic-bezier(.2,.8,.2,1) both}
@keyframes trl-tarot-draw{from{transform:translateY(42%) rotate(-7deg) scale(.94);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){
  .trl-tarot-flip{transition:none}
  .trl-tarot-draw .trl-tarot-stage,.trl-tarot-deck,.trl-tarot-deck::before{animation:none;transform:none}
}
.trl-tarot.is-calm .trl-tarot-flip{transition:none}
.trl-tarot.is-calm .trl-tarot-stage,.trl-tarot.is-calm .trl-tarot-deck,.trl-tarot.is-calm .trl-tarot-deck::before{animation:none;transform:none}
`.replace(/\n/g, '');
  document.head.appendChild(s);
}

function ensure() {
  css();
  let root = $('#trl-tarot');
  if (root) return root;
  root = document.createElement('div');
  root.id = 'trl-tarot';
  root.className = 'trl-tarot';
  root.hidden = true;
  root.innerHTML = '<button type="button" class="trl-tarot-scrim" tabindex="-1" aria-label="Close the card"></button>'
    + '<div class="trl-tarot-ui">'
    + '<button type="button" class="trl-tarot-x" aria-label="Close">×</button>'
    + '<div class="trl-tarot-stage">'
    + '<div class="trl-tarot-deck" aria-hidden="true"></div>'
    + '<div class="trl-tarot-flip" id="trl-tarot-flip">'
    + '<div class="trl-tarot-face front" id="trl-tarot-front"></div>'
    + '<div class="trl-tarot-face back" id="trl-tarot-back"></div>'
    + '</div></div>'
    + '<button type="button" class="trl-tarot-turn" id="trl-tarot-turn">Turn the card</button>'
    + '</div>';
  (document.getElementById('app') || document.body).appendChild(root);
  wire(root);
  return root;
}

function wire(root) {
  $('.trl-tarot-x', root).addEventListener('click', close);
  $('.trl-tarot-scrim', root).addEventListener('click', close);
  $('#trl-tarot-turn', root).addEventListener('click', toggle);
  root.addEventListener('keydown', onKey);
  swipe(root);
}

function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key !== 'Tab') return;
  const root = $('#trl-tarot'); if (!root || root.hidden) return;
  const f = focusables(root);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function focusables(root) {
  return [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && !el.closest('[inert]') && el.getAttribute('aria-hidden') !== 'true' && el.type !== 'hidden' && el.offsetParent);
}

function setFlipped(on) {
  flipped = !!on;
  const root = $('#trl-tarot'), flip = $('#trl-tarot-flip'), front = $('#trl-tarot-front'), back = $('#trl-tarot-back'), turn = $('#trl-tarot-turn');
  if (!flip) return;
  flip.classList.toggle('is-back', flipped);
  if (front) { front.inert = flipped; front.setAttribute('aria-hidden', flipped ? 'true' : 'false'); }
  if (back) { back.inert = !flipped; back.setAttribute('aria-hidden', flipped ? 'false' : 'true'); }
  if (turn) turn.textContent = flipped ? 'Return to the face' : 'Turn the card';
  if (root) root.setAttribute('data-face', flipped ? 'back' : 'front');
  const stage = $('.trl-tarot-stage', root);
  if (stage) stage.setAttribute('aria-describedby', flipped ? 'trl-tarot-back' : 'trl-tarot-front');
}

function toggle() { setFlipped(!flipped); }

function swipe(root) {
  const stage = $('.trl-tarot-stage', root);
  let y0 = 0, x0 = 0, tracking = false, dy = 0;
  const start = (e) => {
    if (e.pointerType === 'mouse' && e.buttons !== 1) return;
    if (e.target.closest('button, a, input, textarea, select, summary')) return;
    const body = $('.trl-tarot-back-body', root);
    if (flipped && body && body.scrollTop > 2) return;
    tracking = true; y0 = e.clientY; x0 = e.clientX; dy = 0;
    try { stage.setPointerCapture(e.pointerId); } catch { /* */ }
  };
  const move = (e) => {
    if (!tracking) return;
    dy = e.clientY - y0;
    const dx = e.clientX - x0;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12) { tracking = false; stage.style.transform = ''; return; }
    if (dy > 0 && !calm()) stage.style.transform = 'translateY(' + Math.min(dy, 240) + 'px)';
  };
  const end = () => {
    if (!tracking) { stage.style.transform = ''; return; }
    tracking = false;
    if (dy > 90) { stage.style.transform = ''; close(); return; }
    stage.style.transform = '';
  };
  stage.addEventListener('pointerdown', start);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}

function watchSheet(on) {
  const sheet = $('#sheet');
  if (sheetWatch) { sheetWatch.disconnect(); sheetWatch = null; }
  if (!on || !sheet) { if (sheet) sheet.classList.remove('trl-tarot-over'); return; }
  const sync = () => sheet.classList.toggle('trl-tarot-over', !sheet.hidden);
  sync();
  sheetWatch = new MutationObserver(sync);
  sheetWatch.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
}

function frontHtml(p, c) {
  const art = ctx.pinSvg(p.category, 160);
  const title = ARCANA[p.category] || c.label;
  const town = [p.town, p.state].filter(Boolean).join(', ');
  const seal = p.claimed ? '<div class="trl-tarot-seal">' + (window.TDTrailOwner && window.TDTrailOwner.sealHtml ? window.TDTrailOwner.sealHtml(p.keeper_role) : '<span class="trl-kept-seal">' + (window.TDTrailOwner && window.TDTrailOwner.sealLabel ? window.TDTrailOwner.sealLabel(p.keeper_role) : 'Kept by the owner') + '</span>') + '</div>' : '';
  return '<div class="trl-tarot-in" aria-hidden="true"></div>'
    + '<div class="trl-tarot-front">'
    + '<p class="trl-tarot-arcana" id="trl-tarot-arcana">' + P.esc(title) + '</p>'
    + '<hr class="trl-tarot-rule">'
    + '<div class="trl-tarot-art"><div class="trl-tarot-medallion" style="--trl-c:' + c.col + '">' + art + '</div></div>'
    + '<div class="trl-tarot-banner"><h2 class="trl-tarot-name" id="trl-tarot-name">' + P.esc(p.name) + '</h2></div>'
    + (town ? '<p class="trl-tarot-town">' + P.esc(town) + '</p>' : '')
    + seal
    + '</div>'
    + NYX;
}

function backHtml(p, c, hoursSrc, own) {
  const biz = BUSINESS.has(p.category);
  const where = biz
    ? P.esc(p.address || [p.town, p.state].filter(Boolean).join(', '))
    : P.esc([p.town, p.state].filter(Boolean).join(', '));
  const tale = (p.community || p.community_note)
    ? ctx.communityBlock(p)
    : (p.blurb ? '<p class="trl-tarot-tale">' + P.esc(p.blurb) + '</p>' : '');
  const share = (p.status !== 'staged' && p.status !== 'retired')
    ? '<button class="btn g" type="button" data-share-place="' + P.esc(p.id) + '" data-share-name="' + P.esc(p.name) + '">Share</button>' : '';
  return '<div class="trl-tarot-in" aria-hidden="true"></div>'
    + '<div class="trl-tarot-back-body">'
    + '<p class="trl-tarot-k">' + P.esc(c.label) + '</p>'
    + '<p>' + ctx.stateLine(hoursSrc) + (p.seasonal ? ' <span class="trl-st unk">Seasonal</span>' : '') + '</p>'
    + (where ? '<p class="trl-tarot-where">' + where + '</p>' : '')
    + '<details class="trl-hd"><summary>' + (p.category === 'event' ? 'The dates' : 'The hours') + '</summary>' + ctx.hoursTable(hoursSrc)
    + (p.claimed ? '<p class="muted trl-chk">Hours kept by the ' + (!(p.keeper_role) || String(p.keeper_role).toLowerCase() === 'owner' ? 'owner' : 'caretaker') + ', when they have written them.</p>' : '')
    + (p.last_checked ? (p.category === 'event' ? '<p class="muted trl-chk">Dates last checked ' + P.esc(P.fmtDate(p.last_checked + 'T12:00:00')) + '. Organizers move dates, hours and tickets, so confirm on their site before you travel.</p>' : '<p class="muted trl-chk">Hours last checked ' + P.esc(P.fmtDate(p.last_checked + 'T12:00:00')) + '. Shops change their hours often, so check before a long drive.</p>') : '')
    + '</details>'
    + (tale ? '<p class="trl-tarot-k">The tale</p>' + tale : '')
    + '<div id="trl-tarot-owner">' + ctx.ownerBlock(own) + '</div>'
    + '<div class="trl-tarot-acts row">'
    + '<a class="btn p g" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lon + '&travelmode=driving">Directions</a>'
    + (p.website ? '<a class="btn g" target="_blank" rel="noopener" href="' + P.esc(p.website) + '">Their site</a>' : '')
    + share
    + '</div>'
    + (p.category === 'event' ? '<div id="trl-tarot-going"></div>' : '')
    + '<div id="trl-tarot-passport"></div>'
    + '</div>'
    + NYX;
}

function fill(p) {
  if (!ctx) return;
  const c = ctx.catOf(p.category);
  const own = ctx.ownerOf(p.id);
  const hoursSrc = (own && own.hours) ? Object.assign({}, p, { hours: own.hours, hours_text: own.hours_text != null ? own.hours_text : p.hours_text }) : p;
  const root = ensure();
  const front = $('#trl-tarot-front'), back = $('#trl-tarot-back');
  front.innerHTML = frontHtml(p, c);
  back.innerHTML = backHtml(p, c, hoursSrc, own);
  const pass = $('#trl-tarot-passport', back);
  if (pass) ctx.passportBox(p, pass);
  const going = $('#trl-tarot-going', back);   // t544u: Who's Going on Twysted Events
  if (going) { const go = (n) => { if (window.TDEventGoing) window.TDEventGoing.mount(p, going); else if (n < 20) setTimeout(() => go(n + 1), 250); }; go(0); }
  const ownMount = $('#trl-tarot-owner', back);
  if (ownMount && window.TDTrailOwner && window.TDTrailOwner.decorate) window.TDTrailOwner.decorate(p, ownMount);
  const stage = $('.trl-tarot-stage', root);
  stage.setAttribute('role', 'dialog');
  stage.setAttribute('aria-modal', 'true');
  stage.setAttribute('aria-labelledby', 'trl-tarot-name');
  root.classList.toggle('is-kept', !!p.claimed);
  root.style.setProperty('--trl-c', c.col);
}

function open(p, helpers) {
  if (!p) return;
  if (helpers) ctx = helpers;
  if (!ctx) return;
  const root = ensure();
  const wasOpen = !root.hidden;
  openPlace = p;
  fill(p);
  setFlipped(false);
  root.hidden = false;
  document.body.classList.add('trl-tarot-open');
  root.classList.toggle('is-calm', calm());
  root.classList.toggle('trl-tarot-draw', !wasOpen && !calm());
  if (ctx.api && ctx.api.closeSheet) try { ctx.api.closeSheet(); } catch { /* */ }
  watchSheet(true);
  prevFocus = document.activeElement;
  const turn = $('#trl-tarot-turn');
  if (turn) turn.focus();
}

function close() {
  const root = $('#trl-tarot');
  if (!root || root.hidden) return;
  root.hidden = true;
  root.classList.remove('trl-tarot-draw');
  document.body.classList.remove('trl-tarot-open');
  watchSheet(false);
  setFlipped(false);
  openPlace = null;
  const back = prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus) ? prevFocus : null;
  prevFocus = null;
  if (back) back.focus();
}

window.TDTrailTarot = { open, close, previewOn, get place() { return openPlace; }, get flipped() { return flipped; } };
