// SUPABASE backend: the live community store. Turn it on in js/config.js with
// backend: 'supabase' + url + anonKey (the PUBLISHABLE key only; it is safe in the browser).
// Row-level security in supabase/schema.sql is what protects data; this file only
// implements the adapter contract (see adapter.js). The browser never writes unlocks or
// memberships directly: real payments go through the Stripe Edge Functions, and until
// Stripe is set up (app_settings.checkout_mode = 'mock') the server-side functions
// preview_mock_unlock / preview_mock_membership record EXAMPLE purchases (no payment).
import { fullFromRow, feed } from '../feed.js';
import { setServerPricing, linkForAmount, withReference, isOpen, freeMode } from '../pricing.js';
import { CONFIG } from '../config.js';
const SDK = 'https://esm.sh/@supabase/supabase-js@2.118.0';
const BUCKET = 'contributions';
// Comment, board and submission rows reference profiles twice (author + moderator), so the
// author embed names its foreign key.
const A = {
  comments: 'author:profiles!comments_user_id_fkey',
  board_posts: 'author:profiles!board_posts_user_id_fkey',
  submissions: 'author:profiles!submissions_author_id_fkey',
};

export class SupabaseBackend {
  mode = 'supabase'; isPreview = false; mockCheckout = false; paymentLinkCheckout = false; checkoutMode = null;
  constructor(cfg) { this.cfg = cfg; }
  async init() {
    const { createClient } = await import(SDK);
    this.sb = createClient(this.cfg.url, this.cfg.anonKey, { auth: { persistSession: true, detectSessionInUrl: true, storageKey: 'td-auth' } });
    // Health check: one tiny public read. Throws if the project is unreachable, so the
    // adapter can fall back to the in-browser preview store and say so.
    const mode = await Promise.race([
      this.sb.rpc('checkout_mode'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('Supabase timed out')), 8000)),
    ]);
    if (mode.error) throw new Error(mode.error.message);
    this.checkoutMode = mode.data;
    this.mockCheckout = mode.data === 'mock';
    this.paymentLinkCheckout = mode.data === 'payment_link';   // Stripe Payment Link + instant unlock (verify-unlock)
    // Trial switches from app_settings (pricing_mode / trial_unlock_price / memberships_enabled).
    // Display only: the server decides the recorded price and refuses memberships while off.
    const ps = await this.sb.rpc('pricing_settings');
    if (!ps.error && ps.data) {
      this.features = ps.data.features || {};   // set by migration 20261116: which new tables exist (analytics, sync, corrections)
      setServerPricing(ps.data);   // js/pricing.js is the one pricing config; the server's public switches only update the display
    } else console.warn('pricing_settings unavailable; using js/config.js defaults', ps.error?.message);
    const { data } = await this.sb.auth.getSession();
    this.uid = data.session?.user?.id || null;
    this.sb.auth.onAuthStateChange((ev, s) => {
      const id = s?.user?.id || null; if (id !== this.uid) { this.uid = id; this._me = undefined; }
      // A password-reset link signs the reader in with a short recovery session: flag it so the Account page asks for a new password.
      if (ev === 'PASSWORD_RECOVERY') { try { sessionStorage.setItem('td-recovery', '1'); } catch { /* ignore */ } window.dispatchEvent(new Event('td-recovery')); }
    });
  }
  ok({ data, error }) { if (error) throw new Error(error.message); return data; }
  need() { if (!this.uid) throw new Error('Sign in first'); }
  // Author embed: include display_name once the 20261127 migration has been applied; if the
  // column is not there yet, fall back to handle only for the rest of this session.
  _author(table) { return `${A[table]}(${this._noDisplayName ? 'handle' : 'handle,display_name'})`; }
  async _okAuthor(req) {
    let r = await req();
    if (r.error && !this._noDisplayName && /display_name|schema cache|column/i.test(r.error.message || '')) {
      this._noDisplayName = true;
      r = await req();
    }
    return this.ok(r);
  }
  _row(data) { return Array.isArray(data) ? (data[0] || null) : (data || null); }

  // ---- account (email + password; role is a permission, read via my_profile(), never shown)
  async getSession({ refresh = false } = {}) {
    if (!this.uid) return null;
    if (refresh) this._me = undefined;
    if (this._me === undefined) {
      const { data: sess } = await this.sb.auth.getSession();
      const email = sess?.session?.user?.email || '';
      const raw = this.ok(await this.sb.rpc('my_profile'));
      const row = this._row(raw);
      let isAdmin = !!(row && row.role === 'admin');
      const ia = await this.sb.rpc('is_admin');
      if (!ia.error) isAdmin = isAdmin || !!ia.data;
      this._me = row ? { ...row, email, is_admin: isAdmin } : (email ? { id: this.uid, handle: '', role: isAdmin ? 'admin' : 'user', email, is_admin: isAdmin } : null);
    }
    return this._me;
  }
  async setDisplayName(name) {
    this.need();
    const n = String(name || '').trim();
    const rpc = await this.sb.rpc('set_display_name', { p_name: n });
    if (rpc.error) {
      if (/schema cache|does not exist|not find|404|set_display_name|display_name/i.test(rpc.error.message || '')) {
        throw new Error('The name setting is being set up. Please try again after it is applied, or leave this page and come back later.');
      }
      throw new Error(rpc.error.message);
    }
    const row = this._row(rpc.data);
    const email = this._me?.email || '';
    this._me = row ? { ...row, email, is_admin: row.role === 'admin' || !!this._me?.is_admin } : undefined;
    return this.getSession({ refresh: true });
  }
  async getUserPrefs() {
    if (!this.uid) return null;
    const r = await this.sb.rpc('my_user_prefs');
    if (r.error) {
      if (/schema cache|does not exist|not find|404|my_user_prefs/i.test(r.error.message || '')) return null;
      throw new Error(r.error.message);
    }
    return Array.isArray(r.data) ? (r.data[0] || null) : (r.data || null);
  }
  async setUserPrefs(p) {
    this.need();
    const r = await this.sb.rpc('set_user_prefs', {
      p_interests: p?.interests || {},
      p_area: p?.area || {},
      p_seen: p?.seen !== false,
    });
    if (r.error) {
      if (/schema cache|does not exist|not find|404|set_user_prefs/i.test(r.error.message || '')) {
        throw new Error('Interests are saved on this device. Run the user-prefs database file to keep them with the account.');
      }
      throw new Error(r.error.message);
    }
    return Array.isArray(r.data) ? (r.data[0] || null) : (r.data || null);
  }
  async prefsDemand() {
    this.need();
    const r = await this.sb.rpc('prefs_demand');
    if (r.error) {
      if (/schema cache|does not exist|not find|404|prefs_demand/i.test(r.error.message || '')) {
        throw new Error('Demand counts need the user-prefs database file.');
      }
      throw new Error(r.error.message);
    }
    return r.data || {};
  }
  async signIn({ email, password, create = false }) {
    email = String(email || '').trim(); password = String(password || '');
    if (!email || !password) throw new Error('Enter your email and a password');
    if (create) {
      if (password.length < 8) throw new Error('Use at least 8 characters for your password');
      const { data, error } = await this.sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw new Error(error.message);
      if (!data.session) return { sent: true };   // email confirmation required first
      this.uid = data.session.user.id;
    } else {
      const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === 'email_not_confirmed' || /confirm/i.test(error.message)) throw Object.assign(new Error('That email isn’t confirmed yet. Open the confirmation link we sent, or send a fresh one below.'), { code: 'email_not_confirmed' });
        throw new Error(error.message);
      }
      this.uid = data.session.user.id;
    }
    this._me = undefined;
    return this.getSession();
  }
  async signOut() { await this.sb.auth.signOut(); this.uid = null; this._me = null; try { sessionStorage.removeItem('td-recovery'); } catch { /* ignore */ } }
  // Continue with Google (Supabase OAuth). Google has already verified the address, so no confirmation email is needed.
  async signInWithGoogle() {
    try { sessionStorage.setItem('td-google-pending', '1'); } catch { /* ignore */ }
    const { error } = await this.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    if (error) { try { sessionStorage.removeItem('td-google-pending'); } catch { /* ignore */ } throw new Error(error.message); }
  }
  async resendVerification(email) {
    email = String(email || '').trim(); if (!email) throw new Error('Enter your email first');
    const { error } = await this.sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) throw new Error(error.message);
    return { sent: true };
  }
  async resetPassword(email) {
    email = String(email || '').trim(); if (!email) throw new Error('Enter your email first');
    const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '#/account' });
    if (error) throw new Error(error.message);
    return { sent: true };
  }
  async updatePassword(password) {
    password = String(password || ''); if (password.length < 8) throw new Error('Use at least 8 characters for your password');
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw new Error(error.message);
    try { sessionStorage.removeItem('td-recovery'); } catch { /* ignore */ }
    return { ok: true };
  }
  async setPreviewModerator() { throw new Error('Not available in live mode'); }

  // ---- notifications opt-in (structure only; nothing is sent yet)
  async getNotifyPref() {
    if (!this.uid) return null;
    return this.ok(await this.sb.from('notification_prefs').select('opted_in, tier1_only, created_at').eq('user_id', this.uid).maybeSingle());
  }
  async setNotifyPref(optedIn) {
    this.need();
    this.ok(await this.sb.from('notification_prefs').upsert({ user_id: this.uid, opted_in: !!optedIn, tier1_only: true }, { onConflict: 'user_id' }));
    return { opted_in: !!optedIn, tier1_only: true };
  }

  // ---- Twysted History Tours, public (2026-12-11, Grymm: researched layers public). public.twysted_public_records:
  // RLS twysted_public_read (published = true) for anon + authenticated. Scrubbed copy: never holds tour_notes,
  // opening_script or tour_fit_note; residential stops only ship area-only (private_home + area circle).
  async twystedPublic(project) {
    let q = this.sb.from('twysted_public_records').select('*').eq('published', true);
    if (project) q = q.eq('project', project);
    const r = await q.order('name').limit(2000);
    if (r.error) throw new Error(r.error.message || 'could not load tour stops');
    return Array.isArray(r.data) ? r.data : [];
  }

  // ---- Admin-only project records (t477u): the RPC raises 'forbidden' for anyone not in public.admin_emails.
  // Kept in memory by js/twysted.js only; never cached, synced, tracked or merged into the public feed.
  async adminProjectRecords(project) {
    if (!this.uid) throw new Error('forbidden');
    const r = await this.sb.rpc('admin_project_records_list', { p_project: project });
    if (r.error) throw new Error(r.error.message || 'forbidden');
    return Array.isArray(r.data) ? r.data : [];
  }

  // Full Twysted Dossier (t496u/t497u): the signed-in admin saves Field Notes and the Opening Script.
  // RLS apr_admin_update (is_project_admin()) is the gate; only these two text columns are ever written.
  async adminProjectRecordSave(id, patch) {
    if (!this.uid) throw new Error('forbidden');
    const row = {};
    if (patch && typeof patch.tour_notes === 'string') row.tour_notes = patch.tour_notes;
    if (patch && typeof patch.opening_script === 'string') row.opening_script = patch.opening_script;
    if (!Object.keys(row).length) throw new Error('nothing to save');
    row.updated_at = new Date().toISOString();
    const r = await this.sb.from('admin_project_records').update(row).eq('id', id).eq('admin_only', true).select('id, updated_at');
    if (r.error) throw new Error(r.error.message || 'save failed');
    if (!Array.isArray(r.data) || !r.data.length) throw new Error('not saved (no permission)');
    return r.data[0];
  }

  // ---- unlocks + memberships (RLS: caller reads only their own rows)
  async listUnlocks() {
    if (!this.uid) return [];
    return this.ok(await this.sb.from('unlocks').select('*').eq('user_id', this.uid).order('unlocked_at', { ascending: false }));
  }
  async hasUnlock(listingId) {
    if (!this.uid) return false;
    // Admin bypass: has_unlock() also returns true for is_admin() once the 20261127 migration is applied.
    const me = this._me === undefined ? await this.getSession() : this._me;
    if (me && (me.role === 'admin' || me.is_admin)) return true;
    return !!this.ok(await this.sb.from('unlocks').select('id').eq('user_id', this.uid).eq('listing_id', listingId).maybeSingle());
  }
  // Effective membership: lifetime, or monthly whose current period hasn't ended.
  async getMembership() {
    if (!this.uid) return null;
    const rows = this.ok(await this.sb.from('memberships').select('*').eq('user_id', this.uid));
    const now = new Date().toISOString();
    return rows.find((x) => x.plan === 'lifetime' && x.status === 'active')
      || rows.find((x) => (x.plan === 'monthly' || x.plan === 'annual') && ['active', 'canceled', 'past_due'].includes(x.status) && x.current_period_end > now) || null;
  }
  async startMembershipCheckout(plan, returnListingId) {
    if (!CONFIG.pricing.membershipsEnabled) throw new Error('Memberships are coming soon.');   // the server refuses too
    if (this.mockCheckout) { this.need(); this.ok(await this.sb.rpc('preview_mock_membership', { p_plan: plan, p_action: 'start' })); return { active: true }; }
    return this._checkout({ product: plan, return_listing_id: returnListingId || null });
  }
  async cancelMembership() {
    if (this.mockCheckout) { this.need(); this.ok(await this.sb.rpc('preview_mock_membership', { p_plan: 'monthly', p_action: 'cancel' })); return; }
    return this._checkout({ product: 'portal' });   // Stripe billing portal
  }
  async previewLapse() {
    if (!this.mockCheckout) throw new Error('Not available in live mode');
    this.need(); this.ok(await this.sb.rpc('preview_mock_membership', { p_plan: 'monthly', p_action: 'lapse' }));
  }
  // The price is resolved server-side (trial: app_settings trial_unlock_price; planned: by membership).
  async startCheckout(listingId) {
    // Stripe stays in the file but is not called while free_mode is on.
    if (freeMode()) return { unlocked: true };
    if (await this.hasUnlock(listingId)) return { unlocked: true };
    if (this.paymentLinkCheckout) {
      if (!isOpen('unlock') && !(await this.isResearchPlace(listingId) && isOpen('pack_record'))) throw new Error('Unlocks at this price open soon.');   // no link yet: never create a request that cannot be paid
      // Payment Link mode: no fake unlock. Record a PENDING request server-side (amount and
      // reference decided by the server), then hand back the Stripe Payment Link carrying the
      // reference. The Edge Function verify-unlock grants the unlock the moment Stripe shows the
      // payment as paid (moderators can still confirm by hand as a backup).
      this.need();
      const req = this.ok(await this.sb.rpc('request_unlock', { lid: listingId }));
      return { pending: true, request: req, paymentUrl: await this.paymentUrl(req) };
    }
    if (this.mockCheckout) { this.need(); this.ok(await this.sb.rpc('preview_mock_unlock', { lid: listingId })); return { unlocked: true }; }
    return this._checkout({ product: 'unlock', listing_id: listingId });
  }
  async isResearchPlace(id) { return !!(await this.researchPlaceGet(id).catch(() => null)); }
  async paymentUrl(req) {
    if (!req) return null;
    // The link must match the amount the server recorded ($5 founder link or $7 standard link), or the payment would not auto-confirm.
    const base = linkForAmount('unlock', req.amount) || linkForAmount('pack_record', req.amount);   // research places use the research pack price
    if (!base) return null;
    const { data } = await this.sb.auth.getSession();
    return withReference(base, req.client_reference_id, data.session?.user?.email);   // client_reference_id: letters, digits, - and _ only (server-built)
  }
  // The caller's own unlock requests (RLS: own rows only; moderators use listUnlockRequests).
  async myUnlockRequests() {
    if (!this.uid || !this.paymentLinkCheckout) return [];
    return this.ok(await this.sb.from('unlock_requests').select('*').eq('user_id', this.uid).order('created_at', { ascending: false }));
  }
  // Instant unlock: ask the server (Edge Function verify-unlock, read-only Stripe check) whether the
  // caller's pending request(s) are paid; it grants the unlock itself. Returns [{ id, listing_id, status }].
  async verifyUnlocks(requestId) {
    if (!this.uid || !this.paymentLinkCheckout) return [];
    const { data, error } = await this.sb.functions.invoke('verify-unlock', { body: requestId ? { request_id: requestId } : {} });
    if (error) throw new Error('Couldn’t reach the payment check. Try again in a moment.');
    return data?.results || [];
  }
  // Paid Research Pack intake (separate service; no link to listings). RLS: own rows; moderators see all.
  async requestResearch({ address, purpose, ack }) { this.need(); return this.ok(await this.sb.rpc('request_research', { p_address: address || '', p_purpose: purpose || '', p_ack: !!ack })); }
  async myResearchRequests() {
    if (!this.uid) return [];
    return this.ok(await this.sb.from('research_requests').select('id,reference,address,status,payment_status,place_id,created_at,delivered_at,ready_at').eq('user_id', this.uid).order('created_at', { ascending: false })) || [];
  }
  async listResearchRequests() { this.need(); return this.ok(await this.sb.from('research_requests').select('*').order('created_at', { ascending: false }).limit(200)) || []; }
  // Authorization pipeline (t401u): staff-only RPCs (moderators/admins), never direct table writes.
  async listResearchPlaces() { this.need(); return this.ok(await this.sb.from('research_places').select('id,name,visibility,created_at')) || []; }
  async authorizeResearch(id, note) { this.need(); return this.ok(await this.sb.rpc('authorize_research', { rid: id, p_note: note || null })); }
  async declineResearch(id, note) { this.need(); return this.ok(await this.sb.rpc('decline_research', { rid: id, p_note: note || null })); }
  async setResearchPayment(id, payment, note) { this.need(); return this.ok(await this.sb.rpc('set_research_payment', { rid: id, p_payment: payment, p_note: note || null })); }
  async promoteResearchPlace(pid) { this.need(); return this.ok(await this.sb.rpc('promote_research_place', { pid })); }
  // Search-only researched places (t402u): reachable only by exact name/address or a direct link.
  async researchPlaceLookup(text) {
    const t = String(text || '').trim(); if (t.length < 5) return [];
    return this.ok(await this.sb.rpc('research_place_lookup', { q: t })) || [];
  }
  async researchPlaceGet(id) { const r = this.ok(await this.sb.rpc('research_place_get', { pid: id })); return Array.isArray(r) ? (r[0] || null) : r || null; }
  async researchDossier(id) { if (!this.uid) return null; return this.ok(await this.sb.rpc('research_dossier', { pid: id })) || null; }
  async setResearchStatus(id, status, note) { return this.ok(await this.sb.rpc('set_research_status', { rid: id, p_status: status, p_note: note || null })); }
  // ---- Stories & Corrections form (insert: anyone; read/update: admins only, RLS)
  async submitCorrection({ kind, page, message, reply_to, relation, listing_id }) {
    const row = { kind: kind || 'correction', message: String(message || '').trim(), page: (page || '').slice(0, 300) || null, listing_id: listing_id || null,
      reply_to: (reply_to || '').trim() || null, relation: (relation || '').trim().slice(0, 80) || null };
    const { error } = await this.sb.from('correction_requests').insert(row);
    if (error) throw new Error(/relation|schema cache|not exist|404/i.test(error.message) ? 'The corrections inbox is being set up. Please try again in a little while.' : error.message);
  }
  async listCorrections() { return this.ok(await this.sb.from('correction_requests').select('*').order('created_at', { ascending: false }).limit(200)) || []; }
  async setCorrectionStatus(id, status, note) {
    this.ok(await this.sb.from('correction_requests').update({ status, admin_note: note || null, handled_by: this.uid, handled_at: new Date().toISOString() }).eq('id', id));
  }
  // ---- analytics (first-party counts; no user id) and the admin summary
  // Twysted Passport "Suggest a place" review queue (migration 20261121_passport.sql). Admin-only by RLS; no submitter ids are read.
  async passportReady() { if (this._pp === undefined) { const r = await this.sb.from('app_settings').select('value').eq('key', 'passport_enabled').maybeSingle(); this._pp = !r.error && r.data?.value === 'true'; } return this._pp; }
  async listPlaceSuggestions() { return this.ok(await this.sb.from('place_suggestions').select('id,created_at,lat,lon,name,story,source_url,public_road,place_id,status,admin_note,reviewed_at').order('created_at', { ascending: false }).limit(300)) || []; }
  async reviewPlaceSuggestion(id, decision, note) { return this.ok(await this.sb.rpc('review_place_suggestion', { p_id: id, p_decision: decision, p_note: note || null })); }
  async trailsStaff() { const r = await this.sb.rpc('trails_staff'); if (r.error) return false; return r.data === true; }
  async staffTrailCounts() { return this.ok(await this.sb.rpc('staff_trail_submission_counts')) || {}; }
  async listTrailSubmissions(status = 'pending') { return this.ok(await this.sb.rpc('staff_trail_submissions', { p_status: status })) || []; }
  async listTrailClaims(status = 'pending') { return this.ok(await this.sb.rpc('staff_trail_claims', { p_status: status })) || []; }
  async reviewTrailSubmission(id, action, fields = {}) {
    return this.ok(await this.sb.rpc('staff_review_trail_submission', {
      p_id: id, p_action: action,
      p_name: fields.name ?? null, p_address: fields.address ?? null, p_town: fields.town ?? null, p_state: fields.state ?? null,
      p_category: fields.category ?? null, p_note: fields.note ?? null, p_website: fields.website ?? null, p_group_name: fields.group_name ?? null,
      p_lat: fields.lat != null && fields.lat !== '' ? Number(fields.lat) : null,
      p_lon: fields.lon != null && fields.lon !== '' ? Number(fields.lon) : null,
      p_reason: fields.reason ?? null,
    }));
  }
  async reviewTrailClaim(id, action, fields = {}) {
    return this.ok(await this.sb.rpc('staff_review_trail_claim', {
      p_id: id, p_action: action, p_staff_email: fields.staff_email ?? null, p_reason: fields.reason ?? null,
    }));
  }
  async logEvent(event, ref) { const { error } = await this.sb.from('analytics_events').insert({ event, ref: ref || '' }); if (error) throw new Error(error.message); }
  async analyticsSummary(days) { return this.ok(await this.sb.rpc('analytics_summary', { p_days: days })) || []; }
  // ---- synced saves / reading log / finds (one JSON document per account, RLS owner-only)
  async getUserState() { if (!this.uid) return null; const r = await this.sb.from('user_state').select('data,updated_at').eq('user_id', this.uid).maybeSingle(); if (r.error) throw new Error(r.error.message); return r.data; }
  async putUserState(data) { if (!this.uid) return; const r = await this.sb.from('user_state').upsert({ user_id: this.uid, data, updated_at: new Date().toISOString() }); if (r.error) throw new Error(r.error.message); }
  async listUnlockRequests(status = 'pending') { return this.ok(await this.sb.rpc('list_unlock_requests', { p_status: status })) || []; }
  async confirmUnlockRequest(id) { return this.ok(await this.sb.rpc('confirm_unlock_request', { rid: id })); }
  async rejectUnlockRequest(id, note) { this.ok(await this.sb.rpc('reject_unlock_request', { rid: id, p_note: note || null })); }
  async _checkout(body) {
    this.need();
    const { data, error } = await this.sb.functions.invoke('create-checkout', { body });
    if (error) throw new Error(error.message);
    if (data?.already) return { unlocked: true, active: true };
    return { redirect: data.url };
  }

  // Research dossiers: RLS returns the row to everyone for public venues (place_is_free),
  // and to admins/moderators for the rest (public.dossier_access()). Paid research_places stay gated.
  async getDossier(id) {
    const r = this.ok(await this.sb.from('place_dossiers').select('doc, is_public_venue').eq('id', id).maybeSingle());
    return r?.doc || null;
  }
  async getFullFile(listingId) {
    // Anon can read listing_full when place_is_free (public venues, or free_mode). Otherwise an unlock or staff.
    const f = this.ok(await this.sb.from('listing_full').select('*').eq('listing_id', listingId).maybeSingle());
    if (!f) return null;
    let community = [];
    try {
      community = await this._withUrls(await this._okAuthor(() => this.sb.from('submissions').select(`*, ${this._author('submissions')}`)
        .eq('listing_id', listingId).eq('status', 'approved').order('created_at', { ascending: false })));
    } catch { community = []; }
    return { ...fullFromRow(f, feed.byId.get(listingId)), community };
  }
  // Staff only (RPC enforces is_admin() or is_moderator()). Upserts listing_full, including Archive ids.
  async saveFullFile(listingId, fields) {
    this.need();
    const f = this.ok(await this.sb.rpc('staff_upsert_listing_full', {
      p_listing_id: listingId,
      p_story: fields.story ?? '',
      p_history: fields.history ?? '',
      p_timeline: fields.timeline ?? [],
      p_lore: fields.lore ?? '',
      p_citations: fields.citations ?? '',
      p_sources: fields.sources ?? [],
      p_ownership_chain: fields.ownership_chain ?? '',
      p_story_fields: fields.story_fields ?? {},
      p_dossier_md: fields.dossier_md ?? '',
    }));
    if (!f) throw new Error('The Scroll was not saved.');
    return fullFromRow(f, feed.byId.get(listingId));
  }
  async fileCounts(listingId) { return this.ok(await this.sb.rpc('file_counts', { lid: listingId })); }
  async samplePhotos(listingId) {
    return this._withUrls(await this._okAuthor(() => this.sb.from('submissions').select(`*, ${this._author('submissions')}`)
      .eq('listing_id', listingId).eq('status', 'approved').eq('is_sample', true)));
  }
  async _withUrls(rows) {
    for (const r of rows) if (r.storage_path) {
      const { data } = await this.sb.storage.from(BUCKET).createSignedUrl(r.storage_path, 3600);
      if (data) r.payload = { ...r.payload, data_url: data.signedUrl };
    }
    return rows;
  }

  // ---- DATA: submissions (always inserted 'pending'; RLS rejects anything else)
  async createSubmission({ kind, listing_id, payload, rights_confirmed, file, extra }) {
    this.need();
    let storage_path = null;
    if (file) {
      storage_path = `${this.uid}/${crypto.randomUUID()}-${String(file.name || 'file').replace(/[^\w.-]+/g, '_')}`;
      this.ok(await this.sb.storage.from(BUCKET).upload(storage_path, file, { contentType: file.type || 'image/jpeg' }));
      payload = { ...payload }; delete payload.data_url;
    }
    const row = { kind, listing_id: listing_id || null, author_id: this.uid, payload, rights_confirmed: !!rights_confirmed, storage_path };
    if (extra && extra.field_capture) {
      const withExtra = { ...row, field_capture: true };
      if (extra.capture_id) withExtra.capture_id = extra.capture_id;
      if (extra.captured_at) withExtra.captured_at = extra.captured_at;
      if (Number.isFinite(+extra.capture_lat)) withExtra.capture_lat = +extra.capture_lat;
      if (Number.isFinite(+extra.capture_lon)) withExtra.capture_lon = +extra.capture_lon;
      const r = await this.sb.from('submissions').insert(withExtra).select().single();
      if (!r.error) return r.data;
      if (!/column|schema cache|field_capture|capture_/i.test(r.error.message)) throw new Error(r.error.message);
    }
    return this.ok(await this.sb.from('submissions').insert(row).select().single());
  }
  async listFieldReports(listingId) {
    if (!listingId) return [];
    const r = await this.sb.rpc('field_reports', { lid: listingId });
    if (r.error) {
      // Migration not run yet: fall back to preview-sample photos the caller can already read.
      const rows = await this.samplePhotos(listingId).catch(() => []);
      return rows.map((s) => ({
        id: s.id, kind: s.kind, title: s.payload?.title, caption: s.payload?.caption || s.payload?.text,
        credit: s.payload?.credit || s.author?.display_name || s.author?.handle, storage_path: s.storage_path,
        captured_at: s.payload?.captured_at, created_at: s.created_at, data_url: s.payload?.data_url,
      }));
    }
    return this._withUrls((r.data || []).map((x) => ({ ...x, payload: { data_url: null } })));
  }
  async fieldReportCovers() {
    const r = await this.sb.rpc('field_report_covers');
    let rows;
    if (r.error) {
      const fb = await this._okAuthor(() => this.sb.from('submissions').select(`listing_id, storage_path, payload, created_at, ${this._author('submissions')}`)
        .eq('status', 'approved').eq('is_sample', true).eq('kind', 'photo').not('listing_id', 'is', null).order('created_at').limit(2000));
      rows = (fb || []).filter((s) => s.storage_path && s.payload?.priv !== true && s.payload?.priv !== 'true')
        .map((s) => ({ listing_id: s.listing_id, storage_path: s.storage_path, credit: s.payload?.credit || s.author?.display_name || s.author?.handle, title: s.payload?.title, created_at: s.created_at }));
    } else rows = r.data || [];
    const seen = new Set(), out = [];
    for (const row of rows) {
      if (!row.listing_id || !row.storage_path || seen.has(row.listing_id)) continue;
      seen.add(row.listing_id);
      const { data } = await this.sb.storage.from(BUCKET).createSignedUrl(row.storage_path, 3600);
      if (data?.signedUrl) out.push({ listing_id: row.listing_id, src: data.signedUrl, credit: row.credit, title: row.title });
    }
    return out;
  }
  async listMySubmissions() {
    if (!this.uid) return [];
    return this.ok(await this.sb.from('submissions').select('*').eq('author_id', this.uid).order('created_at', { ascending: false }));
  }

  // ---- Community photos (kind 'community_photo'): public once approved, no unlock needed, never a location.
  async _signPaths(rows) {
    const paths = rows.map((r) => r.storage_path).filter(Boolean);
    if (!paths.length) return rows;
    const { data } = await this.sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
    const m = new Map((data || []).map((x) => [x.path, x.signedUrl]));
    return rows.map((r) => ({ ...r, src: m.get(r.storage_path) || '' }));
  }
  async listCommunityPhotos(lid) {
    if (!lid) return { approved: [], mine: [] };
    const r = await this.sb.rpc('community_photos', { lid });
    const approved = r.error ? [] : await this._signPaths(r.data || []);
    let mine = [];
    if (this.uid) {
      const q = await this.sb.from('submissions').select('id, payload, storage_path, status, mod_note, created_at')
        .eq('author_id', this.uid).eq('kind', 'community_photo').eq('listing_id', lid).in('status', ['pending', 'rejected']).order('created_at', { ascending: false });
      if (!q.error) mine = await this._signPaths((q.data || []).map((x) => ({ ...x, caption: x.payload?.caption, year_visited: x.payload?.year_visited, credit: 'you' })));
    }
    return { approved, mine };
  }
  async communityPhotoCounts() {
    const r = await this.sb.rpc('community_photo_counts');
    if (r.error) return new Map();
    return new Map((r.data || []).map((x) => [x.listing_id, Number(x.n) || 0]));
  }
  async createCommunityPhoto({ listing_id, file, caption, year_visited }) {
    this.need();
    if (!listing_id || !file) throw new Error('Missing photo or place');
    const path = `${this.uid}/community/${crypto.randomUUID()}.jpg`;
    this.ok(await this.sb.storage.from(BUCKET).upload(path, file, { contentType: 'image/jpeg', upsert: false }));
    const payload = { caption: String(caption || '').trim().slice(0, 500) };
    if (year_visited) payload.year_visited = String(year_visited);
    const r = await this.sb.from('submissions').insert({ kind: 'community_photo', listing_id, author_id: this.uid, payload, rights_confirmed: true, storage_path: path }).select('id').single();
    if (r.error) { await this.sb.storage.from(BUCKET).remove([path]).catch(() => {}); throw new Error(r.error.message); }
    return r.data;
  }

  // ---- SOCIAL (a): comments. RLS: approved, or your own, or moderator.
  async listComments(listingId) {
    const rows = await this._okAuthor(() => this.sb.from('comments').select(`*, ${this._author('comments')}`).eq('listing_id', listingId)
      .in('status', ['approved', 'pending']).order('created_at'));
    return rows.filter((c) => c.status === 'approved' || c.user_id === this.uid);
  }
  async createComment({ listing_id, body, parent_id = null }) {
    this.need();
    return this.ok(await this.sb.from('comments').insert({ listing_id: listing_id || '', user_id: this.uid, body, parent_id }).select().single());
  }
  // ---- SOCIAL (b): the one general board
  async listBoard() {
    const rows = (await this._okAuthor(() => this.sb.from('board_posts').select(`*, ${this._author('board_posts')}`).in('status', ['approved', 'pending']).order('created_at')))
      .filter((b) => b.status === 'approved' || b.user_id === this.uid);
    return rows.filter((r) => !r.parent_id).reverse().map((p) => ({ ...p, replies: rows.filter((r) => r.parent_id === p.id) }));
  }
  async createBoardPost({ title = '', body, parent_id = null }) {
    this.need();
    return this.ok(await this.sb.from('board_posts').insert({ title: parent_id ? '' : title, body, parent_id, user_id: this.uid }).select().single());
  }

  // ---- safety + moderation
  // No .select() after insert: reporters can't read reports back (moderators only).
  async report({ target_type, target_id, reason, details }) {
    this.need();
    this.ok(await this.sb.from('reports').insert({ target_type, target_id: String(target_id), reason, details: String(details || '').slice(0, 1000), reporter_id: this.uid }));
    return { ok: true };
  }
  async listQueue() {
    const pend = (t) => this._okAuthor(() => this.sb.from(t).select(`*, ${this._author(t)}`).eq('status', 'pending').order('created_at'));
    const [s, c, board, r] = await Promise.all([pend('submissions'), pend('comments'), pend('board_posts'),
      this.sb.from('reports').select('*').eq('status', 'open').order('created_at')]);
    const parents = board.filter((x) => x.parent_id).map((x) => x.parent_id);
    const pmap = new Map();
    if (parents.length) for (const p of this.ok(await this.sb.from('board_posts').select('id, title').in('id', [...new Set(parents)]))) pmap.set(p.id, p);
    const reports = this.ok(r);
    for (const rep of reports) {
      const t = { comment: 'comments', board_post: 'board_posts', submission: 'submissions' }[rep.target_type];
      if (t) rep.target = (await this._okAuthor(() => this.sb.from(t).select(`*, ${this._author(t)}`).eq('id', rep.target_id).maybeSingle())) || null;
    }
    return { submissions: await this._withUrls(s), comments: c,
      board: board.map((x) => ({ ...x, parent: x.parent_id ? pmap.get(x.parent_id) || null : null })), reports };
  }
  // Staff-only pending counts for the Moderate badge (migration 20261127_mod_dashboard.sql). Counts only. null if unavailable.
  async modCounts() {
    const { data, error } = await this.sb.rpc('mod_pending_counts');
    if (error) { console.warn('mod_pending_counts unavailable', error.message); return null; }
    return data || null;
  }
  // Per-listing "Updated" signal: rpc returns listing_id, kinds, last_approved_at only (no content).
  async recentUpdates(days = 7) {
    const { data, error } = await this.sb.rpc('recent_listing_updates', { days });
    if (error) { console.warn('recent_listing_updates unavailable', error.message); return []; }
    return data || [];
  }
  // Watermark (2026-12-25): bake the Twysted Deeds passport stamp into a photo before it is approved.
  // The stamped copy is stored beside the original as <name>-tdwm.jpg and the submission points at it;
  // the original file is kept. Returns 'done' | 'already' | 'skipped'.
  async watermarkSubmission(id) {
    this.need();
    const row = this.ok(await this.sb.from('submissions').select('id, kind, storage_path, status').eq('id', id).maybeSingle());
    if (!row || !row.storage_path || !['photo', 'community_photo'].includes(row.kind)) return 'skipped';
    if (/-tdwm\.jpe?g$/i.test(row.storage_path)) return 'already';
    const { watermarkBlob, watermarkedPath } = await import('../watermark.js');
    const dl = await this.sb.storage.from(BUCKET).download(row.storage_path);
    if (dl.error) throw new Error(dl.error.message);
    const stamped = await watermarkBlob(dl.data);
    const dest = watermarkedPath(row.storage_path);
    const up = await this.sb.storage.from(BUCKET).upload(dest, stamped, { contentType: 'image/jpeg', upsert: true });
    if (up.error) throw new Error(up.error.message);
    const upd = this.ok(await this.sb.from('submissions').update({ storage_path: dest }).eq('id', id).select('id'));
    if (!upd?.length) throw new Error('Not allowed to update that photo');
    return 'done';
  }

  // approved_at / moderated_by / moderated_at are set by the database trigger.
  async moderate(table, id, decision, note = '', opts = {}) {
    const patch = { status: decision, mod_note: note || null };
    if (table === 'submissions') patch.is_sample = decision === 'approved' && !!opts.is_sample;
    const rows = this.ok(await this.sb.from(table).update(patch).eq('id', id).select('id'));
    if (!rows?.length) throw new Error('Not allowed, or that item is gone');
  }
  // Recent approved contributions for the Keeper's Desk "Used in a Scroll" action.
  async listApprovedContributions() {
    return this._withUrls(await this._okAuthor(() => this.sb.from('submissions')
      .select(`*, ${this._author('submissions')}`)
      .eq('status', 'approved')
      .order('approved_at', { ascending: false })
      .limit(40)));
  }
  async useInScroll(id) {
    const r = await this.sb.rpc('staff_use_in_scroll', { p_id: id });
    if (r.error) throw new Error(r.error.message || 'Could not mark this as used in a Scroll');
  }
  async resolveReport(id, action) {
    const r = this.ok(await this.sb.from('reports').select('*').eq('id', id).single());
    const t = { comment: 'comments', board_post: 'board_posts', submission: 'submissions' }[r.target_type];
    if (action === 'removed' && t) await this.moderate(t, r.target_id, 'removed', 'Removed after report');
    this.ok(await this.sb.from('reports').update({ status: action, resolved_by: this.uid, resolved_at: new Date().toISOString() }).eq('id', id));
  }
  async commentCounts() {
    const rows = this.ok(await this.sb.rpc('comment_counts'));
    return Object.fromEntries(rows.map((r) => [r.listing_id, Number(r.n)]));
  }
}
