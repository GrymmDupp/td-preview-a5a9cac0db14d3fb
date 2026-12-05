// Rank & Points page (2026-12-04, Gussy & Grymm). Reads everything from the server; nothing here can write points.
import * as P from '../js/passport.js';
import * as T from '../js/points.js';
import * as C from '../js/cosmetics.js';
const $ = (s) => document.querySelector(s), esc = T.esc;
const say = (t, ms = 5000) => { const el = $('#tp-toast'); el.textContent = t; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { el.hidden = true; }, ms); };
let R = null, M = null, tab = '', STATES = [];
const LABEL = { checkin: ['Check-in', 'Stop within about 500 ft of a public place for a few seconds with the live map running.'],
  seal: ['Wax seal', 'Stay about 3 minutes at walking pace on public ground within about 200 ft. Added to the check-in.'],
  first: ['First to find', 'Be the first traveler to check in at a public place. Never for a view-from-the-road place.'],
  trail: ['Finish a trail', 'Check in at every stop of a town, county or Twisted Trails trail.'],
  featured: ['Bounty', 'Featured places earn extra on the check-in. Bounties set by Gussy &amp; Grymm run for a limited time.'] };

function values() {
  const v = R && R.values; if (!v) return '<p class="tdpt-empty">The rules could not be loaded. Try again in a moment.</p>';
  const st = Number(v.streak_step) || 0, mx = (Number(v.streak_steps_max) || 0) * st;
  return '<table class="tdpt-vals"><tbody>'
    + ['checkin', 'seal', 'first', 'trail'].map((k) => `<tr><td>+${v[k]}</td><td><b>${LABEL[k][0]}</b><br>${LABEL[k][1]}</td></tr>`).join('')
    + `<tr><td>+${v.featured}</td><td><b>${LABEL.featured[0]}</b><br>${LABEL.featured[1]}</td></tr>`
    + `<tr><td>+${st}…${mx}</td><td><b>Daily streak</b><br>Check in on consecutive days (Detroit time). Day 2 adds +${st}, growing by ${st} a day to +${mx}. Miss a day and it starts over.</td></tr>`
    + `</tbody></table><p class="muted" style="margin:10px 0 0;font:.85rem Inter,system-ui,sans-serif;color:#a3967f">Fair play: every check-in is weighed against your position and the time you stayed; the ledger limits how fast you can travel between fixes, and caps each day at ${v.cap_checkin_day} check-ins, ${v.cap_seal_day} seals and ${v.cap_first_day} firsts.</p>`;
}
function ranks() {
  const cur = M && M.rank && M.rank.id;
  return ((R && R.ranks) || []).map((r) => `<div class="tdpt-rk${r.id === cur ? ' cur' : ''}">${T.crest(r.id, 64)}<b>${esc(r.name)}</b><span>${r.min ? r.min.toLocaleString() + ' points' : 'Where everyone begins'}</span></div>`).join('');
}
function bounties() {
  const b = (R && R.bounties) || [];
  if (!b.length) return '<p class="tdpt-empty">No bounties are posted tonight. Gussy &amp; Grymm pin new ones to featured places from time to time, so look back here before your next drive.</p>';
  return '<div class="tdpt-card">' + b.map((x) => `<div class="tdpt-trail"><span>${esc(x.name)}${x.town || x.state ? ' <small style="color:#a3967f">· ' + esc([x.town, x.state].filter(Boolean).join(', ')) + '</small>' : ''}${x.until ? ' <small style="color:#a3967f">until ' + esc(P.fmtDate(x.until)) + '</small>' : ''}</span><b>+${x.points}</b></div>`).join('') + '</div>';
}
function trails() {
  const t = (M && M.trails) || [];
  if (!M) return '<p class="tdpt-empty">Sign in to see your progress on each trail.</p>';
  const open = t.filter((x) => x.done > 0 && !x.finished), fresh = t.filter((x) => !x.done && !x.finished), done = t.filter((x) => x.finished);
  const row = (x) => `<div class="tdpt-trail${x.finished ? ' done' : ''}"><span>${esc(x.name)}</span><b>${x.finished ? 'Finished' : x.done + ' of ' + x.total}</b></div>`;
  return '<div class="tdpt-card">' + [...open, ...done, ...fresh].map(row).join('') + '</div><p class="muted" style="font:.85rem Inter,system-ui,sans-serif;color:#a3967f">Finish a trail by checking in at every stop. Only public places are on a trail.</p>';
}
async function board() {
  const rows = await T.leaderboard(tab || null, 50);
  $('#tp-board').innerHTML = rows == null ? '<p class="tdpt-empty">The leaderboard is out of reach for a moment. Try again shortly.</p>' : T.boardHtml(rows, { emptyNote: tab ? 'Nobody in ' + tab + ' is on the board yet. Be the first.' : null });
}
function tabs() {
  const all = [['', 'All'], ...STATES.slice(0, 12).map((s) => [s, s])];
  $('#tp-tabs').innerHTML = all.map(([k, t]) => `<button role="tab" data-s="${esc(k)}" aria-selected="${k === tab}">${esc(t)}</button>`).join('');
  document.querySelectorAll('#tp-tabs [data-s]').forEach((b) => { b.onclick = () => { tab = b.dataset.s; tabs(); board(); }; });
}
function nameForm() {
  const el = $('#tp-name');
  if (!M) { el.innerHTML = '<p style="margin:0">Sign in to choose a traveler name and join the leaderboard. <a href="../#/account">Open Account</a></p>'; return; }
  el.innerHTML = `<form id="tp-nf"><label for="tp-alias"><b>Your traveler name</b></label><p style="margin:2px 0 6px;font:.85rem Inter,system-ui,sans-serif;color:#a3967f">Not your real name or email. 3 to 24 letters, numbers, spaces, . _ - or an apostrophe. You are hidden from the boards until you switch this on.</p>`
    + `<div class="tdpt-row"><input class="tdpt-in" id="tp-alias" maxlength="24" autocomplete="off" value="${esc(M.alias || '')}" placeholder="e.g. Lantern Widow"><label style="display:flex;gap:8px;align-items:center;font:600 .9rem Inter,system-ui,sans-serif"><input type="checkbox" id="tp-show" ${M.show_on_boards ? 'checked' : ''}> Show me on the leaderboards</label><button class="tdpt-btn" type="submit">Save</button></div><div class="tdpt-msg" id="tp-nmsg"></div></form>`;
  $('#tp-nf').onsubmit = async (e) => {
    e.preventDefault(); const msg = $('#tp-nmsg');
    try { const r = await T.setProfile($('#tp-alias').value, $('#tp-show').checked); M.alias = r.alias; M.show_on_boards = r.show_on_boards; msg.className = 'tdpt-msg'; msg.textContent = r.show_on_boards ? 'Saved. You are on the board once you have points.' : 'Saved. You are not shown on the boards.'; board(); }
    catch (err) { msg.className = 'tdpt-msg err'; msg.textContent = err.message; }
  };
}
async function spend() {
  const v = (R && R.values) || {}, bal = M ? M.balance : 0;
  const cabinet = `<div class="tdpt-card"><h3>The Curio Cabinet</h3><div class="cost">${M ? bal.toLocaleString() + ' points to spend' : 'Color themes · map styles · card backs · covers · inks · titles · radio'}</div>`
    + `<p style="margin:6px 0">Trade points for finishes that change the whole app: color themes, map styles, card backs, passport covers, inks, titles and radio stations. Some are kept for Seekers, Keepers and Grave Wardens. Spending never lowers your lifetime points or your rank.</p>`
    + `<div class="tdpt-row"><a class="tdpt-btn" href="../study/#cabinet">Open the Curio Cabinet</a><a class="tdpt-btn" href="../study/" style="background:#160f0e;color:#e6c352">Visit your study</a></div></div>`
    ;   // (Twisted Midway merch card held back until it is real: ask Grymm before bringing it back.)
  if (await T.freeMode()) { $('#tp-spend').innerHTML = cabinet; return; }
  const cr = Number(v.credit_cost) || 500, cents = Number(v.credit_cents) || 1000;
  const held = ((M && M.credits) || []).filter((c) => c.status === 'issued');
  $('#tp-spend').innerHTML = cabinet
    + `<div class="tdpt-card"><h3>Research-pack credit</h3><div class="cost">${cr.toLocaleString()} points · $${(cents / 100).toFixed(0)} off one pack</div>`
    + `<p style="margin:6px 0">You get a one-use code, good for 90 days. The pack is still paid through the normal checkout; quote the code in your research request and we take $${(cents / 100).toFixed(0)} off. It is a discount, never cash.</p>`
    + (held.length ? held.map((c) => `<p style="margin:6px 0"><span class="tdpt-code">${esc(c.code)}</span><br><small style="color:#a3967f">$${(c.cents / 100).toFixed(0)} off · expires ${esc(P.fmtDate(c.expires_at))}</small></p>`).join('') : '')
    + `<div class="tdpt-row"><button class="tdpt-btn" id="tp-cbtn" ${M && bal >= cr && !held.length ? '' : 'disabled'}>Get a credit</button></div><div class="tdpt-msg" id="tp-cmsg">${M ? (held.length ? 'You already hold an unused credit.' : bal >= cr ? '' : `You need ${(cr - bal).toLocaleString()} more points.`) : 'Sign in to spend points.'}</div></div>`;
  const cb = $('#tp-cbtn');
  if (cb) cb.onclick = async () => {
    cb.disabled = true; const msg = $('#tp-cmsg');
    try { await T.redeemCredit(); say('Credit issued. Your code is below.'); await load(); } catch (err) { msg.className = 'tdpt-msg err'; msg.textContent = err.message; cb.disabled = false; }
  };
}
function paint() {
  $('#tp-panel').innerHTML = M ? T.panelHtml(M, { base: '../' }) : '<div class="tdpt-card"><p style="margin:0 0 8px"><b>' + esc(T.NEED) + '</b></p><a class="tdpt-btn" href="../#/account">Open Account</a></div>';
  T.nyxBind($('#tp-panel'), say);
  $('#tp-values').innerHTML = values(); $('#tp-ranks').innerHTML = ranks(); $('#tp-bounties').innerHTML = bounties(); $('#tp-trails').innerHTML = trails();
  $('#tp-recent').innerHTML = M ? T.recentHtml(M.recent) : '<p class="tdpt-empty">Sign in and every check-in, seal and first find is written into your ledger here.</p>';
  nameForm();
}
async function load() { M = await T.me(); paint(); await spend(); C.refresh(); }
(async () => {
  await T.ready(); R = await T.rules();
  if (R && R.enabled === false) { $('#tp-panel').innerHTML = '<p class="tdpt-empty">The ledger is closed for the moment. Your points are safe; look back shortly.</p>'; return; }
  STATES = await T.states(); await load(); tabs(); await board();
})();
