import { redirect } from 'next/navigation'
import type { Drop } from '@/features/feed/ui/DropZoneCarousel'
import { FanFeed, type Video } from '@/features/feed/ui/FanFeed'
import { createClient } from '@/shared/lib/supabase/server'
import type { Content, DistributedFeedItem } from '@/shared/types/database'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Fetch user's zip code for local discovery
  const { data: myProfile } = await supabase
    .from('profiles')
    .select('zip_code')
    .eq('id', user.id)
    .single()
  const myZip = myProfile?.zip_code?.trim() ?? ''

  // 1. Fetch creators this user subscribes to or follows, plus blocked users
  const [{ data: subs }, { data: followedRows }, { data: blockedRows }] = await Promise.all([
    supabase
      .from('subscriptions')
      .select('creator_id')
      .eq('fan_id', user.id)
      .eq('status', 'active'),
    supabase.from('follows').select('creator_id').eq('follower_id', user.id),
    supabase.from('blocked_users').select('blocked_id').eq('blocker_id', user.id),
  ])

  const subscribedIds = new Set((subs || []).map((s) => s.creator_id))
  const creatorIds = Array.from(
    new Set([
      ...(subs || []).map((s) => s.creator_id),
      ...(followedRows || []).map((f) => f.creator_id),
    ]),
  )
  const blockedIds = new Set((blockedRows || []).map((b) => b.blocked_id))
  const feedUserIds = [user.id, ...creatorIds].filter((id) => !blockedIds.has(id))

  // 2. Fetch unified distributed feed via geo-distribution engine
  const { data: distributedFeed, error: feedError } = await supabase.rpc('get_distributed_feed', {
    p_viewer_zip: myZip || null,
    p_radius_miles: 25,
    p_limit: 20,
    p_offset: 0,
  })

  if (feedError) {
    console.warn('get_distributed_feed RPC notice:', feedError.message)
  }

  let contentData: (Record<string, unknown> & {
    _isLocal?: boolean
    _distanceMiles?: number | null
  })[] = []

  if (distributedFeed && distributedFeed.length > 0) {
    contentData = (distributedFeed as DistributedFeedItem[]).map((item: DistributedFeedItem) => ({
      id: item.id,
      author_id: item.author_id,
      mux_playback_id: item.mux_playback_id,
      description: item.description,
      visibility: item.visibility,
      moderation_status: item.moderation_status,
      status: item.status,
      created_at: item.created_at,
      profiles: {
        username: item.author_username,
        avatar_url: item.author_avatar_url,
      },
      _isLocal: item.is_local,
      _distanceMiles: item.distance_miles,
    }))
  } else {
    // Fallback: direct query for followed/subscribed & public ready content (excluding blocked creators)
    const { data: fallbackContent } = await supabase
      .from('content')
      .select(
        'id, author_id, mux_playback_id, description, visibility, moderation_status, status, profiles!inner(username, avatar_url), created_at',
      )
      .or(`author_id.in.(${feedUserIds.join(',')}),visibility.eq.public`)
      .eq('moderation_status', 'approved')
      .eq('status', 'ready')
      .not('mux_playback_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(20)

    if (fallbackContent) {
      contentData = fallbackContent
        .filter((c) => !blockedIds.has(c.author_id))
        .map((c) => ({
          ...c,
          _isLocal: false,
        }))
    }
  }

  const videos: Video[] = (contentData ?? []).map((c) => {
    const profile = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles
    const authorId = c.author_id as string | undefined
    return {
      id: c.id as string,
      creator: (profile as { username?: string })?.username ?? 'unknown',
      description: (c.description as string) ?? '',
      playbackId: c.mux_playback_id as string | null,
      visibility: (c.visibility as Content['visibility'] | undefined) ?? undefined,
      likes: '0',
      comments: '0',
      isSubscribed: authorId ? authorId === user.id || subscribedIds.has(authorId) : false,
      moderationStatus: (c.moderation_status as Content['moderation_status']) ?? 'approved',
      status: c.status as Content['status'],
      isLocal: !!(c as { _isLocal?: boolean })._isLocal,
    }
  })

  // 3. Fetch recent public posts (drops) for followed & subscribed creators
  const { data: postsData } = await supabase
    .from('posts')
    .select('id, author_id, content, media_url, created_at, profiles!inner(username, avatar_url)')
    .is('circle_id', null)
    .in('author_id', feedUserIds)
    .order('created_at', { ascending: false })
    .limit(10)

  const drops: Drop[] = (postsData ?? [])
    .filter((p) => !blockedIds.has(p.author_id))
    .map((p) => {
      const profile = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles
      const username =
        (profile as { username?: string; avatar_url?: string })?.username ?? 'unknown'
      const avatarUrl = (profile as { username?: string; avatar_url?: string })?.avatar_url ?? ''
      const rawMedia = (p.media_url as string | null) ?? undefined
      const normalizedMedia = rawMedia?.startsWith('mux:') ? undefined : rawMedia
      return {
        id: p.id as string,
        creator: username,
        avatar: avatarUrl,
        hasUnread: false,
        content: (p.content as string) ?? '',
        mediaUrl: normalizedMedia,
      }
    })

  return (
    <div className="h-[100dvh] w-full bg-black">
      <FanFeed videos={videos} drops={drops} />
    </div>
  )
}
