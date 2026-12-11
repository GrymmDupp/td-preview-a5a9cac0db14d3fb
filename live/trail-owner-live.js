// Owner and caretaker claims for every live Twisted Trails stop (t428u, t439u).
import * as P from '../js/passport.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = P.esc;
const SHOP = new Set(['metaphysical', 'bookstore', 'spiritual_supply', 'oddities', 'haunted_eats']);
const DAYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'];
const DAYN = { mo: 'Mon', tu: 'Tue', we: 'Wed', th: 'Thu', fr: 'Fri', sa: 'Sat', su: 'Sun' };
let api = null, ownerIds = new Set(), mineClaims = [];

function signedIn() { return P.remote.status === 'on' && !!P.remote.uid; }
const isShop = (p) => p && SHOP.has(p.category);
function isOwnerRole(role) {
  const r = String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return !r || r === 'owner';
}
function sealLabel(role) { return isOwnerRole(role) ? 'Kept by the owner' : 'Kept by the caretaker'; }
function roleOptions(p) {
  if (isShop(p)) {
    return [['owner', 'Owner'], ['manager', 'Manager'], ['caretaker', 'Caretaker'], ['other', 'Other']];
  }
  return [['', 'Choose a role'], ['pastor', 'Pastor'], ['sexton', 'Sexton'], ['site_manager', 'Site manager'],
    ['volunteer_steward', 'Volunteer steward'], ['caretaker', 'Caretaker'], ['owner', 'Owner'], ['other', 'Other']];
}
function roleField(p) {
  const opts = roleOptions(p).map(([v, l]) => '<option value="' + v + '"' + (v === 'owner' && isShop(p) ? ' selected' : '') + '>' + l + '</option>').join('');
  const req = isShop(p) ? '' : ' required';
  return '<label>Your role at this place<select name="keeper_role"' + req + '>' + opts + '</select></label>'
    + '<label class="trl-role-other" hidden>If other, a short title<input name="keeper_role_other" maxlength="80" placeholder="Your role"></label>';
}
function pickRole(d) {
  let role = String(d.keeper_role || '').trim();
  if (role === 'other') role = String(d.keeper_role_other || '').trim();
  return role;
}
function toast(m, ms) { api && api.toast(m, ms || 4000); }

async function sb() { return P.client(); }

async function refreshMine() {
  ownerIds = new Set(); mineClaims = [];
  if (!signedIn()) return;
  try {
    const c = await sb(); if (!c) return;
    const r = await c.from('trail_claims').select('id,trail_id,status,reject_reason,code_sent_at,code_expires_at').order('created_at', { ascending: false }).limit(50);
    mineClaims = r.data || [];
    for (const x of mineClaims) if (x.status === 'verified') ownerIds.add(x.trail_id);
  } catch { /* */ }
}

function sealHtml(role) {
  const label = sealLabel(role);
  return '<span class="trl-kept-seal" title="' + label + '"><svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true"><circle cx="14" cy="14" r="12" fill="#3a2010" stroke="#e6c352" stroke-width="2"/><circle cx="14" cy="14" r="8.5" fill="none" stroke="#c9a227" stroke-width="1"/><path d="M14 8.2v11.6M10.4 11.2h7.2" stroke="#f2d27a" stroke-width="1.4" stroke-linecap="round"/></svg><span>' + label + '</span></span>';
}

