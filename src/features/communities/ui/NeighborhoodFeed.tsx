'use client'

import { ArrowLeft, MapPin, Send, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/shared/lib/supabase/client'

interface NeighborhoodPost {
  id: string
  content: string | null
  created_at: string
  author_username: string | null
}

export function NeighborhoodFeed({ userZipCode = '' }: { userZipCode?: string }) {
  const initialZip = userZipCode.trim()
  const [targetZip, setTargetZip] = useState(initialZip)
  const [posts, setPosts] = useState<NeighborhoodPost[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hasZip = Boolean(userZipCode && userZipCode.trim().length > 0)
  const isVerified =
    hasZip &&
    Boolean(targetZip) &&
    (userZipCode === targetZip ||
      userZipCode.startsWith(targetZip) ||
      targetZip.startsWith(userZipCode))

  const fetchLocalPosts = useCallback(async () => {
    if (!isVerified || !targetZip) {
      setPosts([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const supabase = createClient()
      const { data, error: queryErr } = await supabase
        .from('posts')
        .select('id, content, created_at, profiles!inner(username, zip_code)')
        .is('circle_id', null)
        .eq('profiles.zip_code', targetZip)
        .order('created_at', { ascending: false })
        .limit(30)

      if (queryErr) {
        setError(queryErr.message)
        return
      }

      setPosts(
        (data ?? []).map((row) => {
          const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
          return {
            id: row.id,
            content: row.content,
            created_at: row.created_at,
            author_username: (prof as { username?: string | null })?.username ?? null,
          }
        }),
      )
    } finally {
      setLoading(false)
    }
  }, [isVerified, targetZip])

  useEffect(() => {
    fetchLocalPosts()
  }, [fetchLocalPosts])

  const handleSend = async () => {
    const trimmed = draft.trim()
    if (!trimmed || submitting || !isVerified) return
    setSubmitting(true)
    setError(null)
    try {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setError('Please sign in to post in Local Square.')
        return
      }
      const { error: insertErr } = await supabase.from('posts').insert({
        author_id: user.id,
        content: trimmed,
      })
      if (insertErr) {
        setError(insertErr.message)
        return
      }
      setDraft('')
      await fetchLocalPosts()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="h-[100dvh] w-full bg-black flex flex-col max-w-md mx-auto relative border-x border-white/5 shadow-2xl">
      {/* Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-black/80 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <Link href="/communities">
            <button
              type="button"
              aria-label="Back to communities"
              className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
            </button>
          </Link>
          <div>
            <h1 className="text-lg font-bold text-white">Local Square</h1>
            <p className="text-xs text-primary font-medium flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Zip: {targetZip || 'Unset'}
            </p>
          </div>
        </div>
      </div>

      {/* Strict Boundary Enforcement */}
      {!isVerified ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center animate-fade-in-up">
          <div className="w-24 h-24 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(239,68,68,0.2)]">
            <ShieldAlert className="w-12 h-12 text-red-500" />
          </div>
          <h2 className="text-2xl font-black text-white mb-2 uppercase tracking-widest drop-shadow-md">
            Access Denied
          </h2>
          <p className="text-red-300 font-medium mb-2">
            {targetZip ? (
              <>
                You do not live in <span className="text-white font-bold">{targetZip}</span>.
              </>
            ) : (
              'Set your verified Zip Code to enter your Local Square.'
            )}
          </p>
          <p className="text-muted-foreground text-sm max-w-[90%] mx-auto mb-8">
            Neighborhood communities are strictly segregated by verified Zip Codes to ensure safe,
            authentic local connections.
          </p>

          <div className="glass-panel p-4 rounded-2xl w-full">
            {hasZip ? (
              <>
                <p className="text-sm text-white/70 mb-3">
                  Try visiting your verified neighborhood:
                </p>
                <button
                  type="button"
                  onClick={() => setTargetZip(userZipCode)}
                  className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-bold uppercase tracking-wider hover:bg-[#00BCAF] transition-all duration-200 shadow-[0_0_20px_rgba(0,212,200,0.3)] active:scale-[0.98]"
                >
                  Go to {userZipCode}
                </button>
              </>
            ) : (
              <>
                <p className="text-sm text-white/70 mb-3">
                  You haven&apos;t set your Zip Code yet:
                </p>
                <Link
                  href="/settings"
                  className="block w-full py-3 text-center rounded-xl bg-primary text-primary-foreground font-bold uppercase tracking-wider hover:bg-[#00BCAF] transition-all duration-200 shadow-[0_0_20px_rgba(0,212,200,0.3)] active:scale-[0.98]"
                >
                  Configure Zip Code in Settings →
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col animate-fade-in">
          <div className="p-4 bg-primary/10 border-b border-primary/20 mb-4 flex items-center justify-between">
            <span className="text-sm font-bold text-primary">Verified Resident · {targetZip}</span>
            <span className="text-xs text-white font-medium">Local Feed</span>
          </div>

          {error && (
            <div className="mx-4 mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {error}
            </div>
          )}

          {/* Real Zip-Scoped Posts */}
          <div className="flex-1 overflow-y-auto px-4 pb-24 space-y-4 hide-scrollbar">
            {loading ? (
              <div className="text-center text-xs text-muted-foreground py-10">
                Loading neighborhood updates…
              </div>
            ) : posts.length === 0 ? (
              <div className="glass-panel p-6 rounded-2xl text-center text-sm text-muted-foreground">
                No neighborhood updates in {targetZip} yet. Start the conversation below!
              </div>
            ) : (
              posts.map((post) => {
                const label = post.author_username ? `@${post.author_username}` : 'Neighbor'
                const initial = (post.author_username?.[0] ?? 'N').toUpperCase()
                return (
                  <div key={post.id} className="glass-panel p-4 rounded-2xl">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/40 flex items-center justify-center">
                        <span className="text-primary font-bold text-xs">{initial}</span>
                      </div>
                      <div>
                        <h4 className="text-white font-bold text-sm">{label}</h4>
                        <p className="text-xs text-muted-foreground">
                          {new Date(post.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-white/90 break-words">{post.content}</p>
                  </div>
                )
              })
            )}
          </div>

          {/* Create Post Input */}
          <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black via-black to-transparent">
            <div className="relative">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSend()
                }}
                placeholder={`Share with neighbors in ${targetZip}...`}
                className="w-full bg-white/10 border border-white/20 rounded-full py-3 px-4 pr-12 text-sm text-white focus:outline-none focus:border-bio-teal/50 transition-colors backdrop-blur-md"
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={!draft.trim() || submitting}
                aria-label="Send neighborhood post"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-bio-teal text-black flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-50"
              >
                <Send className="w-4 h-4 ml-1" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
