'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { moderateContentAction } from './actions'

export function ModerationActionButtons({ contentId }: { contentId: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const handleDecision = (status: 'approved' | 'rejected') => {
    setError(null)
    startTransition(async () => {
      const result = await moderateContentAction(contentId, status)
      if (!result.ok) {
        setError(result.error ?? 'Failed to update moderation status')
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-end gap-1 shrink-0">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleDecision('approved')}
          disabled={isPending}
          className="text-[11px] px-2.5 py-1 rounded-md font-semibold bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 transition-colors disabled:opacity-50"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => handleDecision('rejected')}
          disabled={isPending}
          className="text-[11px] px-2.5 py-1 rounded-md font-semibold bg-destructive/10 text-destructive border border-destructive/30 hover:bg-destructive/20 transition-colors disabled:opacity-50"
        >
          Reject
        </button>
      </div>
      {error && <span className="text-[10px] text-destructive">{error}</span>}
    </div>
  )
}
