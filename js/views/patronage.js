// Patronage (#/patronage): funding ongoing archival research, live-listing verification, and field investigations.
// Tone: atmospheric, grounded, dark-academia / archival historian. Plainspoken, no hype, no real-estate/legal advice claims.
import { html, raw } from '../util.js';
import { rule } from '../tome.js';

export async function patronage(ctx) {
  return html`<section class="pt-hero">
    <p class="research-kicker">Twisted History Tours · Horton, Michigan</p>
    <h1>Fund the Dig Into Houses With a Past</h1>
    <p class="pt-lede">Your patronage keeps the TwistedDeeds archive growing—backing county-level record pulls, live-listing vetting, and documented dark-history investigations by Grymm & Gussy.</p>
    ${raw(rule('pt-rule'))}
  </section>

  <section class="pt-sec">
    <h2>Patronage Tiers</h2>
    <div class="pt-grid">
      <article class="pt-card lead">
        <p class="pt-ribbon">Archive access</p>
        <h3>Archive Reader</h3>
        <p class="pt-price"><b>$5</b> <span class="pt-per">/ month</span></p>
        <ul class="pt-perks">
          <li>Full access to all gated property dossiers</li>
          <li>Complete Triple D breakdowns (Death, Diseased, Divorced)</li>
          <li>Historical timelines and member archive notes</li>
        </ul>
        <p class="pt-soon"><a class="btn" href="#/account">Join as Archive Reader</a></p>
      </article>
      <article class="pt-card">
        <h3>Field Backer</h3>
        <p class="pt-price"><b>Contact</b> <span class="pt-per">for details</span></p>
        <ul class="pt-perks">
          <li>Everything in Archive Reader</li>
          <li>Early access to newly logged properties</li>
          <li>Behind-the-scenes research notes from Grymm & Gussy</li>
          <li>Priority weight on community archive requests</li>
        </ul>
        <p class="pt-soon"><a class="btn ghost" href="#/account">Become a Field Backer</a></p>
      </article>
    </div>
  </section>

  <section class="pt-sec prose">
    <h2>What patronage supports</h2>
    <p>County-level public record pulls. Live-listing verification against current market data. Documented field investigations into properties with a verifiable past. The work of keeping the Triple D archival grading honest and cited.</p>
    <p class="small muted">Patronage supports historical research and storytelling by Twisted History Tours. It is not a licensed real-estate brokerage, property appraisal, or legal title service.</p>
  </section>

  <p class="small muted pt-foot">TwistedDeeds — where the past has a presence. A Twisted History Tours production · Horton, Michigan. See also <a href="#/terms">Terms</a> · <a href="#/refunds">Refunds</a>.</p>`;
}