function decorateSheet(p, body) {
  if (!body || !p) return;
  if (p.category === 'event') return;   // t528u: Twysted Events are not shops or sites to claim
  if (body.querySelector('.trl-own-actions')) return;
  const claimed = !!p.claimed;
  const iOwn = ownerIds.has(p.id);
  const pending = mineClaims.find((c) => c.trail_id === p.id && c.status === 'pending');
  const box = document.createElement('div');
  box.className = 'trl-own-actions';
  if (claimed) {
    const head = body.querySelector('.trl-type') || body.firstChild;
    if (head && !body.querySelector('.trl-kept-seal')) {
      const wrap = document.createElement('div');
      wrap.className = 'trl-kept-mark';
      wrap.innerHTML = sealHtml(p.keeper_role);
      (body.querySelector('.trl-type') || head).after(wrap);
    }
    body.classList.add('trl-kept-card');
  }
  if (iOwn) {
    box.innerHTML = '<div class="row"><button type="button" class="btn p g" id="trl-own-edit">Keep this place</button></div>'
      + '<p class="muted trl-chk">You are the verified keeper. You can edit hours, photos, your description, and upcoming events. Community notes and our verified history stay as they are.</p>';
    body.appendChild(box);
    $('#trl-own-edit', box).onclick = () => openEditor(p);
    loadNotes(p, body, true);
    return;
  }
  if (pending) {
    const waitCode = pending.code_sent_at;
    box.innerHTML = '<p class="note">Your claim is with a keeper.' + (waitCode ? ' If they sent a code to the shop’s address, enter it below.' : '') + '</p>'
      + (waitCode ? '<form id="trl-code-form" class="tdp-form"><label>One-time code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="000000"></label><div class="row"><button class="btn p g">Confirm the code</button></div></form>' : '');
    body.appendChild(box);
    const f = $('#trl-code-form', box);
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const code = String(new FormData(f).get('code') || '').trim();
      const btn = f.querySelector('button'); btn.disabled = true;
      try {
        const c = await sb();
        const r = await c.rpc('owner_confirm_claim_code', { p_id: pending.id, p_code: code });
        if (r.error) throw new Error(r.error.message);
        toast('This place is now kept by you.', 5000);
        await refreshMine();
        if (window.TDTrails && window.TDTrails.reload) await window.TDTrails.reload();
        else location.reload();
      } catch (err) { toast(err.message, 5000); btn.disabled = false; }
    };
    return;
  }
  if (claimed) {
    loadNotes(p, body, false);
    return;
  }
  if (signedIn()) {
    box.innerHTML = '<div class="row"><button type="button" class="btn g" id="trl-claim">Claim this place</button></div>'
      + '<p class="muted trl-chk">If you own or care for this place, you can claim it. A keeper will confirm it.</p>';
    body.appendChild(box);
    $('#trl-claim', box).onclick = () => openClaim(p);
  } else if (P.remote.status === 'signed-out') {
    box.innerHTML = '<p class="muted trl-chk">Own or care for this place? <a href="../#/account">Sign in</a> to claim it.</p>';
    body.appendChild(box);
  }
}

function openClaim(p) {
  if (!signedIn()) { toast('Sign in to claim a place.'); return; }
  const host = (p.website || '').replace(/^https?:\/\//i, '').split('/')[0].replace(/^www\./, '');
  api.openSheet('trail-claim', 'Claim this place',
    '<p class="note">If you own or care for <b>' + esc(p.name) + '</b>, you may claim it. A keeper will confirm you, usually by a one-time code to an address on the place’s own website' + (host ? ' (<b>' + esc(host) + '</b>)' : '') + '. Until mail is set up, a keeper can also confirm you by hand.</p>'
    + '<p class="note">One verified keeper per place — an owner or a caretaker. You will be able to edit hours, photos, your own description, and events. Community notes and our verified history cannot be removed.</p>'
    + '<form id="trl-claim-form" class="tdp-form">'
    + roleField(p)
    + '<label>A contact email on the place’s site or listed contact (optional)<input name="contact_email" type="email" maxlength="200" placeholder="you@the-place.example"></label>'
    + '<label>How you keep this place<textarea name="claimant_note" maxlength="700" rows="3" placeholder="' + (isShop(p) ? 'Owner, manager, or the person who keeps the counter…' : 'Pastor, sexton, site manager, volunteer steward…') + '"></textarea></label>'
    + '<label class="check"><input type="checkbox" name="ok" required> I am authorized to represent this place as an owner or caretaker, and this is not a private home.</label>'
    + '<div class="row"><button class="btn p g">Send the claim</button></div></form>');
  const form = $('#trl-claim-form');
  const roleSel = form.keeper_role, otherLab = form.querySelector('.trl-role-other');
  const syncOther = () => { if (otherLab) otherLab.hidden = roleSel.value !== 'other'; };
  if (roleSel) roleSel.addEventListener('change', syncOther);
  syncOther();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const btn = form.querySelector('button.p'); btn.disabled = true;
    try {
      const role = pickRole(d);
      if (!role) { toast('Choose how you keep this place.'); btn.disabled = false; return; }
      const c = await sb();
      const row = { user_id: P.remote.uid, trail_id: p.id, contact_email: String(d.contact_email || '').trim(), claimant_note: String(d.claimant_note || '').trim(), keeper_role: role };
      const r = await c.from('trail_claims').insert(row).select('id').single();
      if (r.error) throw new Error(r.error.message);
      await refreshMine();
      api.closeSheet();
      toast('Your claim is in the keeper’s queue. Nothing changes on the map until they confirm it.', 7000);
    } catch (err) { toast(err.message, 6000); btn.disabled = false; }
  };
}

