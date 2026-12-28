export type PpvPurchaseStatus = 'pending' | 'completed' | 'failed' | 'refunded' | 'disputed'

export interface PpvContentRow {
  id: string
  author_id: string
  title?: string | null
  visibility: string | null
  price_ppv: number | string | null
  status?: string | null
  moderation_status?: string | null
}

export interface PpvPurchaseRow {
  id: string
  buyer_id: string
  content_id: string
  amount_cents: number
  currency: string
  status: PpvPurchaseStatus
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
}

export interface UpsertPpvPurchaseInput {
  buyerId: string
  contentId: string
  amountCents: number
  currency?: string
  status: PpvPurchaseStatus
  stripeCheckoutSessionId?: string | null
  stripePaymentIntentId?: string | null
}

export interface PpvDbError {
  code?: string
  message: string
}

export interface PpvDbClient {
  from: (table: 'content_purchases') => {
    select: (columns: string) => {
      eq: (
        col: string,
        val: string,
      ) => {
        maybeSingle: () => Promise<{ data: PpvPurchaseRow | null; error: PpvDbError | null }>
        eq: (
          col2: string,
          val2: string,
        ) => {
          maybeSingle: () => Promise<{ data: PpvPurchaseRow | null; error: PpvDbError | null }>
        }
      }
    }
    insert: (row: Record<string, unknown>) => {
      select: (columns: string) => {
        single: () => Promise<{ data: PpvPurchaseRow | null; error: PpvDbError | null }>
      }
    }
    update: (row: Record<string, unknown>) => {
      eq: (
        col: string,
        val: string,
      ) => {
        select: (columns: string) => {
          single: () => Promise<{ data: PpvPurchaseRow | null; error: PpvDbError | null }>
        }
      }
    }
  }
}

const DEFAULT_PLATFORM_FEE_PERCENT = 20

export function computePlatformFeeCents(
  amountCents: number,
  platformFeePercent?: number | null,
): number {
  const safeAmount = Number.isFinite(amountCents) ? Math.max(0, Math.round(amountCents)) : 0
  const rawPercent =
    typeof platformFeePercent === 'number' && Number.isFinite(platformFeePercent)
      ? platformFeePercent
      : DEFAULT_PLATFORM_FEE_PERCENT
  const clampedPercent = Math.min(100, Math.max(0, rawPercent))
  return Math.round((safeAmount * clampedPercent) / 100)
}

export function buildPpvConnectParams(opts: {
  amountCents: number
  stripeAccountId?: string | null
  platformFeePercent?: number | null
}): {
  transfer_data?: { destination: string }
  application_fee_amount?: number
} {
  const destination = opts.stripeAccountId?.trim()
  if (!destination) return {}
  return {
    transfer_data: { destination },
    application_fee_amount: computePlatformFeeCents(opts.amountCents, opts.platformFeePercent),
  }
}

export function validatePurchasablePpvContent(
  content: PpvContentRow | null | undefined,
  buyerId: string,
): { ok: true; amountCents: number } | { ok: false; status: 400; error: string } {
  if (content?.visibility !== 'ppv' || content.price_ppv == null) {
    return { ok: false, status: 400, error: 'PPV content unavailable' }
  }
  if (content.status !== 'ready' || content.moderation_status !== 'approved') {
    return { ok: false, status: 400, error: 'PPV content is not currently available for purchase' }
  }
  if (content.author_id === buyerId) {
    return { ok: false, status: 400, error: 'Cannot purchase your own content' }
  }
  const amountCents = Math.round(Number(content.price_ppv) * 100)
  if (!Number.isFinite(amountCents) || amountCents < 100) {
    return { ok: false, status: 400, error: 'Invalid PPV price' }
  }
  return { ok: true, amountCents }
}

/**
 * Appends `unlocked=true`, `content_id`, and literal `{CHECKOUT_SESSION_ID}` without
 * percent-encoding the placeholder braces required by Stripe Checkout.
 */
export function appendPpvSuccessParams(baseUrl: string, contentId: string): string {
  const [withoutHash, hash] = baseUrl.split('#', 2)
  const [pathPart, queryPart] = withoutHash.split('?', 2)
  const params = new URLSearchParams(queryPart ?? '')
  params.set('unlocked', 'true')
  params.set('content_id', contentId)
  params.delete('session_id')
  const queryString = params.toString()
  const prefix = queryString
    ? `${pathPart}?${queryString}&session_id={CHECKOUT_SESSION_ID}`
    : `${pathPart}?session_id={CHECKOUT_SESSION_ID}`
  return hash ? `${prefix}#${hash}` : prefix
}

const STATUS_RANK: Record<PpvPurchaseStatus, number> = {
  pending: 1,
  failed: 1,
  completed: 2,
  disputed: 3,
  refunded: 4,
}

export function resolveNextPurchaseStatus(
  currentStatus: PpvPurchaseStatus,
  incomingStatus: PpvPurchaseStatus,
): PpvPurchaseStatus {
  if (currentStatus === incomingStatus) return currentStatus
  if (currentStatus === 'refunded' || currentStatus === 'disputed') {
    return STATUS_RANK[incomingStatus] >= STATUS_RANK[currentStatus]
      ? incomingStatus
      : currentStatus
  }
  if (
    currentStatus === 'completed' &&
    (incomingStatus === 'pending' || incomingStatus === 'failed')
  ) {
    return currentStatus
  }
  return incomingStatus
}

