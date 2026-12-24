'use client'

import { Compass, MapPin } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getMuxThumbnailUrl } from '@/shared/lib/mux/thumbnail'
import type { Content, Profile } from '@/shared/types/database'
import { RevealSection } from '@/shared/ui/motion/RevealSection'
import { type Drop, DropZoneCarousel } from './DropZoneCarousel'

export type Video = Pick<Content, 'id' | 'description'> & {
  creator: Profile['username']
  playbackId?: string | null
  visibility?: Content['visibility']
  likes: string
  comments: string
  isSubscribed: boolean
  unlocksAt?: string
  moderationStatus?: Content['moderation_status']
  status?: Content['status']
  isLocal?: boolean
}

export function FanFeed({ videos, drops }: { videos: Video[]; drops: Drop[] }) {
  const router = useRouter()

  return (
    <div className="min-h-[100dvh] bg-[#0A0A0C]">
      {/* Drop Zone carousel at top */}
      <div className="sticky top-0 z-20 bg-[#0A0A0C]/90 backdrop-blur-md border-b border-white/[0.06]">
        <DropZoneCarousel drops={drops} />
      </div>

      {/* Video card list */}
      <div className="px-4 py-4 space-y-4 max-w-2xl mx-auto">
        {videos.length === 0 ? (
          /* Empty state */
          <div className="flex items-center justify-center min-h-[60vh]">
            <div className="clipcut-card flex flex-col items-center text-center px-8 py-12 max-w-xs w-full">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center mb-5"
                style={{
                  background: 'rgba(0,212,200,0.1)',
                  border: '1px solid rgba(0,212,200,0.25)',
                }}
              >
                <Compass
                  className="w-8 h-8 text-primary"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(0,212,200,0.6))' }}
                />
              </div>
              <h3
                className="text-xl font-bold text-foreground mb-2"
                style={{ fontFamily: 'var(--font-heading)', letterSpacing: '-0.02em' }}
              >
                Nothing here yet
              </h3>
              <p className="text-sm text-muted-foreground mb-4 text-pretty">
                Follow some creators to see their latest drops here.
              </p>
              <p className="text-xs text-muted-foreground/60 mb-6 max-w-[260px] text-center">
                Sovereign social media platform for Independent Creators and community backed Fans.
              </p>
              <Link
                href="/explore"
                className="px-6 py-2.5 rounded-full text-sm font-semibold text-background transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                style={{
                  background: '#00D4C8',
                  boxShadow: '0 0 20px rgba(0,212,200,0.35)',
                }}
              >
                Explore Creators
              </Link>
            </div>
          </div>
        ) : (
          videos.map((video, index) => {
            const thumbnailUrl = getMuxThumbnailUrl({
              playbackId: video.playbackId,
              contentId: video.id,
              visibility: video.visibility,
              width: 400,
            })
            const card = (
              <Link
                href={`/content/${video.id}`}
                className="clipcut-card overflow-hidden group cursor-pointer block"
              >
                {/* Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden bg-[#100F17]">
                  {thumbnailUrl ? (
                    <Image
                      src={thumbnailUrl}
                      alt={`${video.creator} — ${video.description}`}
                      fill
                      sizes="(max-width: 672px) 100vw, 672px"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      unoptimized
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/30">
                      <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-2">
                        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      </div>
                      <p className="text-xs text-muted-foreground font-medium animate-pulse">
                        Processing media...
                      </p>
                    </div>
                  )}

                  {/* Bottom gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent pointer-events-none" />

                  {/* Processing Badge - top left */}
                  {video.status === 'processing' && (
                    <div className="absolute top-3 left-3 z-10">
                      <span className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md text-white backdrop-blur-sm bg-blue-500/80 border border-blue-500/30 flex items-center gap-1">
                        <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                        Processing
                      </span>
                    </div>
                  )}

                  {/* Moderation Status Badge - top right */}
                  {video.moderationStatus && video.moderationStatus !== 'approved' && (
                    <div className="absolute top-3 right-3 z-10">
                      <span
                        className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md text-white backdrop-blur-sm ${
                          video.moderationStatus === 'pending_review'
                            ? 'bg-amber-500/80 border border-amber-500/30'
                            : 'bg-red-500/80 border border-red-500/30'
                        }`}
                      >
                        {video.moderationStatus === 'pending_review'
                          ? 'Pending Review'
                          : 'Rejected'}
                      </span>
                    </div>
                  )}

                  {/* Creator username — bottom-left overlay */}
                  <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault()
                        router.push(`/${video.creator}`)
                      }}
                      className="text-white text-sm font-semibold hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded"
                      style={{ fontFamily: 'var(--font-heading)' }}
                    >
                      @{video.creator}
                    </button>
                    {video.isLocal && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/20 border border-primary/30 text-[10px] font-bold text-primary backdrop-blur-sm">
                        <MapPin className="w-2.5 h-2.5" />
                        Near You
                      </span>
                    )}
                  </div>
                </div>

                {/* Description — 2-line truncate */}
                <div className="px-4 py-3">
                  <p className="text-sm text-foreground/80 line-clamp-2 leading-relaxed">
                    {video.description}
                  </p>
                </div>
              </Link>
            )

            // Wrap first 8 cards in RevealSection with stagger
            if (index < 8) {
              return (
                <RevealSection key={video.id} delay={index * 80}>
                  {card}
                </RevealSection>
              )
            }

            return <div key={video.id}>{card}</div>
          })
        )}
      </div>
    </div>
  )
}