function hoursInputs(hours) {
  const h = hours && typeof hours === 'object' ? hours : {};
  return DAYS.map((d) => {
    const sp = (h[d] && h[d][0]) || [];
    return '<label class="trl-hr">' + DAYN[d] + ' <input name="o-' + d + '" type="text" placeholder="closed" value="' + esc(sp[0] || '') + '" inputmode="numeric" maxlength="5"> to <input name="c-' + d + '" type="text" placeholder="—" value="' + esc(sp[1] || '') + '" inputmode="numeric" maxlength="5"></label>';
  }).join('');
}

function parseHours(form) {
  const hours = {};
  for (const d of DAYS) {
    const a = String(form['o-' + d].value || '').trim(), b = String(form['c-' + d].value || '').trim();
    if (a && b) hours[d] = [[a, b]];
  }
  return hours;
}

function evFields(events) {
  const list = Array.isArray(events) ? events.slice(0, 8) : [];
  while (list.length < 3) list.push({ title: '', when_text: '', note: '' });
  return list.map((e, i) => '<div class="trl-ev"><input name="ev-t' + i + '" maxlength="80" placeholder="Event title" value="' + esc(e.title || '') + '">'
    + '<input name="ev-w' + i + '" maxlength="80" placeholder="When" value="' + esc(e.when_text || e.when || '') + '">'
    + '<input name="ev-n' + i + '" maxlength="200" placeholder="A short note (optional)" value="' + esc(e.note || '') + '"></div>').join('');
}

function phFields(photos) {
  const list = Array.isArray(photos) ? photos.slice(0, 8) : [];
  while (list.length < 3) list.push({ url: '', caption: '' });
  return list.map((e, i) => '<div class="trl-ev"><input name="ph-u' + i + '" type="url" maxlength="300" placeholder="https:// photo on your site" value="' + esc(e.url || '') + '">'
    + '<input name="ph-c' + i + '" maxlength="120" placeholder="Caption (optional)" value="' + esc(e.caption || '') + '"></div>').join('');
}

function readList(form, prefix, keys, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const row = {};
    let any = false;
    for (const [k, name] of keys) {
      const v = String(form[name + i] ? form[name + i].value : '').trim();
      row[k] = v; if (v) any = true;
    }
    if (any) out.push(row);
  }
  return out;
}

async function loadContent(id) {
  try {
    const c = await sb(); if (!c) return {};
    const r = await c.from('trail_owner_public').select('hours,hours_text,description,events,photos').eq('trail_id', id).maybeSingle();
    return r.data || {};
  } catch { return {}; }
}

