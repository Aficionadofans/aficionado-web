import type { SupabaseClient } from '@supabase/supabase-js'
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ProcessingVideoClient } from '@/features/studio/ui/ProcessingVideoClient'
import { createClient } from '@/shared/lib/supabase/server'
import type { ContentWithProfile } from '@/shared/types/database'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'
import { MuxVideoPlayer } from './MuxVideoPlayer'
import { UnlockContentButton } from './UnlockContentButton'
import { UnlockStatusClient } from './UnlockStatusClient'

async function getContent(
  id: string,
): Promise<{ content: ContentWithProfile | null; authorized: boolean }> {
  const supabase = await createClient()

  // 1. Try fetching with user session (RLS applies)
  const { data, error } = await supabase
    .from('content')
    .select('*, profiles(username, avatar_url)')
    .eq('id', id)
    .single()

  if (!error && data) {
    return { content: data as unknown as ContentWithProfile, authorized: true }
  }

  // 2. For unauthorized viewers, only expose non-sensitive lock teasers of approved & ready content,
  // never leaking mux_playback_id or rejected/blocked content.
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (serviceRoleKey && supabaseUrl) {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { createClient: createAdminClient } = await import('@supabase/supabase-js')
    const adminSupabase = createAdminClient(supabaseUrl, serviceRoleKey)
    const { data: adminData } = await adminSupabase
      .from('content')
      .select(
        'id, author_id, title, visibility, price_ppv, status, moderation_status, profiles(username, avatar_url)',
      )
      .eq('id', id)
      .eq('moderation_status', 'approved')
      .eq('status', 'ready')
      .single()

    if (adminData) {
      if (user) {
        const { data: blocked } = await adminSupabase
          .from('blocked_users')
          .select('id')
          .eq('blocker_id', user.id)
          .eq('blocked_id', adminData.author_id)
          .maybeSingle()
        if (blocked) {
          return { content: null, authorized: false }
        }
      }

      return {
        content: {
          ...adminData,
          description: null,
          mux_playback_id: null,
          mux_asset_id: null,
        } as unknown as ContentWithProfile,
        authorized: false,
      }
    }
  }

  return { content: null, authorized: false }
}

async function signPlayback(
  playbackId: string,
  contentId: string,
  supabase: SupabaseClient,
): Promise<{ playback: string; thumbnail: string; storyboard: string } | undefined> {
  try {
    const { data, error } = await supabase.functions.invoke('api/mux/sign', {
      body: { playbackId, contentId },
    })

    if (error) throw error
    return data?.tokens
  } catch (err) {
    console.error('Mux sign error:', err instanceof Error ? err.message : err)
    return undefined
  }
}

export default async function ContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ unlocked?: string; canceled?: string; session_id?: string }>
}) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const unlockedParam = resolvedSearchParams.unlocked === 'true'
  const canceledParam = resolvedSearchParams.canceled === 'true'
  const sessionId =
    typeof resolvedSearchParams.session_id === 'string'
      ? resolvedSearchParams.session_id
      : undefined
  const { content, authorized } = await getContent(id)

  if (!content) {
    notFound()
  }

  const requiresSignedToken = content.visibility === 'subscriber' || content.visibility === 'ppv'

  let muxTokens: { playback: string; thumbnail: string; storyboard: string } | undefined
  if (authorized && requiresSignedToken && content.mux_playback_id) {
    const supabase = await createClient()
    muxTokens = await signPlayback(content.mux_playback_id, content.id, supabase)
  }

  const profile = content.profiles

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-off-white tracking-tight">{content.title}</h1>
          <p className="text-muted-foreground mt-2 text-base max-w-2xl">
            {authorized
              ? content.description || 'No description provided.'
              : 'Subscribe or purchase to unlock this exclusive drop.'}
          </p>
        </div>

        {profile && (
          <Link
            href={`/${profile.username || content.author_id}`}
            className="flex items-center gap-3 shrink-0 p-2 pr-4 rounded-full bg-surface/50 border border-border/50 hover:bg-surface transition-colors group"
          >
            <Avatar className="h-10 w-10 border-2 border-transparent group-hover:border-primary transition-colors">
              <AvatarImage src={profile.avatar_url || ''} alt={profile.username || 'Creator'} />
              <AvatarFallback>{profile.username?.[0]?.toUpperCase() || 'C'}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                Creator
              </span>
              <span className="text-sm font-semibold text-off-white">@{profile.username}</span>
            </div>
          </Link>
        )}
      </div>

      {/* Post-checkout confirmation banner */}
      {authorized && unlockedParam && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Drop unlocked — enjoy!</span>
        </div>
      )}

      {/* Video Player / Paywall Section */}
      <div className="aspect-video bg-black/80 rounded-2xl overflow-hidden border border-border/50 shadow-2xl relative ring-1 ring-white/10">
        {!authorized ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-t from-background/90 to-background/40 backdrop-blur-md">
            <div className="h-16 w-16 rounded-full bg-primary/20 flex items-center justify-center mb-4 ring-1 ring-primary/50">
              <Lock className="h-8 w-8 text-primary" />
            </div>
            <h2 className="text-2xl font-bold text-off-white mb-2">
              {content.visibility === 'ppv' ? 'Pay-Per-View Exclusive' : 'Subscriber Exclusive'}
            </h2>
            <p className="text-muted-foreground max-w-md mb-6">
              {content.visibility === 'ppv'
                ? `Unlock this one-time drop from @${profile?.username || 'this creator'}.`
                : `This video is exclusively for subscribers of @${profile?.username || 'this creator'}. Subscribe to unlock this and all subscriber content.`}
            </p>
            {unlockedParam && <UnlockStatusClient contentId={content.id} sessionId={sessionId} />}
            {!unlockedParam && canceledParam && (
              <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
                Checkout canceled — you weren&apos;t charged.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <UnlockContentButton
                creatorId={content.author_id}
                contentId={content.id}
                visibility={content.visibility}
                pricePpv={content.price_ppv}
                nextPath={`/content/${content.id}`}
              />
              {profile?.username && (
                <Link
                  href={`/${profile.username}`}
                  className="inline-flex items-center justify-center rounded-full bg-surface px-5 py-3 text-sm font-medium text-off-white border border-white/10 hover:bg-white/10 transition-colors"
                >
                  View Creator Profile
                </Link>
              )}
            </div>
          </div>
        ) : requiresSignedToken && content.mux_playback_id && !muxTokens ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/80">
            <AlertTriangle className="h-10 w-10 text-amber-400 mb-3" />
            <h2 className="text-lg font-bold text-off-white mb-1">
              Stream authorization unavailable
            </h2>
            <p className="text-xs text-muted-foreground max-w-sm">
              We couldn&apos;t mint a playback token right now. Refresh the page or try again
              shortly.
            </p>
          </div>
        ) : content.mux_playback_id ? (
          <MuxVideoPlayer
            playbackId={content.mux_playback_id}
            envKey={process.env.NEXT_PUBLIC_MUX_ENV_KEY}
            tokens={muxTokens}
            title={content.title}
          />
        ) : (
          <ProcessingVideoClient contentId={content.id} />
        )}
      </div>
    </div>
  )
}
