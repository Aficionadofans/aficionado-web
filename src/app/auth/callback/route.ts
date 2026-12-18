import type { EmailOtpType } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createClient } from '@/shared/lib/supabase/server'

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const tokenHash = requestUrl.searchParams.get('token_hash')
  const type = requestUrl.searchParams.get('type') as EmailOtpType | null
  const error = requestUrl.searchParams.get('error')
  const errorDescription = requestUrl.searchParams.get('error_description')
  const userType = requestUrl.searchParams.get('userType')

  // Handle OAuth/magic link errors from Supabase
  if (error) {
    console.error('Auth callback error:', error, errorDescription)
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set(
      'message',
      errorDescription ?? 'Authentication failed. Please try again.',
    )
    return NextResponse.redirect(loginUrl)
  }

  const supabase = await createClient()
  let authFailedMessage: string | null = null

  if (code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
    if (exchangeError) {
      console.error('Code exchange error:', exchangeError.message)
      const isPkceVerifierError =
        exchangeError.message.toLowerCase().includes('code verifier') ||
        exchangeError.message.toLowerCase().includes('non-empty')
      authFailedMessage = isPkceVerifierError
        ? 'Your email may already be confirmed. Please sign in with your email and password.'
        : 'Session could not be established. Please sign in again.'
    }
  } else if (tokenHash && type) {
    const { error: verifyError } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    })
    if (verifyError) {
      console.error('OTP verify error:', verifyError.message)
      authFailedMessage =
        'Confirmation link is invalid or expired. Please sign in or request a new link.'
    }
  }

  if (authFailedMessage) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('message', authFailedMessage)
    return NextResponse.redirect(loginUrl)
  }

  // If userType is provided (from an OAuth signup flow), ensure the profile is updated
  if ((code || (tokenHash && type)) && (userType === 'fan' || userType === 'aficionado')) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      // We do an update. Note that the handle_new_user trigger may have already
      // inserted a row with a null user_type.
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ user_type: userType })
        .eq('id', user.id)
        .is('user_type', null) // Only set it if it hasn't been set yet (prevents overwriting established users on subsequent logins)

      if (updateError) {
        console.error('Failed to set OAuth userType:', updateError.message)
      }
    }
  }

  // Redirect to the originally requested safe relative path, update-password for recovery, or /home
  const rawNext = requestUrl.searchParams.get('next')
  const defaultNext = type === 'recovery' ? '/update-password' : '/home'
  const next = rawNext?.startsWith('/') && !rawNext.startsWith('//') ? rawNext : defaultNext
  return NextResponse.redirect(new URL(next, request.url))
}
