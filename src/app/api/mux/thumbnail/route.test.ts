import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetSession = vi.fn()

vi.mock('@/shared/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getSession: mockGetSession,
    },
  }),
}))

import { GET } from './route'

describe('GET /api/mux/thumbnail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-123'
  })

  it('forwards caller session token and returns 403 when edge function denies access', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt-token' } },
    })

    const fetchSpy = vi.fn().mockResolvedValue(new Response('Forbidden', { status: 403 }))
    vi.stubGlobal('fetch', fetchSpy)

    const req = new NextRequest(
      'https://aficionado.fans/api/mux/thumbnail?playbackId=pb123&contentId=cnt456&width=400',
    )
    const res = await GET(req)

    expect(res.status).toBe(403)
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.supabase.co/functions/v1/api/mux/sign-thumbnail',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer user-jwt-token',
        }),
      }),
    )
    vi.unstubAllGlobals()
  })

  it('redirects public assets (signed: false) to unsigned Mux thumbnail URL with width', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: null },
    })

    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ token: null, signed: false }), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchSpy)

    const req = new NextRequest(
      'https://aficionado.fans/api/mux/thumbnail?playbackId=publicPb&width=640',
    )
    const res = await GET(req)

    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(
      'https://image.mux.com/publicPb/thumbnail.jpg?width=640',
    )
    vi.unstubAllGlobals()
  })

  it('redirects signed assets with ?token= parameter', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: 'user-jwt-token' } },
    })

    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ token: 'signed.jwt.token', signed: true }), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchSpy)

    const req = new NextRequest(
      'https://aficionado.fans/api/mux/thumbnail?playbackId=privatePb&contentId=cnt1',
    )
    const res = await GET(req)

    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(
      'https://image.mux.com/privatePb/thumbnail.jpg?token=signed.jwt.token',
    )
    vi.unstubAllGlobals()
  })
})
