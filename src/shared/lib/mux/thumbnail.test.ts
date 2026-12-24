import { describe, expect, it } from 'vitest'
import {
  buildPublicMuxThumbnailUrl,
  getMuxThumbnailUrl,
  normalizeThumbnailWidth,
} from './thumbnail'

describe('mux thumbnail helpers', () => {
  it('returns null when playbackId is missing', () => {
    expect(getMuxThumbnailUrl({ playbackId: null, visibility: 'public' })).toBeNull()
    expect(getMuxThumbnailUrl({ playbackId: '', visibility: 'subscriber' })).toBeNull()
  })

  it('returns an unsigned Mux CDN URL for public visibility content', () => {
    expect(
      getMuxThumbnailUrl({
        playbackId: 'pub123',
        contentId: 'cnt1',
        visibility: 'public',
        width: 400,
      }),
    ).toBe('https://image.mux.com/pub123/thumbnail.jpg?width=400')
  })

  it('routes subscriber, ppv, and unknown visibility content through /api/mux/thumbnail', () => {
    expect(
      getMuxThumbnailUrl({
        playbackId: 'sub123',
        contentId: 'cnt2',
        visibility: 'subscriber',
        width: 400,
      }),
    ).toBe('/api/mux/thumbnail?playbackId=sub123&width=400&contentId=cnt2')

    expect(
      getMuxThumbnailUrl({
        playbackId: 'ppv123',
        contentId: 'cnt3',
        visibility: 'ppv',
      }),
    ).toBe('/api/mux/thumbnail?playbackId=ppv123&width=400&contentId=cnt3')

    expect(
      getMuxThumbnailUrl({
        playbackId: 'unk123',
        width: 600,
      }),
    ).toBe('/api/mux/thumbnail?playbackId=unk123&width=600')
  })

  it('clamps thumbnail widths to 1..1920', () => {
    expect(normalizeThumbnailWidth('bad')).toBe(400)
    expect(normalizeThumbnailWidth('-10')).toBe(400)
    expect(normalizeThumbnailWidth('5000')).toBe(1920)
    expect(buildPublicMuxThumbnailUrl('abc', 5000)).toBe(
      'https://image.mux.com/abc/thumbnail.jpg?width=1920',
    )
  })
})
