// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { Header } from './index'

const { context } = vi.hoisted(() => ({
  context: {
    user: null as null | {
      sudo: boolean
      username: string
      email?: string | null
      emailConfirmed?: boolean | null
    },
    userLoading: false,
  },
}))

vi.mock('app/Custom/components/AppContext', () => ({
  useAppContext: () => context,
}))
vi.mock('../../components/Chat/hooks/useOpenChatWithMessage', () => ({
  useOpenChatWithMessage: () => vi.fn(),
}))
vi.mock('../../components/Auth/SignOutButton', () => ({
  SignOutButton: () => null,
}))
vi.mock('app/Custom/components/UserAvatar', () => ({ UserAvatar: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

it.each([
  { name: 'гость', user: null, visible: false },
  {
    name: 'обычный пользователь',
    user: { sudo: false, username: 'user' },
    visible: false,
  },
  { name: 'sudo', user: { sudo: true, username: 'admin' }, visible: true },
])('меню звонков и документации: $name', ({ user, visible }) => {
  context.user = user
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  )
  for (const name of ['Видеозвонки', 'Документация']) {
    const link = screen.queryByRole('link', { name })
    if (visible) {
      expect(link).not.toBeNull()
    } else {
      expect(link).toBeNull()
    }
  }
  expect(
    screen.getByRole('link', { name: 'На главную' }).getAttribute('href'),
  ).toBe('/')
})

it.each([
  {
    name: 'email не подтверждён',
    emailConfirmed: false,
    visible: true,
  },
  {
    name: 'email подтверждён',
    emailConfirmed: true,
    visible: false,
  },
  {
    name: 'email не задан',
    emailConfirmed: null,
    visible: false,
  },
])('кнопка подтверждения email: $name', ({ emailConfirmed, visible }) => {
  vi.stubEnv('VITE_CONTACT_CONFIRMATION_ENABLED', 'true')
  context.user = {
    sudo: false,
    username: 'user',
    email: 'user@example.com',
    emailConfirmed,
  }
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  )
  const button = screen.queryByRole('button', { name: 'Подтвердите email' })
  if (visible) {
    expect(button).not.toBeNull()
    expect(button?.getAttribute('title')).toBe('Подтвердите email')
  } else {
    expect(button).toBeNull()
  }
})

it('кнопка подтверждения email скрыта без включённой механики', () => {
  vi.stubEnv('VITE_CONTACT_CONFIRMATION_ENABLED', '')
  context.user = {
    sudo: false,
    username: 'user',
    email: 'user@example.com',
    emailConfirmed: false,
  }
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  )
  expect(screen.queryByRole('button', { name: 'Подтвердите email' })).toBeNull()
})
