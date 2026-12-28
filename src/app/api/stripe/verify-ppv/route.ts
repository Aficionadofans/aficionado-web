import { createClient as createAdminClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { type PpvDbClient, upsertPpvPurchase } from '@/shared/lib/stripe/ppv'
import { createClient } from '@/shared/lib/supabase/server'

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await req.json().catch(() => null)) as {
      sessionId?: string
      contentId?: string
    } | null
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
    const expectedContentId =
      typeof body?.contentId === 'string' ? body.contentId.trim() : undefined

    if (!sessionId || sessionId === '{CHECKOUT_SESSION_ID}') {
      return NextResponse.json({ error: 'Valid sessionId is required' }, { status: 400 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
    }

    const stripe = getStripe()
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    const meta = session.metadata ?? {}

    if (session.mode !== 'payment' || meta.type !== 'ppv' || !meta.content_id || !meta.fan_id) {
      return NextResponse.json({ error: 'Session is not a PPV purchase' }, { status: 400 })
    }
    if (meta.fan_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (expectedContentId && meta.content_id !== expectedContentId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (session.payment_status !== 'paid') {
      return NextResponse.json({
        unlocked: false,
        status: session.payment_status,
        contentId: meta.content_id,
      })
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey)
    const { data, error } = await upsertPpvPurchase(supabaseAdmin as unknown as PpvDbClient, {
      buyerId: meta.fan_id,
      contentId: meta.content_id,
      amountCents: session.amount_total ?? 100,
      currency: session.currency ?? 'usd',
      status: 'completed',
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === 'string' ? session.payment_intent : null,
    })

    if (error) {
      console.error('PPV verification upsert error:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const status = data?.status ?? 'completed'
    return NextResponse.json({
      unlocked: status === 'completed',
      status,
      contentId: meta.content_id,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Verify PPV session error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
