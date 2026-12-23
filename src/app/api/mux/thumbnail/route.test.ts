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
})
