'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/shared/lib/supabase/server'

export async function moderateContentAction(
  contentId: string,
  status: 'approved' | 'rejected',
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'Unauthorized' }
  }

  const { data: isAdmin } = await supabase.rpc('get_my_is_admin')
  if (!isAdmin) {
    return { ok: false, error: 'Forbidden' }
  }

  const { error } = await supabase
    .from('content')
    .update({ moderation_status: status })
    .eq('id', contentId)

  if (error) {
    return { ok: false, error: error.message }
  }

  revalidatePath('/admin')
  revalidatePath('/admin/moderation')
  revalidatePath('/home')
  revalidatePath(`/content/${contentId}`)

  return { ok: true }
}
