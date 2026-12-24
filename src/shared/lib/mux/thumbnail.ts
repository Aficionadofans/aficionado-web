const DEFAULT_THUMBNAIL_WIDTH = 400
const MAX_THUMBNAIL_WIDTH = 1920

/**
 * Clamps thumbnail width parameters to a safe positive integer range (1–1920px).
 */
export function normalizeThumbnailWidth(rawWidth?: string | number | null): number {
  const parsed =
    typeof rawWidth === 'number' ? rawWidth : Number(rawWidth ?? DEFAULT_THUMBNAIL_WIDTH)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_THUMBNAIL_WIDTH
  }
  return Math.min(MAX_THUMBNAIL_WIDTH, Math.round(parsed))
}

/**
 * Builds an unsigned Mux thumbnail CDN URL for assets with a public playback policy.
 */
export function buildPublicMuxThumbnailUrl(playbackId: string, width?: number): string {
  const safeWidth = normalizeThumbnailWidth(width)
  return `https://image.mux.com/${encodeURIComponent(playbackId)}/thumbnail.jpg?width=${safeWidth}`
}

/**
 * Resolves a thumbnail image URL for a Mux video:
 * - Public videos bypass `/api/mux/thumbnail` signing because Mux rejects `?token=` on public playback IDs.
 * - Gated (`subscriber` / `ppv`) or unknown-visibility videos route through `/api/mux/thumbnail`.
 */
export function getMuxThumbnailUrl(opts: {
  playbackId?: string | null
  contentId?: string | null
  visibility?: string | null
  width?: number
}): string | null {
  if (!opts.playbackId) return null
  const safeWidth = normalizeThumbnailWidth(opts.width)

  if (opts.visibility === 'public') {
    return buildPublicMuxThumbnailUrl(opts.playbackId, safeWidth)
  }

  const params = new URLSearchParams({
    playbackId: opts.playbackId,
    width: String(safeWidth),
  })
  if (opts.contentId) {
    params.set('contentId', opts.contentId)
  }
  return `/api/mux/thumbnail?${params.toString()}`
}
