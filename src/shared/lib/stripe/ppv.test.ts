import { describe, expect, it } from 'vitest'
import {
  appendPpvSuccessParams,
  buildPpvConnectParams,
  computePlatformFeeCents,
  type PpvDbClient,
  type PpvPurchaseRow,
  transitionPpvPurchaseStatus,
  upsertPpvPurchase,
  validatePurchasablePpvContent,
} from './ppv'

function createFakeDb(initial: PpvPurchaseRow[] = []) {
  const rows: PpvPurchaseRow[] = initial.map((r) => ({ ...r }))
  let seq = rows.length

  const checkUnique = (candidate: PpvPurchaseRow, ignoreId?: string) => {
    for (const r of rows) {
      if (r.id === ignoreId) continue
      if (
        candidate.stripe_checkout_session_id &&
        r.stripe_checkout_session_id === candidate.stripe_checkout_session_id
      ) {
        return { code: '23505', message: 'duplicate session' }
      }
      if (
        candidate.stripe_payment_intent_id &&
        r.stripe_payment_intent_id === candidate.stripe_payment_intent_id
      ) {
        return { code: '23505', message: 'duplicate payment_intent' }
      }
      if (
        candidate.status === 'completed' &&
        r.status === 'completed' &&
        r.buyer_id === candidate.buyer_id &&
        r.content_id === candidate.content_id
      ) {
        return { code: '23505', message: 'duplicate completed' }
      }
    }
    return null
  }

  const db: PpvDbClient = {
    from: () => ({
      select: () => ({
        eq: (col: string, val: string) => ({
          maybeSingle: async () => {
            const match = rows.find((r) => String(r[col as keyof PpvPurchaseRow]) === val) ?? null
            return { data: match ? { ...match } : null, error: null }
          },
          eq: (col2: string, val2: string) => ({
            maybeSingle: async () => {
              const match =
                rows.find(
                  (r) =>
                    String(r[col as keyof PpvPurchaseRow]) === val &&
                    String(r[col2 as keyof PpvPurchaseRow]) === val2,
                ) ?? null
              return { data: match ? { ...match } : null, error: null }
            },
          }),
        }),
      }),
      insert: (payload) => ({
        select: () => ({
          single: async () => {
            const candidate: PpvPurchaseRow = {
              id: `row_${++seq}`,
              buyer_id: String(payload.buyer_id),
              content_id: String(payload.content_id),
              amount_cents: Number(payload.amount_cents),
              currency: String(payload.currency),
              status: payload.status as PpvPurchaseRow['status'],
              stripe_checkout_session_id:
                (payload.stripe_checkout_session_id as string | null) ?? null,
              stripe_payment_intent_id: (payload.stripe_payment_intent_id as string | null) ?? null,
            }
            const err = checkUnique(candidate)
            if (err) return { data: null, error: err }
            rows.push(candidate)
            return { data: { ...candidate }, error: null }
          },
        }),
      }),
      update: (payload) => ({
        eq: (col: string, val: string) => ({
          select: () => ({
            single: async () => {
              const idx = rows.findIndex((r) => String(r[col as keyof PpvPurchaseRow]) === val)
              if (idx < 0) return { data: null, error: { message: 'not found' } }
              const updated: PpvPurchaseRow = {
                ...rows[idx],
                ...(payload as Partial<PpvPurchaseRow>),
              }
              const err = checkUnique(updated, updated.id)
              if (err) return { data: null, error: err }
              rows[idx] = updated
              return { data: { ...updated }, error: null }
            },
          }),
        }),
      }),
    }),
  }

  return { db, rows }
}

describe('web PPV helpers', () => {
  it('computes Connect fee amounts and handles missing Stripe accounts', () => {
    expect(computePlatformFeeCents(1250, 20)).toBe(250)
    expect(buildPpvConnectParams({ amountCents: 1250, stripeAccountId: '' })).toEqual({})
    expect(
      buildPpvConnectParams({
        amountCents: 1250,
        stripeAccountId: 'acct_web_1',
        platformFeePercent: 10,
      }),
    ).toEqual({
      transfer_data: { destination: 'acct_web_1' },
      application_fee_amount: 125,
    })
  })

  it('builds Checkout success URLs with literal {CHECKOUT_SESSION_ID}', () => {
    expect(appendPpvSuccessParams('https://aficionado.fans/content/xyz', 'xyz')).toBe(
      'https://aficionado.fans/content/xyz?unlocked=true&content_id=xyz&session_id={CHECKOUT_SESSION_ID}',
    )
  })

  it('rejects unready, rejected, or self-owned PPV content', () => {
    expect(
      validatePurchasablePpvContent(
        {
          id: 'c1',
          author_id: 'owner',
          visibility: 'ppv',
          price_ppv: 5,
          status: 'ready',
          moderation_status: 'rejected',
        },
        'buyer',
      ).ok,
    ).toBe(false)
  })

  it('reconciles payment_intent before checkout.session without duplicate rows', async () => {
    const { db, rows } = createFakeDb()
    const piRes = await upsertPpvPurchase(db, {
      buyerId: 'u1',
      contentId: 'c1',
      amountCents: 500,
      status: 'completed',
      stripePaymentIntentId: 'pi_1',
    })
    expect(piRes.error).toBeNull()

    const csRes = await upsertPpvPurchase(db, {
      buyerId: 'u1',
      contentId: 'c1',
      amountCents: 500,
      status: 'completed',
      stripeCheckoutSessionId: 'cs_1',
      stripePaymentIntentId: 'pi_1',
    })
    expect(csRes.error).toBeNull()
    expect(rows).toHaveLength(1)
    expect(rows[0].stripe_checkout_session_id).toBe('cs_1')
    expect(rows[0].stripe_payment_intent_id).toBe('pi_1')
  })

  it('blocks downgrading refunded purchase back to completed', async () => {
    const { db, rows } = createFakeDb()
    await upsertPpvPurchase(db, {
      buyerId: 'u1',
      contentId: 'c1',
      amountCents: 500,
      status: 'completed',
      stripePaymentIntentId: 'pi_r',
    })
    await transitionPpvPurchaseStatus(db, {
      stripePaymentIntentId: 'pi_r',
      nextStatus: 'refunded',
    })
    await upsertPpvPurchase(db, {
      buyerId: 'u1',
      contentId: 'c1',
      amountCents: 500,
      status: 'completed',
      stripePaymentIntentId: 'pi_r',
    })
    expect(rows[0].status).toBe('refunded')
  })
})