async function openEditor(p) {
  const cur = await loadContent(p.id);
  api.openSheet('trail-keep', 'Keep this place',
    '<p class="note">These words are yours, marked as the owner’s. Community notes and our verified history stay on the card and cannot be deleted here.</p>'
    + '<form id="trl-keep-form" class="tdp-form trl-keep-form">'
    + '<label>Your description of the shop<textarea name="description" maxlength="700" rows="4" placeholder="In your own words…">' + esc(cur.description || '') + '</textarea></label>'
    + '<h4>Hours</h4><p class="muted">Use 24-hour times such as 10:00 and 18:00, or leave a day blank if you are closed.</p>'
    + hoursInputs(cur.hours || p.hours)
    + '<label>Hours note<input name="hours_text" maxlength="300" value="' + esc(cur.hours_text || p.hours_text || '') + '" placeholder="Closed major holidays, or by chance."></label>'
    + '<h4>Upcoming events</h4>' + evFields(cur.events)
    + '<h4>Photos</h4><p class="muted">Links to photos you have the right to show, preferably on your own site.</p>' + phFields(cur.photos)
    + '<div class="row"><button class="btn p g">Save</button></div></form>');
  const form = $('#trl-keep-form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const btn = form.querySelector('button.p'); btn.disabled = true;
    try {
      const c = await sb();
      const r = await c.rpc('owner_update_trail', {
        p_trail: p.id,
        p_hours: parseHours(form),
        p_hours_text: d.hours_text || '',
        p_description: d.description || '',
        p_events: readList(form, 'ev', [['title', 'ev-t'], ['when_text', 'ev-w'], ['note', 'ev-n']], 8),
        p_photos: readList(form, 'ph', [['url', 'ph-u'], ['caption', 'ph-c']], 8),
      });
      if (r.error) throw new Error(r.error.message);
      toast('Saved. Your words are on the card.', 4000);
      if (window.TDTrails && window.TDTrails.reload) await window.TDTrails.reload();
      const fresh = (window.TDTrails && window.TDTrails.places || []).find((x) => x.id === p.id) || p;
      if (window.TDTrails && window.TDTrails.card) window.TDTrails.card(fresh);
    } catch (err) { toast(err.message, 6000); btn.disabled = false; }
  };
}

async function loadNotes(p, body, asOwner) {
  if (body.querySelector('.trl-notes')) return;
  const wrap = document.createElement('div');
  wrap.className = 'trl-notes';
  wrap.innerHTML = '<h4>Notes for the shop</h4><p class="muted">Short visitor notes. Replies are the owner’s own words.</p><div class="trl-notes-list">Loading…</div>';
  body.appendChild(wrap);
  try {
    const c = await sb();
    const r = await c.from('trail_visitor_notes').select('id,body,reply,reply_at,published,created_at,user_id').eq('trail_id', p.id).order('created_at', { ascending: false }).limit(20);
    const rows = (r.data || []).filter((n) => n.published || asOwner || (signedIn() && n.user_id === P.remote.uid));
    const list = wrap.querySelector('.trl-notes-list');
    list.innerHTML = rows.length ? rows.map((n) => {
      let h = '<div class="trl-note"><p>' + esc(n.body) + '</p>';
      if (n.reply) h += '<p class="trl-note-r"><span class="trl-comm-k">The owner</span> ' + esc(n.reply) + '</p>';
      else if (asOwner) h += '<form class="tdp-form trl-reply" data-note="' + n.id + '"><label>Reply<textarea name="reply" required minlength="2" maxlength="700" rows="2"></textarea></label><button class="btn sm p">Publish reply</button></form>';
      return h + '</div>';
    }).join('') : '<p class="muted">No notes yet.</p>';
    if (asOwner) {
      list.querySelectorAll('form.trl-reply').forEach((f) => {
        f.onsubmit = async (e) => {
          e.preventDefault();
          const btn = f.querySelector('button'); btn.disabled = true;
          try {
            const rr = await (await sb()).rpc('owner_reply_visitor_note', { p_id: f.getAttribute('data-note'), p_reply: String(new FormData(f).get('reply') || '').trim() });
            if (rr.error) throw new Error(rr.error.message);
            toast('Reply published.');
            wrap.remove();
            loadNotes(p, body, true);
          } catch (err) { toast(err.message, 5000); btn.disabled = false; }
        };
      });
    }
    if (signedIn() && !asOwner) {
      const form = document.createElement('form');
      form.className = 'tdp-form';
      form.innerHTML = '<label>A note for the shop<textarea name="body" required minlength="10" maxlength="400" rows="2" placeholder="A thanks, a question, a kind word…"></textarea></label><div class="row"><button class="btn sm g">Leave a note</button></div>';
      wrap.appendChild(form);
      form.onsubmit = async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button'); btn.disabled = true;
        try {
          const ins = await (await sb()).from('trail_visitor_notes').insert({ trail_id: p.id, user_id: P.remote.uid, body: String(new FormData(form).get('body') || '').trim() });
          if (ins.error) throw new Error(ins.error.message);
          toast('The keeper will see your note. It becomes public if they reply.', 5000);
          wrap.remove();
          loadNotes(p, body, false);
        } catch (err) { toast(err.message, 5000); btn.disabled = false; }
      };
    } else if (!signedIn() && P.remote.status === 'signed-out') {
      const pEl = document.createElement('p');
      pEl.className = 'muted trl-chk';
      pEl.innerHTML = '<a href="../#/account">Sign in</a> to leave a note for the shop.';
      wrap.appendChild(pEl);
    }
  } catch (err) {
    wrap.querySelector('.trl-notes-list').textContent = '';
  }
}

