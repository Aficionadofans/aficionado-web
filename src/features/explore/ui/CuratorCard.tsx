'use client'

import { UserCircle2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createClient } from '@/shared/lib/supabase/client'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/core/avatar'

interface CuratorCardProps {
  creator: {
    id: string
    username: string | null
    avatar_url: string | null
    ai_tone: string | null
    bio: string | null
  }
  index: number
  initialFollowing?: boolean
  isOwnProfile?: boolean
}

export function CuratorCard({
  creator,
  initialFollowing = false,
  isOwnProfile = false,
}: CuratorCardProps) {
  const router = useRouter()
  const supabase = createClient()
  const [isFollowing, setIsFollowing] = useState(initialFollowing)
  const [isPending, setIsPending] = useState(false)

  const displayName = creator.username
    ? `@${creator.username}`
    : creator.ai_tone || 'Featured Aficionado'
  const bioText = creator.bio || 'Curating intentional content daily.'
  const profileHref = `/${encodeURIComponent(creator.username || creator.id)}`

  const handleToggleFollow = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (isPending || isOwnProfile) return

    setIsPending(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login?next=/explore')
        return
      }
      if (isFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.id)
          .eq('creator_id', creator.id)
        if (!error) setIsFollowing(false)
      } else {
        const { error } = await supabase.from('follows').insert({
          follower_id: user.id,
          creator_id: creator.id,
        })
        if (!error) setIsFollowing(true)
      }
      router.refresh()
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Link
      href={profileHref}
      className="clipcut-card-hover flex flex-col items-center text-center gap-4 p-6 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
    >
      {/* Creator avatar */}
      <Avatar className="w-16 h-16 border border-white/20 shadow-[0_0_16px_rgba(0,212,200,0.25)]">
        <AvatarImage src={creator.avatar_url || ''} alt={displayName} />
        <AvatarFallback className="bg-white/10">
          <UserCircle2 className="w-8 h-8 text-muted-foreground" />
        </AvatarFallback>
      </Avatar>

      {/* Display name — Syne font-bold */}
      <h3
        className="text-base font-bold text-white leading-tight tracking-tight"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {displayName}
      </h3>

      {/* Bio — 2-line clamp */}
      <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">{bioText}</p>

      {/* Follow CTA — teal clipcut-pill */}
      {!isOwnProfile && (
        <button
          type="button"
          onClick={handleToggleFollow}
          disabled={isPending}
          className="clipcut-pill text-xs font-bold uppercase tracking-[0.05em] px-4 py-1.5 rounded-full disabled:opacity-60"
        >
          {isFollowing ? 'Following' : 'Follow'}
        </button>
      )}
    </Link>
  )
}
