/**
 * Extracts a human-readable error message from a Supabase Functions invocation failure.
 */
export async function extractFunctionsErrorMessage(
  error: unknown,
  fallback = 'Request failed',
): Promise<string> {
  if (!error || typeof error !== 'object') return fallback

  const maybeContext = (error as { context?: unknown }).context
  if (maybeContext instanceof Response) {
    try {
      const clone = maybeContext.clone()
      const payload = (await clone.json()) as { error?: string; message?: string }
      if (payload?.error) return payload.error
      if (payload?.message) return payload.message
    } catch {
      // Ignore non-JSON error responses and fall back to message property
    }
  }

  if (error instanceof Error && error.message) return error.message
  const msg = (error as { message?: unknown }).message
  return typeof msg === 'string' && msg.length > 0 ? msg : fallback
}