function css() {
  if ($('style#trl-own-css')) return;
  const s = document.createElement('style'); s.id = 'trl-own-css';
  s.textContent = '.trl-kept-wrap{position:relative;display:flex;align-items:flex-end;justify-content:center}'
    + '.trl-kept-wrap::after{content:"";position:absolute;inset:-4px -3px -2px;border:2px solid #e6c352;border-radius:12px;box-shadow:0 0 8px rgba(201,162,39,.7),inset 0 0 0 1px rgba(242,210,122,.35);pointer-events:none}'
    + '.trl-kept-mark{display:flex;align-items:center;gap:8px;margin:8px 0 4px}'
    + '.trl-kept-seal{display:inline-flex;align-items:center;gap:6px;color:#e6c352;font:700 .72rem var(--display,Cinzel,Georgia);letter-spacing:.08em;text-transform:uppercase}'
    + '.trl-kept-card .trl-type .trl-tag{box-shadow:0 0 0 1px #e6c352}'
    + '.trl-own-actions{margin-top:12px}'
    + '.trl-keep-form .trl-hr{display:flex;align-items:center;gap:8px;margin:6px 0;font-weight:700}'
    + '.trl-keep-form .trl-hr input{width:5.5rem;margin:0}'
    + '.trl-ev{display:grid;gap:6px;margin:0 0 10px}'
    + '.trl-note{margin:0 0 10px;padding:8px 10px;border:1px solid var(--line,#3d3033);border-radius:10px}'
    + '.trl-note-r{margin:6px 0 0;padding-top:6px;border-top:1px solid var(--line,#3d3033)}'
    + '.trl-owner-words{margin:10px 0;padding:10px 12px;border:1px solid #8a6a32;border-radius:10px;background:#1a1410}'
    + '.trl-events{margin:8px 0 12px;padding:0;list-style:none}.trl-events li{margin:0 0 6px}'
    + '.trl-own-photos{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}'
    + '.trl-own-photos figure{margin:0}.trl-own-photos img{width:100%;height:90px;object-fit:cover;border-radius:8px;border:1px solid #5a3d1a}';
  document.head.appendChild(s);
}

async function boot() {
  api = window.__tdLiveApi;
  css();
  await refreshMine();
  window.TDTrailOwner = { decorate: decorateSheet, openClaim, openEditor, refresh: refreshMine, get mine() { return ownerIds; }, sealHtml, sealLabel, isOwnerRole };
  window.addEventListener('td-passport', () => { refreshMine(); });
}
if (window.__tdLiveApi) boot(); else window.addEventListener('td-live-api', boot, { once: true });
