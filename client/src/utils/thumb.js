const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

/**
 * Normalizes track thumbnail URLs:
 * - Rewrites legacy `http://localhost:3001/api/thumbnail?...` entries saved in localStorage
 *   to relative `/api/thumbnail?...` (or `${API_BASE}/api/thumbnail?...`).
 * - Leaves already-relative `/api/thumbnail?...` paths intact.
 */
export function normalizeThumbUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('/api/thumbnail')) {
    return `${API_BASE}${url}`;
  }
  const legacyMatch = url.match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/api\/thumbnail\?.*)$/i);
  if (legacyMatch) {
    return `${API_BASE}${legacyMatch[1]}`;
  }
  return url;
}

/**
 * Ensures an image URL is routed through the same-origin proxy for canvas pixel reads.
 */
export function proxiedCanvasThumbUrl(url) {
  const normalized = normalizeThumbUrl(url);
  if (!normalized) return '';
  if (normalized.startsWith(`${API_BASE}/api/thumbnail`) || normalized.startsWith('/api/thumbnail')) {
    return normalized;
  }
  return `${API_BASE}/api/thumbnail?url=${encodeURIComponent(normalized)}`;
}

export function normalizeTrack(track) {
  if (!track || typeof track !== 'object') return track;
  const thumb = normalizeThumbUrl(track.thumbnail);
  if (thumb === track.thumbnail) return track;
  return { ...track, thumbnail: thumb };
}
