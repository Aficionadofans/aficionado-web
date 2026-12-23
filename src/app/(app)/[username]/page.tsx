import { notFound } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'
import { CreatorProfileClient } from './CreatorProfileClient'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function CreatorProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { username } = await params
  const resolvedSearchParams = await searchParams
  const source =
    typeof resolvedSearchParams.source === 'string' ? resolvedSearchParams.source : undefined
  const supabase = await createClient()

  // Fetch creator profile by username or UUID fallback
  const profileQuery = supabase
    .from('profiles')
    .select('id, username, bio, avatar_url, user_type, zip_code, monthly_price_cents')

  const { data: profileByUsername } = await profileQuery.eq('username', username).maybeSingle()
  const profile =
    profileByUsername ??
    (UUID_REGEX.test(username)
      ? (
          await supabase
            .from('profiles')
            .select('id, username, bio, avatar_url, user_type, zip_code, monthly_price_cents')
            .eq('id', username)
            .maybeSingle()
        ).data
      : null)

  if (!profile) notFound()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Check if viewer blocked this creator
  if (user && user.id !== profile.id) {
    const { data: blocked } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('blocker_id', user.id)
      .eq('blocked_id', profile.id)
      .maybeSingle()
    if (blocked) notFound()
  }

  // Fetch teaser-safe creator content (never exposes mux_playback_id for locked drops)
  const [{ data: contentItems }, { data: circle }, followRes, subRes] = await Promise.all([
    supabase.rpc('get_creator_content_teasers', { p_creator_id: profile.id }),
    supabase
      .from('circles')
      .select('id, is_private')
      .eq('owner_id', profile.id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    user && user.id !== profile.id
      ? supabase
          .from('follows')
          .select('creator_id')
          .eq('follower_id', user.id)
          .eq('creator_id', profile.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user && user.id !== profile.id
      ? supabase
          .from('subscriptions')
          .select('id')
          .eq('fan_id', user.id)
          .eq('creator_id', profile.id)
          .eq('status', 'active')
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  let isLocalCollab = false
  if (user && profile.zip_code) {
    const { data: viewerProfile } = await supabase
      .from('profiles')
      .select('zip_code, user_type')
      .eq('id', user.id)
      .single()
    isLocalCollab =
      viewerProfile?.user_type === 'aficionado' &&
      !!viewerProfile?.zip_code &&
      viewerProfile.zip_code === profile.zip_code &&
      user.id !== profile.id
  }

  return (
    <CreatorProfileClient
      profile={profile}
      contentItems={contentItems ?? []}
      circleId={circle?.id ?? ''}
      circleIsPrivate={circle?.is_private ?? true}
      source={source}
      isLocalCollab={isLocalCollab}
      isOwner={user?.id === profile.id}
      initialFollowing={Boolean(followRes.data)}
      initialSubscribed={Boolean(subRes.data)}
    />
  )
}
