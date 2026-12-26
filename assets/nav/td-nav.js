/* Twysted Deeds: one navigation for every part of the app (home, Live map, Study, Passport,
 * Rank & Points, Ancestors Trail). Classic script, no dependencies, works from any folder.
 *   - [data-tdn-menu] elements open the Menu sheet (grouped links to every section).
 *   - <body data-tdn-tabs> pages get the same bottom tab bar as the home app on phones.
 *   - TDNav.orient() shows the three-card first-visit welcome once per browser (skippable).
 *     It runs by itself unless the script tag has data-defer-orient (the home app calls it). */
(function () {
  'use strict';
  var me = document.currentScript;
  var BASE = (me && me.src) ? me.src.replace(/assets\/nav\/td-nav\.js(\?.*)?$/, '') : '/';
  var CSS = BASE + 'assets/nav/td-nav.css';
  var LS_ORIENT = 'td-orient-v1';
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
  function signedIn() { try { var v = localStorage.getItem('td-auth'); return !!(v && /access_token/.test(v)); } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // Where are we? A key per section, so the current one is marked in the tab bar and the Menu.
  function here() {
    var p = location.href.split('#')[0].split('?')[0];
    var rel = p.indexOf(BASE) === 0 ? p.slice(BASE.length) : location.pathname.replace(/^\//, '');
    var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (/^live\//.test(rel)) return 'live';
    if (/^study\//.test(rel)) return 'study';
    if (/^passport\//.test(rel)) return 'passport';
    if (/^points\//.test(rel)) return 'points';
    if (/^ancestors\//.test(rel)) return 'ancestors';
    if (!h || h === '/') return 'home';
    var first = h.split('/')[0];
    if (first === 'l' || first === 'dossier' || first === 'album') return 'browse';
    return first;
  }
  var inApp = function () { var k = here(); return ['live', 'study', 'passport', 'points', 'ancestors'].indexOf(k) < 0; };
  // Links into the home app are plain hashes there, full paths elsewhere.
  function href(path) { if (path.charAt(0) === '#') return inApp() ? path : BASE + path; return BASE + path; }

  // The primary set: identical in the home app's tab bar, the desktop bar and every page here.
  var TABS = [
    ['home', '#/', 'Home', '⌂'],
    ['browse', '#/browse', 'Browse', '☰'],
    ['live', 'live/', 'Live map', '◉'],
    ['passport', 'passport/', 'Passport', '✠'],
    ['study', 'study/', 'Study', '❦'],
  ];
  var GROUPS = [
    ['Explore', [
      ['home', '#/', 'Home', 'Houses for sale with a past, pulled at random'],
      ['browse', '#/browse', 'Browse the shelves', 'Search every listing by state, story and price'],
      ['archive', '#/archive', 'The Archive', 'Verified places with a past, not for sale'],
      ['towns', '#/towns', 'Town Dossiers', 'Whole towns told as one continuous story, starting with Milan, Michigan'],
      ['live', 'live/', 'Live map', 'Drive it: stamps, alerts and Twysted Tales on the road'],
      ['map', '#/map', 'Listings map', 'Every house for sale, pinned by its story'],
      ['weekly', '#/weekly', 'Something strange this week', 'One verified place near you, chosen each week'],
    ]],
    ['Your journey', [
      ['study', 'study/', 'Your study', 'The room where everything you gather is kept'],
      ['passport', 'passport/', 'Twysted Passport', 'Ink stamps and wax seals from the road'],
      ['points', 'points/', 'Rank & Points', 'From Wanderer to Grave Warden'],
      ['ancestors', 'ancestors/', 'Ancestry', 'How family history joins the universe (preview)'],
    ]],
    ['Community', [
      ['board', '#/board', 'Community board', 'Notes, finds and questions from other travelers'],
      ['contribute', '#/contribute', 'Add to the record', 'A photo, a story, a correction or a new place'],
      ['research', '#/research', 'Request a research file', 'A private, sourced file on one place'],
    ]],
    ['The fine print', [
      ['account', '#/account', 'Account & settings', ''],
      ['about', '#/about', 'About Twysted Deeds', ''],
      ['rules', '#/rules', 'Community rules', ''],
      ['stories', '#/stories', 'Stories & corrections', ''],
      ['terms', '#/terms', 'Terms', ''],
      ['privacy', '#/privacy', 'Privacy', ''],
    ]],
  ];

  function css() {
    if (document.querySelector('link[data-tdn-css]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CSS; l.setAttribute('data-tdn-css', '1'); document.head.appendChild(l);
  }

  // ---------- Menu sheet
  var sheet = null, lastFocus = null;
  function closeMenu() {
    if (!sheet) return;
    sheet.classList.remove('open'); var s = sheet; sheet = null;
    document.documentElement.classList.remove('tdn-locked');
    setTimeout(function () { s.remove(); }, 220);
    document.querySelectorAll('[data-tdn-menu]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function openMenu() {
    css();
    if (sheet) return closeMenu();
    lastFocus = document.activeElement;
    var cur = here(), sin = signedIn();
    var acct = sin ? '<a class="tdn-acct" href="' + href('#/account') + '"><span aria-hidden="true">☺</span> Your account &amp; settings</a>'
      : '<a class="tdn-acct" href="' + href('#/account') + '"><span aria-hidden="true">✒</span> Sign in or take a reader’s card</a>';
    var body = GROUPS.map(function (g) {
      return '<section class="tdn-g"><h3>' + esc(g[0]) + '</h3><ul>' + g[1].map(function (it) {
        var on = it[0] === cur;
        return '<li><a href="' + href(it[1]) + '"' + (on ? ' class="on" aria-current="page"' : '') + '><b>' + esc(it[2]) + '</b>' + (it[3] ? '<small>' + esc(it[3]) + '</small>' : '') + '</a></li>';
      }).join('') + '</ul></section>';
    }).join('');
    var el = document.createElement('div'); el.className = 'tdn-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Menu');
    el.innerHTML = '<div class="tdn-back" data-tdn-close></div><div class="tdn-panel" tabindex="-1">'
      + '<div class="tdn-head"><a class="tdn-brand" href="' + href('#/') + '"><img src="' + BASE + 'assets/td-seal-48.png" width="30" height="31" alt=""><span><b>Twysted</b> <i>Deeds</i></span></a>'
      + '<button type="button" class="tdn-x" data-tdn-close aria-label="Close the menu">×</button></div>'
      + acct + '<div class="tdn-body">' + body + '</div>'
      + '<p class="tdn-foot">Kept by Gussy &amp; Grymm · <button type="button" class="tdn-link" data-tdn-orient>How it works</button></p></div>';
    document.body.appendChild(el); sheet = el;
    document.documentElement.classList.add('tdn-locked');
    requestAnimationFrame(function () { el.classList.add('open'); el.querySelector('.tdn-x').focus(); });
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-tdn-close]')) { closeMenu(); return; }
      if (e.target.closest('[data-tdn-orient]')) { closeMenu(); orient({ force: true }); return; }
      if (e.target.closest('a')) closeMenu();
    });
    document.querySelectorAll('[data-tdn-menu]').forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet) closeMenu(); });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tdn-menu]'); if (b) { e.preventDefault(); openMenu(); } });

  // ---------- bottom tab bar for the standalone pages (phones)
  function tabsHtml(cur) {
    return TABS.map(function (t) { var on = t[0] === cur; return '<a href="' + href(t[1]) + '"' + (on ? ' class="on" aria-current="page"' : '') + '><span aria-hidden="true">' + t[3] + '</span>' + esc(t[2]) + '</a>'; }).join('')
      + '<button type="button" data-tdn-menu aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">≡</span>More</button>';
  }
  // Header links for the standalone pages: the five sections on wide screens, a Menu button always.
  function mountNav() {
    document.querySelectorAll('[data-tdn-nav]').forEach(function (n) {
      if (n.getAttribute('data-tdn-done')) return; n.setAttribute('data-tdn-done', '1'); css();
      var cur = here();
      n.classList.add('tdn-nav');
      n.innerHTML = TABS.map(function (t) { var on = t[0] === cur; return '<a class="tdn-nl' + (on ? ' on' : '') + '" href="' + href(t[1]) + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(t[2]) + '</a>'; }).join('')
        + '<button type="button" class="tdn-menu-btn" data-tdn-menu aria-haspopup="dialog" aria-expanded="false" aria-label="Menu"><span aria-hidden="true">≡</span><b>Menu</b></button>';
    });
  }
  function mountTabs() {
    if (!document.body.hasAttribute('data-tdn-tabs') || document.querySelector('.tdn-tabs')) return;
    css();
    var n = document.createElement('nav'); n.className = 'tdn-tabs'; n.setAttribute('aria-label', 'Sections');
    n.innerHTML = tabsHtml(here()); document.body.appendChild(n); document.body.classList.add('tdn-has-tabs');
  }

  // ---------- first-visit welcome: three short cards
  var CARDS = function (c) {
    var n = c && c.forSale ? '<b>' + c.forSale + '</b> houses for sale today' + (c.archive ? ' and <b>' + c.archive + '</b> more kept in the Archive' : '') : 'houses for sale today and the places kept in the Archive';
    return [
      { k: 'The map', h: 'Every pin keeps a secret', p: 'Each mark is a real place with a documented past: ' + n + '. Open the Live map, choose how far to look, and tap any pin to read what happened there.', i: '◉' },
      { k: 'On the road', h: 'Twysted Tales ride with you', p: 'Press Start before you drive. As you draw near a place the map can chime, ink a stamp in your passport and read its Twysted Tale aloud, with a late-night radio between stops. Eyes on the road; public ground only.', i: '❧' },
      { k: 'Back home', h: 'Your study remembers', p: 'Everything you gather waits in your study: stamps and wax seals, photographs on the wall, Scrolls on the shelves, and a little town outside the window that grows with every place you save.', i: '❦' },
    ];
  };
  var orientEl = null;
  function orient(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      if (orientEl || (!opts.force && ls.get(LS_ORIENT))) return resolve(false);
      if (/[?&](noorient|embed)=1/.test(location.search)) return resolve(false);
      css();
      var cards = CARDS(opts.counts), i = 0;
      var el = document.createElement('div'); el.className = 'tdn-orient'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tdn-o-h');
      function paint() {
        var c = cards[i], last = i === cards.length - 1;
        el.innerHTML = '<div class="tdn-o-card"><button type="button" class="tdn-o-skip" data-o="skip">Skip</button>'
          + '<div class="tdn-o-ic" aria-hidden="true">' + c.i + '</div><p class="tdn-o-k">' + esc(c.k) + ' · ' + (i + 1) + ' of ' + cards.length + '</p>'
          + '<h2 id="tdn-o-h">' + esc(c.h) + '</h2><p class="tdn-o-p">' + c.p + '</p>'
          + '<div class="tdn-o-dots" aria-hidden="true">' + cards.map(function (_, j) { return '<i' + (j === i ? ' class="on"' : '') + '></i>'; }).join('') + '</div>'
          + '<div class="tdn-o-row">' + (i ? '<button type="button" class="tdn-o-b ghost" data-o="back">Back</button>' : '<span></span>')
          + '<button type="button" class="tdn-o-b" data-o="' + (last ? 'done' : 'next') + '">' + (last ? 'Step inside' : 'Next') + '</button></div></div>';
        var b = el.querySelector('[data-o="' + (last ? 'done' : 'next') + '"]'); if (b) b.focus();
      }
      function done() { ls.set(LS_ORIENT, '1'); document.removeEventListener('keydown', key); el.classList.remove('open'); setTimeout(function () { el.remove(); orientEl = null; resolve(true); }, 200); }
      function key(e) { if (e.key === 'Escape') done(); else if (e.key === 'ArrowRight' && i < cards.length - 1) { i++; paint(); } else if (e.key === 'ArrowLeft' && i) { i--; paint(); } }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-o]'); if (!b) { if (e.target === el) done(); return; }
        var o = b.getAttribute('data-o');
        if (o === 'next') { i++; paint(); } else if (o === 'back') { i--; paint(); } else done();
      });
      document.addEventListener('keydown', key);
      paint(); document.body.appendChild(el); orientEl = el;
      requestAnimationFrame(function () { el.classList.add('open'); });
    });
  }

  window.TDNav = { open: openMenu, close: closeMenu, orient: orient, here: here, tabs: TABS, tabsHtml: tabsHtml, base: BASE };
  function boot() {
    mountNav(); mountTabs();
    if (!(me && me.hasAttribute('data-defer-orient'))) setTimeout(function () { orient(); }, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
