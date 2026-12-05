// Twisted Deeds points (2026-12-04, Gussy & Grymm). Shared by the live map (live/points-live.js), the points page (points/) and the passport book.
// The browser NEVER writes points: it asks the server (points_ping, a SECURITY DEFINER function) and shows what comes back.
// Rules, distances and dwell times are decided on the server from its own place list and clock; see _build/migrations/20261204_points_system.sql.
// Reuses the passport's Supabase client, session and "off" switch (js/passport.js), so one sign-in covers stamps and points.
import * as P from './passport.js';
export const esc = P.esc;
const RULES_KEY = 'td-points-rules';

export const KIND = { checkin: 'Checked in', seal: 'Wax seal', first: 'First to find', bounty: 'Bounty', trail: 'Trail finished', neighborhood: 'Neighborhood stamp', trail_submit: 'Trails place approved', photo: 'Photo approved', tip: 'Tip approved', fact: 'Used in a Scroll', weekly: 'This week’s strange', streak: 'Streak', redeem: 'Spent', adjust: 'Adjustment' };
export const NEED = 'Sign in (Account) to earn points and a rank. Your stamps stay yours either way.';

let rulesP = null, rulesAt = 0;
async function rpc(name, args) {
  const sb = await P.backend(); if (!sb) return { error: new Error('off') };
  return sb.rpc(name, args || {});
}
export async function ready() { await P.backend(); return P.remote.status; }   // 'on' | 'signed-out' | 'off' | 'local'
export async function rules() {
  if (rulesP && Date.now() - rulesAt < 300000) return rulesP;
  rulesAt = Date.now();
  rulesP = (async () => {
    const r = await rpc('points_rules');
    if (r.error || !r.data) { try { return JSON.parse(localStorage.getItem(RULES_KEY) || 'null'); } catch { return null; } }
    try { localStorage.setItem(RULES_KEY, JSON.stringify(r.data)); } catch { /* ignore */ }
    return r.data;
  })();
  return rulesP;
}

let tagsP = null, tagsAt = 0;
function indexTags(raw) {
  const t = raw && typeof raw === 'object' ? raw : { values: {}, firsted: [], no_seal: [], bounties: [], deeds: [] };
  t.values = t.values || {};
  t._firsted = new Set(t.firsted || []);
  t._noSeal = new Set(t.no_seal || []);
  t._bounty = new Map((t.bounties || []).map((b) => [b.id, b]));
  t._deed = new Map((t.deeds || []).map((d) => [d.id, d]));
  return t;
}
export async function nearbyTags() {
  if (tagsP && Date.now() - tagsAt < 60000) return tagsP;
  tagsAt = Date.now();
  tagsP = (async () => {
    const r = await rpc('points_nearby_tags');
    const fallback = { values: { checkin: 10, seal: 25, first: 50, featured: 15, deed_neighborhood: 5 }, firsted: [], no_seal: [], bounties: [], deeds: [] };
    return indexTags(r.error || !r.data ? fallback : r.data);
  })();
  return tagsP;
}
// Compact gold tag for What's Nearby. Off-market deeds: nothing. Private-home deeds: neighborhood value only.
export function ptsTagHtml(p, tags) {
  if (!p || !tags) return '';
  const deed = tags._deed && tags._deed.get(p.id);
  const isDeed = p.cat === 'deed' || p.cat === 'story' || (deed && (p.cat || p.layer === 'listing'));
  if (deed && !deed.on_market) return '';
  if (isDeed && p.off) return '';
  const home = !!(p.privateHome || p.deedHome || (deed && deed.private_home));
  const v = tags.values || {};
  const parts = [];
  if (isDeed && home) {
    parts.push((v.deed_neighborhood || 5) + ' pts');
  } else if (p.lyr || p.cat === 'archive' || p.cat === 'deed' || p.cat === 'story' || (p.layer && ['archive', 'marker', 'cemetery', 'trail', 'listing'].includes(p.layer))) {
    const noSeal = !!(tags._noSeal && tags._noSeal.has(p.id)) || (isDeed && !home);
    parts.push((v.checkin || 10) + ' pts');
    if (!noSeal) parts.push('+' + (v.seal || 25) + ' seal');
    const canFirst = !home && !noSeal;
    if (canFirst && tags._firsted && !tags._firsted.has(p.id)) parts.push('first to find');
    const b = tags._bounty && tags._bounty.get(p.id);
    if (b && b.points) parts.push('+' + b.points);
  } else {
    return '';
  }
  return parts.length ? '<span class="pts-tag">' + esc(parts.join(' · ')) + '</span>' : '';
}
export function isSoldDeed(id, tags) {
  const d = tags && tags._deed && tags._deed.get(id);
  return !!(d && !d.on_market);
}

