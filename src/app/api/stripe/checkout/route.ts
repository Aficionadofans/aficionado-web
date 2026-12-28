import { createClient as createAdminClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import {
  appendPpvSuccessParams,
  buildPpvConnectParams,
  validatePurchasablePpvContent,
} from '@/shared/lib/stripe/ppv'
import { createClient } from '@/shared/lib/supabase/server'

function safeRedirectPath(rawPath?: string, fallback = '/home'): string {
  if (!rawPath || typeof rawPath !== 'string') return fallback
  const trimmed = rawPath.trim()
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('://')) {
    return trimmed
  }
  return fallback
}

function buildReturnUrl(siteUrl: string, path: string, param: string, value: string): string {
  const url = new URL(path, siteUrl)
  url.searchParams.set(param, value)
  return url.toString()
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { type, creatorId, contentId, priceId, amount, message, nextPath } = body as {
      type?: 'tip' | 'subscription' | 'ppv'
      creatorId?: string
      contentId?: string
      priceId?: string
      amount?: number // cents, for tips
      message?: string
      nextPath?: string
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
    if (!siteUrl) {
      return NextResponse.json({ error: 'NEXT_PUBLIC_SITE_URL not configured' }, { status: 500 })
    }

    const stripe = getStripe()

    // ── One-time PPV video unlock ────────────────────────────────────────
    if (type === 'ppv') {
      if (!contentId) {
        return NextResponse.json({ error: 'contentId is required' }, { status: 400 })
      }
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
      if (!supabaseUrl || !serviceRoleKey) {
        return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
      }

      const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey)
      const { data: item } = await supabaseAdmin
        .from('content')
        .select('id, author_id, title, visibility, price_ppv, status, moderation_status')
        .eq('id', contentId)
        .maybeSingle()

      const validation = validatePurchasablePpvContent(item, user.id)
      if (!validation.ok || !item) {
        return NextResponse.json(
          { error: validation.ok ? 'PPV content unavailable' : validation.error },
          { status: 400 },
        )
      }

      const { data: blocked } = await supabaseAdmin
        .from('blocked_users')
        .select('id')
        .eq('blocker_id', user.id)
        .eq('blocked_id', item.author_id)
        .maybeSingle()
      if (blocked) {
        return NextResponse.json({ error: 'PPV content unavailable' }, { status: 400 })
      }

      const { data: existingPurchase } = await supabaseAdmin
        .from('content_purchases')
        .select('id')
        .eq('buyer_id', user.id)
        .eq('content_id', item.id)
        .eq('status', 'completed')
        .maybeSingle()
      if (existingPurchase) {
        return NextResponse.json(
          { error: 'Content already unlocked', alreadyUnlocked: true },
          { status: 409 },
        )
      }

      const { data: creatorProfile } = await supabaseAdmin
        .from('profiles')
        .select('stripe_account_id, platform_fee_percent')
        .eq('id', item.author_id)
        .maybeSingle()

      const connectParams = buildPpvConnectParams({
        amountCents: validation.amountCents,
        stripeAccountId: creatorProfile?.stripe_account_id,
        platformFeePercent: creatorProfile?.platform_fee_percent,
      })

      const returnPath = safeRedirectPath(nextPath, `/content/${item.id}`)
      const baseSuccessUrl = new URL(returnPath, siteUrl).toString()
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: user.email,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: { name: `Unlock Drop: ${item.title}` },
              unit_amount: validation.amountCents,
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          ...connectParams,
          metadata: {
            type: 'ppv',
            fan_id: user.id,
            creator_id: item.author_id,
            content_id: item.id,
          },
        },
        metadata: {
          type: 'ppv',
          fan_id: user.id,
          creator_id: item.author_id,
          content_id: item.id,
        },
        success_url: appendPpvSuccessParams(baseSuccessUrl, item.id),
        cancel_url: buildReturnUrl(siteUrl, returnPath, 'canceled', 'true'),
      })

      return NextResponse.json({ url: session.url })
    }

    if (!creatorId) {
      return NextResponse.json({ error: 'creatorId is required' }, { status: 400 })
    }
    if (creatorId === user.id) {
      return NextResponse.json({ error: 'Cannot pay or subscribe to yourself' }, { status: 400 })
    }

    // ── One-time tip ─────────────────────────────────────────────────────
    if (type === 'tip') {
      if (!amount || amount < 100) {
        return NextResponse.json({ error: 'Minimum tip is $1.00' }, { status: 400 })
      }

      const { data: creatorProfile } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', creatorId)
        .maybeSingle()

      const returnPath = safeRedirectPath(
        nextPath,
        creatorProfile?.username ? `/${creatorProfile.username}` : '/home',
      )

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: user.email,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: { name: 'Fan Tip' },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          metadata: {
            type: 'tip',
            fan_id: user.id,
            creator_id: creatorId,
            message: message ?? '',
          },
        },
        success_url: buildReturnUrl(siteUrl, returnPath, 'tip', 'success'),
        cancel_url: buildReturnUrl(siteUrl, returnPath, 'tip', 'canceled'),
      })

      return NextResponse.json({ url: session.url })
    }

    // ── Subscription ─────────────────────────────────────────────────────
    const { data: creatorProfile } = await supabase
      .from('profiles')
      .select(
        'username, platform_fee_percent, monthly_price_cents, stripe_price_id, stripe_account_id',
      )
      .eq('id', creatorId)
      .single()

    if (!creatorProfile) {
      return NextResponse.json({ error: 'Creator not found' }, { status: 404 })
    }

    const effectivePriceId = priceId || creatorProfile.stripe_price_id
    const monthlyCents = Math.max(100, creatorProfile.monthly_price_cents ?? 999)
    const lineItem = effectivePriceId
      ? { price: effectivePriceId, quantity: 1 }
      : {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `VIP Membership — @${creatorProfile.username ?? 'creator'}`,
            },
            unit_amount: monthlyCents,
            recurring: { interval: 'month' as const },
          },
          quantity: 1,
        }

    const feePercent = creatorProfile.platform_fee_percent ?? 20
    const connectAccount = creatorProfile.stripe_account_id
    const returnPath = safeRedirectPath(
      nextPath,
      creatorProfile.username ? `/${creatorProfile.username}` : '/home',
    )

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      customer_email: user.email,
      line_items: [lineItem],
      subscription_data: {
        metadata: { fan_id: user.id, creator_id: creatorId },
        ...(connectAccount
          ? {
              transfer_data: { destination: connectAccount },
              application_fee_percent: feePercent,
            }
          : {}),
      },
      success_url: buildReturnUrl(siteUrl, returnPath, 'subscribed', 'true'),
      cancel_url: buildReturnUrl(siteUrl, returnPath, 'canceled', 'true'),
    })

    return NextResponse.json({ url: session.url })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Stripe checkout error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
