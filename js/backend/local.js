// LOCAL PREVIEW backend. Stores everything in this browser's localStorage so the
// prototype is fully clickable with no server. Nothing leaves the device and
// nobody else sees it. It starts empty: there is no seeded or example content.
//
// Unlocks here are MOCK: "Example checkout, no real payment". The full-file gate in
// this mode is client-side only: full files come from the private, localhost-only
// data/listings_full.local.json (README §8). Real gating is server-side: Supabase listing_full + RLS.
import { getNotifyPref, setNotifyPref } from '../notify.js';
import { uid, nowIso } from '../util.js';
import { feed } from '../feed.js';
import { CONFIG } from '../config.js';
import { priceTier, tierAmount, viewerTier } from '../components.js';
import { freeMode } from '../pricing.js';

const KEY = 'td-community-preview-v3';
// Older keys: v1 = first prototype (votes, badges); v2 = seeded EXAMPLE accounts/submissions/comments/board.
// Dropped once on load so returning browsers lose the old example records.
const OLD_KEYS = ['td-community-preview-v1', 'td-community-preview-v2'];
const EMPTY = { accounts: [], unlocks: [], memberships: [], submissions: [], comments: [], board: [], reports: [], research: [], session: null };
const TABLE = { submissions: 'submissions', comments: 'comments', board_posts: 'board' };
const TARGET = { comment: 'comments', board_post: 'board', submission: 'submissions' };

