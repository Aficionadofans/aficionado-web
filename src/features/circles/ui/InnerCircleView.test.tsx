import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockPush = vi.fn()
const mockRpc = vi.fn()
const mockRemoveChannel = vi.fn()
const mockChannelSubscribe = vi.fn()
const mockChannelOn = vi.fn()
const mockChannel = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

const mockAuthGetUser = vi.fn()
const mockCircleMetaSingle = vi.fn()
const mockMemberMaybeSingle = vi.fn()
const mockChatOrder = vi.fn()
const mockProfilesIn = vi.fn()

vi.mock('@/shared/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      getUser: mockAuthGetUser,
    },
    rpc: mockRpc,
    from: (table: string) => {
      if (table === 'circles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockCircleMetaSingle,
            }),
          }),
        }
      }
      if (table === 'circle_members') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: mockMemberMaybeSingle,
              }),
            }),
          }),
          insert: vi.fn().mockResolvedValue({ error: null }),
        }
      }
      if (table === 'chat_messages') {
        return {
          select: () => ({
            eq: () => ({
              order: mockChatOrder,
            }),
          }),
          insert: vi.fn().mockResolvedValue({ error: null }),
        }
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            in: mockProfilesIn,
          }),
        }
      }
      return {}
    },
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
  }),
}))

import { InnerCircleView } from './InnerCircleView'

describe('InnerCircleView security and realtime behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockChannelOn.mockReturnValue({ subscribe: mockChannelSubscribe })
    mockChannelSubscribe.mockReturnValue({})
    mockChannel.mockReturnValue({ on: mockChannelOn })
    mockChatOrder.mockResolvedValue({ data: [], error: null })
    mockProfilesIn.mockResolvedValue({ data: [] })
    mockMemberMaybeSingle.mockResolvedValue({ data: null })
  })

  it('does not bypass paywall client-side and initiates Stripe checkout for unsubscribed users', async () => {
    mockAuthGetUser.mockResolvedValue({ data: { user: { id: 'fan-1' } } })
    mockCircleMetaSingle.mockResolvedValue({
      data: { owner_id: 'creator-1', is_private: true },
    })
    mockRpc.mockResolvedValue({ data: false })

    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Checkout disabled in test' }),
    })
    vi.stubGlobal('fetch', fetchSpy)

    const user = userEvent.setup()
    render(
      <InnerCircleView
        username="creator1"
        ownerId="creator-1"
        circleId="circle-1"
        isPrivate={true}
      />,
    )

    const button = await screen.findByRole('button', { name: /subscribe to unlock/i })
    await user.click(button)

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/stripe/checkout',
        expect.objectContaining({ method: 'POST' }),
      )
    })
    expect(screen.queryByText(/vip lounge/i)).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('subscribes to chat_messages once when authorized and keeps channel stable while typing', async () => {
    mockAuthGetUser.mockResolvedValue({ data: { user: { id: 'fan-1' } } })
    mockCircleMetaSingle.mockResolvedValue({
      data: { owner_id: 'creator-1', is_private: true },
    })
    mockRpc.mockResolvedValue({ data: true })
    mockMemberMaybeSingle.mockResolvedValue({ data: { circle_id: 'circle-1' } })

    const user = userEvent.setup()
    render(
      <InnerCircleView
        username="creator1"
        ownerId="creator-1"
        circleId="circle-1"
        isPrivate={true}
      />,
    )

    const input = await screen.findByPlaceholderText(/chat with the inner circle/i)
    await user.type(input, 'Hello')

    expect(mockChannel).toHaveBeenCalledTimes(1)
    expect(mockRemoveChannel).not.toHaveBeenCalled()
  })
})
