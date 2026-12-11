// "Who's Going" on every Twysted Event card (t544u, Gussy & Grymm). Real RSVPs only: nothing is seeded, the count is the number of
// real rows in public.trail_event_rsvps. The public name is set by the database from the member's own profile (display name, else
// their generated reader handle); no email address is ever read, stored or shown. Everything is escaped before it reaches the page.
import * as P from '../js/passport.js';

const esc = P.esc;
const TABLE = 'trail_event_rsvps';
const NOTE_MAX = 160;
let token = 0;

function css() {
  if (document.getElementById('tdg-css')) return;
  const s = document.createElement('style'); s.id = 'tdg-css';
  s.textContent = '.tdg{margin:14px 0 10px;padding:12px;background:#141417;border:1px solid #2B2621;border-radius:12px;box-shadow:inset 0 1px 0 rgba(166,137,74,.12);color:#E5D9C3;text-align:left}'
    + '.tdg-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}'
    + '.tdg-t{margin:0;font:600 .86rem var(--display,Cinzel,Georgia,serif);letter-spacing:.1em;text-transform:uppercase;color:#A6894A}'
    + '.tdg-n{display:inline-block;min-width:1.6em;padding:2px 9px;border:1px solid #6E1E24;border-radius:999px;background:rgba(110,30,36,.28);color:#E5D9C3;font:700 .74rem var(--sans,system-ui);text-align:center}'
    + '.tdg-b{margin-left:auto;min-height:44px;padding:0 14px;border-radius:10px;border:1.5px solid #A6894A;background:linear-gradient(180deg,#2c2418,#1a1410);color:#E5D9C3;font:700 .86rem var(--sans,system-ui);cursor:pointer}'
    + '.tdg-b:focus-visible,.tdg input:focus-visible{outline:2px solid #A6894A;outline-offset:2px}'
    + '.tdg-b[aria-pressed=true]{background:#6E1E24;border-color:#A6894A;color:#E5D9C3}'
    + '.tdg-b[disabled]{opacity:.6;cursor:default}'
    + '.tdg-in{margin:10px 0 0;padding:9px 10px;border:1px dashed #6E1E24;border-radius:10px;font-size:.88rem;color:#E5D9C3}'
    + '.tdg-in a{color:#A6894A;font-weight:700}'
    + '.tdg-f{display:flex;gap:8px;margin:10px 0 0}'
    + '.tdg-f input{flex:1;min-width:0;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid #2B2621;background:#0C0C0E;color:#E5D9C3;font:inherit;font-size:.9rem}'
    + '.tdg-f input::placeholder{color:#9B8F7E}'
    + '.tdg-f button{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #A6894A;background:transparent;color:#A6894A;font:700 .84rem var(--sans,system-ui);cursor:pointer}'
    + '.tdg-hint{margin:4px 0 0;font-size:.74rem;color:#9B8F7E}'
    + '.tdg-l{margin:10px 0 0;padding:0;list-style:none;max-height:200px;overflow:auto;-webkit-overflow-scrolling:touch}'
    + '.tdg-l li{padding:7px 0;border-top:1px solid #2B2621;font-size:.88rem;line-height:1.35;overflow-wrap:anywhere}'
    + '.tdg-l li:first-child{border-top:0}'
    + '.tdg-l b{color:#E5D9C3}.tdg-l em{font-style:normal;color:#A6894A;font-size:.74rem;margin-left:4px}'
    + '.tdg-l span{display:block;color:#9B8F7E;font-style:italic}'
    + '.tdg-e{margin:10px 0 0;font-size:.86rem;color:#9B8F7E;font-style:italic}'
    + '.tdg-msg{margin:8px 0 0;font-size:.8rem;color:#c9776e}';
  document.head.appendChild(s);
}

async function fetchRows(sb, id) {
  const r = await sb.from(TABLE).select('user_id,display_name,meetup_note,created_at', { count: 'exact' }).eq('event_id', id).order('created_at', { ascending: false }).limit(200);
  if (r.error) throw new Error(r.error.message);
  return { rows: r.data || [], count: typeof r.count === 'number' ? r.count : (r.data || []).length };
}

