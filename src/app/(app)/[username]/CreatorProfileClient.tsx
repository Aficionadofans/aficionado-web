'use client'

import { ArrowLeft, Grip, Lock, MapPin, Play, UserCheck, UserPlus } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { InnerCircleView } from '@/features/circles/ui/InnerCircleView'
import { TipModal } from '@/features/monetization/ui/TipModal'
import { cn } from '@/lib/utils'
import { getMuxThumbnailUrl } from '@/shared/lib/mux/thumbnail'
import { createClient } from '@/shared/lib/supabase/client'
import type { CreatorContentTeaser, Profile } from '@/shared/types/database'

interface Props {
  profile: Pick<
    Profile,
    'id' | 'username' | 'bio' | 'avatar_url' | 'user_type' | 'monthly_price_cents'
  > & {
    zip_code?: string | null
  }
  contentItems: CreatorContentTeaser[]
  circleId: string
  circleIsPrivate?: boolean
  source?: string
  isLocalCollab?: boolean
  isOwner?: boolean
  initialFollowing?: boolean
  initialSubscribed?: boolean
}

export function CreatorProfileClient({
  profile,
  contentItems,
  circleId,
  circleIsPrivate = true,
  source,
  isLocalCollab = false,
  isOwner = false,
  initialFollowing = false,
  initialSubscribed = false,
}: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [activeTab, setActiveTab] = useState<'feed' | 'circle'>('feed')
  const [scrolled, setScrolled] = useState(false)
  const [isFollowing, setIsFollowing] = useState(initialFollowing)
  const [isSubscribed] = useState(initialSubscribed)
  const [followLoading, setFollowLoading] = useState(false)
  const [subscribing, setSubscribing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isTipModalOpen, setIsTipModalOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 30)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const handleToggleFollow = async () => {
    if (isOwner || followLoading) return
    setFollowLoading(true)
    setActionError(null)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push(`/login?next=/${encodeURIComponent(profile.username || profile.id)}`)
        return
      }
      if (isFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.id)
          .eq('creator_id', profile.id)
        if (error) throw error
        setIsFollowing(false)
      } else {
        const { error } = await supabase.from('follows').insert({
          follower_id: user.id,
          creator_id: profile.id,
        })
        if (error) throw error
        setIsFollowing(true)
      }
      router.refresh()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update follow status')
    } finally {
      setFollowLoading(false)
    }
  }

  const handleSubscribe = async () => {
    if (isOwner || isSubscribed || subscribing) return
    setSubscribing(true)
    setActionError(null)
    try {
      const nextPath = `/${encodeURIComponent(profile.username || profile.id)}`
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'subscription',
          creatorId: profile.id,
          nextPath,
        }),
      })
      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(nextPath)}`)
        return
      }
      const data = (await res.json()) as { url?: string; error?: string }
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not start subscription checkout')
      }
      window.location.href = data.url
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Subscription checkout failed')
      setSubscribing(false)
    }
  }

  const monthlyPriceLabel = `$${((profile.monthly_price_cents ?? 999) / 100).toFixed(2)}/mo`

  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col relative overflow-hidden pb-16 md:pb-6">
      {/* Header — shrinks on scroll */}
      <header
        className={cn(
          'sticky top-0 z-50 liquid-glass rounded-none border-t-0 border-l-0 border-r-0 border-b flex items-center transition-all duration-300 ease-out',
          scrolled
            ? 'px-3 py-2 gap-2 border-white/10 shadow-lg bg-background/90'
            : 'px-4 py-4 gap-4 border-transparent bg-background/60',
        )}
      >
        <button
          type="button"
          onClick={() => router.back()}
          className={cn(
            'rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            scrolled ? 'w-8 h-8' : 'w-10 h-10',
          )}
          aria-label="Go back"
        >
          <ArrowLeft
            className={cn('transition-all duration-300', scrolled ? 'w-4 h-4' : 'w-5 h-5')}
          />
        </button>
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {profile.avatar_url ? (
            <div className="relative">
              <Image
                src={profile.avatar_url || ''}
                alt={profile.username || 'Creator'}
                width={scrolled ? 28 : 40}
                height={scrolled ? 28 : 40}
                className={cn(
                  'rounded-full object-cover flex-shrink-0 transition-all duration-300 border-2 border-primary/40 shadow-[0_0_15px_rgba(245,158,11,0.3)]',
                  scrolled ? 'w-7 h-7' : 'w-10 h-10',
                )}
              />
            </div>
          ) : null}
          <div className="min-w-0">
            <h1
              className={cn(
                'font-black truncate transition-all duration-300 text-off-white flex items-center gap-1.5',
                scrolled ? 'text-sm' : 'text-lg tracking-tight',
              )}
            >
              <span>@{profile.username || 'creator'}</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/30 text-[10px] font-bold text-primary uppercase tracking-widest shadow-[0_0_10px_rgba(245,158,11,0.2)]">
                Verified
              </span>
            </h1>
          </div>
        </div>
      </header>

      {/* Dynamic Welcome Banner for imported fans */}
      {source && (
        <div className="bg-primary/10 border-b border-primary/20 py-2.5 px-4 text-center animate-in slide-in-from-top-4 duration-500">
          <p className="text-sm text-primary font-bold tracking-tight">
            Welcome, {source.charAt(0).toUpperCase() + source.slice(1)} supporters! @
            {profile.username || 'creator'} has a special Inner Circle space for you here.
          </p>
        </div>
      )}

      {/* Hero Section */}
      <div
        className="clipcut-hero-gradient flex flex-col items-center pt-10 pb-8 px-6 gap-4 animate-fade-in-up"
        style={{ animationDelay: '80ms' }}
      >
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
          01 / CREATOR PROFILE
        </span>

        {profile.avatar_url ? (
          <div className="relative">
            <Image
              src={profile.avatar_url || ''}
              alt={profile.username || 'Creator'}
              width={96}
              height={96}
              className="w-24 h-24 rounded-full object-cover ring-2 ring-primary/60 glow-teal"
            />
          </div>
        ) : (
          <div className="w-24 h-24 rounded-full bg-white/10 ring-2 ring-primary/60 glow-teal" />
        )}

        <h1
          className="font-black text-3xl md:text-4xl text-off-white"
          style={{ fontFamily: 'var(--font-heading)', letterSpacing: '-0.03em' }}
        >
          @{profile.username || 'creator'}
        </h1>

        <span className="clipcut-pill">✓ Verified</span>

        {/* CTA Buttons */}
        {!isOwner && (
          <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
            <button
              type="button"
              onClick={handleToggleFollow}
              disabled={followLoading}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold border transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-60',
                isFollowing
                  ? 'bg-primary/15 border-primary/40 text-primary'
                  : 'bg-white/5 border-white/15 text-off-white hover:bg-white/10',
              )}
            >
              {isFollowing ? (
                <>
                  <UserCheck className="w-4 h-4" />
                  Following
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  Follow
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSubscribe}
              disabled={subscribing || isSubscribed}
              className="clipcut-pill inline-flex items-center justify-center rounded-full px-6 py-2.5 text-sm font-bold shadow-[0_0_20px_rgba(0,212,200,0.3)] hover:shadow-[0_0_28px_rgba(0,212,200,0.5)] transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-70"
            >
              {isSubscribed
                ? '✓ VIP Subscribed'
                : subscribing
                  ? 'Opening Checkout…'
                  : `Subscribe (${monthlyPriceLabel})`}
            </button>

            <button
              type="button"
              onClick={() => setIsTipModalOpen(true)}
              className="rounded-full px-6 py-2.5 text-sm font-bold transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              style={{
                background: 'var(--color-monetization, #F59E0B)',
                color: '#080808',
                boxShadow: '0 0 16px rgba(245,158,11,0.3)',
              }}
            >
              Tip ✦
            </button>

            {isLocalCollab && (
              <Link
                href={circleId ? `/communities/${circleId}` : '/communities'}
                className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(0,212,200,0.15), rgba(16,185,129,0.15))',
                  border: '1px solid rgba(0,212,200,0.4)',
                  color: '#00D4C8',
                  boxShadow: '0 0 16px rgba(0,212,200,0.2)',
                }}
              >
                <MapPin className="w-3.5 h-3.5" />
                Collab?
              </Link>
            )}
          </div>
        )}

        {actionError && <p className="text-xs text-red-400 font-medium">{actionError}</p>}
      </div>

      {/* Bio */}
      {profile.bio && (
        <div className="px-6 py-6 border-b border-white/5 flex flex-col items-center text-center animate-fade-in-up">
          <p className="text-sm font-medium text-muted-foreground text-pretty max-w-xl mx-auto leading-relaxed">
            {profile.bio}
          </p>
        </div>
      )}

      {/* Segmented Pill Tabs */}
      <div className="flex justify-center p-4">
        <div
          className="liquid-glass rounded-full p-1 flex relative w-full max-w-sm shadow-sm border border-white/10"
          role="tablist"
          aria-label="Creator Profile Views"
        >
          <div
            className={cn(
              'absolute inset-y-1 rounded-full bg-primary/20 border border-primary/30 transition-all duration-300 ease-out shadow-[0_0_15px_rgba(245,158,11,0.25)]',
              activeTab === 'feed'
                ? 'left-1 w-[calc(50%-0.25rem)]'
                : 'left-[50%] w-[calc(50%-0.25rem)]',
            )}
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feed'}
            onClick={() => setActiveTab('feed')}
            className={cn(
              'relative flex-1 py-2 px-4 text-xs sm:text-sm font-semibold tracking-wide transition-colors z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full',
              activeTab === 'feed' ? 'text-primary' : 'text-white/60 hover:text-white',
            )}
          >
            <div className="flex items-center justify-center gap-2">
              <Grip className="w-4 h-4" /> Feed
            </div>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'circle'}
            onClick={() => setActiveTab('circle')}
            className={cn(
              'relative flex-1 py-2 px-4 text-xs sm:text-sm font-semibold tracking-wide transition-colors z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-full',
              activeTab === 'circle' ? 'text-amber-400' : 'text-amber-500/60 hover:text-amber-400',
            )}
          >
            <div className="flex items-center justify-center gap-2">
              <Lock className="w-4 h-4" /> Inner Circle
            </div>
          </button>
        </div>
      </div>

      {/* Content Grid */}
      <div className="flex-1 relative z-10">
        {activeTab === 'feed' ? (
          contentItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground animate-fade-in-up">
              <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-center mb-4">
                <Play className="w-8 h-8 opacity-40" />
              </div>
              <p className="text-sm">No content available yet.</p>
            </div>
          ) : (
            <section className="grid grid-cols-3 gap-0.5 p-0.5" aria-label="Creator Video Grid">
              {contentItems.map((item, index) => (
                <Link
                  key={item.id}
                  href={`/content/${item.id}`}
                  className="aspect-[9/16] relative overflow-hidden group cursor-pointer animate-fade-in-up focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all duration-300 hover:shadow-[0_0_24px_rgba(0,212,200,0.35)] hover:border-primary/40"
                  style={{
                    background: '#100F17',
                    border: '1px solid rgba(255,255,255,0.08)',
                    animationDelay: `${index * 0.05}s`,
                  }}
                >
                  {(() => {
                    const thumbnailUrl = item.is_unlocked
                      ? getMuxThumbnailUrl({
                          playbackId: item.mux_playback_id,
                          contentId: item.id,
                          visibility: item.visibility,
                          width: 400,
                        })
                      : null
                    return thumbnailUrl ? (
                      <Image
                        src={thumbnailUrl}
                        alt={item.title || 'Video thumbnail'}
                        fill
                        unoptimized
                        className="object-cover transition-transform duration-500 group-hover:scale-110"
                      />
                    ) : (
                      <div className="w-full h-full bg-white/5 transition-transform duration-500 group-hover:scale-110 flex items-center justify-center">
                        <Play className="w-6 h-6 text-white/30" />
                      </div>
                    )
                  })()}
                  {!item.is_unlocked && (
                    <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                      <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shadow-[0_0_10px_rgba(245,158,11,0.3)]">
                        <Lock className="w-4 h-4 text-amber-500" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                        {item.visibility === 'ppv' && item.price_ppv
                          ? `$${Number(item.price_ppv).toFixed(2)}`
                          : 'VIP'}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-3">
                    <span className="text-xs font-semibold text-white truncate">{item.title}</span>
                  </div>
                </Link>
              ))}
            </section>
          )
        ) : circleId ? (
          <InnerCircleView
            username={profile.username || 'Creator'}
            ownerId={profile.id}
            circleId={circleId}
            isPrivate={circleIsPrivate}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground animate-fade-in-up">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/5 border border-amber-500/10 flex items-center justify-center mb-4">
              <Lock className="w-8 h-8 text-amber-500/40" />
            </div>
            <p className="text-sm">This creator does not have an inner circle yet.</p>
          </div>
        )}
      </div>

      {isTipModalOpen && (
        <TipModal
          creatorId={profile.id}
          creatorUsername={profile.username}
          onClose={() => setIsTipModalOpen(false)}
        />
      )}
    </div>
  )
}
