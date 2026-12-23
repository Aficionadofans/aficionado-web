import { NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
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
      const { data: teaserRows } = await supabase.rpc('get_creator_content_teasers', {
        p_creator_id: creatorId ?? '',
      })
      const item = (
        (teaserRows as
          | {
              id: string
              author_id: string
              title: string
              visibility: string
              price_ppv: number | null
            }[]
          | null) ?? []
      ).find((row) => row.id === contentId)
      if (item?.visibility !== 'ppv' || !item.price_ppv) {
        return NextResponse.json({ error: 'PPV content unavailable' }, { status: 400 })
      }
      if (item.author_id === user.id) {
        return NextResponse.json({ error: 'Cannot purchase your own content' }, { status: 400 })
      }

      const unitAmount = Math.round(Number(item.price_ppv) * 100)
      if (!Number.isFinite(unitAmount) || unitAmount < 100) {
        return NextResponse.json({ error: 'Invalid PPV price' }, { status: 400 })
      }

      const returnPath = safeRedirectPath(nextPath, `/content/${item.id}`)
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: user.email,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: { name: `Unlock Drop: ${item.title}` },
              unit_amount: unitAmount,
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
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
        success_url: buildReturnUrl(siteUrl, returnPath, 'unlocked', 'true'),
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
