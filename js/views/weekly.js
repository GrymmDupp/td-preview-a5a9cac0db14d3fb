import { cardHtml, load, intro, originCopy, esc } from '../weekly.js';

export async function weekly(ctx) {
  const data = await load({ feed: ctx.feed });
  const picks = (data && data.picks) || [];
  return `
  <div class="page-head tdwk-page-head">
    <p class="tdwk-kicker">This week’s drive</p>
    <h1>Something strange near you</h1>
    <p class="muted">${esc(intro(data))}</p>
  </div>
  <div class="tdwk tdwk-page">
    ${picks.length ? `<div class="tdwk-grid">${picks.map((p) => cardHtml(p)).join('')}</div>` : `<p class="muted">Nothing strange enough to feature ${esc(originCopy(data))} this week. Try setting a home town in <a href="#/account?at=prefs">Account</a>, or look again Monday.</p>`}
    <p class="tdwk-note">These are real places from the files of Gussy &amp; Grymm: Trails stops, Archive entries, cemeteries, and public buildings for sale. Private homes are never singled out with a location. The list holds until Monday (America/Detroit).</p>
    <p class="small muted">Set your usual area in <a href="#/account?at=prefs">Account</a> if you want the week’s strange closer to home. On the live map, <a href="live/">Start</a> and go when you are out.</p>
  </div>`;
}