export async function me() { if ((await ready()) !== 'on') return null; const r = await rpc('points_me'); return r.error ? null : r.data; }
export async function ping(id, lat, lon, acc, speed) {
  const r = await rpc('points_ping', { p_place_id: id, p_lat: lat, p_lon: lon, p_acc: acc, p_speed: speed == null || !isFinite(speed) ? null : speed });
  return r.error ? { status: 'error', message: r.error.message } : r.data;
}
export async function states() { const r = await rpc('points_states'); return r.error ? [] : (r.data || []); }
export async function leaderboard(state, limit = 50) { const r = await rpc('points_leaderboard', { p_state: state || null, p_limit: limit }); return r.error ? null : (r.data || []); }
export async function setProfile(alias, show) { const r = await rpc('points_set_profile', { p_alias: alias, p_show: !!show }); if (r.error) throw new Error(r.error.message); return r.data; }
export async function freePlaceIds() {
  const sb = await P.backend(); if (!sb) return new Set();
  const r = await sb.from('place_access').select('place_id').eq('is_public_venue', true);
  if (r.error) return new Set();
  return new Set((r.data || []).map((x) => x.place_id));
}
export async function redeemScroll(id) { const r = await rpc('points_redeem_scroll', { p_listing_id: id }); if (r.error) throw new Error(r.error.message); return r.data; }
export async function redeemCredit() { const r = await rpc('points_redeem_credit'); if (r.error) throw new Error(r.error.message); return r.data; }
// free_mode from app_settings. Fallback is free, same as the rest of the app (t437u).
export async function freeMode() {
  const sb = await P.backend(); if (!sb) return true;
  const r = await sb.from('app_settings').select('value').eq('key', 'free_mode').maybeSingle();
  if (r.error || r.data == null) return true;
  return r.data.value === 'true';
}

/* ---------------------------------------------------------------- rank crests (procedural, no sample art) */
const TIER = { wanderer: 0, seeker: 1, keeper: 2, warden: 3 };
const GLY = [
  '<path d="M-5-14h10M0-18v4" stroke-width="2" stroke-linecap="round"/><path d="M-9-10h18l-2 5v13l2 4h-18l2-4v-13z" fill="none" stroke-width="2.2" stroke-linejoin="round"/><path d="M0-3v8" stroke-width="2"/>',
  '<circle r="9" fill="none" stroke-width="2.2"/><circle r="3.2" fill="currentColor" stroke="none"/><path d="M0-17v5M0 12v5M-17 0h5M12 0h5" stroke-width="2.2" stroke-linecap="round"/>',
  '<circle cx="0" cy="-9" r="6" fill="none" stroke-width="2.4"/><path d="M0-3v22M0 10h6M0 16h4" stroke-width="2.6" stroke-linecap="round"/>',
  '<path d="M-9 14v-13a9 9 0 0 1 18 0v13z" fill="none" stroke-width="2.4"/><path d="M0-9v14M-5-3h10" stroke-width="2.4" stroke-linecap="round"/><path d="M-15 17 15-17M15 17-15-17" stroke-width="1.4" opacity=".5"/>',
];
let crestN = 0;
export function crest(id = 'wanderer', size = 96) {
  const t = TIER[id] ?? 0, g = 'tdptg' + (++crestN), ring = ['#8a6a31', '#b8923f', '#d7b36c', '#f0d48a'][t];
  return `<svg class="tdpt-crest-svg" viewBox="-30 -34 60 68" width="${size}" height="${Math.round(size * 1.13)}" role="img" aria-label="${esc(id)} rank crest" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a14"/><stop offset="1" stop-color="#120c0c"/></linearGradient></defs>`
    + `<path d="M0-32 26-24v22c0 17-12 28-26 34C-14 26-26 15-26-2v-22z" fill="url(#${g})" stroke="${ring}" stroke-width="2.6"/><path d="M0-27 21-21v19c0 14-9 23-21 28-12-5-21-14-21-28v-19z" fill="none" stroke="${ring}" stroke-width=".8" opacity=".7"/>`
    + `<g stroke="${ring}" color="${ring}" transform="translate(0 -1) scale(.95)">${GLY[t]}</g>${[0, 1, 2].slice(0, t).map((i) => `<circle cx="${(i - (t - 1) / 2) * 7}" cy="20" r="1.9" fill="${ring}" stroke="none"/>`).join('')}</svg>`;
}
// Nyx (assets/th/nyx.svg) hangs from the panel edge. Tapping her counts toward Friend of Nyx in the main app.
export function nyxHtml(base = '../') { return `<button type="button" class="tdpt-nyx" data-nyx="points" aria-label="A small spider"><img src="${base}assets/th/nyx.svg" alt="" width="26" height="29" draggable="false"></button>`; }
export function nyxBind(root, say) {
  root.querySelectorAll('.tdpt-nyx').forEach((b) => { b.onclick = () => {
    try { const k = 'td-nyx', a = JSON.parse(localStorage.getItem(k) || '[]'); if (!a.includes('points')) { a.push('points'); localStorage.setItem(k, JSON.stringify(a)); } } catch { /* ignore */ }
    say && say('Nyx keeps a quiet ledger of her own. She says the best places are the ones nobody has stamped yet.');
  }; });
}

