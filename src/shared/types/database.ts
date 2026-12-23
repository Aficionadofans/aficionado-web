/**
 * Shared domain types for the Aficionado platform.
 * Maps 1:1 to the Supabase database schema.
 *
 * Convention: import from '@/shared/types/database' — never
 * create ad-hoc inline types that duplicate schema columns.
 */

// ──────────────────────────────────────────
// Discriminated union literals
// ──────────────────────────────────────────

import type { Database } from './supabase'

export type UserType = 'fan' | 'aficionado' | 'creator' | 'admin'
export type ContentVisibility = 'public' | 'subscriber' | 'ppv'
export type ModerationStatus = 'approved' | 'pending_review' | 'rejected'
export type SubscriptionStatus = 'active' | 'canceled' | 'past_due'

export type Profile = Database['public']['Tables']['profiles']['Row']
export type Content = Database['public']['Tables']['content']['Row']
export type Subscription = Database['public']['Tables']['subscriptions']['Row']
export type WaitlistEntry = Database['public']['Tables']['creator_waitlists']['Row']
export type Post = Database['public']['Tables']['posts']['Row']
export type CheckIn = Database['public']['Tables']['check_ins']['Row']
export type Circle = Database['public']['Tables']['circles']['Row']
export type LiveMessage = Database['public']['Tables']['live_messages']['Row']
export type ChatMessage = Database['public']['Tables']['chat_messages']['Row']

export type ContentWithProfile = Content & {
  profiles: Pick<Profile, 'username' | 'avatar_url'> | null
}

export type PostWithProfile = Post & {
  profiles: Pick<Profile, 'avatar_url' | 'ai_tone'> | null
}

export type DistributedFeedItem =
  Database['public']['Functions']['get_distributed_feed']['Returns'][number]

export type LocalCreatorItem =
  Database['public']['Functions']['get_local_creators']['Returns'][number]

export type CreatorContentTeaser =
  Database['public']['Functions']['get_creator_content_teasers']['Returns'][number]
