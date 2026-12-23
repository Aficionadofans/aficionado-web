'use client'

import { Hash, MapPin, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { SectionHeader } from '@/shared/ui/core'
import { RevealSection } from '@/shared/ui/motion/RevealSection'
import { CircleHighlight } from './CircleHighlight'
import { CreatorSpotlight, type CreatorSpotlightData } from './CreatorSpotlight'
import { CuratorCard } from './CuratorCard'
import { DiscoverySearch } from './DiscoverySearch'
import { LocalCreatorGrid } from './LocalCreatorGrid'

interface LocalCreator {
  id: string
  username: string | null
  avatar_url: string | null
  bio: string | null
  zip_code: string | null
}

interface FeaturedCreator {
  id: string
  username: string | null
  avatar_url: string | null
  ai_tone: string | null
  bio: string | null
}

interface FeaturedCircle {
  id: string
  name: string
  description: string | null
}

interface ExploreDirectoryProps {
  userId?: string | null
  userZip: string
  localCreators: LocalCreator[]
  featuredCreators: FeaturedCreator[]
  followedIds: string[]
  activeCircles: FeaturedCircle[]
  spotlights: CreatorSpotlightData[]
}

const TOPIC_ALIASES: Record<string, string[]> = {
  musicians: ['music', 'musician', 'audio', 'sound', 'soundwave', 'stem', 'singer'],
  writers: ['writer', 'writers', 'author', 'speaking', 'orator', 'newsletter'],
  parenting: ['parent', 'parenting', 'family', 'toddler', 'newborn'],
  'visual art': ['visual', 'art', 'film', 'cinema', 'photo', 'video', 'colorist'],
  'tech & design': ['tech', 'ai', 'design', 'software', 'code', 'zenith'],
  wellness: ['wellness', 'mindful', 'meditation', 'mental', 'solace', 'health'],
}

function matchesSearch(rawQuery: string, fields: Array<string | null | undefined>): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return true
  const haystack = fields.filter(Boolean).join(' ').toLowerCase()
  const keywords = TOPIC_ALIASES[q] ?? [q]
  return keywords.some((kw) => haystack.includes(kw))
}

export function ExploreDirectory({
  userId,
  userZip,
  localCreators,
  featuredCreators,
  followedIds,
  activeCircles,
  spotlights,
}: ExploreDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const followedSet = useMemo(() => new Set(followedIds), [followedIds])

  const filteredLocalCreators = useMemo(
    () => localCreators.filter((c) => matchesSearch(searchQuery, [c.username, c.bio, c.zip_code])),
    [localCreators, searchQuery],
  )

  const filteredFeaturedCreators = useMemo(
    () =>
      featuredCreators.filter((c) => matchesSearch(searchQuery, [c.username, c.bio, c.ai_tone])),
    [featuredCreators, searchQuery],
  )

  const filteredCircles = useMemo(
    () => activeCircles.filter((c) => matchesSearch(searchQuery, [c.name, c.description])),
    [activeCircles, searchQuery],
  )

  const filteredSpotlights = useMemo(
    () => spotlights.filter((s) => matchesSearch(searchQuery, [s.role, s.description])),
    [spotlights, searchQuery],
  )

  return (
    <div>
      <DiscoverySearch query={searchQuery} onQueryChange={setSearchQuery} />

      <div>
        {/* Near You — Local Discovery Engine */}
        {userZip && (
          <>
            <section aria-label="Creators Near You">
              <SectionHeader
                variant="editorial"
                number="00"
                label="NEAR YOU"
                title={`Creators in ${userZip}`}
                icon={<MapPin className="w-5 h-5" />}
              />
              <LocalCreatorGrid creators={filteredLocalCreators} userZip={userZip} />
            </section>
            <hr className="section-divider my-8" />
          </>
        )}

        <section aria-label="Today's Featured Voices">
          <SectionHeader
            variant="editorial"
            number="01"
            label="FEATURED VOICES"
            title="Today's Voices"
            icon={<Star className="w-5 h-5" />}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredFeaturedCreators.length > 0 ? (
              filteredFeaturedCreators.map((creator, index) => (
                <RevealSection key={creator.id} delay={index * 80}>
                  <CuratorCard
                    creator={creator}
                    index={index}
                    initialFollowing={followedSet.has(creator.id)}
                    isOwnProfile={userId === creator.id}
                  />
                </RevealSection>
              ))
            ) : (
              <div className="col-span-2 p-6 rounded-2xl liquid-glass-panel text-center">
                <p className="text-muted-foreground text-sm font-medium">
                  {searchQuery.trim()
                    ? `No featured creators match "${searchQuery.trim()}".`
                    : 'No creators featured today. Check back tomorrow!'}
                </p>
              </div>
            )}
          </div>
        </section>

        <hr className="section-divider my-8" />

        <section aria-label="Featured Community Circles">
          <SectionHeader
            variant="editorial"
            number="02"
            label="COMMUNITY HUBS"
            title="Featured Circles"
            icon={<Hash className="w-5 h-5" />}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredCircles.length > 0 ? (
              filteredCircles.map((circle, index) => (
                <RevealSection key={circle.id} delay={index * 80}>
                  <CircleHighlight circle={circle} index={index} />
                </RevealSection>
              ))
            ) : (
              <div className="col-span-2 p-6 rounded-2xl liquid-glass-panel text-center">
                <p className="text-muted-foreground text-sm font-medium">
                  {searchQuery.trim()
                    ? `No circles match "${searchQuery.trim()}".`
                    : 'No active circles found right now.'}
                </p>
              </div>
            )}
          </div>
        </section>

        <hr className="section-divider my-8" />

        <CreatorSpotlight spotlights={filteredSpotlights} />
      </div>
    </div>
  )
}