/* ---------------------------------------------------------------- panels */
export function barPct(m) { const r = m.rank; if (!r || r.next_min == null) return 100; const span = r.next_min - r.min; return Math.max(3, Math.min(100, Math.round(((m.earned - r.min) / span) * 100))); }
export function panelHtml(m, { base = '../', compact = false } = {}) {
  const r = m.rank || {}, c = m.counts || {};
  return `<section class="tdpt-panel${compact ? ' compact' : ''}" aria-label="Your rank and points">${nyxHtml(base)}`
    + `<div class="tdpt-crest">${crest(r.id, compact ? 74 : 104)}</div>`
    + `<div class="tdpt-main"><div class="tdpt-kick">Your rank</div><h3>${esc(r.name || 'Wanderer')}</h3>`
    + `<div class="tdpt-pts"><b>${(m.earned || 0).toLocaleString()}</b> points<span> · <b>${(m.balance || 0).toLocaleString()}</b> to spend</span></div>`
    + `<div class="tdpt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${barPct(m)}"><i style="width:${barPct(m)}%"></i></div>`
    + `<p class="tdpt-next">${r.next_name ? `${(r.to_next || 0).toLocaleString()} more to become a ${esc(r.next_name)}.` : 'The highest rank. The dead are in good hands.'}</p>`
    + `<ul class="tdpt-stats"><li><b>${c.checkins || 0}</b>check-ins</li><li><b>${c.seals || 0}</b>wax seals</li><li><b>${c.firsts || 0}</b>firsts</li><li><b>${c.trails || 0}</b>trails</li>`
    + `<li class="${m.streak ? 'hot' : ''}"><b>${m.streak || 0}</b>day streak</li></ul></div></section>`;
}
export function boardHtml(rows, { emptyNote } = {}) {
  if (!rows || !rows.length) return `<p class="tdpt-empty">${esc(emptyNote || 'Nobody is on this board yet. The first traveler to pick a name and check in is the first one named here.')}</p>`;
  return '<ol class="tdpt-board">' + rows.map((x) => `<li class="${x.is_me ? 'me' : ''}"><span class="n">${x.pos}</span><span class="who">${esc(x.alias)}${x.title ? ' <i class="tdpt-title">' + esc(x.title) + '</i>' : ''}<small>${esc(x.rank_name || '')}</small></span><span class="p">${(x.points || 0).toLocaleString()}</span></li>`).join('') + '</ol>';
}
export function recentHtml(list) {
  if (!list || !list.length) return '<p class="tdpt-empty">Nothing yet. Drive or walk to a public place with the live map running.</p>';
  return '<ul class="tdpt-recent">' + list.map((x) => { const label = KIND[x.kind] || x.kind; const note = x.note && x.kind !== 'redeem' && x.note !== label ? ' · ' + esc(P.noAddr(x.note)) : ''; return `<li><span class="${x.points < 0 ? 'neg' : 'pos'}">${x.points > 0 ? '+' : ''}${x.points}</span> ${esc(label)}${note}</li>`; }).join('') + '</ul>';
}
export const awardLine = (aw) => (aw || []).map((a) => `+${a.points} ${a.label}`).join(' · ');
export function rankLevelUp(m) {
  const k = 'td-points-rank'; let prev = null; try { prev = localStorage.getItem(k); } catch { /* ignore */ }
  const now = m.rank && m.rank.id; try { if (now) localStorage.setItem(k, now); } catch { /* ignore */ }
  return prev && now && (TIER[now] ?? 0) > (TIER[prev] ?? 0) ? m.rank.name : null;
}
