/* Twysted Deeds · Faded Heirloom icon & seal system (Dec 11, 2026 brand art).
 * Classic script, loaded in <head> before anything else, so ES modules and classic pages can both use window.TDH.
 * Engraved 24x24 line icons (stroke 1.5, currentColor), the antique-brass teardrop map pin, wax seals and Nyx's web.
 * Internal category keys are unchanged (spectral, mortuary, record, vice, oddity, attraction, folklore, heritage...). */
(function () {
  'use strict';
  var P = {
    // Paranormal: a lit seance candle in its holder
    candle: '<path d="M9.6 17.6V9.4c0-.3.2-.5.5-.5h3.8c.3 0 .5.2.5.5v8.2"/><path d="M12 8.9V7.5"/><path d="M12 7.5c-1.4-.9-1.7-2.4-.7-3.8.2 1 .8 1.3 1.3 1.8.7.7.6 1.5-.6 2z"/><path d="M10.9 10.4v2.1"/><path d="M5.2 17.6h13.6c.5 0 .7.5.4.9l-.6.9H5.4l-.6-.9c-.3-.4 0-.9.4-.9z"/><path d="M19.1 18c1.7-.1 2.4 1.9.9 2.6M8 21h8"/>',
    // Mortuary: a draped Victorian urn
    urn: '<path d="M12 2.4v1.4M9.7 5.4h4.6l-.7-1.6h-3.2z"/><path d="M8.4 7h7.2c.9 3.1.8 6.4-.7 9.2H9.1C7.6 13.4 7.5 10.1 8.4 7z"/><path d="M8.3 8.6c1.2 1.5 2.4 2.2 3.7 2.2s2.5-.7 3.7-2.2M8.3 8.6l-.4 3.2M15.7 8.6l.4 3.2"/><path d="M8.4 7.9C6.8 7.9 6.4 10.2 7.8 10.6M15.6 7.9c1.6 0 2 2.3.6 2.7"/><path d="M10.2 16.2l-.5 2h4.6l-.5-2M8.6 20.6h6.8l-.6-2.4H9.2z"/>',
    // Historic Record: a ribbon-tied, wax-sealed scroll
    scroll: '<path d="M7.2 4.6h10a1.7 1.7 0 0 1 0 3.4h-1.2v10.3a1.7 1.7 0 0 1-1.7 1.7H5.6"/><path d="M7.2 4.6a1.7 1.7 0 0 0-1.7 1.7v12.3a1.7 1.7 0 0 0 1.7 1.7"/><path d="M7.2 4.6a1.7 1.7 0 0 1 1.7 1.7V8"/><path d="M10.2 9.6h3.6M10.2 11.6h3"/><circle cx="12.2" cy="15.1" r="1.8"/><path d="M11.2 16.6l-1 3M13.2 16.6l1 3"/>',
    // Vice: an antique pocket watch on a chain
    watch: '<circle cx="12.5" cy="14" r="6.3"/><circle cx="12.5" cy="14" r="4.9" stroke-width="1"/><path d="M12.5 7.7V6.3M11.2 6.3h2.6"/><circle cx="12.5" cy="4.9" r="1.4"/><path d="M12.5 14v-3M12.5 14l2 1.3"/><path d="M11.1 4.5C7.6 3.6 4.6 5.4 3.4 8.6M3.4 8.6l-.3 1.6" stroke-dasharray="1.4 1.2"/>',
    // Architectural Oddity: a stone keyhole arch
    arch: '<path d="M5 21V10a7 7 0 0 1 14 0v11"/><path d="M7.6 21V10.4a4.4 4.4 0 0 1 8.8 0V21"/><path d="M3.4 21h17.2M12 3v2.6M5.6 6.6l2.3 1.4M18.4 6.6l-2.3 1.4M5 12.6h2.6M16.4 12.6H19"/><path d="M12 11.3a1.5 1.5 0 0 0-.8 2.8l-.6 3.3h2.8l-.6-3.3a1.5 1.5 0 0 0-.8-2.8z"/>',
    // Failed Attraction: a torn vintage "Admit One" ticket
    ticket: '<g transform="rotate(-9 12 12)"><path d="M3.4 7.2H17l1 1.1-1 1.1 1 1.1-1 1.1 1 1.1-1 1.1 1 1.1-1 1.1 .6.8H3.4v-3a1.6 1.6 0 0 0 0-3.2z"/><path d="M7 7.6v9" stroke-dasharray="1 1.5"/><path d="M9.4 10.2h5.2M9.4 12.2h3.8M9.4 14.2h5"/></g>',
    // Folklore & Legend: an open leather-bound book
    book: '<path d="M12 6.6C10 5.3 7 4.9 3.4 5.3v12.5c3.6-.4 6.6 0 8.6 1.3 2-1.3 5-1.7 8.6-1.3V5.3C17 4.9 14 5.3 12 6.6z"/><path d="M12 6.6v12.5"/><path d="M5.6 8.3c1.8-.1 3.4.2 4.7.8M5.6 10.8c1.8-.1 3.4.2 4.7.8M5.6 13.3c1.8-.1 3.4.2 4.7.8M18.4 8.3c-1.8-.1-3.4.2-4.7.8M18.4 10.8c-1.8-.1-3.4.2-4.7.8"/><path d="M14.6 18.3v2.5l1-.8 1 .8v-2.7"/>',
    // Heritage: an 8-point compass rose
    compass: '<circle cx="12" cy="12" r="8.6" stroke-width="1"/><path d="M12 2.3l1.5 8.2 8.2 1.5-8.2 1.5-1.5 8.2-1.5-8.2-8.2-1.5 8.2-1.5z"/><path d="M12 12l4.4-4.4M12 12l4.4 4.4M12 12l-4.4 4.4M12 12L7.6 7.6" stroke-width="1"/><circle cx="12" cy="12" r="1"/>',
    // Murder & Mayhem: an engraved dagger
    dagger: '<path d="M12 2.4l1.3 2v9.4h-2.6V4.4z"/><path d="M12 4.6v8.6" stroke-width="1"/><path d="M7.8 14h8.4M8.3 14l-.5 1M15.7 14l.5 1"/><path d="M11.1 14.2v4.4h1.8v-4.4"/><circle cx="12" cy="20" r="1.3"/>',
    // Blight: a cracked, boarded window
    window: '<path d="M5.2 3.6h13.6v16.8H5.2z"/><path d="M12 3.6v16.8M5.2 12h13.6"/><path d="M14.2 5.8l1.9 2.5-1.2 1.1 1.9 1.4M7.3 14.4l1.9 1.2-.8 1.8"/><path d="M3.6 16.8l16.8-3.2" stroke-width="1.8"/>',
    // In the Media: a hand-cranked film camera
    camera: '<path d="M3.6 10h11.6v8H3.6z"/><path d="M15.2 12.2l4.6-2.2v8l-4.6-2.2"/><circle cx="6.8" cy="6.6" r="2.6"/><circle cx="12.4" cy="6.6" r="2.6"/><path d="M6 13h4.5M3.6 15.6l-1.2 1.2"/>',
    // Abandoned: a dried rose
    rose: '<path d="M12 21V11.2"/><path d="M12 16.2c-2-.3-3.3-1.4-3.8-3 1.9 0 3.2 1 3.8 3zM12 14.2c1.8-.4 3-1.5 3.3-3-1.8.1-2.9 1-3.3 3z"/><path d="M12 11.2c-2.3 0-3.8-1.6-3.8-3.8 0-1.6 1-2.9 2.4-3.4.3 1 .8 1.5 1.4 1.8.6-.3 1.1-.8 1.4-1.8 1.4.5 2.4 1.8 2.4 3.4 0 2.2-1.5 3.8-3.8 3.8z"/><path d="M10.6 7.7c.9.8 1.9.8 2.8 0"/>',
    // Generic house (private homes, heritage homes)
    house: '<path d="M4 11.2L12 4.4l8 6.8"/><path d="M6 9.6V20h12V9.6"/><path d="M10.2 20v-5.2h3.6V20M16 6.4V4.6h1.8v3.3"/>',
    // Lantern (Twysted Trails curiosities)
    lantern: '<path d="M10 3.4h4M12 2v1.4"/><path d="M8.2 6h7.6l-1 2v9.6l1 2.2H8.2l1-2.2V8z"/><path d="M8.2 6l1.4-2.6h4.8L15.8 6"/><path d="M12 10.4c-1 .9-1.3 2-.6 3.1.2-.5.6-.8.6-.8s.4.3.6.8c.7-1.1.4-2.2-.6-3.1z"/>',
    // Gravestone and plaque (map reference layers)
    stone: '<path d="M6.5 21V9.5a5.5 5.5 0 0 1 11 0V21"/><path d="M12 8.4v6.2M9.6 10.8h4.8M4 21h16"/>',
    plaque: '<path d="M4 4.4h16v10.4H4z"/><path d="M6.6 4.4v10.4" stroke-width="1"/><path d="M9 7.6h8M9 10.2h6M11 14.8v6M13 14.8v6M8.6 20.8h6.8"/>'
  };
  // Category key -> [label, icon, muted patina tint]
  var CAT = {
    spectral:   ['Paranormal', 'candle', '#7D6285'],
    mortuary:   ['Mortuary', 'urn', '#6C6F82'],
    record:     ['Historic Record', 'scroll', '#C4B393'],
    vice:       ['Vice', 'watch', '#A6894A'],
    oddity:     ['Architectural Oddity', 'arch', '#4D6B63'],
    attraction: ['Failed Attraction', 'ticket', '#9E5842'],
    folklore:   ['Folklore & Legend', 'book', '#6B7856'],
    heritage:   ['Heritage', 'compass', '#7A2E34'],
    mayhem:     ['Murder & Mayhem', 'dagger', '#8A3A36'],
    blight:     ['Blight', 'window', '#6F7468'],
    media:      ['In the Media', 'camera', '#8C7A5B'],
    abandoned:  ['Abandoned', 'rose', '#8A6670'],
    'heritage-home': ['Heritage Homes', 'compass', '#7A2E34'],
    twysted:    ['Twysted History (Sandusky)', 'th', '#A6894A'],
    sandusky:   ['Twysted History (Sandusky)', 'th', '#A6894A']
  };
  var ATTR = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  // The admin-only Sandusky mark: a mini double-ring "TH" seal in brass and oxblood
  function thSeal(size) {
    size = size || 18;
    return '<svg class="tdh-ic tdh-th" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">'
      + '<circle cx="12" cy="12" r="10.2" fill="#6E1E24" stroke="#A6894A" stroke-width="1.5"/><circle cx="12" cy="12" r="7.7" fill="none" stroke="#A6894A" stroke-width="1"/>'
      + '<path d="M7.4 9.2h4.2M9.5 9.2v6M13.2 9.2v6M16.6 9.2v6M13.2 12.2h3.4" fill="none" stroke="#D9C38C" stroke-width="1.5"/></svg>';
  }
  function key(k) { return CAT[k] ? k : 'record'; }
  function tint(k) { return (CAT[k] || CAT.record)[2]; }
  function label(k) { return (CAT[k] || CAT.record)[0]; }
  function paths(k) { var c = CAT[k]; return P[c ? c[1] : k] || P.scroll; }
  // An inline 18px category icon, tinted with its patina (or pass color:'currentColor').
  function icon(k, size, color) {
    if (k === 'twysted' || k === 'sandusky' || k === 'th') return thSeal(size);
    size = size || 18;
    var c = color || (CAT[k] ? CAT[k][2] : 'currentColor');
    return '<svg class="tdh-ic" width="' + size + '" height="' + size + '" ' + ATTR + ' style="color:' + c + '" aria-hidden="true" focusable="false">' + paths(k) + '</svg>';
  }
  // A raw glyph by name (lantern, stone, plaque, house...).
  function glyph(name, size, color) {
    size = size || 18;
    return '<svg class="tdh-ic" width="' + size + '" height="' + size + '" ' + ATTR + (color ? ' style="color:' + color + '"' : '') + ' aria-hidden="true" focusable="false">' + (P[name] || '') + '</svg>';
  }
  // The engraved antique-brass teardrop map pin (30x40, tip at 15,39) with the category's mini icon in its ring.
  // variant: 'deed' | 'story' | 'archive' | 'lead' | 'unverified' | 'twysted'
  function pin(k, variant) {
    var body = variant === 'unverified' ? '#4D6B63' : variant === 'lead' ? '#8F7A4A' : '#A6894A';
    var ring = variant === 'archive' ? '#D8C8A8' : variant === 'deed' ? '#6E1E24' : variant === 'twysted' ? '#6E1E24' : tint(k);
    var inner = k === 'twysted' || variant === 'twysted'
      ? '<g transform="translate(7.6 6.4) scale(.62)"><circle cx="12" cy="12" r="10.2" fill="#6E1E24" stroke="#A6894A" stroke-width="1.5"/><circle cx="12" cy="12" r="7.7" fill="none" stroke="#A6894A" stroke-width="1"/><path d="M7.4 9.2h4.2M9.5 9.2v6M13.2 9.2v6M16.6 9.2v6M13.2 12.2h3.4" fill="none" stroke="#D9C38C" stroke-width="1.6" stroke-linecap="round"/></g>'
      : '<g transform="translate(8.4 7.2) scale(.55)" fill="none" stroke="#E5D9C3" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + paths(key(k)) + '</g>';
    return '<svg class="tdh-pin" width="30" height="40" viewBox="0 0 30 40" aria-hidden="true" focusable="false">'
      + '<path d="M15 39.2s-12.4-15.6-12.4-24.6C2.6 7.4 8.1 1.6 15 1.6s12.4 5.8 12.4 13c0 9-12.4 24.6-12.4 24.6z" fill="' + body + '" stroke="#2B2118" stroke-width="1.1"/>'
      + '<path d="M15 35.4S5.2 22.6 5.2 14.8C5.2 9 9.6 4.3 15 4.3S24.8 9 24.8 14.8c0 7.8-9.8 20.6-9.8 20.6z" fill="none" stroke="#5E4B25" stroke-width=".7" opacity=".85"/>'
      + '<path d="M7.6 9.4c1.5-2.6 4.2-4.1 7.4-4.1" fill="none" stroke="#F1DFAE" stroke-width="1" stroke-linecap="round" opacity=".55"/>'
      + '<circle cx="15" cy="13.8" r="8.2" fill="#141417" stroke="' + ring + '" stroke-width="1.4"/><circle cx="15" cy="13.8" r="9.4" fill="none" stroke="#3A2F1A" stroke-width=".6"/>'
      + inner + '</svg>';
  }
  // Nyx's corner web: an engraved cobweb with a tiny hanging spider. corner: 'tr' | 'br' | 'tl' | 'bl'
  function cobweb(corner, cls) {
    corner = corner || 'tr';
    var fx = corner.indexOf('l') > -1 ? -1 : 1, fy = corner.indexOf('b') > -1 ? -1 : 1;
    var t = 'translate(' + (fx < 0 ? 100 : 0) + ' ' + (fy < 0 ? 100 : 0) + ') scale(' + fx + ' ' + fy + ')';
    var spiderY = fy < 0 ? 0 : 0;
    var g = '<path d="M100 0L18 0M100 0L34 30M100 0L60 52M100 0L84 78M100 0L100 92"/>'
      + '<path d="M86 0c1 5 4 8 8 9.5 3 1 5 3 6 4.5M72 0c1 9 7 15 13 18.5 6 3 11 6 15 10.5M56 0c2 13 10 22 19 28 9 5 18 10 25 17M40 0c3 18 15 31 28 39 12 8 24 15 32 25M26 0c4 22 21 39 37 50 15 10 29 19 37 31"/>'
      + '<path d="M100 0l-6 22M100 0l-20 14" stroke-width=".5" opacity=".6"/>';
    var spider = '<g class="tdh-nyx-spider" transform="translate(70 ' + (58 + spiderY) + ')"><path d="M0-58V-6" stroke-width=".5"/>'
      + '<ellipse cx="0" cy="0" rx="2.1" ry="2.6" fill="currentColor" stroke="none"/><circle cx="0" cy="-3.4" r="1.4" fill="currentColor" stroke="none"/>'
      + '<path d="M-1.6-1.2l-3.2-2.6-1.2-2.6M-1.8.2l-3.8-.8-1.6 1.6M-1.6 1.2l-3 2.6-.8 2.6M1.6-1.2l3.2-2.6 1.2-2.6M1.8.2l3.8-.8 1.6 1.6M1.6 1.2l3 2.6.8 2.6" stroke-width=".7"/></g>';
    // the spider always hangs downward, so un-flip it vertically on bottom corners
    if (fy < 0) spider = '<g transform="translate(0 100) scale(1 -1)">' + spider.replace('translate(70 58)', 'translate(70 40)').replace('M0-58V-6', 'M0-40V-6') + '</g>';
    return '<svg class="tdh-web ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g transform="' + t + '" fill="none" stroke="currentColor" stroke-width=".8" stroke-linecap="round">' + g + spider + '</g></svg>';
  }
  // Swap any legacy colored ".dot" for its category icon. A dot finds its category from [data-hl], [data-layer],
  // [data-k] or an href carrying layer=KEY on itself or its nearest ancestor.
  function catOf(el) {
    var host = el.closest('[data-hl],[data-layer],a[href*="layer="]');
    if (!host) return null;
    var k = host.getAttribute('data-hl') || host.getAttribute('data-layer');
    if (!k) { var m = /[?&]layer=([^&#]+)/.exec(host.getAttribute('href') || ''); k = m ? decodeURIComponent(m[1]) : null; }
    return k;
  }
  function enhance(root) {
    root = root || document;
    var dots = root.querySelectorAll ? root.querySelectorAll('span.dot:not([data-tdh])') : [];
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i], k = catOf(d);
      if (!k || !CAT[k]) continue;
      d.setAttribute('data-tdh', k);
      d.className = 'dot tdh-dot';
      d.innerHTML = icon(k, 18);
    }
  }
  var LEG = { deed: 'mayhem', story: 'folklore', lead: 'blight', unverified: 'record', archive: 'record', twysted: 'twysted' };
  function fill(root) {
    var a = root.querySelectorAll ? root.querySelectorAll('[data-hl-pin]:empty') : [];
    for (var i = 0; i < a.length; i++) { var v = a[i].getAttribute('data-hl-pin'); a[i].innerHTML = pin(LEG[v] || v, v); }
    var w = root.querySelectorAll ? root.querySelectorAll('.hl-foot-web:empty') : [];
    for (var j = 0; j < w.length; j++) w[j].innerHTML = cobweb('br');
  }
  function boot() {
    enhance(document); fill(document);
    try {
      new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1) { enhance(n.parentNode || n); fill(n.parentNode || n); } }
      }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { /* old browser: icons stay as dots */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // Live map card banner (Grymm, Dec 11 call): the property's own approved photo, or, with no photo or a failed load,
  // a framed Faded Heirloom plate with the category's engraved icon. Never a stand-in photograph.
  function escA(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function banner(photo, cap, k, href) {
    var safe = photo && /^https?:\/\//.test(photo) ? photo : '';
    var plate = '<div class="hl-plate" aria-hidden="true"><span class="hl-plate-ic">' + (k === 'twysted' ? thSeal(34) : icon(CAT[k] ? k : 'record', 34, '#A6894A')) + '</span><span class="hl-plate-rule"></span><span class="hl-plate-t">No photograph on file</span></div>';
    var img = safe ? '<img src="' + escA(safe) + '" alt="' + escA(cap || 'Photo of the property') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest(\'.hl-banner\').classList.add(\'hl-noimg\');this.remove()">' : '';
    var inner = plate + img;
    if (safe && href !== false) inner = '<a class="hl-banner-a" href="' + escA(safe) + '" target="_blank" rel="noopener">' + inner + '</a>';
    return '<figure class="hl-banner' + (safe ? '' : ' hl-noimg') + '">' + inner + (safe && cap ? '<figcaption>' + escA(cap) + '</figcaption>' : '') + '</figure>';
  }

  // Twysted History Tours offerings (admin-only Sandusky, t493u): engraved medallion motifs + patina tints.
  var OFF = {
    'downtown-dare':        ['Downtown Dare', '#7D6285', '<path d="M12 21V10.6"/><path d="M9 21h6M10.4 21v-1.4h3.2V21"/><path d="M8.6 4.6h6.8M12 2.4v2.2"/><path d="M9 4.6l1 5h4l1-5"/><path d="M12 6.1c-.7.7-.7 1.5 0 2 .7-.5.7-1.3 0-2z"/><path d="M9.2 12.6h5.6M9.2 12.6c-1 0-1.4-1-.8-1.6M14.8 12.6c1 0 1.4-1 .8-1.6"/>'],
    'brothels-bootleggers': ['Brothels & Bootleggers', '#7A2E34', '<path d="M5 5.6h14c0 3.8-3.1 6.4-7 6.4S5 9.4 5 5.6z"/><path d="M6.6 8h10.8"/><path d="M12 12v7.2M8.4 20.2h7.2"/><path d="M15.6 4.2l1.8-2"/><circle cx="14.4" cy="6.4" r=".9"/>'],
    'boats-bastards':       ['Boats & Bastards', '#4D6B63', '<circle cx="12" cy="12" r="5.6"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2.6v4.2M12 17.2v4.2M2.6 12h4.2M17.2 12h4.2M5.4 5.4l3 3M15.6 15.6l3 3M18.6 5.4l-3 3M8.4 15.6l-3 3"/>'],
    'ashes-alibis':         ['Ashes & Alibis', '#6C6F82', '<circle cx="12" cy="3.6" r="1"/><path d="M12 4.6v14.6M8.4 20h7.2M5.6 7h12.8"/><path d="M5.6 7L3.2 12.4M5.6 7L8 12.4M18.4 7l-2.4 5.4M18.4 7l2.4 5.4"/><path d="M2.9 12.4c.6 1.7 4.8 1.7 5.4 0zM15.7 12.4c.6 1.7 4.8 1.7 5.4 0z"/>'],
    'deeds-dead-men':       ['Deeds & Dead Men', '#8B5E3C', '<path d="M5.6 3.4h9l3 3v8.2M5.6 3.4v17.2h7"/><path d="M14.6 3.4v3h3"/><path d="M8 8.6h6.6M8 11h6.6M8 13.4h4"/><circle cx="16" cy="17.2" r="2.4"/><path d="M14.8 19.2l-.8 2.4M17.2 19.2l.8 2.4"/>'],
    'depot-town-dark':      ['Depot Town: Tracks, Tunnels & the River', '#5E6B4E', '<path d="M7 21L10 3M17 21L14 3"/><path d="M6.2 17.4h11.6M7.2 12.6h9.6M8 8.4h8M8.6 5h6.8"/><circle cx="12" cy="2.6" r=".9"/>'],
    'uptown-haunts':        ['Uptown Haunts', '#5B4A6E', '<path d="M9 5.4h6M10 3h4l1 2.4H9z"/><path d="M8.4 5.4h7.2v10.4H8.4z"/><path d="M7 15.8h10v2.4H7zM12 18.2v2.6"/><path d="M12 8.2c-1 1.2-1.2 2.4 0 3.8 1.2-1.4 1-2.6 0-3.8z"/>'],
    'tales-and-ales':       ['Tales & Ales', '#6B7856', '<path d="M6 7.4h9v12a1.2 1.2 0 0 1-1.2 1.2H7.2A1.2 1.2 0 0 1 6 19.4z"/><path d="M15 9.6h2.2a1.8 1.8 0 0 1 1.8 1.8v3.4a1.8 1.8 0 0 1-1.8 1.8H15"/><path d="M5.6 7.4c-.4-1.7 1-3 2.4-2.6.5-1.4 2.7-1.8 3.7-.6 1.3-.8 3.3 0 3.4 1.7.9.3 1 1.1.6 1.5"/><path d="M9 10.4v7.4M12 10.4v7.4"/>']
  };
  var OFF_ORDER = ['downtown-dare', 'brothels-bootleggers', 'boats-bastards', 'ashes-alibis', 'deeds-dead-men', 'depot-town-dark', 'uptown-haunts', 'tales-and-ales'];
  function offKey(k) { return OFF[k] ? k : 'tales-and-ales'; }
  function offIcon(k, size, color) {
    k = offKey(k); size = size || 18;
    return '<svg class="tdh-ic tdh-off" width="' + size + '" height="' + size + '" ' + ATTR + ' style="color:' + (color || OFF[k][1]) + '" aria-hidden="true" focusable="false">' + OFF[k][2] + '</svg>';
  }
  // The engraved antique-brass teardrop with a tour-offering medallion. Two or more offerings -> a split medallion:
  // one patina wedge per offering (diagonal for two), each with its own mini emblem, a brass engraved divider,
  // and a small oxblood split-badge with the offering count on the pin's shoulder.
  function offeringPin(themes, size) {
    var t = (themes || []).filter(function (x) { return OFF[x]; }); if (!t.length) t = ['tales-and-ales'];
    var w = size || 38, h = Math.round(w * 40 / 30);
    var cx = 15, cy = 13.8, r = 8.2, n = t.length, med = '';
    if (n === 1) {
      med = '<circle cx="15" cy="13.8" r="8.2" fill="' + OFF[t[0]][1] + '" stroke="#A6894A" stroke-width="1.4"/>'
        + '<g transform="translate(8.4 7.2) scale(.55)" fill="none" stroke="#E5D9C3" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + OFF[t[0]][2] + '</g>';
    } else {
      var a0 = -Math.PI / 4, step = 2 * Math.PI / n, divs = '';
      for (var i = 0; i < n; i++) {
        var s1 = a0 + i * step, s2 = s1 + step, m = (s1 + s2) / 2;
        var x1 = cx + r * Math.cos(s1), y1 = cy + r * Math.sin(s1), x2 = cx + r * Math.cos(s2), y2 = cy + r * Math.sin(s2);
        med += '<path d="M' + cx + ' ' + cy + 'L' + x1.toFixed(2) + ' ' + y1.toFixed(2) + 'A' + r + ' ' + r + ' 0 ' + (step > Math.PI ? 1 : 0) + ' 1 ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + 'Z" fill="' + OFF[t[i]][1] + '"/>';
        var ex = cx + r * .48 * Math.cos(m), ey = cy + r * .48 * Math.sin(m), sc = n === 2 ? .27 : .23;
        med += '<g transform="translate(' + (ex - 12 * sc).toFixed(2) + ' ' + (ey - 12 * sc).toFixed(2) + ') scale(' + sc + ')" fill="none" stroke="#E5D9C3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + OFF[t[i]][2] + '</g>';
        divs += '<path d="M' + cx + ' ' + cy + 'L' + x1.toFixed(2) + ' ' + y1.toFixed(2) + '" stroke="#A6894A" stroke-width="1"/>';
      }
      med += divs + '<circle cx="15" cy="13.8" r="8.2" fill="none" stroke="#A6894A" stroke-width="1.4"/><circle cx="15" cy="13.8" r="1" fill="#A6894A"/>';
    }
    var badge = n > 1 ? '<circle cx="25.4" cy="4.6" r="3.9" fill="#6E1E24" stroke="#D9C38C" stroke-width=".9"/><text x="25.4" y="6.3" text-anchor="middle" font-size="5" font-family="Georgia,serif" font-weight="700" fill="#E5D9C3">' + n + '</text>' : '';
    return '<svg class="tdh-pin tdh-off-pin' + (n > 1 ? ' tdh-split' : '') + '" width="' + w + '" height="' + h + '" viewBox="0 0 30 40" aria-hidden="true" focusable="false">'
      + '<path d="M15 39.2s-12.4-15.6-12.4-24.6C2.6 7.4 8.1 1.6 15 1.6s12.4 5.8 12.4 13c0 9-12.4 24.6-12.4 24.6z" fill="#A6894A" stroke="#2B2118" stroke-width="1.1"/>'
      + '<path d="M15 35.4S5.2 22.6 5.2 14.8C5.2 9 9.6 4.3 15 4.3S24.8 9 24.8 14.8c0 7.8-9.8 20.6-9.8 20.6z" fill="none" stroke="#5E4B25" stroke-width=".7" opacity=".85"/>'
      + '<path d="M7.6 9.4c1.5-2.6 4.2-4.1 7.4-4.1" fill="none" stroke="#F1DFAE" stroke-width="1" stroke-linecap="round" opacity=".55"/>'
      + '<circle cx="15" cy="13.8" r="9.4" fill="#141417" stroke="#3A2F1A" stroke-width=".6"/>' + med + badge + '</svg>';
  }
  function offLabel(k) { return OFF[k] ? OFF[k][0] : k; }
  function offTint(k) { return OFF[k] ? OFF[k][1] : '#6B7856'; }
  window.TDH = { banner: banner, CAT: CAT, PATHS: P, icon: icon, glyph: glyph, thSeal: thSeal, pin: pin, cobweb: cobweb, tint: tint, label: label, paths: paths, enhance: enhance, OFF: OFF, OFF_ORDER: OFF_ORDER, offIcon: offIcon, offeringPin: offeringPin, offLabel: offLabel, offTint: offTint };
})();
