// Keeper's Desk: Twisted Trails community shop submissions and owner claims (t428u).
import { html, ago } from '../util.js';

const ROLES = {
  owner: 'Owner', pastor: 'Pastor', sexton: 'Sexton', site_manager: 'Site manager',
  volunteer_steward: 'Volunteer steward', caretaker: 'Caretaker', manager: 'Manager',
};
function roleLabel(r) {
  const k = String(r || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ROLES[k] || (r ? String(r) : '');
}

const CATL = {
  metaphysical: 'Metaphysical & occult',
  bookstore: 'Bookstore',
  spiritual_supply: 'Spiritual supply',
};

export function trailDeskClear() {
  return html`<div class="mod-clear"><span class="mod-clear-ic" aria-hidden="true">☾</span>
    <h3>No shop is waiting at the door.</h3>
    <p class="muted">The lanterns are all spoken for, for now. All caught up.</p></div>`;
}

function subCard(s) {
  const maps = Number.isFinite(+s.lat) && Number.isFinite(+s.lon)
    ? html`<p class="small"><a href="https://www.openstreetmap.org/?mlat=${s.lat}&amp;mlon=${s.lon}#map=18/${s.lat}/${s.lon}" target="_blank" rel="noopener">See the pin</a></p>` : '';
  return html`<div class="mod-item trl-desk-item">
    <div class="post-meta"><span class="kind">shop</span> ${s.author_label || 'a traveler'} · ${ago(s.created_at)}</div>
    <h4>${s.name}</h4>
    <p class="small">${s.address}${s.town || s.state ? html` · ${[s.town, s.state].filter(Boolean).join(', ')}` : ''} · ${CATL[s.category] || s.category}</p>
    ${s.website ? html`<p class="small"><a href="${s.website}" target="_blank" rel="noopener">Their site</a></p>` : ''}
    ${s.group_name ? html`<p class="small muted">Credit: ${s.group_name}</p>` : ''}
    <blockquote>${s.note}</blockquote>
    <p class="small muted">Community pick — not verified history. Public storefronts only.</p>
    ${maps}
    <form class="mod-actions trl-desk-form" data-trail-sub="${s.id}">
      <label>Name<input name="name" value="${s.name}" maxlength="160" required></label>
      <label>Address<input name="address" value="${s.address}" maxlength="200" required></label>
      <label>Town<input name="town" value="${s.town || ''}" maxlength="80" required></label>
      <label>State<input name="state" value="${s.state || ''}" maxlength="2" required></label>
      <label>Category<select name="category">
        ${['metaphysical','bookstore','spiritual_supply'].map((k) => html`<option value="${k}" ${k === s.category ? 'selected' : ''}>${CATL[k]}</option>`)}
      </select></label>
      <label>Why they love it<textarea name="note" rows="3" minlength="20" maxlength="700" required>${s.note}</textarea></label>
      <label>Website<input name="website" value="${s.website || ''}" maxlength="300"></label>
      <label>Credit<input name="group_name" value="${s.group_name || ''}" maxlength="80"></label>
      <input type="hidden" name="lat" value="${s.lat}">
      <input type="hidden" name="lon" value="${s.lon}">
      <button class="btn ghost" name="d" value="save">Save edits</button>
      <button class="btn ok mod-big" name="d" value="approve">Approve — light the lantern</button>
      <input name="reason" placeholder="Reason, if you turn it back (they will see this)" maxlength="400">
      <button class="btn ghost mod-big mod-no" name="d" value="reject">Turn back</button>
    </form>
  </div>`;
}

function claimCard(c) {
  const site = c.trail_website ? html`<p class="small">Listed site: <a href="${c.trail_website}" target="_blank" rel="noopener">${c.trail_website}</a></p>` : html`<p class="small muted">No website on file. Confirm a listed contact by hand.</p>`;
  const maps = html`<p class="small"><a href="../live/#/l-pending">Open Live map</a> · place id <code>${c.trail_id}</code></p>`;
  return html`<div class="mod-item trl-desk-item">
    <div class="post-meta"><span class="kind">claim</span> ${c.author_label || 'a traveler'} · ${ago(c.created_at)}</div>
    <h4>${c.trail_name}</h4>
    <p class="small">${[c.trail_town, c.trail_state].filter(Boolean).join(', ')}</p>
    ${site}
    ${c.contact_email ? html`<p class="small">Address they gave: <code>${c.contact_email}</code></p>` : html`<p class="small muted">They did not offer a contact email.</p>`}
    ${c.staff_email ? html`<p class="small">Keeper-confirmed address: <code>${c.staff_email}</code>${c.code_sent_at ? html` · code prepared ${ago(c.code_sent_at)}` : ''}</p>` : ''}
    ${c.keeper_role ? html`<p class="small">Role: <b>${roleLabel(c.keeper_role)}</b></p>` : ''}
    ${c.claimant_note ? html`<blockquote>${c.claimant_note}</blockquote>` : ''}
    <p class="small muted">Confirm the person keeps this place as an owner or caretaker. A one-time email code can go to an address on the place’s own domain once mail is configured; until then, verify by hand.</p>
    ${maps}
    <form class="mod-actions trl-desk-form" data-trail-claim="${c.id}">
      <label>Contact email on the place’s site or listed contact<input name="staff_email" type="email" value="${c.staff_email || c.contact_email || ''}" maxlength="200" placeholder="keeper@the-place.example"></label>
      <button class="btn ghost" name="d" value="save_email">Save address</button>
      <button class="btn ghost" name="d" value="send_code">Prepare email code</button>
      <button class="btn ok mod-big" name="d" value="verify_manual">Verify by hand</button>
      <input name="reason" placeholder="Reason, if you turn it back (they will see this)" maxlength="400">
      <button class="btn ghost mod-big mod-no" name="d" value="reject">Turn back</button>
    </form>
  </div>`;
}

export function trailDeskPanel({ submissions = [], claims = [], counts = {} }) {
  const pendS = submissions.filter((s) => s.status === 'pending' || !s.status);
  const pendC = claims.filter((c) => c.status === 'pending' || !c.status);
  if (!pendS.length && !pendC.length) return trailDeskClear();
  return html`<p class="small muted">Nothing is public until you approve it. Shop notes are community picks, not verified history. Private homes are not accepted. One verified keeper per place — an owner or a caretaker.</p>
    ${pendS.length ? html`<h3 class="mod-sub">Shop submissions <small>${pendS.length}</small></h3>${pendS.map(subCard)}` : ''}
    ${pendC.length ? html`<h3 class="mod-sub">Place claims <small>${pendC.length}</small></h3>${pendC.map(claimCard)}` : ''}
    ${counts.claims_verified ? html`<p class="small muted">${counts.claims_verified} place${counts.claims_verified === 1 ? ' is' : 's are'} kept by a verified keeper.</p>` : ''}`;
}
