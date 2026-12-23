import { describe, expect, it } from 'vitest'
import { extractFunctionsErrorMessage } from './functions-error'

describe('extractFunctionsErrorMessage', () => {
  it('extracts JSON error string from FunctionsHttpError Response context', async () => {
    const error = {
      message: 'Edge Function returned a non-2xx status code',
      context: new Response(
        JSON.stringify({ error: 'Only Aficionado creators can upload videos.' }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    }

    await expect(extractFunctionsErrorMessage(error, 'Fallback')).resolves.toBe(
      'Only Aficionado creators can upload videos.',
    )
  })

  it('falls back gracefully when context is not JSON', async () => {
    const error = new Error('Network error')
    await expect(extractFunctionsErrorMessage(error, 'Fallback')).resolves.toBe('Network error')
  })
})
