'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'

export async function createPost(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Not authenticated')

  const content = formData.get('content') as string
  const contentId = formData.get('content_id') as string | null

  // At least text or media must be provided
  if ((!content || content.trim().length === 0) && !contentId) {
    throw new Error('Post content cannot be empty')
  }

  const aiTone = formData.get('ai_tone') as string | null
  if (aiTone) {
    await supabase.from('profiles').update({ ai_tone: aiTone }).eq('id', user.id)
  }

  let mediaUrl: string | null = null
  if (contentId) {
    // Always store an internal app route instead of raw mux: protocol links
    mediaUrl = `/content/${contentId}`

    if (content?.trim()) {
      await supabase
        .from('content')
        .update({ description: content.trim() })
        .eq('id', contentId)
        .eq('author_id', user.id)
    }
  }

  const { error } = await supabase.from('posts').insert({
    author_id: user.id,
    content: content?.trim() || '',
    ...(mediaUrl && { media_url: mediaUrl }),
  })

  if (error) {
    console.error('Error creating post:', error)
    throw new Error('Could not create post')
  }

  revalidatePath('/home')
  redirect('/home')
}
