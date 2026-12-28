'use client'

import { Loader2, RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'

interface UnlockStatusClientProps {
  contentId: string
  sessionId?: string
}

const POLL_DELAYS_MS = [1500, 2500, 4000, 6000]

export function UnlockStatusClient({ contentId, sessionId }: UnlockStatusClientProps) {
  const router = useRouter()
  const [phase, setPhase] = useState<'verifying' | 'pending' | 'blocked'>('verifying')
  const [message, setMessage] = useState('Confirming your payment & unlocking drop…')
  const cancelledRef = useRef(false)

  const runVerification = useCallback(async () => {
    setPhase('verifying')
    setMessage('Confirming your payment & unlocking drop…')

    const cleanSessionId =
      sessionId && sessionId !== '{CHECKOUT_SESSION_ID}' ? sessionId.trim() : ''

    if (cleanSessionId) {
      try {
        const res = await fetch('/api/stripe/verify-ppv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: cleanSessionId, contentId }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          unlocked?: boolean
          status?: string
          error?: string
        }
        if (cancelledRef.current) return
        if (res.ok && data.unlocked) {
          setMessage('Payment confirmed — loading video…')
          router.refresh()
          return
        }
        if (data.status === 'refunded' || data.status === 'disputed') {
          setPhase('blocked')
          setMessage(`This purchase is currently ${data.status} and cannot unlock the video.`)
          return
        }
        if (data.status === 'failed') {
          setPhase('blocked')
          setMessage('Payment did not complete. Please try again.')
          return
        }
      } catch {
        // Fall through to webhook refresh polling
      }
    }

    for (const delay of POLL_DELAYS_MS) {
      if (cancelledRef.current) return
      router.refresh()
      await new Promise((resolve) => setTimeout(resolve, delay))
    }

    if (!cancelledRef.current) {
      setPhase('pending')
      setMessage(
        'Payment is still confirming. If you were charged, click Check again in a few seconds.',
      )
    }
  }, [contentId, router, sessionId])

  useEffect(() => {
    cancelledRef.current = false
    void runVerification()
    return () => {
      cancelledRef.current = true
    }
  }, [runVerification])

  return (
    <div className="mb-5 flex flex-col items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-5 py-4 max-w-md">
      <div className="flex items-center gap-2 text-sm font-medium text-off-white">
        {phase === 'verifying' && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
        <span>{message}</span>
      </div>
      {phase === 'pending' && (
        <button
          type="button"
          onClick={() => void runVerification()}
          className="inline-flex items-center gap-1.5 rounded-full bg-surface px-4 py-1.5 text-xs font-semibold text-off-white border border-white/10 hover:bg-white/10 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Check again</span>
        </button>
      )}
    </div>
  )
}