function paint(el, st) {
  const me = st.uid ? st.rows.find((x) => x.user_id === st.uid) : null;
  const going = !!me;
  const list = st.rows.length
    ? '<ul class="tdg-l" aria-label="Who is going">' + st.rows.map((x) => '<li><b>' + esc(x.display_name) + '</b>' + (x.user_id === st.uid ? '<em>you</em>' : '')
      + (x.meetup_note ? '<span>' + esc(x.meetup_note) + '</span>' : '') + '</li>').join('') + '</ul>'
    : '<p class="tdg-e">Be the first from Twysted Deeds to say you\u2019re going.</p>';
  el.innerHTML = '<div class="tdg-h"><h4 class="tdg-t">Who\u2019s Going</h4><span class="tdg-n" aria-live="polite">' + st.count + ' going</span>'
    + '<button type="button" class="tdg-b" aria-pressed="' + going + '"' + (st.busy ? ' disabled' : '') + '>' + (going ? '\u2713 Going' : 'I\u2019m Going') + '</button></div>'
    + (st.needSignIn && !st.uid ? '<p class="tdg-in" role="status"><a href="../#/account">Sign in</a> to say you\u2019re going and see who else is heading there.</p>' : '')
    + (going ? '<form class="tdg-f" autocomplete="off"><input name="note" maxlength="' + NOTE_MAX + '" placeholder="Optional note \u2014 e.g. Going Saturday afternoon" aria-label="Optional meetup note" value="' + esc(me.meetup_note || '') + '"><button type="submit">Save</button></form>'
      + '<p class="tdg-hint">Shown beside your name (' + esc(me.display_name) + '). Up to ' + NOTE_MAX + ' characters. Tap \u2713 Going again to cancel.</p>' : '')
    + (st.msg ? '<p class="tdg-msg" role="alert">' + esc(st.msg) + '</p>' : '')
    + list;
  const btn = el.querySelector('.tdg-b');
  btn.onclick = async () => {
    if (!st.uid) { st.needSignIn = true; paint(el, st); return; }
    st.busy = true; st.msg = ''; paint(el, st);
    try {
      const sb = await P.client();
      if (going) {
        const d = await sb.from(TABLE).delete().eq('event_id', st.id).eq('user_id', st.uid);
        if (d.error) throw new Error(d.error.message);
      } else {
        const i = await sb.from(TABLE).insert({ event_id: st.id, user_id: st.uid });
        if (i.error && !/duplicate|unique/i.test(i.error.message)) throw new Error(i.error.message);
      }
      Object.assign(st, await fetchRows(sb, st.id));
    } catch (e) { st.msg = 'That did not go through. Please try again.'; }
    st.busy = false; if (el.isConnected) paint(el, st);
  };
  const form = el.querySelector('.tdg-f');
  if (form) form.onsubmit = async (e) => {
    e.preventDefault();
    const note = String(new FormData(form).get('note') || '').trim().slice(0, NOTE_MAX);
    const b = form.querySelector('button'); b.disabled = true; st.msg = '';
    try {
      const sb = await P.client();
      const u = await sb.from(TABLE).update({ meetup_note: note || null }).eq('event_id', st.id).eq('user_id', st.uid);
      if (u.error) throw new Error(u.error.message);
      Object.assign(st, await fetchRows(sb, st.id));
    } catch (err) { st.msg = 'Your note did not save. Please try again.'; }
    if (el.isConnected) paint(el, st);
  };
}

async function mount(p, host) {
  if (!p || p.category !== 'event' || !host) return;
  css();
  const t = ++token;
  host.setAttribute('data-going-token', String(t));
  const el = document.createElement('section');
  el.className = 'tdg'; el.setAttribute('aria-label', 'Who is going to ' + p.name);
  el.innerHTML = '<div class="tdg-h"><h4 class="tdg-t">Who\u2019s Going</h4></div>';
  host.replaceChildren(el);
  try {
    const sb = await P.backend();
    if (!sb) { host.replaceChildren(); return; }     // community store not available: show nothing rather than a dead box
    const st = { id: p.id, uid: P.remote.uid || null, rows: [], count: 0, needSignIn: false, busy: false, msg: '' };
    Object.assign(st, await fetchRows(sb, p.id));
    if (host.getAttribute('data-going-token') !== String(t)) return;
    paint(el, st);
  } catch { host.replaceChildren(); }
}

window.TDEventGoing = { mount };
