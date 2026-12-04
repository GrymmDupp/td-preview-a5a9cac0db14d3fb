// City photo albums (t369u): the PUBLIC index of Gussy & Grymm's other photos per city (data/albums.json).
// Photos are self-hosted webp (EXIF stripped); faces, plates and private homes are cropped or left out before publishing.
let idx = null, loading = null;
export const loadAlbums = () => (loading ||= fetch('data/albums.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { albums: [] })).catch(() => ({ albums: [] })).then((j) => (idx = j)));
export const albumBySlug = (s) => (idx?.albums || []).find((a) => a.slug === s) || null;
export const albumForDossier = (id) => (idx?.albums || []).find((a) => (a.dossiers || []).includes(id)) || null;
