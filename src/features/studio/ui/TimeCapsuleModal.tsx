'use client'

import { Calendar, Lock, UploadCloud, X } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { createClient } from '@/shared/lib/supabase/client'
import { extractFunctionsErrorMessage } from '@/shared/lib/supabase/functions-error'

export function TimeCapsuleModal({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [description, setDescription] = useState('')
  const [unlockDate, setUnlockDate] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file || !unlockDate || isSubmitting) return

    setError(null)
    setIsSubmitting(true)

    try {
      const supabase = createClient()
      const { data: uploadMeta, error: fnError } = await supabase.functions.invoke(
        'api/mux/upload',
        {
          body: {
            title: `Time Capsule (Target: ${new Date(unlockDate).toLocaleDateString()})`,
            description: description.trim() || `Scheduled capsule drop (${unlockDate})`,
            visibility: 'subscriber',
          },
        },
      )

      if (fnError) {
        throw new Error(await extractFunctionsErrorMessage(fnError, 'Could not start upload'))
      }
      if (!uploadMeta?.url) {
        throw new Error('Mux upload URL missing from server response')
      }

      const putRes = await fetch(uploadMeta.url, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type || 'video/mp4',
        },
        body: file,
      })

      if (!putRes.ok) {
        throw new Error(`Upload rejected with status ${putRes.status}`)
      }

      setSuccess(true)
      setTimeout(() => {
        onClose()
      }, 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload time capsule')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg glass-panel p-1 rounded-3xl overflow-hidden shadow-2xl shadow-black/50 border border-white/10 bg-black/80">
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-indigo-400" />
            Bury Time Capsule
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting || success}
            className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-muted-foreground hover:bg-white/10 hover:text-white transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {success ? (
            <div className="flex flex-col items-center justify-center py-8 animate-fade-in-up">
              <div className="w-16 h-16 rounded-full bg-indigo-500/20 flex items-center justify-center mb-4">
                <Lock className="w-8 h-8 text-indigo-400" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">Capsule Uploaded!</h3>
              <p className="text-muted-foreground text-center">
                Your VIP drop is processing on Mux and will publish shortly.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Upload Video
                </label>
                <div className="border-2 border-dashed border-white/10 rounded-2xl p-8 flex flex-col items-center justify-center bg-white/5 hover:bg-white/10 transition-colors cursor-pointer group relative overflow-hidden">
                  <input
                    type="file"
                    accept="video/*"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  {file ? (
                    <div className="text-center">
                      <div className="text-indigo-400 font-bold mb-1">{file.name}</div>
                      <div className="text-xs text-muted-foreground">Ready to upload</div>
                    </div>
                  ) : (
                    <>
                      <UploadCloud className="w-10 h-10 text-muted-foreground group-hover:text-indigo-400 mb-3 transition-colors" />
                      <p className="text-white font-medium mb-1">Click or drag video to upload</p>
                      <p className="text-xs text-muted-foreground">MP4, WebM up to 1GB</p>
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2 flex items-center gap-2">
                  <Calendar className="w-4 h-4" /> Target Date
                </label>
                <input
                  type="datetime-local"
                  value={unlockDate}
                  onChange={(e) => setUnlockDate(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-white focus:outline-none focus:border-indigo-500/50 transition-colors [&::-webkit-calendar-picker-indicator]:filter [&::-webkit-calendar-picker-indicator]:invert"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Teaser Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell your fans what's inside this drop..."
                  className="w-full h-24 bg-white/5 border border-white/10 rounded-xl p-3 text-white placeholder:text-muted-foreground focus:outline-none focus:border-indigo-500/50 transition-colors resize-none text-sm"
                ></textarea>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !file || !unlockDate}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-indigo-500 text-white font-bold tracking-wider hover:bg-indigo-400 transition-all shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:shadow-[0_0_30px_rgba(99,102,241,0.5)] disabled:opacity-50 disabled:active:scale-100 active:scale-95"
              >
                <span>{isSubmitting ? 'Uploading Drop...' : 'Upload VIP Drop'}</span>
                {!isSubmitting && <Lock className="w-4 h-4 ml-1" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
