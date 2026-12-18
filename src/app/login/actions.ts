'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/shared/lib/supabase/server'

export type AuthActionState = {
  error: string | null
  success: string | null
  pendingConfirmationEmail?: string | null
} | null

async function resolveOrigin(): Promise<string> {
  const headersList = await headers()
  const originHeader = headersList.get('origin')
  if (originHeader) return originHeader

  const forwardedHost = headersList.get('x-forwarded-host') ?? headersList.get('host')
  if (forwardedHost) {
    const proto = headersList.get('x-forwarded-proto') ?? 'https'
    return `${proto}://${forwardedHost}`
  }

  return process.env.NEXT_PUBLIC_SITE_URL ?? 'https://aficionado.fans'
}

export async function authAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const rawEmail = (formData.get('email') as string | null) ?? ''
  const email = rawEmail.trim().toLowerCase()
  const password = (formData.get('password') as string | null) ?? ''
  const mode = (formData.get('mode') as string | null) ?? ''
  const rawUserType = (formData.get('userType') as string | null) ?? ''
  const userType = rawUserType === 'aficionado' ? 'aficionado' : 'fan'
  const rawZip = formData.get('zipCode') as string | null
  const zipCode = rawZip ? rawZip.trim() : ''

  const supabase = await createClient()
  const origin = await resolveOrigin()

  let redirectPath = ''

  try {
    if (mode === 'signup') {
      if (!email || !password) return { error: 'Email and password are required', success: null }
      if (password.length < 6) {
        return { error: 'Password must be at least 6 characters', success: null }
      }
      if (zipCode && !/^\d{5}(-\d{4})?$/.test(zipCode)) {
        return { error: 'Invalid zip code format. Use 5 digits (e.g. 90210)', success: null }
      }

      const { error, data } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback`,
          data: {
            user_type: userType,
            ...(zipCode ? { zip_code: zipCode } : {}),
          },
        },
      })

      if (error) return { error: error.message, success: null }

      if (!data.session && data.user) {
        // Supabase returns an empty identities array when the email is already registered.
        if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            error:
              'An account with this email already exists. Please sign in or reset your password.',
            success: null,
          }
        }
        return {
          success: 'Check your email for the confirmation link.',
          error: null,
          pendingConfirmationEmail: email,
        }
      }
    } else if (mode === 'resend_confirmation') {
      if (!email) return { error: 'Email is required to resend confirmation', success: null }

      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${origin}/auth/callback`,
        },
      })
      if (error) return { error: error.message, success: null }
      return {
        success: 'Confirmation email resent! Please check your inbox and spam folder.',
        error: null,
        pendingConfirmationEmail: email,
      }
    } else if (mode === 'login') {
      if (!email || !password) return { error: 'Email and password are required', success: null }

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      if (error) return { error: error.message, success: null }
    } else if (mode === 'magic_link') {
      if (!email) return { error: 'Email is required', success: null }

      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${origin}/auth/callback`,
        },
      })
      if (error) return { error: error.message, success: null }
      return { success: 'Magic link sent! Check your email.', error: null }
    } else if (mode === 'forgot_password') {
      if (!email) return { error: 'Email is required', success: null }

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/update-password`,
      })
      if (error) return { error: error.message, success: null }
      return { success: 'Password reset instructions sent to your email.', error: null }
    } else {
      return { error: 'Invalid action', success: null }
    }

    if (mode === 'login' || mode === 'signup') {
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aalData?.nextLevel === 'aal2') {
        redirectPath = '/login/mfa'
      } else {
        redirectPath = '/home'
      }
    }
  } catch (err: unknown) {
    return { error: (err as Error).message || 'An error occurred', success: null }
  }

  if (redirectPath) {
    if (redirectPath === '/home') {
      revalidatePath('/', 'layout')
    }
    redirect(redirectPath)
  }

  return { error: null, success: null }
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}