export class LocalBackend {
  mode = 'local'; isPreview = true;
  async init() {
    for (const k of OLD_KEYS) { try { localStorage.removeItem(k); } catch {} }
    try { this.db = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || 'null') }; } catch { this.db = null; }
    if (!this.db) { this.db = { ...EMPTY }; this.save(); }
    // Belt and braces: never keep a row flagged as example content.
    for (const t of Object.keys(EMPTY)) if (Array.isArray(this.db[t])) this.db[t] = this.db[t].filter((r) => !r?.is_example);
    if (this.db.session && !this.db.accounts.some((a) => a.id === this.db.session)) this.db.session = null;
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.db)); }
    catch (e) { console.error(e); throw new Error('Browser storage is full. Try a smaller image, or reset preview data.'); }
  }
  reset() { localStorage.removeItem(KEY); }
  me() { return this.db.accounts.find((p) => p.id === this.db.session) || null; }
  isMod() { const m = this.me(); return !!m && (m.role === 'moderator' || m.role === 'admin'); }
  requireMe() { const m = this.me(); if (!m) throw new Error('Sign in first'); return m; }
  visible(row) { return row.status === 'approved' || (this.db.session && row.author_id === this.db.session && row.status === 'pending'); }
  withAuthor(row) { const a = this.db.accounts.find((p) => p.id === row.author_id); return { ...row, author: a ? { handle: a.handle, display_name: a.display_name || null, is_example: a.is_example } : null }; }
  text(s, min, max, what) { s = String(s || '').trim(); if (s.length < min) throw new Error(`${what} is too short (${min}+ characters)`); return s.slice(0, max); }

  // ---- account
  async getSession() { return this.me(); }
  async setDisplayName(name) { const m = this.requireMe(); m.display_name = String(name || '').trim() || null; this.save(); return m; }
  async getUserPrefs() { const m = this.me(); return m?.prefs || null; }
  async setUserPrefs(p) {
    const m = this.requireMe();
    m.prefs = { interests: p?.interests || {}, area: p?.area || {}, seen_welcome: p?.seen !== false, updated_at: new Date().toISOString() };
    this.save(); return m.prefs;
  }
  async prefsDemand() {
    if (!this.isMod()) throw new Error('admins only');
    const rows = this.db.accounts.map((a) => a.prefs).filter(Boolean);
    const on = (k) => rows.filter((r) => (r.interests || {})[k] !== false).length;
    const scoped = rows.filter((r) => (r.area || {}).everywhere === false);
    const states = {};
    for (const r of scoped) for (const s of (r.area?.states || [])) states[s] = (states[s] || 0) + 1;
    const radii = {};
    let radiusAreas = 0;
    for (const r of scoped) if (r.area?.lat != null && r.area?.lon != null) { radiusAreas += 1; const mi = r.area.radius_mi; if (mi) radii[mi] = (radii[mi] || 0) + 1; }
    return {
      accounts: rows.length,
      interests: { deeds: on('deeds'), legends: on('legends'), archive: on('archive'), cemeteries: on('cemeteries'), markers: on('markers'), ancestors: on('ancestors') },
      everywhere: rows.filter((r) => (r.area || {}).everywhere !== false).length,
      radius_areas: radiusAreas,
      radius_mi: Object.entries(radii).map(([mi, n]) => ({ mi: +mi, n })).sort((a, b) => a.mi - b.mi),
      states: Object.entries(states).map(([state, n]) => ({ state, n })).sort((a, b) => b.n - a.n || a.state.localeCompare(b.state)),
    };
  }
  async signIn({ handle }) {
    handle = String(handle || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
    if (!handle) throw new Error('Pick a handle');
    let p = this.db.accounts.find((x) => x.handle === handle && !x.is_example);
    if (!p) {
      if (this.db.accounts.some((x) => x.handle === handle)) handle += '-' + Math.random().toString(36).slice(2, 5);
      p = { id: uid('u'), handle, role: 'user', created_at: nowIso(), is_example: false };
      this.db.accounts.push(p);
    }
    this.db.session = p.id; this.save(); return p;
  }
  async signOut() { this.db.session = null; this.save(); }
  // Preview-only: lets Grymm try the moderation queue without a second account.
  async setPreviewModerator(on) { const m = this.requireMe(); m.role = on ? 'moderator' : 'user'; this.save(); }

  // ---- unlocks (MOCK in this backend)
  async getDossier() { return null; }   // dossiers live in Supabase only (t259u)
  async listUnlocks() { return this.db.unlocks.filter((u) => u.user_id === this.db.session).sort((a, b) => b.unlocked_at.localeCompare(a.unlocked_at)); }
  async hasUnlock(listingId) {
    if (freeMode()) return true;
    const m = this.me();
    if (m && (m.role === 'admin' || m.is_admin)) return true;
    return !!this.db.session && this.db.unlocks.some((u) => u.user_id === this.db.session && u.listing_id === listingId);
  }
  async startCheckout(listingId) {
    if (freeMode()) return { unlocked: true };
    const m = this.requireMe();
    if (!feed.byId.has(listingId)) throw new Error('Unknown listing');
    if (!(await this.hasUnlock(listingId))) {
      // Price decided here (server-side in live mode), never by the page: trial price while the
      // trial runs, else the planned standard / Monthly / Lifetime price.
      const tier = viewerTier(await this.getMembership()), amount = tierAmount(tier);
      this.db.unlocks.push({ id: uid('unl'), user_id: m.id, listing_id: listingId, unlocked_at: nowIso(),
        payment_ref: 'mock_' + uid('pay'), price_tier: tier, amount_paid: amount,
        amount_cents: Math.round(amount * 100), currency: CONFIG.pricing.currency, mock: true });
      this.save();
    }
    return { unlocked: true };
  }
  // ---- memberships (MOCK here). Only change the unlock price; unlocks never expire.
  //   monthly: active while now < current_period_end; 'canceled' = no renewal, still active to period end.
  //   lifetime: never expires.
  myMemberships() { return (this.db.memberships || []).filter((x) => x.user_id === this.db.session); }
  async twystedPublic() { return []; }
  async getMembership() {
    const now = nowIso(), mine = this.myMemberships();
    return mine.find((x) => x.plan === 'lifetime' && x.status === 'active')
      || mine.find((x) => x.plan === 'monthly' && ['active', 'canceled'].includes(x.status) && x.current_period_end > now) || null;
  }
  async startMembershipCheckout(plan) {
    const m = this.requireMe();
    if (!['monthly', 'lifetime'].includes(plan)) throw new Error('Unknown plan');
    if (!CONFIG.pricing.membershipsEnabled) throw new Error('Memberships are coming soon.');
    const cur = await this.getMembership();
    if (cur?.plan === 'lifetime' || (cur?.plan === plan && cur.status === 'active')) return { active: true };
    if (plan === 'lifetime') for (const x of this.myMemberships()) if (x.plan === 'monthly' && x.status !== 'ended') { x.status = 'ended'; x.current_period_end = nowIso(); }
    if (plan === 'monthly' && cur?.plan === 'monthly') { cur.status = 'active'; this.save(); return { active: true }; }   // resume
    const end = new Date(); end.setMonth(end.getMonth() + 1);
    this.db.memberships.push({ id: uid('mem'), user_id: m.id, plan, status: 'active', purchased_at: nowIso(),
      current_period_end: plan === 'monthly' ? end.toISOString() : null, payment_ref: 'mock_' + uid(plan === 'monthly' ? 'sub' : 'life'),
      amount: plan === 'monthly' ? CONFIG.pricing.monthlyPrice : CONFIG.pricing.lifetimePrice, currency: CONFIG.pricing.currency, mock: true });
    this.save(); return { active: true };
  }
  // Cancel = stop renewing. Member price stays until the period ends; unlocks are kept forever.
  async cancelMembership() {
    const cur = await this.getMembership(); if (!cur || cur.plan !== 'monthly') throw new Error('No monthly membership to cancel');
    cur.status = 'canceled'; this.save();
  }
  // Preview only: jump to the end of the period to show what lapsing does.
  async previewLapse() {
    const cur = await this.getMembership(); if (!cur || cur.plan !== 'monthly') return;
    cur.status = 'ended'; cur.current_period_end = nowIso(); this.save();
  }
  approvedFor(listingId) { return this.db.submissions.filter((s) => s.listing_id === listingId && s.status === 'approved'); }
  async getFullFile(listingId) {
    if (!freeMode() && !(await this.hasUnlock(listingId)) && !this.isMod()) return null;
    let f = feed.fullLocal.get(listingId);
    if (!f && this.db.fullFiles?.[listingId]) {
      const { fullFromRow } = await import('../feed.js');
      f = fullFromRow(this.db.fullFiles[listingId], feed.byId.get(listingId));
      feed.fullLocal.set(listingId, f);
    }
    if (!f) return null;
    return { ...f, community: this.approvedFor(listingId).map((s) => this.withAuthor(s)).sort((a, b) => b.created_at.localeCompare(a.created_at)) };
  }
  async saveFullFile(listingId, fields) {
    if (!this.isMod()) throw new Error('Staff only');
    if (!listingId) throw new Error('Choose a place');
    const row = {
      listing_id: listingId,
      story: fields.story ?? '',
      history: fields.history ?? '',
      timeline: fields.timeline ?? [],
      lore: fields.lore ?? '',
      citations: fields.citations ?? '',
      sources: fields.sources ?? [],
      ownership_chain: fields.ownership_chain ?? '',
      story_fields: fields.story_fields ?? {},
      dossier_md: fields.dossier_md ?? '',
    };
    const { fullFromRow } = await import('../feed.js');
    const f = fullFromRow(row, feed.byId.get(listingId));
    feed.fullLocal.set(listingId, f);
    this.db.fullFiles = this.db.fullFiles || {};
    this.db.fullFiles[listingId] = row;
    this.save();
    return f;
  }
  async fileCounts(listingId) {
    const c = { photo: 0, lore: 0, info: 0, link: 0 }; for (const s of this.approvedFor(listingId)) c[s.kind] = (c[s.kind] || 0) + 1; return c;
  }
  async samplePhotos(listingId) { return this.approvedFor(listingId).filter((s) => s.kind === 'photo' && s.is_sample).map((s) => this.withAuthor(s)); }

  // ---- DATA: submissions
  async createSubmission({ kind, listing_id, payload, rights_confirmed, file, extra }) {
    const m = this.requireMe();
    if (!['info', 'photo', 'lore', 'link'].includes(kind)) throw new Error('Unknown submission type');
    if (kind === 'photo' && !rights_confirmed) throw new Error('Please confirm you have the right to share this file');
    const field = !!(extra?.field_capture || payload?.capture || payload?.new_place);
    if (kind !== 'link' && !listing_id && !field) throw new Error('Choose a listing');
    const p = { ...payload };
    if (file) p.data_url = await shrinkImage(file);
    const s = { id: uid('s'), kind, listing_id: listing_id || null, author_id: m.id, payload: p, rights_confirmed: !!rights_confirmed, is_sample: false, status: 'pending', created_at: nowIso(), is_example: false,
      field_capture: field, capture_id: extra?.capture_id || p.capture_id || null, captured_at: extra?.captured_at || p.captured_at || null };
    this.db.submissions.push(s); this.save(); return s;
  }
  _fieldRows(listingId, { covers = false } = {}) {
    return this.db.submissions.filter((s) => s.status === 'approved' && s.field_capture && (!listingId || s.listing_id === listingId)
      && s.payload?.priv !== true && s.payload?.priv !== 'true' && (!covers || (s.kind === 'photo' && (s.payload?.data_url || s.storage_path))));
  }
  async listFieldReports(listingId) {
    return this._fieldRows(listingId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((s) => {
      const a = this.db.accounts.find((p) => p.id === s.author_id);
      return { id: s.id, kind: s.kind, title: s.payload?.title, caption: s.payload?.caption || s.payload?.text || s.payload?.note,
        credit: s.payload?.credit || a?.display_name || a?.handle, storage_path: s.storage_path, data_url: s.payload?.data_url,
        captured_at: s.captured_at, created_at: s.created_at };
    });
  }
  async fieldReportCovers() {
    const seen = new Set(), out = [];
    for (const s of this._fieldRows(null, { covers: true }).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
      if (!s.listing_id || seen.has(s.listing_id)) continue;
      seen.add(s.listing_id);
      const a = this.db.accounts.find((p) => p.id === s.author_id);
      out.push({ listing_id: s.listing_id, src: s.payload?.data_url, credit: s.payload?.credit || a?.display_name || a?.handle, title: s.payload?.title });
    }
    return out;
  }
  // Paid Research Pack intake (preview: this browser only; no link to listings).
  async requestResearch({ address, purpose, ack }) {
    const m = this.requireMe(); if (!ack) throw new Error('Please acknowledge the research terms');
    address = this.text(address, 5, 300, 'Address'); purpose = String(purpose || '').trim().slice(0, 1000);
    this.db.research = this.db.research || [];
    if (this.db.research.filter((r) => r.user_id === m.id && ['requested', 'paid', 'in_progress'].includes(r.status)).length >= 5) throw new Error('You already have 5 open research requests');
    const d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const r = { id: uid('rr'), user_id: m.id, email: '', address, purpose, notes: '', status: 'requested',
      reference: ['PR', ymd, Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X')].join('-'), created_at: nowIso(), delivered_at: null };
    this.db.research.push(r); this.save(); return r;
  }
  async myResearchRequests() { return (this.db.research || []).filter((r) => r.user_id === this.db.session).sort((a, b) => b.created_at.localeCompare(a.created_at)); }
  // Stories & Corrections (preview: stored in this browser only; Supabase: table correction_requests)
  async submitCorrection(c) { (this.db.corrections ||= []).unshift({ id: uid('c'), created_at: nowIso(), status: 'new', ...c }); this.save(); }
  async listCorrections() { return this.isMod() ? [...(this.db.corrections || [])] : []; }
  async setCorrectionStatus(id, status, note) { const r = (this.db.corrections || []).find((x) => x.id === id); if (r) { r.status = status; r.admin_note = note || null; this.save(); } }
  async analyticsSummary() { return []; }
  async listResearchRequests() { if (!this.isMod()) return null; return [...(this.db.research || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)); }
  async trailsStaff() { return this.isMod(); }
  async staffTrailCounts() { return { pending: 0, approved: 0, rejected: 0, claims_pending: 0, claims_verified: 0 }; }
  async listTrailSubmissions() { return []; }
  async listTrailClaims() { return []; }
  async reviewTrailSubmission() { throw new Error('Trail review is not available in local preview.'); }
  async reviewTrailClaim() { throw new Error('Trail claims are not available in local preview.'); }
  // Authorization pipeline + search-only places: server-backed only (Supabase). Local preview has none.
  async listResearchPlaces() { return []; }
  async authorizeResearch(id, note) { return this.setResearchStatus(id, 'authorized', note); }
  async declineResearch(id, note) { return this.setResearchStatus(id, 'declined', note); }
  async setResearchPayment() { throw new Error('Payment status needs the live backend.'); }
  async promoteResearchPlace() { throw new Error('Promote needs the live backend.'); }
  async researchPlaceLookup() { return []; }
  async researchPlaceGet() { return null; }
  async researchDossier() { return null; }
  async setResearchStatus(id, status, note) {
    if (!this.isMod()) throw new Error('Moderators only'); const r = (this.db.research || []).find((x) => x.id === id); if (!r) throw new Error('Unknown request');
    r.status = status; r.delivered_at = status === 'delivered' ? (r.delivered_at || nowIso()) : null;
    if (note && note.trim()) r.notes = (r.notes ? r.notes + '\n' : '') + note.trim().slice(0, 300); this.save(); return r;
  }
  async listMySubmissions() { return this.db.submissions.filter((s) => s.author_id === this.db.session).sort((a, b) => b.created_at.localeCompare(a.created_at)); }

  // ---- SOCIAL (a): comments on a listing
  async listComments(listingId) {
    return this.db.comments.filter((c) => c.listing_id === listingId && this.visible(c)).map((c) => this.withAuthor(c)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  async createComment({ listing_id, body, parent_id = null }) {
    const m = this.requireMe();
    if (parent_id) { const par = this.db.comments.find((c) => c.id === parent_id); if (!par || par.parent_id) throw new Error('Replies go one level deep'); listing_id = par.listing_id; }
    const c = { id: uid('c'), listing_id, parent_id, author_id: m.id, body: this.text(body, 2, 3000, 'Comment'), status: 'pending', created_at: nowIso(), is_example: false };
    this.db.comments.push(c); this.save(); return c;
  }
  // ---- SOCIAL (b): the general board (one table, parent_id = reply)
  async listBoard() {
    const rows = this.db.board.filter((b) => this.visible(b)).map((b) => this.withAuthor(b));
    return rows.filter((b) => !b.parent_id).sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => ({ ...p, replies: rows.filter((r) => r.parent_id === p.id).sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
  }
  async createBoardPost({ title, body, parent_id = null }) {
    const m = this.requireMe();
    if (parent_id && !this.db.board.some((b) => b.id === parent_id && !b.parent_id)) throw new Error('Replies go one level deep');
    const b = { id: uid('b'), parent_id, author_id: m.id, title: parent_id ? '' : this.text(title, 3, 140, 'Title'), body: this.text(body, 2, 6000, 'Post'), status: 'pending', created_at: nowIso(), is_example: false };
    this.db.board.push(b); this.save(); return b;
  }

  // ---- safety + moderation
  async report({ target_type, target_id, reason, details }) {
    const r = { id: uid('rep'), target_type, target_id, reason, details: String(details || '').slice(0, 1000), reporter_id: this.db.session, status: 'open', created_at: nowIso(), is_example: false };
    this.db.reports.push(r); this.save(); return r;
  }
  async listQueue() {
    if (!this.isMod()) throw new Error('Moderators only');
    const pend = (rows) => rows.filter((r) => r.status === 'pending').map((r) => this.withAuthor(r)).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const reports = this.db.reports.filter((r) => r.status === 'open').map((r) => ({ ...r, target: this.findTarget(r.target_type, r.target_id) }));
    return { submissions: pend(this.db.submissions), comments: pend(this.db.comments),
      board: pend(this.db.board).map((b) => ({ ...b, parent: b.parent_id ? this.db.board.find((x) => x.id === b.parent_id) : null })), reports };
  }
  async modCounts() {
    if (!this.isMod()) return null;
    const q = await this.listQueue(), np = q.submissions.filter((s) => !s.field_capture && s.kind === 'link' && !s.listing_id).length;
    return { photos: q.submissions.filter((s) => !s.field_capture && !(s.kind === 'link' && !s.listing_id)).length, field: q.submissions.filter((s) => s.field_capture).length,
      places: np, board: q.board.length, comments: q.comments.length, reports: q.reports.length, payments: 0, corrections: 0, research: 0 };
  }
  findTarget(type, id) { const row = this.db[TARGET[type]]?.find((x) => x.id === id); return row ? this.withAuthor(row) : null; }
  async moderate(table, id, decision, note = '', opts = {}) {
    if (!this.isMod()) throw new Error('Moderators only');
    const row = this.db[TABLE[table]]?.find((x) => x.id === id); if (!row) return;
    const at = nowIso();
    Object.assign(row, { status: decision, moderated_at: at, moderated_by: this.db.session, mod_note: note });
    if (table === 'submissions') {
      const autoSample = decision === 'approved' && row.kind === 'photo' && row.field_capture && row.payload?.priv !== true && row.payload?.priv !== 'true';
      row.is_sample = decision === 'approved' && row.kind === 'photo' && (!!opts.is_sample || autoSample);
      if (decision === 'approved') row.approved_at = at;   // drives the per-listing "Updated" signal
    }
    this.save();
  }
  async listApprovedContributions() {
    if (!this.isMod()) throw new Error('Moderators only');
    return this.db.submissions
      .filter((s) => s.status === 'approved')
      .sort((a, b) => String(b.approved_at || b.created_at || '').localeCompare(String(a.approved_at || a.created_at || '')))
      .slice(0, 40)
      .map((s) => this.withAuthor(s));
  }
  async useInScroll(id) {
    if (!this.isMod()) throw new Error('Moderators only');
    const row = this.db.submissions.find((s) => s.id === id);
    if (!row || row.status !== 'approved') throw new Error('That contribution is not approved');
    if (!row.used_in_scroll_at) {
      row.used_in_scroll_at = nowIso();
      row.used_in_scroll_by = this.db.session;
      this.save();
    }
  }
  // "Recently updated" signal: per listing, the kinds and latest approved_at of submissions
  // APPROVED in the last `days` days. Facts only, never content (safe for preview viewers).
  // Same shape as the Supabase rpc recent_listing_updates(days).
  async recentUpdates(days = CONFIG.newDays) {
    const cut = Date.now() - days * 864e5, m = new Map();
    for (const s of this.db.submissions) {
      if (s.status !== 'approved' || !s.listing_id || !s.approved_at || Date.parse(s.approved_at) < cut) continue;
      const u = m.get(s.listing_id) || { listing_id: s.listing_id, kinds: [], last_approved_at: '' };
      if (!u.kinds.includes(s.kind)) u.kinds.push(s.kind);
      if (s.approved_at > u.last_approved_at) u.last_approved_at = s.approved_at;
      m.set(s.listing_id, u);
    }
    return [...m.values()];
  }
  async resolveReport(id, action) {
    if (!this.isMod()) throw new Error('Moderators only');
    const r = this.db.reports.find((x) => x.id === id); if (!r) return;
    if (action === 'removed') { const t = { comment: 'comments', board_post: 'board_posts', submission: 'submissions' }[r.target_type]; if (t) await this.moderate(t, r.target_id, 'removed', 'Removed after report'); }
    r.status = action; r.resolved_at = nowIso(); this.save();
  }
  // Notification opt-in, saved in this browser only (same shape as notification_prefs).
  async getNotifyPref() { const m = await this.getSession(); return m ? getNotifyPref(m.id || m.handle) : null; }
  async setNotifyPref(optedIn) { const m = this.requireMe(); return setNotifyPref(m.id || m.handle, optedIn); }
  async commentCounts() {
    const c = {}; for (const x of this.db.comments) if (x.status === 'approved') c[x.listing_id] = (c[x.listing_id] || 0) + 1; return c;
  }
}

// Resize a picked image to a small JPEG data URL so it fits in localStorage.
function shrinkImage(file) {
  return new Promise((res, rej) => {
    if (!/^image\//.test(file.type)) return res(null); // documents: keep metadata only in preview
    const img = new Image(), fr = new FileReader();
    fr.onload = () => { img.src = fr.result; };
    fr.onerror = rej;
    img.onload = () => {
      const s = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => res(null);
    fr.readAsDataURL(file);
  });
}
