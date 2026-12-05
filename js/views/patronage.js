// Patronage (#/patronage): every paid thing in one Victorian price list. All numbers and Payment Link URLs come
// from js/pricing.js. A product with no Payment Link yet shows a quiet "Opening soon" plate, never a dead button.
import { html, raw } from '../util.js';
import { CONFIG } from '../config.js';
import { rule } from '../tome.js';
import { PRICING, product, money, founderOn, founderRemaining, linkNow, isOpen, withReference, freeMode } from '../pricing.js';

const plate = (id, { lead = false, extra = '', cta = '' } = {}) => {
  const p = product(id), fOn = founderOn(id), now = fOn ? p.founder.price : p.price, rem = founderRemaining(id);
  const open = isOpen(id);
  return html`<article class="pt-card ${lead ? 'lead' : ''}" data-product="${id}">
    ${lead ? html`<p class="pt-ribbon">The better bargain</p>` : ''}
    <h3>${p.name.replace(/^Research pack: /, '').replace(/^Membership, /, '')}</h3>
    <p class="pt-price"><b>${money(now)}</b>${fOn ? html` <s>${money(p.price)}</s>` : ''} <span class="pt-per">${p.per || ''}</span></p>
    ${fOn ? html`<p class="pt-founder">Founder price: ${p.founder.note}${rem != null ? html` · <b>${rem}</b> left` : ''}</p>` : ''}
    ${extra}
    ${cta || (open ? buyLink(id) : html`<p class="pt-soon"><span class="soon">Opening soon</span></p>`)}
  </article>`;
};

// Opens the Stripe Payment Link in a new tab. Fulfilment for these is by hand until their checks are wired in (see _build/STRIPE_LINKS_TODO.md).
const buyLink = (id) => html`<a class="btn" data-pricing-click="${id}" href="${linkNow(id)}" target="_blank" rel="noopener">Buy · ${money(founderOn(id) ? product(id).founder.price : product(id).price)}</a>`;

export async function patronage(ctx) {
  if (freeMode()) {
    return html`<section class="pt-hero">
      <p class="research-kicker">The archive is open</p>
      <h1>Everything is open while we test</h1>
      <p class="pt-lede">Scrolls, dossiers and research files are free during this testing period, while we take community contributions. No payment is taken. You can still commission a research file; staff review each request before work begins, and there is no deposit or checkout step.</p>
      ${raw(rule('pt-rule'))}
    </section>
    <p><a class="btn" href="#/browse">Browse the listings</a> <a class="btn ghost" href="#/research">Request a research file</a> <a class="btn ghost" href="#/contribute">Contribute</a></p>
    <p class="small muted pt-foot">Twisted Deeds, a Twisted History Tours production · Horton, Michigan.</p>`;
  }
  const u = product('unlock');
  const unlockCta = html`<a class="btn" href="#/browse" data-pricing-click="unlock_browse">Choose a file to unlock</a>`;
  return html`<section class="pt-hero">
    <p class="research-kicker">The patron's ledger</p>
    <h1>Fund the Dig Into Houses With a Past</h1>
    <p class="pt-lede">Your patronage keeps the TwistedDeeds archive growing—backing county-level record pulls, live-listing vetting, and documented dark-history investigations.</p>
    ${raw(rule('pt-rule'))}
  </section>

  <section class="pt-sec"><h2>Patronage tiers</h2>
    <p class="muted">Ongoing archival research, live-listing verification and field investigations by Gussy &amp; Grymm of Twisted History Tours.</p>
    <div class="pt-grid">
      <article class="pt-card lead" data-tier="archive_reader">
        <h3>Archive Reader ($5/mo)</h3>
        <p class="small">Full access to all gated property dossiers, complete dark-history grading breakdowns, historical timelines, and member archive notes.</p>
        ${isOpen('member_month') ? html`<a class="btn" data-pricing-click="member_month" href="${linkNow('member_month')}" target="_blank" rel="noopener">Become an Archive Reader</a>` : html`<p class="pt-soon"><span class="soon">Opening soon</span></p>`}
      </article>
      <article class="pt-card" data-tier="field_backer">
        <h3>Field Backer</h3>
        <p class="small">Everything in Archive Reader, plus early access to newly logged properties, behind-the-scenes research notes from Gussy &amp; Grymm, and priority weight on community archive requests.</p>
        <p class="pt-soon"><span class="soon">Opening soon</span></p>
      </article>
    </div>
  </section>

  <section class="pt-sec"><h2>The full file</h2>
    <p class="muted">Prefer a single file? The complete story, sources, and the confirmed-versus-reported notes for one listing. One payment, yours for good on every device.</p>
    <div class="pt-grid one">${plate('unlock', { cta: unlockCta, extra: founderOn('unlock') ? html`<p class="small muted">${money(u.price)} once the first ${u.founder.limit} unlocks have sold.</p>` : '' })}</div>
  </section>

  <section class="pt-sec"><h2>Research Files</h2>
    <p class="muted">Name an address and we go into the public record for you: deeds, tax roll, permits, newspapers, old maps. A cited PDF, every finding marked <i>Confirmed</i>, <i>Reported</i> or <i>Not found</i>. Public sources only, never contact with owners or residents.</p>
    <div class="pt-grid">
      ${plate('pack_record', { extra: html`<p class="small">Ownership chain, tax and assessment, permits and violations, a news search, maps and imagery, and a short cited summary.</p>`, cta: html`<a class="btn" href="#/research" data-pricing-click="pack_record">Commission a Record</a>` })}
      ${plate('pack_dossier', { extra: html`<p class="small">Everything in Record, plus a full narrative history, an incident and public-safety search, historic maps, a people-of-the-house timeline and a long PDF.</p>`, cta: html`<a class="btn" href="#/research" data-pricing-click="pack_dossier">Commission a Dossier</a>` })}
      ${plate('rush', { extra: html`<p class="small">Moves either pack to the front of the line: 72 hours.</p>`, cta: html`<p class="pt-soon small muted">Say you want it rushed in your questions on the request form; we confirm the price by email.</p>` })}
    </div>
    <p class="small muted pt-foot">Requests are taken now. We email you to confirm the price and the turnaround, and send the payment link, before any work begins. ${isOpen('pack_record') ? '' : 'Online payment is not open yet; we send a secure Stripe link by email. '}A Research File is not a consumer report, a title search, an inspection or legal advice. <a href="#/refunds">Refunds</a> · <a href="#/terms">Terms</a>.</p>
  </section>

  ${CONFIG.show?.giftsAndDrives || isOpen('gift') || isOpen('drive_jackson') ? html`<section class="pt-sec"><h2>Gifts and drive packs</h2>
    <div class="pt-grid">
      ${plate('gift', { extra: html`<p class="small">A year of membership, sent as a printable library-card certificate. It does not renew by itself.</p>` })}
      ${plate('drive_jackson', { extra: html`<p class="small">A printable map, route and stop list for one city. Free for members.</p>` })}
    </div>
  </section>` : ''}

  <p class="small muted pt-foot">Prices in US dollars. Payments are taken by Stripe; we never see or store your card. Read the <a href="#/refunds">refund policy</a> and the <a href="#/terms">terms</a>. Twisted Deeds, a Twisted History Tours production · Horton, Michigan.</p>
  <p class="small muted pt-foot pt-scope">Patronage supports historical research and storytelling. It is not licensed real-estate brokerage or legal title services.</p>`;
}