const SELECT_COLS =
  'id, buyer_id, content_id, amount_cents, currency, status, stripe_checkout_session_id, stripe_payment_intent_id'

async function findExistingPurchase(
  db: PpvDbClient,
  input: UpsertPpvPurchaseInput,
): Promise<{ row: PpvPurchaseRow | null; error: PpvDbError | null }> {
  if (input.stripeCheckoutSessionId) {
    const { data, error } = await db
      .from('content_purchases')
      .select(SELECT_COLS)
      .eq('stripe_checkout_session_id', input.stripeCheckoutSessionId)
      .maybeSingle()
    if (error) return { row: null, error }
    if (data) return { row: data, error: null }
  }

  if (input.stripePaymentIntentId) {
    const { data, error } = await db
      .from('content_purchases')
      .select(SELECT_COLS)
      .eq('stripe_payment_intent_id', input.stripePaymentIntentId)
      .maybeSingle()
    if (error) return { row: null, error }
    if (data) return { row: data, error: null }
  }

  if (input.status === 'completed') {
    const { data, error } = await db
      .from('content_purchases')
      .select(SELECT_COLS)
      .eq('buyer_id', input.buyerId)
      .eq('content_id', input.contentId)
      .maybeSingle()
    if (error) return { row: null, error }
    if (data && data.status === 'completed') return { row: data, error: null }
  }

  return { row: null, error: null }
}

export async function upsertPpvPurchase(
  db: PpvDbClient,
  input: UpsertPpvPurchaseInput,
): Promise<{ data: PpvPurchaseRow | null; error: PpvDbError | null }> {
  const safeAmount =
    Number.isFinite(input.amountCents) && input.amountCents > 0
      ? Math.round(input.amountCents)
      : 100
  const safeCurrency = (input.currency || 'usd').toLowerCase()

  for (let attempt = 0; attempt < 2; attempt++) {
    const { row: existing, error: findErr } = await findExistingPurchase(db, input)
    if (findErr) return { data: null, error: findErr }

    if (existing) {
      const nextStatus = resolveNextPurchaseStatus(existing.status, input.status)
      const mergedSessionId =
        existing.stripe_checkout_session_id ?? input.stripeCheckoutSessionId ?? null
      const mergedPaymentIntentId =
        existing.stripe_payment_intent_id ?? input.stripePaymentIntentId ?? null

      const { data, error } = await db
        .from('content_purchases')
        .update({
          status: nextStatus,
          amount_cents: safeAmount,
          currency: safeCurrency,
          stripe_checkout_session_id: mergedSessionId,
          stripe_payment_intent_id: mergedPaymentIntentId,
        })
        .eq('id', existing.id)
        .select(SELECT_COLS)
        .single()

      if (!error) return { data, error: null }
      if (error.code === '23505' && attempt === 0) continue
      return { data: null, error }
    }

    const { data, error } = await db
      .from('content_purchases')
      .insert({
        buyer_id: input.buyerId,
        content_id: input.contentId,
        amount_cents: safeAmount,
        currency: safeCurrency,
        status: input.status,
        stripe_checkout_session_id: input.stripeCheckoutSessionId ?? null,
        stripe_payment_intent_id: input.stripePaymentIntentId ?? null,
      })
      .select(SELECT_COLS)
      .single()

    if (!error) return { data, error: null }
    if (error.code === '23505' && attempt === 0) continue
    return { data: null, error }
  }

  return { data: null, error: { message: 'Failed to reconcile PPV purchase after retry' } }
}

export async function transitionPpvPurchaseStatus(
  db: PpvDbClient,
  opts: {
    stripePaymentIntentId?: string | null
    stripeCheckoutSessionId?: string | null
    nextStatus: PpvPurchaseStatus
  },
): Promise<{ updated: boolean; error: PpvDbError | null }> {
  let existing: PpvPurchaseRow | null = null

  if (opts.stripePaymentIntentId) {
    const { data, error } = await db
      .from('content_purchases')
      .select(SELECT_COLS)
      .eq('stripe_payment_intent_id', opts.stripePaymentIntentId)
      .maybeSingle()
    if (error) return { updated: false, error }
    existing = data
  }

  if (!existing && opts.stripeCheckoutSessionId) {
    const { data, error } = await db
      .from('content_purchases')
      .select(SELECT_COLS)
      .eq('stripe_checkout_session_id', opts.stripeCheckoutSessionId)
      .maybeSingle()
    if (error) return { updated: false, error }
    existing = data
  }

  if (!existing) return { updated: false, error: null }

  const resolvedStatus = resolveNextPurchaseStatus(existing.status, opts.nextStatus)
  if (resolvedStatus === existing.status) {
    return { updated: false, error: null }
  }

  const { error } = await db
    .from('content_purchases')
    .update({ status: resolvedStatus })
    .eq('id', existing.id)
    .select(SELECT_COLS)
    .single()

  return { updated: !error, error }
}
