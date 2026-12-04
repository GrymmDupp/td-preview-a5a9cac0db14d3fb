// Places Gussy & Grymm have walked (public index: data/visited.json).
// Years only, from their own photos and wax photo seals. The seal crest
// (seal_logo) defaults to assets/logo-shield.png and can be swapped in the JSON
// when Grymm picks the final mark. No first-to-find, no private addresses.
let idx = null, loading = null;

export const loadVisited = () => (loading ||= fetch('data/visited.json', { cache: 'no-cache' })
  .then((r) => (r.ok ? r.json() : { places: {} }))
  .catch(() => ({ places: {} }))
  .then((j) => (idx = j)));

export const DEFAULT_VISITED_SEAL_LOGO = 'assets/logo-shield.png';

export function visitedSealLogo() {
  return (idx && idx.seal_logo) || DEFAULT_VISITED_SEAL_LOGO;
}

// { years, sealLogo } or null. Safe to call before loadVisited resolves (returns null).
export function visitFor(id) {
  const row = idx && id ? idx.places?.[id] : null;
  if (!row) return null;
  return { years: row.years || '', sealLogo: row.seal_logo || visitedSealLogo() };
}
