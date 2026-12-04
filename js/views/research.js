// Commission a TwistedDeeds Research File (#/research).
// Historical and archival research only — not a formal legal title search, property appraisal, or real-estate advisory opinion.
import { html, raw, ago, esc, fmtDate } from '../util.js';
import { scrollShell, wordmark, rule } from '../tome.js';

export const RESEARCH_STATUS = {
  requested: 'Requested', paid: 'Paid', in_progress: 'In progress', delivered: 'Delivered', declined: 'Declined',
};

const SECTIONS = [
  ['Public & archival record review', 'Historical ownership threads, local news/public notices, and documented town lore where verifiable.'],
  ['Triple D evaluation notes', 'Death, Diseased, Divorced archival grading with supporting documentation.'],
  ['Formatted source citations', 'Clear references to public records and published material so the trail can be followed.'],
];

function requestForm(ctx) {
  if (!ctx.me) return html`<div class="rf-signin"><p>Sign in to commission a file. Your requests stay private to your account.</p>
    <button class="btn" data-signin>Sign in</button></div>`;
  return html`<form class="form rf-form" data-research>
    <label>Property Street Address, City/Town, County, and State <span class="req">*</span>
      <input name="address" required minlength="8" maxlength="400" autocomplete="off"
        placeholder="e.g. 123 Main St, Horton, Jackson County, MI"></label>
    <label>Historic or Local Building Name <span class="muted">(optional)</span>
      <input name="building_name" maxlength="200" autocomplete="off" placeholder="If the property has a known historic name"></label>
    <label>Why are you researching this property? <span class="req">*</span>
      <select name="reason" required>
        <option value="">Select…</option>
        <option value="listing">Active real estate listing</option>
        <option value="owner">Current owner or family property</option>
        <option value="curiosity">Local history curiosity</option>
        <option value="other">Other</option>
      </select></label>
    <label>Specific questions, dates, or rumors you want checked
      <textarea name="purpose" rows="4" maxlength="1500" placeholder="Any particular events, years, or claims you’d like the file to examine"></textarea></label>
    <label>Email address for file delivery <span class="req">*</span>
      <input name="email" type="email" required autocomplete="email" placeholder="Where to send the completed dossier"></label>
    <p class="small expectations">Archival depth varies by county, era, and surviving records. We report what the documentation supports without embellishment. By submitting, you acknowledge our <a href="#/terms">Terms</a> and <a href="#/refunds">Refunds</a> policies.</p>
    <button class="btn">Submit research request</button>
  </form>`;
}

export async function research(ctx) {
  const mine = ctx.me && ctx.be.myResearchRequests ? await ctx.be.myResearchRequests().catch(() => []) : [];
  return html`<section class="hero research-hero">
    <div>
      <p class="research-kicker">Twisted History Tours · Horton, Michigan</p>
      <h1>Commission a TwistedDeeds Research File</h1>
      <div class="hero-intro">
        <p>Have us dig into the documented history of a specific house, building, or active listing. We pull available public records, historical press mentions, and ownership threads into a structured TwistedDeeds dossier.</p>
      </div>
    </div>
  </section>
  <div class="rf-grid">
    <section class="rf-col">
      <h2>What’s Included</h2>
      <ul class="rf-sections">
        <li><b>Public & archival record review</b><span>Historical ownership threads, local news/public notices, and documented town lore where verifiable.</span></li>
        <li><b>Triple D evaluation notes and formatted source citations</b><span>Clear archival grading and references you can follow.</span></li>
      </ul>
      <p class="small muted">This is historical and archival research—not a formal legal title search, property appraisal, or real-estate advisory opinion.</p>
    </section>
    <section class="rf-col">
      <h2>Request a file</h2>
      ${requestForm(ctx)}
    </section>
  </div>
  <section class="prose rf-terms" id="research-terms">
    <h2>Scope and boundaries</h2>
    <ul>
      <li><b>Public sources only.</b> Government records, libraries, archives, and the press. No private databases and no contact with owners or occupants.</li>
      <li><b>Historical documentation.</b> We report what the surviving records support. Gaps are noted as such.</li>
      <li><b>Not professional services.</b> This file is not a title opinion, appraisal, inspection, or legal advice.</li>
      <li>By submitting you acknowledge the <a href="#/terms">Terms</a> and <a href="#/refunds">Refunds</a> policies.</li>
    </ul>
  </section>`;
}
