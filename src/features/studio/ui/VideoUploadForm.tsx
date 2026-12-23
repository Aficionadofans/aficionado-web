'use client'

import MuxUploader from '@mux/mux-uploader-react'
import { Sparkles, Video } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { createClient } from '@/shared/lib/supabase/client'
import { extractFunctionsErrorMessage } from '@/shared/lib/supabase/functions-error'

export function VideoUploadForm({
  onUploadStart: _onUploadStart,
  onUploadSuccess: _onUploadSuccess,
}: {
  onUploadStart?: (contentId: string) => void
  onUploadSuccess?: () => void
}) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'subscriber' | 'ppv'>('subscriber')
  const [pricePpv, setPricePpv] = useState<string>('')
  const [distributionMode, setDistributionMode] = useState<
    'creator_zip' | 'targeted_zips' | 'global'
  >('creator_zip')
  const [targetZips, setTargetZips] = useState('')
  const [targetRadiusMiles, setTargetRadiusMiles] = useState(15)

  const supabase = createClient()

  const [isSuccess, setIsSuccess] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  // Custom endpoint logic for the Mux uploader to fetch the upload URL from our backend
  const getUploadUrl = async () => {
    setUploadError(null)
    if (!title.trim()) {
      const msg = 'Please enter a video title before uploading.'
      setUploadError(msg)
      throw new Error(msg)
    }
    const parsedPrice = Number.parseFloat(pricePpv)
    if (visibility === 'ppv' && (Number.isNaN(parsedPrice) || parsedPrice < 1)) {
      const msg = 'Pay-Per-View price must be at least $1.00.'
      setUploadError(msg)
      throw new Error(msg)
    }

    try {
      const { data, error } = await supabase.functions.invoke('api/mux/upload', {
        body: {
          title: title.trim(),
          description,
          visibility,
          pricePpv: visibility === 'ppv' ? parsedPrice : null,
          distributionMode,
          targetRadiusMiles: Number(targetRadiusMiles),
          targetZips:
            distributionMode === 'targeted_zips'
              ? targetZips
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : undefined,
        },
      })
      if (error) {
        throw new Error(await extractFunctionsErrorMessage(error, 'Could not start upload'))
      }
      if (!data?.url) throw new Error('Upload URL missing from server response')
      _onUploadStart?.(data.contentId)
      return data.url
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Upload initialization failed'
      setUploadError(msg)
      console.error('Upload error:', e)
      throw e
    }
  }

  const handleUploadSuccess = () => {
    setUploadError(null)
    setIsSuccess(true)
    _onUploadSuccess?.()
    setTitle('')
    setDescription('')
  }

  return (
    <div className="liquid-glass p-6 animate-fade-in-up">
      {uploadError && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-semibold flex items-center justify-between animate-fade-in">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-xs underline hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}
      {isSuccess && (
        <div className="mb-6 p-4 rounded-xl bg-primary/10 border border-primary/30 text-primary text-sm font-semibold flex items-center justify-between animate-fade-in">
          <span>
            ✓ Video uploaded successfully! It is currently processing and will appear on the feed
            shortly.
          </span>
          <button
            type="button"
            onClick={() => setIsSuccess(false)}
            className="text-xs underline hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-4">
        <div>
          <input
            type="text"
            className="w-full bg-transparent border-none text-off-white placeholder:text-muted-foreground focus:outline-none text-2xl font-bold"
            placeholder="Video Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div>
          <textarea
            className="w-full h-24 bg-transparent border-none resize-none text-off-white placeholder:text-muted-foreground focus:outline-none text-base"
            placeholder="Tell your fans about this video..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          ></textarea>
        </div>

        <div className="h-px w-full bg-white/10 my-4"></div>

        <div className="mb-6">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 mb-3">
            <Sparkles className="w-3 h-3 text-primary" />
            Visibility
          </label>
          <div className="flex flex-wrap gap-3">
            {(['public', 'subscriber', 'ppv'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVisibility(v)}
                className={cn(
                  'px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-300 border',
                  visibility === v
                    ? 'bg-primary/20 text-primary border-primary/30'
                    : 'bg-white/5 text-muted-foreground border-white/5 hover:bg-white/10 hover:text-off-white',
                )}
              >
                {v === 'subscriber' ? 'Subscribers' : v === 'ppv' ? 'Pay-Per-View' : 'Public'}
              </button>
            ))}
          </div>

          {visibility === 'ppv' && (
            <div className="mt-4 animate-fade-in-up">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider block mb-2">
                Price (USD)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  $
                </span>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  className="w-full bg-white/5 border border-white/10 rounded-lg py-2 pl-7 pr-4 text-off-white focus:outline-none focus:border-primary/50 transition-colors"
                  placeholder="5.00"
                  value={pricePpv}
                  onChange={(e) => setPricePpv(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-white/5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider block mb-2">
              Geo-Targeting & Local Discovery
            </label>
            <div className="flex flex-wrap gap-2 mb-3">
              {[
                { id: 'creator_zip', label: 'My Zip Code' },
                { id: 'targeted_zips', label: 'Target Specific Zip(s)' },
                { id: 'global', label: 'Global (Anywhere)' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setDistributionMode(m.id as 'creator_zip' | 'targeted_zips' | 'global')
                  }
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-xs font-medium transition-all duration-300 border',
                    distributionMode === m.id
                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                      : 'bg-white/5 text-muted-foreground border-white/5 hover:bg-white/10 hover:text-off-white',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {distributionMode !== 'global' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Discovery Radius: {targetRadiusMiles} miles
                  </label>
                  <div className="flex gap-2">
                    {[5, 15, 25, 50].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setTargetRadiusMiles(r)}
                        className={cn(
                          'flex-1 py-1 rounded-lg text-xs font-medium border transition-colors',
                          targetRadiusMiles === r
                            ? 'bg-primary/20 text-primary border-primary/40'
                            : 'bg-white/5 text-muted-foreground border-white/5 hover:bg-white/10',
                        )}
                      >
                        {r} mi
                      </button>
                    ))}
                  </div>
                </div>

                {distributionMode === 'targeted_zips' && (
                  <div>
                    <label className="text-[11px] text-muted-foreground block mb-1">
                      Target Zip Code(s) (comma-separated)
                    </label>
                    <input
                      type="text"
                      className="w-full bg-white/5 border border-white/10 rounded-lg py-1.5 px-3 text-sm text-off-white placeholder:text-muted-foreground focus:outline-none focus:border-amber-500/50"
                      placeholder="90210, 10001"
                      value={targetZips}
                      onChange={(e) => setTargetZips(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="h-px w-full bg-white/10 my-4"></div>

        <div className="bg-white/5 border border-white/10 rounded-xl p-6 text-center">
          <Video className="w-8 h-8 text-muted-foreground mx-auto mb-4" />
          <MuxUploader
            endpoint={getUploadUrl}
            onSuccess={handleUploadSuccess}
            onUploadError={() => {
              setUploadError(
                (prev) =>
                  prev || 'Video upload failed. Please check your creator account and try again.',
              )
            }}
            className="mux-uploader-custom mx-auto"
          />
          <p className="text-xs text-muted-foreground mt-4">
            Uploading will immediately create and publish this content based on your visibility
            settings.
          </p>
        </div>
      </div>
    </div>
  )
}
