// Live-map Share buttons (t432u): listing cards and Trails stops share their /s/<slug>/ link.
import { sharePlace } from '../js/share.js';
const api = () => window.__tdLiveApi;
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-share-place]');
  if (!b) return;
  e.preventDefault();
  const name = b.dataset.shareName || '';
  const how = await sharePlace({ id: b.dataset.sharePlace, name });
  if (how === 'copied' && api() && api().toast) api().toast('Copied the link to ' + (name || 'this place') + '.');
});
