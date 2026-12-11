/* Twysted Deeds · Twyst Back Time (t535u, t536u, t549u: historic exterior plates only, same-spot aligned Then & Now, torn-photograph seam)
 * A live-camera archival-photo overlay: the old plate floats over the real street, with a Veil opacity slider,
 * pan / pinch alignment, Natural / Sepia Ghost / Spectral blends, a photo switcher and a Then & Now capture.
 * window.openBeyondTheVeil({ title, subtitle, photos })  photos: [{ url, caption }] or plain URL strings.
 * Everything runs in the browser. The camera never leaves the phone and no video is recorded or uploaded.
 * Entry points: explicit buttons (Twysted Dossier, Twysted History map cards) plus an automatic scan that adds the
 * button to every Live Map card and every Listing / Archive / Research Dossier page that shows at least one photo. */
(function () {
  'use strict';
  if (window.__btvLoaded) return; window.__btvLoaded = true;
  var OB = '#0C0C0E', CD = '#141417', HB = '#2B2621', OX = '#6E1E24', BR = '#A6894A', VG = '#4D6B63', VL = '#E5D9C3', ASH = '#9B8F7E';
  var BRAND = 'TWYSTED DEEDS \u00b7 TWYST BACK TIME';
  var NOCAM = 'Camera unavailable \u2014 previewing archival plate. Allow camera access on your phone to layer it over the street.';
  var EYE = '<svg class="btv-eye" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M5 20.2c4.2-1.6 9.8-1.6 14 0" opacity=".7"/></svg>';
  var MODES = [['natural', 'Natural'], ['sepia', 'Sepia Ghost'], ['spectral', 'Spectral']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Paper tooth / speckle and fine print grain for the torn photograph (t549u).
  var NOISE_PAPER = 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27180%27 height=%27180%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%271.1%27 numOctaves=%273%27 stitchTiles=%27stitch%27/%3E%3CfeColorMatrix values=%270 0 0 0 .38 0 0 0 0 .30 0 0 0 0 .19 0 0 0 1.1 -.42%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23n)%27/%3E%3C/svg%3E")';
  var NOISE_GRAIN = 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27140%27 height=%27140%27%3E%3Cfilter id=%27g%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%27.85%27 numOctaves=%272%27 stitchTiles=%27stitch%27/%3E%3CfeColorMatrix type=%27saturate%27 values=%270%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23g)%27/%3E%3C/svg%3E")';
  var CSS = ''
  + '.btv-row{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;align-items:center}'
  + '.btv-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:1 1 auto;min-height:44px;padding:9px 16px;border-radius:999px;border:1.5px solid ' + BR + ';background:' + CD + ';color:' + VL + ';font:700 14px/1.1 "Cormorant Garamond","IM Fell English",Georgia,serif;letter-spacing:.06em;cursor:pointer;text-decoration:none;box-shadow:inset 0 0 0 1px ' + HB + ';-webkit-tap-highlight-color:transparent}'
  + '.btv-btn .btv-eye{color:' + BR + ';flex:0 0 auto}.btv-btn:hover,.btv-btn:focus-visible{background:#1c1712;outline:2px solid ' + VG + ';outline-offset:2px}.btv-btn:active{transform:translateY(1px)}'
  + '.btv{position:fixed;left:0;top:0;right:0;bottom:0;height:100vh;height:100dvh;z-index:2147483000;background:' + OB + ';color:' + VL + ';font-family:"Cormorant Garamond","IM Fell English",Georgia,serif;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:contain}'
  + '.btv *{box-sizing:border-box}'
  + '.btv-stage{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;touch-action:none;background:radial-gradient(ellipse at 50% 40%,#1b1815 0%,' + OB + ' 70%);cursor:grab;isolation:isolate}'
  + '.btv-stage.drag{cursor:grabbing}'
  + '.btv-video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;background:' + OB + ';pointer-events:none}'
  + '.btv-video[hidden]{display:none}'
  + '.btv-img{position:absolute;left:50%;top:50%;width:100%;height:100%;object-fit:contain;transform-origin:center center;will-change:transform,opacity;pointer-events:none;-webkit-user-drag:none;max-width:none}'
  + '.btv-img.sepia{filter:sepia(.85) contrast(1.1) saturate(.9)}'
  + '.btv-img.spectral{filter:grayscale(.85) contrast(1.15) brightness(1.08);mix-blend-mode:screen}'
  + '.btv-fb{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);padding:0 28px;text-align:center;color:' + ASH + ';font-style:italic;font-size:17px;line-height:1.45;pointer-events:none;display:none}'
  + '.btv.nocam .btv-fb{display:block;top:calc(env(safe-area-inset-top) + 84px);transform:none;margin:0 14px;padding:9px 12px;text-align:left;font-size:14px;background:rgba(20,20,23,.88);border:1px solid ' + HB + ';border-left:3px solid ' + OX + ';border-radius:6px;color:' + VL + ';z-index:2}'
  + '.btv-fb b{display:block;color:' + BR + ';font-style:normal;letter-spacing:.14em;font-size:12px;text-transform:uppercase;margin-bottom:6px}'
  + '.btv-frame{position:absolute;left:10px;right:10px;top:10px;bottom:10px;border:1px solid rgba(166,137,74,.35);border-radius:6px;pointer-events:none;margin-top:env(safe-area-inset-top);margin-bottom:env(safe-area-inset-bottom)}'
  + '.btv-top{position:absolute;left:0;right:0;top:0;display:flex;gap:10px;align-items:flex-start;padding:calc(env(safe-area-inset-top) + 10px) calc(env(safe-area-inset-right) + 12px) 22px calc(env(safe-area-inset-left) + 14px);background:linear-gradient(180deg,rgba(12,12,14,.88),rgba(12,12,14,0))}'
  + '.btv-ttl{flex:1 1 auto;min-width:0}.btv-kick{color:' + BR + ';letter-spacing:.16em;font-size:11px;text-transform:uppercase;font-weight:700}'
  + '.btv-ttl h2{margin:2px 0 0;font:600 20px/1.15 "Cormorant Garamond","IM Fell English",Georgia,serif;color:' + VL + ';text-shadow:0 1px 6px rgba(0,0,0,.8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
  + '.btv-ttl p{margin:2px 0 0;color:' + ASH + ';font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
  + '.btv-x{flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:1.5px solid ' + BR + ';background:rgba(20,20,23,.88);color:' + VL + ';font:400 20px/1 Georgia,serif;display:flex;align-items:center;justify-content:center;cursor:pointer}'
  + '.btv-note{position:absolute;left:14px;right:14px;top:calc(env(safe-area-inset-top) + 74px);padding:8px 12px;border:1px solid ' + HB + ';border-left:3px solid ' + OX + ';border-radius:6px;background:rgba(20,20,23,.86);color:' + VL + ';font-size:13px;line-height:1.35;pointer-events:none;display:none}'
  + '.btv-note.on{display:block}.btv.nocam .btv-note{display:none}'
  + '.btv-bot{position:absolute;left:0;right:0;bottom:0;padding:34px calc(env(safe-area-inset-right) + 12px) calc(env(safe-area-inset-bottom) + 12px) calc(env(safe-area-inset-left) + 12px);background:linear-gradient(0deg,rgba(12,12,14,.96) 62%,rgba(12,12,14,0));display:flex;flex-direction:column;gap:9px;max-width:560px;margin:0 auto}'
  + '.btv-cap{min-height:18px;font-size:13px;line-height:1.3;color:' + VL + ';text-align:center;text-shadow:0 1px 4px #000;max-height:3.9em;overflow:hidden}.btv-cap small{display:block;color:' + ASH + ';font-size:11px}'
  + '.btv-sw{display:flex;align-items:center;justify-content:center;gap:12px}'
  + '.btv-sw[hidden]{display:none}.btv-sw span{min-width:56px;text-align:center;color:' + BR + ';font-weight:700;letter-spacing:.08em;font-size:14px}'
  + '.btv-sq{width:44px;height:40px;border-radius:999px;border:1.5px solid ' + HB + ';background:' + CD + ';color:' + VL + ';font:700 22px/1 Georgia,serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}'
  + '.btv-sq.txt{width:auto;padding:0 14px;font:700 13px/1 "Cormorant Garamond",Georgia,serif;letter-spacing:.06em}'
  + '.btv-sl{display:flex;align-items:center;gap:10px}.btv-sl label{flex:0 0 auto;color:' + ASH + ';font-size:12px;letter-spacing:.08em;text-transform:uppercase;min-width:52px}.btv-sl label:last-of-type{text-align:right}'
  + '.btv-sl output{flex:0 0 auto;min-width:40px;text-align:center;color:' + BR + ';font-weight:700;font-size:13px}'
  + '.btv-range{flex:1 1 auto;-webkit-appearance:none;appearance:none;height:30px;background:transparent;margin:0;touch-action:pan-y}'
  + '.btv-range::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,' + VG + ',' + OX + ' 55%,' + BR + ');border:1px solid ' + HB + '}'
  + '.btv-range::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(90deg,' + VG + ',' + OX + ' 55%,' + BR + ');border:1px solid ' + HB + '}'
  + '.btv-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-11px;border-radius:50%;background:' + BR + ';border:2px solid ' + OB + ';box-shadow:0 0 0 1.5px ' + BR + ',0 2px 6px rgba(0,0,0,.7)}'
  + '.btv-range::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:' + BR + ';border:2px solid ' + OB + ';box-shadow:0 0 0 1.5px ' + BR + '}'
  + '.btv-ctl{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}.btv-ctl .g{display:flex;gap:6px}'
  + '.btv-cap-btn{flex:1 1 auto;min-height:44px;padding:0 16px;border-radius:999px;border:1.5px solid ' + BR + ';background:' + OX + ';color:' + VL + ';font:700 14px/1 "Cormorant Garamond",Georgia,serif;letter-spacing:.07em;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-shadow:inset 0 0 0 1px ' + OB + '}'
  + '.btv-cap-btn:disabled{opacity:.55}'
  + '.btv-toast{position:absolute;left:14px;right:14px;bottom:calc(env(safe-area-inset-bottom) + 200px);margin:0 auto;max-width:520px;padding:10px 14px;border:1px solid ' + BR + ';border-radius:10px;background:rgba(20,20,23,.96);color:' + VL + ';font-size:13px;line-height:1.4;display:none;z-index:3}.btv-toast.on{display:block}'
  + '.btv-prev{position:absolute;left:0;top:0;right:0;bottom:0;z-index:5;background:rgba(12,12,14,.95);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 16px)}'
  + '.btv-prev[hidden]{display:none}.btv-prev img{max-width:100%;max-height:62vh;max-height:62dvh;object-fit:contain;border:1.5px solid ' + BR + ';border-radius:6px;box-shadow:0 8px 30px rgba(0,0,0,.7);-webkit-user-select:auto;user-select:auto;-webkit-touch-callout:default}'
  + '.btv-prev h3{margin:0;color:' + BR + ';font:600 18px/1.2 "Cormorant Garamond",Georgia,serif;letter-spacing:.1em;text-transform:uppercase}.btv-prev p{margin:0;color:' + ASH + ';font-size:12px;text-align:center;max-width:420px}'
  + '.btv-prev .row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}'
  + '.btv-prev a.btv-cap-btn,.btv-prev button.btv-cap-btn{flex:0 0 auto;text-decoration:none}.btv-prev .ghost{background:' + CD + '}'
  + '.btv-hero{position:relative;display:block;width:100%;aspect-ratio:16/10;max-height:520px;margin:0;overflow:hidden;border:1.5px solid ' + BR + ';border-radius:10px;background:' + OB + ';cursor:pointer;-webkit-tap-highlight-color:transparent;isolation:isolate}'
  + '.btv-hero:focus-visible{outline:2px solid ' + VG + ';outline-offset:3px}'
  + '.btv-hero img{display:block;position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;max-width:none}'
  + '.btv-st{position:absolute;left:0;top:50%;width:100%;aspect-ratio:16/10;-webkit-transform:translateY(-50%);transform:translateY(-50%)}'
  + '.btv-hero img.btv-al{height:auto;object-fit:fill}'
  + '.btv-hero img.btv-now{filter:none!important;-webkit-filter:none!important;mix-blend-mode:normal!important;opacity:1!important}'
  + '.btv-tear{position:absolute;left:0;top:0;right:0;bottom:0;-webkit-filter:drop-shadow(5px 1px 5px rgba(0,0,0,.62)) drop-shadow(1px 0 1px rgba(0,0,0,.5));filter:drop-shadow(5px 1px 5px rgba(0,0,0,.62)) drop-shadow(1px 0 1px rgba(0,0,0,.5));pointer-events:none}'
  + '.btv-paper,.btv-rim,.btv-emul{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden}'
  + '.btv-paper{background:' + NOISE_PAPER + ',linear-gradient(180deg,#E8DEC8 0%,#DCCFB2 18%,#E8DEC8 37%,#CBB994 56%,#E4D9C0 74%,#D2C29E 90%,#E8DEC8 100%);background-size:180px 180px,100% 100%}'
  + '.btv-rim{background:linear-gradient(180deg,#6d5839,#4b3b27 35%,#7a6443 60%,#4b3b27)}'
  + '.btv-emul .btv-arch{-webkit-filter:sepia(.62) contrast(1.12) saturate(.75) brightness(.93);filter:sepia(.62) contrast(1.12) saturate(.75) brightness(.93)}'
  + '.btv-age{position:absolute;left:0;top:0;right:0;bottom:0;mix-blend-mode:multiply;background:'
  +   'radial-gradient(circle at 46% 18%,rgba(128,82,30,.42) 0,rgba(128,82,30,0) 1.1%),radial-gradient(circle at 44% 61%,rgba(128,82,30,.36) 0,rgba(128,82,30,0) .8%),radial-gradient(circle at 48.5% 83%,rgba(118,74,26,.4) 0,rgba(118,74,26,0) 1.4%),'
  +   'radial-gradient(circle at 41% 39%,rgba(128,82,30,.28) 0,rgba(128,82,30,0) .6%),radial-gradient(circle at 6% 9%,rgba(120,78,30,.35) 0,rgba(120,78,30,0) 1.6%),radial-gradient(circle at 3% 92%,rgba(120,78,30,.32) 0,rgba(120,78,30,0) 2%),radial-gradient(circle at 23% 95%,rgba(120,78,30,.25) 0,rgba(120,78,30,0) 1%),'
  +   'linear-gradient(90deg,rgba(0,0,0,0) 30%,rgba(184,136,62,.1) 41%,rgba(168,116,48,.24) 48%,rgba(138,92,38,.42) 56%),'
  +   'linear-gradient(180deg,rgba(150,104,44,.30) 0,rgba(0,0,0,0) 9%,rgba(0,0,0,0) 91%,rgba(150,104,44,.34) 100%),'
  +   'radial-gradient(ellipse 80% 78% at 30% 50%,rgba(0,0,0,0) 56%,rgba(80,54,26,.52) 100%)}'
  + '.btv-grain{position:absolute;left:0;top:0;right:0;bottom:0;opacity:.38;mix-blend-mode:overlay;background:' + NOISE_GRAIN + ';background-size:140px 140px}'
  + '.btv-lab{position:absolute;bottom:10px;padding:2px 9px;border-radius:999px;background:rgba(12,12,14,.72);border:1px solid rgba(166,137,74,.55);color:' + VL + ';font:700 10px/1.5 "Cormorant Garamond",Georgia,serif;letter-spacing:.18em;text-transform:uppercase;pointer-events:none;z-index:2}'
  + '.btv-lab.l{left:10px}.btv-lab.r{right:10px}'
  + '.btv-pill{position:absolute;right:10px;top:10px;display:inline-flex;align-items:center;gap:6px;padding:4px 11px 4px 9px;border-radius:999px;background:rgba(12,12,14,.84);border:1.5px solid ' + BR + ';color:' + VL + ';font:700 11px/1.4 "Cormorant Garamond",Georgia,serif;letter-spacing:.1em;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.6)}'
  + '.btv-pill svg{color:' + BR + '}'
  + '@media (prefers-reduced-motion:no-preference){.btv{animation:btvIn .22s ease-out}@keyframes btvIn{from{opacity:0}to{opacity:1}}}';
  function ensureCss() { if (document.getElementById('btv-css')) return; var s = document.createElement('style'); s.id = 'btv-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  function normPhotos(arr) {
    var out = [], seen = {};
    (Array.isArray(arr) ? arr : (arr ? [arr] : [])).forEach(function (p) {
      var o = typeof p === 'string' ? { url: p } : (p && typeof p === 'object' ? p : null); if (!o) return;
      var u = String(o.url || o.src || '').trim(); if (!u) return;
      try { u = new URL(u, location.href).href; } catch (e) { return; }
      if (!/^(https?:|data:image\/)/i.test(u) || seen[u]) return; seen[u] = 1;
      out.push({ url: u, caption: String(o.caption || o.alt || '').trim(), credit: String(o.credit || '').trim() });
    });
    return out;
  }

  var cur = null;   // the one open Veil
  function closeVeil() {
    var c = cur; if (!c) return; cur = null;
    c.closed = true;
    try { if (c.stream) c.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
    c.stream = null;
    try { c.video.pause(); c.video.srcObject = null; c.video.removeAttribute('src'); } catch (e) { /* ignore */ }
    if (c.prevUrl) { try { URL.revokeObjectURL(c.prevUrl); } catch (e) { /* ignore */ } }
    document.removeEventListener('keydown', c.onKey, true);
    window.removeEventListener('hashchange', c.onHash);
    window.removeEventListener('pagehide', c.onHash);
    if (c.root && c.root.parentNode) c.root.parentNode.removeChild(c.root);
    document.documentElement.style.overflow = c.prevOverflow || '';
    if (c.opener && c.opener.focus) { try { c.opener.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  function openVeil(opts) {
    ensureCss(); if (cur) closeVeil();
    opts = opts || {};
    var photos = veilPhotos(opts.photos);   // historic exterior plates only (t549u)
    var title = String(opts.title || 'Twyst Back Time'), subtitle = String(opts.subtitle || '');
    var c = cur = { closed: false, stream: null, idx: 0, photos: photos, x: 0, y: 0, s: 1, op: 52, mode: 0, prevUrl: null, opener: document.activeElement, prevOverflow: document.documentElement.style.overflow, hasCam: false };
    document.documentElement.style.overflow = 'hidden';
    var root = c.root = document.createElement('div');
    root.className = 'btv'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Twyst Back Time: ' + title);
    root.innerHTML = ''
      + '<div class="btv-stage" data-st><video class="btv-video" playsinline autoplay muted hidden></video>'
      + '<div class="btv-fb"><b>Twyst Back Time</b>' + esc(NOCAM) + '</div>'
      + '<img class="btv-img" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async"></div>'
      + '<div class="btv-frame" aria-hidden="true"></div>'
      + '<div class="btv-top"><div class="btv-ttl"><div class="btv-kick">' + EYE.replace('btv-eye', 'btv-eye" style="vertical-align:-3px;margin-right:6px') + 'Twysted Deeds \u00b7 Twyst Back Time</div><h2>' + esc(title) + '</h2>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>'
      + '<button type="button" class="btv-x" data-x aria-label="Close Twyst Back Time">\u2715</button></div>'
      + '<div class="btv-note" data-note></div>'
      + '<div class="btv-toast" data-toast role="status" aria-live="polite"></div>'
      + '<div class="btv-bot">'
      + '<div class="btv-cap" data-cap></div>'
      + '<div class="btv-sw" data-sw' + (photos.length > 1 ? '' : ' hidden') + '><button type="button" class="btv-sq" data-prev aria-label="Previous photo">\u2039</button><span data-count aria-live="polite"></span><button type="button" class="btv-sq" data-next aria-label="Next photo">\u203a</button></div>'
      + '<div class="btv-sl"><label for="btv-op">Present <span aria-hidden="true">0%</span></label><input id="btv-op" class="btv-range" type="range" min="0" max="100" step="1" value="52" aria-label="Old photo opacity, present to past"><label for="btv-op"><span aria-hidden="true">100%</span> Past</label></div>'
      + '<div class="btv-sl" style="justify-content:center;margin-top:-4px"><output data-op aria-live="off">52% past</output></div>'
      + '<div class="btv-ctl"><div class="g"><button type="button" class="btv-sq" data-zo aria-label="Zoom out">\u2212</button><button type="button" class="btv-sq" data-zi aria-label="Zoom in">+</button><button type="button" class="btv-sq txt" data-rs aria-label="Reset alignment">Reset</button></div>'
      + '<button type="button" class="btv-sq txt" data-mode aria-label="Old photo blend mode"></button></div>'
      + '<button type="button" class="btv-cap-btn" data-cap-btn>' + EYE + ' Capture Then &amp; Now</button>'
      + '</div>'
      + '<div class="btv-prev" data-prev-sheet hidden role="dialog" aria-label="Then and Now preview"></div>';
    document.body.appendChild(root);
    var $ = function (s) { return root.querySelector(s); };
    var stage = $('[data-st]'), video = c.video = $('.btv-video'), img = $('.btv-img'), note = $('[data-note]'), toast = $('[data-toast]');
    var slider = $('#btv-op'), opOut = $('[data-op]'), modeBtn = $('[data-mode]'), capEl = $('[data-cap]'), countEl = $('[data-count]'), prevSheet = $('[data-prev-sheet]'), capBtn = $('[data-cap-btn]');
    var tmo = 0; function say(msg, ms) { toast.textContent = msg; toast.classList.add('on'); clearTimeout(tmo); tmo = setTimeout(function () { toast.classList.remove('on'); }, ms || 6000); }

    function paint() {
      img.style.transform = 'translate(-50%,-50%) translate(' + c.x.toFixed(1) + 'px,' + c.y.toFixed(1) + 'px) scale(' + c.s.toFixed(4) + ')';
      img.style.opacity = String(c.op / 100);
      img.className = 'btv-img ' + MODES[c.mode][0];
      opOut.textContent = Math.round(c.op) + '% past'; slider.value = String(c.op); slider.setAttribute('aria-valuetext', Math.round(c.op) + ' percent past');
      modeBtn.textContent = 'Blend: ' + MODES[c.mode][1];
    }
    function showPhoto(i, keepAlign) {
      if (!photos.length) { img.removeAttribute('src'); capEl.innerHTML = '<small>No archival plate on file.</small>'; return; }
      c.idx = (i + photos.length) % photos.length;
      if (!keepAlign) { c.x = 0; c.y = 0; c.s = 1; }
      var p = photos[c.idx]; img.alt = p.caption || title; img.onerror = function () { say('That archival plate would not load. Try the next one, or check your connection.'); };
      img.src = p.url;
      capEl.innerHTML = (p.caption ? esc(p.caption) : '') + (p.credit ? '<small>' + esc(p.credit) + '</small>' : (p.caption ? '' : '<small>Archival plate</small>'));
      countEl.textContent = (c.idx + 1) + ' / ' + photos.length;
      paint();
    }
    function zoomBy(r, cx, cy) {
      var ns = clamp(c.s * r, 0.2, 8), k = ns / c.s;
      if (cx == null) { c.x *= k; c.y *= k; } else { var rect = stage.getBoundingClientRect(), px = cx - rect.left - rect.width / 2, py = cy - rect.top - rect.height / 2; c.x = px - (px - c.x) * k; c.y = py - (py - c.y) * k; }
      c.s = ns; paint();
    }

    // Alignment: one finger / mouse drag pans; two fingers pinch-zoom; wheel zooms; the buttons do the same one-handed.
    var ptrs = {}, g = null;
    function ptrList() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
    function gstart() {
      var L = ptrList(); if (!L.length) { g = null; return; }
      if (L.length === 1) g = { t: 'pan', sx: L[0].x, sy: L[0].y, ox: c.x, oy: c.y };
      else { var a = L[0], b = L[1], rect = stage.getBoundingClientRect(); g = { t: 'pinch', d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), s0: c.s, mx: (a.x + b.x) / 2 - rect.left - rect.width / 2, my: (a.y + b.y) / 2 - rect.top - rect.height / 2, ox: c.x, oy: c.y }; }
    }
    stage.addEventListener('pointerdown', function (e) { if (e.button != null && e.button > 0) return; ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; try { stage.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } stage.classList.add('drag'); gstart(); });
    stage.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId] || !g) return; ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (g.t === 'pan') { c.x = g.ox + (e.clientX - g.sx); c.y = g.oy + (e.clientY - g.sy); }
      else { var L = ptrList(); if (L.length < 2) return; var a = L[0], b = L[1], rect = stage.getBoundingClientRect(), d = Math.hypot(a.x - b.x, a.y - b.y), ns = clamp(g.s0 * d / g.d, 0.2, 8), k = ns / g.s0, mx = (a.x + b.x) / 2 - rect.left - rect.width / 2, my = (a.y + b.y) / 2 - rect.top - rect.height / 2;
        c.s = ns; c.x = mx - (g.mx - g.ox) * k; c.y = my - (g.my - g.oy) * k; }
      paint(); e.preventDefault();
    });
    function pend(e) { delete ptrs[e.pointerId]; try { stage.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ } if (!Object.keys(ptrs).length) stage.classList.remove('drag'); gstart(); }
    stage.addEventListener('pointerup', pend); stage.addEventListener('pointercancel', pend); stage.addEventListener('lostpointercapture', pend);
    stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
    stage.addEventListener('dblclick', function () { c.x = 0; c.y = 0; c.s = 1; paint(); });
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    slider.addEventListener('input', function () { c.op = +slider.value; paint(); });
    $('[data-zi]').onclick = function () { zoomBy(1.12); }; $('[data-zo]').onclick = function () { zoomBy(1 / 1.12); };
    $('[data-rs]').onclick = function () { c.x = 0; c.y = 0; c.s = 1; paint(); };
    modeBtn.onclick = function () { c.mode = (c.mode + 1) % MODES.length; paint(); };
    $('[data-prev]').onclick = function () { showPhoto(c.idx - 1); }; $('[data-next]').onclick = function () { showPhoto(c.idx + 1); };
    $('[data-x]').onclick = closeVeil;
    capBtn.onclick = function () { capture(); };
    c.onKey = function (e) {
      if (!cur || cur !== c) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!prevSheet.hidden) closePrev(); else closeVeil(); }
      else if (prevSheet.hidden && e.key === 'ArrowRight' && photos.length > 1 && document.activeElement !== slider) showPhoto(c.idx + 1);
      else if (prevSheet.hidden && e.key === 'ArrowLeft' && photos.length > 1 && document.activeElement !== slider) showPhoto(c.idx - 1);
      else if (prevSheet.hidden && (e.key === '+' || e.key === '=')) zoomBy(1.12);
      else if (prevSheet.hidden && (e.key === '-' || e.key === '_')) zoomBy(1 / 1.12);
    };
    c.onHash = function () { closeVeil(); };
    document.addEventListener('keydown', c.onKey, true); window.addEventListener('hashchange', c.onHash); window.addEventListener('pagehide', c.onHash);
    // Click on the dim margin of the preview sheet closes just the preview.
    prevSheet.addEventListener('click', function (e) { if (e.target === prevSheet) closePrev(); });

    function closePrev() { prevSheet.hidden = true; prevSheet.innerHTML = ''; if (c.prevUrl) { try { URL.revokeObjectURL(c.prevUrl); } catch (e) { /* ignore */ } c.prevUrl = null; } }
    function loadCors(url) { return new Promise(function (res, rej) { var im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('cors')); }; im.src = url; }); }
    function tone(ctx2, w, h, mode) {
      var id = ctx2.getImageData(0, 0, w, h), d = id.data, i, r, g2, b, tr, tg, tb, l, k;
      for (i = 0; i < d.length; i += 4) {
        r = d[i]; g2 = d[i + 1]; b = d[i + 2];
        if (mode === 'sepia') { k = 0.85; tr = 0.393 * r + 0.769 * g2 + 0.189 * b; tg = 0.349 * r + 0.686 * g2 + 0.168 * b; tb = 0.272 * r + 0.534 * g2 + 0.131 * b; r += (tr - r) * k; g2 += (tg - g2) * k; b += (tb - b) * k; r = (r - 128) * 1.1 + 128; g2 = (g2 - 128) * 1.1 + 128; b = (b - 128) * 1.1 + 128; }
        else { l = 0.299 * r + 0.587 * g2 + 0.114 * b; k = 0.85; r += (l - r) * k; g2 += (l - g2) * k; b += (l - b) * k; r = ((r - 128) * 1.15 + 128) * 1.08; g2 = ((g2 - 128) * 1.15 + 128) * 1.08; b = ((b - 128) * 1.15 + 128) * 1.08; }
        d[i] = r < 0 ? 0 : r > 255 ? 255 : r; d[i + 1] = g2 < 0 ? 0 : g2 > 255 ? 255 : g2; d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
      ctx2.putImageData(id, 0, 0);
    }
    var BLOCKED = 'This plate\u2019s host blocks photo export, so I can\u2019t save the composite from here. Your view is still live \u2014 use your phone\u2019s screenshot to keep this Then & Now.';
    async function capture() {
      if (!photos.length) { say('Nothing to layer yet \u2014 no archival plate on file.'); return; }
      capBtn.disabled = true;
      try {
        var W = Math.round(stage.clientWidth), H = Math.round(stage.clientHeight), k = Math.min(2, 1800 / Math.max(W, H));
        var cw = Math.round(W * k), ch = Math.round(H * k);
        var arch; try { arch = await loadCors(photos[c.idx].url); } catch (e) { say(BLOCKED, 9000); return; }
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; var x = cv.getContext('2d'); if (!x) { say('This browser can\u2019t build the composite. Use your phone\u2019s screenshot instead.'); return; }
        x.fillStyle = OB; x.fillRect(0, 0, cw, ch);
        if (c.hasCam && video.videoWidth) {
          var vw = video.videoWidth, vh = video.videoHeight, sr = cw / ch, vr = vw / vh, sx = 0, sy = 0, sw = vw, sh = vh;
          if (vr > sr) { sw = vh * sr; sx = (vw - sw) / 2; } else { sh = vw / sr; sy = (vh - sh) / 2; }
          x.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
        }
        var nw = arch.naturalWidth || arch.width, nh = arch.naturalHeight || arch.height, fit = Math.min(W / nw, H / nh), dw = Math.max(1, Math.round(nw * fit * k)), dh = Math.max(1, Math.round(nh * fit * k));
        var tmp = document.createElement('canvas'); tmp.width = dw; tmp.height = dh; var tx = tmp.getContext('2d'); tx.drawImage(arch, 0, 0, dw, dh);
        var mode = MODES[c.mode][0];
        if (mode !== 'natural') tone(tx, dw, dh, mode);   // throws SecurityError if the host tainted the canvas
        x.save(); x.globalAlpha = c.op / 100; x.globalCompositeOperation = mode === 'spectral' ? 'screen' : 'source-over';
        x.translate(cw / 2 + c.x * k, ch / 2 + c.y * k); x.scale(c.s, c.s); x.drawImage(tmp, -dw / 2, -dh / 2); x.restore();
        // Brass-vellum corner caption.
        var f1 = Math.max(11, 12 * k), f2 = Math.max(10, 10.5 * k), pad = 10 * k, m = 14 * k, nm = title.length > 46 ? title.slice(0, 45) + '\u2026' : title;
        x.font = '700 ' + f1 + 'px "Cormorant Garamond", Georgia, serif'; var w1 = x.measureText(BRAND).width; x.font = 'italic ' + f2 + 'px "Cormorant Garamond", Georgia, serif'; var w2 = x.measureText(nm).width;
        var bw = Math.max(w1, w2) + pad * 2, bh = f1 + f2 + pad * 2 + 4 * k, bx = cw - m - bw, by = ch - m - bh;
        x.fillStyle = 'rgba(12,12,14,.74)'; x.fillRect(bx, by, bw, bh); x.strokeStyle = BR; x.lineWidth = 1.5 * k; x.strokeRect(bx, by, bw, bh);
        x.textBaseline = 'top'; x.fillStyle = BR; x.font = '700 ' + f1 + 'px "Cormorant Garamond", Georgia, serif'; x.fillText(BRAND, bx + pad, by + pad);
        x.fillStyle = VL; x.font = 'italic ' + f2 + 'px "Cormorant Garamond", Georgia, serif'; x.fillText(nm, bx + pad, by + pad + f1 + 4 * k);
        var blob = await new Promise(function (res) { try { cv.toBlob(function (b2) { res(b2); }, 'image/jpeg', 0.92); } catch (e) { res(null); } });   // SecurityError on a tainted canvas
        if (!blob) { say(BLOCKED, 9000); return; }
        showPreview(blob);
      } catch (e) {
        say(e && e.name === 'SecurityError' ? BLOCKED : 'Could not build the Then & Now composite. Use your phone\u2019s screenshot to keep this view.', 9000);
      } finally { capBtn.disabled = false; }
    }
    function showPreview(blob) {
      closePrev(); c.prevUrl = URL.createObjectURL(blob);
      var slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'place';
      var fname = 'twysted-deeds-twyst-back-time-' + slug + '.jpg';
      prevSheet.innerHTML = '<h3>Then &amp; Now</h3><img src="' + c.prevUrl + '" alt="Then and Now composite of ' + esc(title) + '"><p>On iPhone, press and hold the picture to save it to Photos. Elsewhere, tap Save Photo.</p>'
        + '<div class="row">' + (navigator.share ? '<button type="button" class="btv-cap-btn" data-share>Share</button>' : '') + '<a class="btv-cap-btn ghost" data-save download="' + esc(fname) + '" href="' + c.prevUrl + '">Save Photo</a><button type="button" class="btv-cap-btn ghost" data-back>Back to the camera</button></div>';
      prevSheet.hidden = false;
      var sh = prevSheet.querySelector('[data-share]');
      if (sh) sh.onclick = async function () {
        try {
          var file = new File([blob], fname, { type: 'image/jpeg' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: title + ' \u00b7 Twyst Back Time', text: title + ' \u2014 then & now. Twysted Deeds \u00b7 Twyst Back Time' });
          else await navigator.share({ title: title + ' \u00b7 Twyst Back Time', text: title + ' \u2014 then & now. Twysted Deeds \u00b7 Twyst Back Time' });
        } catch (e) { if (!e || e.name !== 'AbortError') say('Sharing isn\u2019t available here. Use Save Photo instead.'); }
      };
      prevSheet.querySelector('[data-back]').onclick = closePrev;
      var first = prevSheet.querySelector('button,a'); if (first) first.focus({ preventScroll: true });
    }

    showPhoto(0); paint();
    if (!photos.length) { note.textContent = 'No historic exterior photograph on file for this place yet.'; note.classList.add('on'); }
    try { $('[data-x]').focus({ preventScroll: true }); } catch (e) { /* ignore */ }

    // Camera: rear lens, no audio. Any failure falls back to the dark viewfinder; the slider and alignment still work.
    function noCam() { if (c.closed) return; c.hasCam = false; video.hidden = true; root.classList.add('nocam'); }
    (async function () {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { noCam(); return; }
        var stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (c.closed) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }   // closed while the permission prompt was open
        c.stream = stream; video.muted = true; video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('muted', '');
        video.srcObject = stream; video.hidden = false; c.hasCam = true;
        stream.getTracks().forEach(function (t) { t.addEventListener('ended', function () { if (!c.closed) noCam(); }); });
        var pl = video.play(); if (pl && pl.catch) pl.catch(function () { /* autoplay is muted+inline; a failed play just leaves a still frame */ });
      } catch (e) { noCam(); }
    })();
    return c;
  }
  window.openBeyondTheVeil = openVeil;
  window.closeBeyondTheVeil = closeVeil;

  /* ---- Which photos may haunt the street (t549u) ---------------------------------------------------------------
   * Twyst Back Time uses HISTORIC EXTERIOR PHOTOGRAPHS ONLY: never interiors, never signs / plaques / markers / graves,
   * never portraits, maps, clippings, ads or engravings, and never a modern-only photo. The live-camera button appears only
   * when a place has at least one qualifying plate, and the camera's switcher only ever loads those plates. */
  var ARCH = /\b1[5-9]\d\d\b|\b1[5-9]\d0s\b|postcard|habs\b|haer\b|historic american|vintage|archiv|circa|\bca\.|\bc\.\s?\d{3,4}|library of congress|\bloc\b|dpla|undated|sepia|stereograph|tintype|cabinet card|daguerre|old photo|early \d{2}|\bthen\b/i;
  var MODERN = /\b(19[89]\d|20[0-3]\d)s?\b|today|modern|current|present|recent|street ?view|drone|\bnow\b|highsmith|museum ship|bed (and|&) breakfast/i;
  var INTERIOR = /\b(interiors?|inside|indoors?|hallways?|rooms?|parlou?rs?|bedrooms?|kitchens?|stairs?|stairways?|staircases?|stairwells?|ballrooms?|ceilings?|fireplaces?|mantel|lobby|lobbies|dining|sanctuary|attics?|basements?|cellars?|vaults?|taprooms?|bar ?rooms?|galler(y|ies)|offices?|corridors?|foyers?|auditoriums?|stage|pulpits?|naves?|pews?|arboretum|conservator(y|ies)|wards?|cell ?blocks?|cells|morgue|autopsy|chandeliers?|altar)\b/i;
  var NOTPLATE = /\b(plaques?|signs?|signage|markers?|portraits?|headshots?|graves?|gravestones?|headstones?|tombstones?|maps?|sanborn|blueprints?|floor ?plans?|newspapers?|clippings?|ads?|advertisements?|tickets?|brochures?|logos?|engravings?|engraved|lithographs?|illustrations?|illustrated|drawings?|sketch(es)?|paintings?|painted by|woodcuts?|etchings?|letterhead|certificates?|documents?|rendering)\b/i;
  // Verified by eye on 2026-12-11 (t549u): photos whose captions don't give them away.
  var BLOCK = [
    'yuma-territorial-prison/03-91e71c5c3d',      // modern "Prison Cemetery" sign, not an 1875 plate
    'cedarcroft/02-d9ee16e555',                   // 1877 "Poets' Homes" engraving, not a photograph
    'emlen-physick-estate-cape-may/02-e8930f5b8e', // modern Highsmith interior (parlor)
    'emlen-physick-estate-cape-may/03-23e6bb9fca'  // modern eave-bracket detail
  ];
  function nameOf(u) { try { return decodeURIComponent(String(u).split('?')[0].split('/').pop() || ''); } catch (e) { return String(u); } }
  function txtOf(p, withCredit) { return (String((p && p.caption) || '') + ' ' + nameOf(p && p.url).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ' ').replace(/[0-9a-f]{8,}/gi, ' ').replace(/[_+]/g, ' ') + (withCredit ? ' ' + String((p && p.credit) || '') : '')); }
  function kindOf(p) {
    var t = txtOf(p, true), yrs = (t.match(/\b(1[5-9]\d\d|20[0-3]\d)s?\b/g) || []).map(function (y) { return parseInt(y, 10); }), old = yrs.some(function (y) { return y <= 1969; }), mod = yrs.some(function (y) { return y >= 1990; });
    if (/highsmith/i.test(t)) return 'modern';
    if (MODERN.test(t) && !(old && !mod && !/today|modern|current|present|\bnow\b/i.test(t))) return 'modern';
    if (old || ARCH.test(t)) return 'arch';
    return 'unknown';
  }
  function isExterior(p) { var t = txtOf(p, false).replace(/post ?office/gi, ' '); return !INTERIOR.test(t) && !NOTPLATE.test(t) && !/interior/i.test(t); }
  function isBlocked(p) { var u = String((p && p.url) || ''); return BLOCK.some(function (b) { return u.indexOf(b) >= 0; }); }
  function isVeil(p) { return !!p && !isBlocked(p) && isExterior(p) && kindOf(p) === 'arch'; }
  function veilPhotos(photos) { return normPhotos(photos).filter(isVeil); }
  function hasVeil(photos) { return veilPhotos(photos).length > 0; }
  function ordered(photos) { return veilPhotos(photos); }

  /* ---- Same-spot Then & Now split heroes (t549u) -------------------------------------------------------------------
   * Only hand-checked pairs render: the historic exterior and the modern exterior must show the same face of the
   * building from (nearly) the same spot. Each pair carries an optical-alignment transform so cornices, window rows,
   * door and foundation meet across the tear. Both photos sit on a fixed 16:10 stage; per photo:
   *   m = photo path fragment, w = width as % of stage (scale), x / y = left / top as % of stage (translate).
   * Audit 2026-12-11: PASS lizzie-borden-house-fall-river (1892 vs 2008, both from the Second St front-left corner).
   * DROPPED: zinc-collar-pad (no modern photo from the c.1890 corner; facade rebuilt), cedar-point-dock-grape-festival-sandusky
   * (elevated postcard vs ground-level plaza, different direction), magnolia-hotel-seguin (1936 HABS from the north/northeast
   * vs 2016 from the opposite corner), uss-lexington-museum-ship (at sea 1958 vs docked aerial), emlen-physick-estate-cape-may
   * (no historic photo: Highsmith interior is modern), cedarcroft (1877 engraving + 1960 HABS, no modern photo),
   * yuma-territorial-prison ("Then" was a modern cemetery sign). */
  var ALIGN = {
    'lizzie-borden-house-fall-river': {
      seed: 1892,
      then: { m: 'lizzie-borden-house-fall-river/03-3568f5adea', w: 128.0, x: -27.04, y: -13.48 },
      now: { m: 'lizzie-borden-house-fall-river/02-8e347150d4', w: 100, x: 0, y: -2.67 }
    }
  };
  function pairOf(photos) {
    photos = normPhotos(photos); if (photos.length < 2) return null;
    var find = function (m) { for (var i = 0; i < photos.length; i++) if (photos[i].url.indexOf(m) >= 0) return photos[i]; return null; };
    for (var id in ALIGN) {
      if (!Object.prototype.hasOwnProperty.call(ALIGN, id)) continue;
      var a = ALIGN[id], t = find(a.then.m), n = find(a.now.m);
      if (t && n && !isBlocked(t) && isExterior(t)) return { id: id, then: t, now: n, al: a };
    }
    return null;
  }

  /* ---- The torn photograph -----------------------------------------------------------------------------------------
   * Four layers: crisp full-colour Now underneath; a soft cast shadow along the rip; the exposed cream fibre-paper lip
   * (3-7px past the emulsion, with stray fibres); the aged Then emulsion on top, recessed to its own hand-torn edge
   * (slow drift + curve, organic micro-jags, small notches), toned, foxed and grained toward the tear and corners. */
  function rng(seed) { var r = (seed % 2147483646) + 1; return function () { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; }; }
  function tear(seed) {
    var R = rng(seed), N = 170, pts = [], i, y, walk = 0, base = 51 + (R() - 0.5) * 1.4, tilt = (R() - 0.5) * 3.4, bow = (R() - 0.5) * 3, p1 = R() * 6.3, p2 = R() * 6.3, p3 = R() * 6.3;
    for (i = 0; i <= N; i++) {
      y = i / N * 100; walk = (walk + (R() - 0.5) * 0.5) * 0.9;
      var jag = R(); pts.push(base + tilt * (y / 100 - 0.5) + bow * Math.sin(y / 100 * Math.PI) + 0.85 * Math.sin(y / 14 + p1) + 0.4 * Math.sin(y / 5.1 + p2) + 0.1 * Math.sin(y / 2.3 + p3) + walk + (jag < 0.12 ? (R() - 0.6) * 0.9 : (R() - 0.5) * 0.22));
    }
    var nn = 4 + Math.floor(R() * 3), k, c, w, d, j;   // small torn notches bitten into the emulsion
    for (k = 0; k < nn; k++) { c = 6 + Math.floor(R() * (N - 12)); w = 1 + Math.floor(R() * 3); d = 0.6 + R() * 1.1; for (j = -w; j <= w; j++) pts[c + j] -= d * (1 - Math.abs(j) / (w + 1)); }
    var lip = [], fib = [], o = 5, lw = 0;
    for (i = 0; i <= N; i++) { lw = (lw + (R() - 0.5) * 1.6) * 0.8; o = Math.max(3, Math.min(7, 5 + lw + Math.sin(i / 9 + p1) * 1.2)); lip.push(o); fib.push(R() < 0.16 ? 2 + R() * 4 : 0); }
    return { N: N, x: pts, lip: lip, fib: fib };
  }
  function f2(v) { return (+v).toFixed(2); }
  function polyEdge(T, extraPx, withFibres) {
    var a = ['0 -2%'], i, y, px;
    for (i = 0; i <= T.N; i++) {
      y = i / T.N * 100; px = extraPx === 'lip' ? T.lip[i] : extraPx;
      a.push('calc(' + f2(T.x[i]) + '% + ' + f2(px) + 'px) ' + f2(y) + '%');
      if (withFibres && T.fib[i] && i < T.N) { a.push('calc(' + f2(T.x[i]) + '% + ' + f2(px + T.fib[i]) + 'px) ' + f2(y + 0.18) + '%'); a.push('calc(' + f2(T.x[i]) + '% + ' + f2(px) + 'px) ' + f2(y + 0.34) + '%'); }
    }
    a.push('0 102%'); return 'polygon(' + a.join(',') + ')';
  }
  function hashSeed(s) { var h = 7; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 2147483000; return h || 1549; }
  function alStyle(t) { return 'width:' + t.w + '%;left:' + t.x + '%;top:' + t.y + '%'; }
  function heroHtml(photos, title, attr) {
    var pr = pairOf(photos); if (!pr) return '';
    var T = tear(pr.al.seed || hashSeed(pr.id));
    var clipE = polyEdge(T, 0, false), clipR = polyEdge(T, 1.3, false), clipP = polyEdge(T, 'lip', true);
    var cs = function (c) { return 'clip-path:' + c + ';-webkit-clip-path:' + c; };
    return '<div class="btv-hero" role="button" tabindex="0" ' + (attr || 'data-btv-scan') + ' aria-label="Twyst Back Time: ' + esc(title || 'this place') + ', then and now from the same spot. Tap to layer the old photo over the street with your camera.">'
      + '<div class="btv-st"><img class="btv-now btv-al" src="' + esc(pr.now.url) + '" style="' + alStyle(pr.al.now) + '" alt="' + esc(pr.now.caption || (title || 'The place') + ' today') + '" decoding="async" referrerpolicy="no-referrer"></div>'
      + '<div class="btv-tear" aria-hidden="true">'
      + '<div class="btv-paper" style="' + cs(clipP) + '"></div>'
      + '<div class="btv-rim" style="' + cs(clipR) + '"></div>'
      + '<div class="btv-emul" style="' + cs(clipE) + '"><div class="btv-st"><img class="btv-arch btv-al" src="' + esc(pr.then.url) + '" style="' + alStyle(pr.al.then) + '" alt="" decoding="async" referrerpolicy="no-referrer"></div><div class="btv-age"></div><div class="btv-grain"></div></div>'
      + '</div>'
      + '<span class="btv-lab l" aria-hidden="true">Then</span><span class="btv-lab r" aria-hidden="true">Now</span>'
      + '<span class="btv-pill" aria-hidden="true">' + EYE.replace('width="18" height="18"', 'width="14" height="14"') + 'Twyst Back Time</span></div>';
  }

  /* ---- Entry points ---------------------------------------------------------------------------------------- */
  var btnHtml = function (attr) { return '<div class="btv-row"><button type="button" class="btv-btn" ' + (attr || 'data-btv-scan') + ' aria-label="Twyst Back Time: layer the old photo over the street with your camera">' + EYE + '<span>Twyst Back Time</span></button></div>'; };
  window.BeyondTheVeil = { open: openVeil, close: closeVeil, buttonHtml: btnHtml, heroHtml: heroHtml, pairOf: pairOf, ordered: ordered, veilPhotos: veilPhotos, hasVeil: hasVeil, isVeilPhoto: isVeil, align: ALIGN, eye: EYE };
  var SKIP = /assets\/(th|heirloom|nav)\/|\/icons\/|\.svg(\?|#|$)|\/vendor\/|marker-icon|logo-shield|td-seal/i;
  function collect(scope) {
    var out = [];
    Array.prototype.forEach.call(scope.querySelectorAll('img[src]'), function (im) {
      if (im.closest('.btv-row,.btv,.btv-hero,[data-btv-skip],.cph,.cph-strip,.cph-missing,.hl-noimg,.pin,.ink,.fin-rose')) return;
      var u = im.currentSrc || im.src || ''; if (!/^https?:/i.test(u) || SKIP.test(u)) return;
      var fig = im.closest('figure'), fc = fig && fig.querySelector('figcaption'), cap = (fc ? ((fc.querySelector('.pc,.cap') || fc).textContent) : '') || im.alt || '';
      out.push({ url: u, caption: cap.replace(/\s+/g, ' ').trim().slice(0, 180) });
    });
    return normPhotos(out);
  }
  function anchorFor(scope) {
    var first = null; Array.prototype.some.call(scope.querySelectorAll('img[src]'), function (im) { if (im.closest('.btv-row,.btv,.btv-hero,[data-btv-skip],.cph,.cph-strip,.hl-noimg,.pin,.ink,.fin-rose') || SKIP.test(im.src || '')) return false; first = im; return true; });
    return first && (first.closest('.tplate') || first.closest('.hl-banner,.ly-hero,.tw-banner,figure,.photo-wrap') || first.parentElement);
  }
  function ctxFor() {
    var sheet = document.getElementById('sheet'), body = document.getElementById('sh-body');
    if (sheet && body) { var k = sheet.dataset.kind; return (!sheet.hidden && (k === 'details' || k === 'trail')) ? { scope: body, live: true } : null; }
    var main = document.getElementById('main');
    if (main && /^#\/(l|dossier|archive)\//.test(location.hash)) return { scope: main, live: false };
    return null;
  }
  var pend = 0;
  function scan() {
    pend = 0; var cx = ctxFor(); if (!cx) return; var sc = cx.scope;
    if (sc.querySelector('.btv-btn') || sc.querySelector('.twd')) return;
    var photos = collect(sc); if (!hasVeil(photos)) return;   // no historic exterior plate, no Veil (t549u)
    var bq = !cx.live ? sc.querySelector('.book-quick') : null, a = bq || anchorFor(sc); if (!a || !a.parentNode) return;   // listing pages: sit below the book, never inside its 3D leaves
    ensureCss(); var d = document.createElement('div'); d.innerHTML = (!cx.live ? heroHtml(photos, '', 'data-btv-scan') : '') + btnHtml('data-btv-scan'); var ref = bq ? a : a.nextSibling; while (d.firstChild) a.parentNode.insertBefore(d.firstChild, ref);
  }
  function sched() { if (pend) return; pend = (window.requestAnimationFrame || setTimeout)(scan, 60); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-btv-scan]'); if (!b) return; e.preventDefault(); e.stopPropagation();
    var cx = ctxFor() || { scope: document.body, live: false }, sc = cx.scope, photos = ordered(collect(sc)), title, sub = '';
    if (cx.live) { var ad = sc.querySelector('.addr'); title = ad ? ad.textContent.trim() : 'This place'; var mu = sc.querySelector('p.muted'); sub = mu ? mu.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; }
    else { var h1 = sc.querySelector('h1,.tbook-title,.bk-title'); title = (h1 ? h1.textContent : document.title).replace(/\s+/g, ' ').trim().slice(0, 120) || 'This place'; sub = 'Twysted Deeds'; }
    openVeil({ title: title, subtitle: sub, photos: photos });
  }, true);
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('btv-hero')) { e.preventDefault(); e.target.click(); } });
  function boot() {
    ensureCss();
    var mo = new MutationObserver(sched);
    var body = document.getElementById('sh-body'), main = document.getElementById('main');
    if (body) { mo.observe(body, { childList: true, subtree: true }); var sh = document.getElementById('sheet'); if (sh) mo.observe(sh, { attributes: true, attributeFilter: ['hidden', 'data-kind'] }); }
    if (main) mo.observe(main, { childList: true, subtree: true });
    window.addEventListener('hashchange', sched); sched();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
