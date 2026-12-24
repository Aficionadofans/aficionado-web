import { type NextRequest, NextResponse } from 'next/server'
import { buildPublicMuxThumbnailUrl, normalizeThumbnailWidth } from '@/shared/lib/mux/thumbnail'
import { createClient } from '@/shared/lib/supabase/server'

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const playbackId = searchParams.get('playbackId')
  const contentId = searchParams.get('contentId')
  const safeWidth = normalizeThumbnailWidth(searchParams.get('width'))

  if (!playbackId) {
    return new NextResponse('Missing playbackId', { status: 400 })
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Missing Supabase credentials')
    }

    // Forward the caller's session token so RLS enforces subscriber/PPV access on gated thumbnails
    const supabase = await createClient()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const bearerToken = session?.access_token ?? supabaseAnonKey

    const res = await fetch(`${supabaseUrl}/functions/v1/api/mux/sign-thumbnail`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        playbackId,
        ...(contentId ? { contentId } : {}),
        width: String(safeWidth),
      }),
    })

    if (res.status === 401 || res.status === 403) {
      return new NextResponse('Forbidden', { status: 403 })
    }

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Edge function returned ${res.status}: ${text}`)
    }

    const { token, signed, error } = (await res.json()) as {
      token?: string | null
      signed?: boolean
      error?: string
    }
    if (error) {
      throw new Error(error)
    }

    if (signed === false) {
      return NextResponse.redirect(buildPublicMuxThumbnailUrl(playbackId, safeWidth), 302)
    }

    if (!token) {
      throw new Error('No token returned')
    }

    const thumbnailUrl = `https://image.mux.com/${encodeURIComponent(playbackId)}/thumbnail.jpg?token=${encodeURIComponent(token)}`

    return NextResponse.redirect(thumbnailUrl, 302)
  } catch (error) {
    console.error('Error generating Mux thumbnail token:', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}
