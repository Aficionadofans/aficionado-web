'use client'

import { useState } from 'react'

interface UnlockContentButtonProps {
  creatorId: string
  contentId: string
  visibility: string | null
  pricePpv?: number | null
  nextPath: string
}

export function UnlockContentButton({
  creatorId,
  contentId,
  visibility,
  pricePpv,
  nextPath,
}: UnlockContentButtonProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isPpv = visibility === 'ppv' && pricePpv != null

  const handleCheckout = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isPpv
            ? { type: 'ppv', creatorId, contentId, nextPath }
            : { type: 'subscription', creatorId, nextPath },
        ),
      })
      const data = (await res.json()) as {
        url?: string
        error?: string
        alreadyUnlocked?: boolean
      }
      if (res.status === 409 && data.alreadyUnlocked) {
        window.location.reload()
        return
      }
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not start checkout')
      }
      window.location.href = data.url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout')
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={handleCheckout}
        disabled={isLoading}
        className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-lg shadow-primary/25 disabled:opacity-60"
      >
        {isLoading
          ? 'Redirecting to checkout…'
          : isPpv
            ? `Unlock Drop — $${Number(pricePpv).toFixed(2)}`
            : 'Subscribe to Unlock'}
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}
