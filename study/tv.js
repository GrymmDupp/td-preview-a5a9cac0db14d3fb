// The old television in the corner (t457u): random short "spots" for real places on the map.
// Each spot is a real photo of a PUBLIC place (never a private home; illustrations are skipped) with a slow pan,
// a vintage title card, and the place's approved Twisted Tale (the same fact-checked text the Drive radio reads),
// spoken by the browser's own voice, then "Visit it on the map". No video files: CSS and one small canvas for static.
import { reduced } from './ambient.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PHOTO_OK = new Set(['cc', 'public-domain', 'own', 'listing', 'alt-listing']);
export function buildSpots(pack, RAW, isPrivateHome) {
  const out = [];
  for (const t of (pack && pack.tales) || []) {
    if (t.lat == null || !t.text) continue;                     // the pack drops coordinates for private homes
    const l = RAW.get(t.id); if (!l || isPrivateHome(l)) continue;
    const img = (l.images || []).find((i) => i && PHOTO_OK.has(i.image_type) && /^https?:/.test(i.url || i.src || '') && !/not a photo/i.test((i.caption || '') + (i.credit || '')));
    if (!img) continue;
    const words = String(t.text).split(/(?<=[.!?])\s+/); let txt = '';
    for (const s of words) { if (txt.split(' ').length > 38) break; txt += (txt ? ' ' : '') + s; }
    out.push({ id: t.id, name: t.name || l.name, place: l.place || '', photo: img.url || img.src, credit: [img.credit || img.author || '', img.license || ''].filter(Boolean).join(' · '), text: txt, title: t.title || '' });
  }
  return out;
}

export function mountTV(screen, { spots, onPower, onSpot } = {}) {
  screen.innerHTML = `<div class="tv-pic"><img alt="" decoding="async"></div><div class="tv-card"></div><div class="tv-sub"></div><div class="tv-end"></div>`
    + `<canvas class="tv-static" width="160" height="120"></canvas><i class="tv-scan"></i><i class="tv-vig"></i><i class="tv-dot"></i>`;
  const pic = screen.querySelector('.tv-pic'), img = pic.querySelector('img'), card = screen.querySelector('.tv-card'), sub = screen.querySelector('.tv-sub'), end = screen.querySelector('.tv-end');
  const cv = screen.querySelector('.tv-static'), cx = cv.getContext('2d');
  let on = false, timers = [], raf = 0, order = [], k = -1, utter = null;
  const clear = () => { timers.forEach(clearTimeout); timers = []; if (window.speechSynthesis) speechSynthesis.cancel(); utter = null; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const noise = () => { const d = cx.createImageData(160, 120); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } cx.putImageData(d, 0, 0); raf = requestAnimationFrame(noise); };
  const staticFor = (ms) => { screen.classList.add('tv-snow'); cancelAnimationFrame(raf); if (!reduced()) noise(); else { noise(); cancelAnimationFrame(raf); } later(() => { screen.classList.remove('tv-snow'); cancelAnimationFrame(raf); }, ms); };
  const shuffle = () => { order = spots().map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } k = -1; };
  const speak = (text, done) => {
    sub.textContent = text; sub.classList.add('on');
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { later(done, Math.max(9000, text.split(' ').length * 380)); return; }
    utter = new SpeechSynthesisUtterance(text); utter.rate = 0.94; utter.pitch = 0.9;
    const v = speechSynthesis.getVoices().find((x) => /en-(US|GB)/.test(x.lang) && /male|daniel|george|david|arthur|fred/i.test(x.name)) || speechSynthesis.getVoices().find((x) => /^en/.test(x.lang)); if (v) utter.voice = v;
    let fin = false; const f = () => { if (fin) return; fin = true; done(); };
    utter.onend = f; utter.onerror = f; speechSynthesis.speak(utter);
    later(f, Math.max(12000, text.split(' ').length * 520));      // some voices never fire onend
  };
  const play = () => {
    clear(); const list = spots(); if (!list.length) { card.innerHTML = '<p class="tv-k">No signal</p><p class="tv-n">The station is warming up.</p>'; card.classList.add('on'); return; }
    if (!order.length || k >= order.length - 1) shuffle();
    const s = list[order[++k]]; onSpot && onSpot(s);
    card.classList.remove('on'); end.classList.remove('on'); sub.classList.remove('on'); pic.classList.remove('on', 'kb1', 'kb2');
    staticFor(900);
    img.src = s.photo; img.onerror = () => { if (on) later(play, 300); };
    later(() => { card.innerHTML = `<p class="tv-k">Twisted Deeds presents</p><p class="tv-n">${esc(s.name)}</p><p class="tv-p">${esc(s.place)}</p>`; card.classList.add('on'); }, 900);
    later(() => { card.classList.remove('on'); pic.classList.add('on', Math.random() < 0.5 ? 'kb1' : 'kb2');
      speak(s.text, () => { if (!on) return; sub.classList.remove('on');
        end.innerHTML = `<p class="tv-n">${esc(s.name)}</p><button type="button" class="tv-go" data-place="${esc(s.id)}" data-kind="photo">Step closer</button><a class="tv-go ghost" href="../live/?place=${encodeURIComponent(s.id)}" data-leave="${esc(s.id)}" data-leavekind="photo">Visit it on the map</a>${s.credit ? `<p class="tv-cr">Photo: ${esc(s.credit)}</p>` : ''}`; end.classList.add('on');
        later(() => on && play(), 7000); }); }, 3600);
  };
  const api = {
    get on() { return on; },
    power(v = !on) { on = v; screen.classList.toggle('tv-on', on); clear(); cancelAnimationFrame(raf); if (on) play(); else { card.classList.remove('on'); end.classList.remove('on'); sub.classList.remove('on'); pic.classList.remove('on'); } onPower && onPower(on); },
    next() { if (!on) return api.power(true); play(); },
  };
  return api;
}
