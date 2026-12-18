// @vitest-environment jsdom
import type * as React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { useCallRoomSessionsQuery } = vi.hoisted(() => ({
  useCallRoomSessionsQuery: vi.fn(),
}))

vi.mock('app/gql/generated', () => ({ useCallRoomSessionsQuery }))

import { CallSessionJournal } from './CallSessionJournal'

beforeEach(() => {
  useCallRoomSessionsQuery.mockImplementation(
    (options: { variables: { limit: number } }) => ({
      data: {
        callRoomSessions: {
          totalCount: 51,
          anonymousCount: 2,
          activeCount: 1,
          items: Array.from(
            { length: Math.min(options.variables.limit, 51) },
            (_, index) => ({
              id: String(index),
              userId: index === 0 ? null : 'user',
              participantName: index === 0 ? 'Аноним' : 'Ирина',
              connectedAt: '2026-12-15T10:00:00.000Z',
              disconnectedAt: index === 2 ? null : '2026-12-15T10:05:00.000Z',
            }),
          ),
        },
      },
      loading: false,
      error: undefined,
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('loads the journal on opening and requests the next page', () => {
  const { container } = render(<CallSessionJournal roomId="room" />)
  expect(useCallRoomSessionsQuery).not.toHaveBeenCalled()

  const details = container.querySelector('details')
  if (!details) {
    throw new Error('Журнал не отрисован')
  }
  details.open = true
  fireEvent(details, new Event('toggle'))

  expect(screen.getByText('Аноним')).toBeTruthy()
  expect(screen.getAllByText('Ирина')).toHaveLength(24)
  expect(screen.getByRole('button', { name: 'Показать ещё' })).toBeTruthy()
  expect(useCallRoomSessionsQuery.mock.calls[0]?.[0]).toMatchObject({
    variables: { roomId: 'room', limit: 25, offset: 0 },
  })

  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё' }))
  expect(useCallRoomSessionsQuery.mock.calls.at(-1)?.[0]).toMatchObject({
    variables: { roomId: 'room', limit: 50, offset: 0 },
  })
})
