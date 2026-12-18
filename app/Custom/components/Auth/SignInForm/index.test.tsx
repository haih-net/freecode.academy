// @vitest-environment jsdom
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client'
import { ApolloProvider } from '@apollo/client/react'
import { SignInForm } from './index'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function setup(success: boolean, networkError = false) {
  const request = vi.fn()
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      (operation) =>
        new Observable((observer) => {
          request(operation.variables)
          const timer = setTimeout(() => {
            if (networkError) {
              observer.error(new Error('Network unavailable'))
            } else {
              observer.next({
                data: {
                  response: {
                    __typename: 'AuthPayload',
                    success,
                    token: success ? 'test-token' : null,
                    message: 'Неверный пароль',
                  },
                },
              })
              observer.complete()
            }
          }, 20)

          return () => clearTimeout(timer)
        }),
    ),
  })

  const reset = vi.spyOn(client, 'resetStore')
  const onSuccess = vi.fn()
  render(
    <ApolloProvider client={client}>
      <SignInForm onSuccessHandler={onSuccess} />
    </ApolloProvider>,
  )
  fireEvent.change(screen.getByLabelText('Логин или электронная почта'), {
    target: { value: ' owner ' },
  })
  fireEvent.change(screen.getByLabelText('Пароль'), {
    target: { value: ' secret ' },
  })
  const form = screen.getByRole('button', { name: 'Войти' }).closest('form')
  if (!form) {
    throw new Error('Sign-in form missing')
  }
  fireEvent.submit(form)
  return { request, reset, onSuccess, form }
}

describe('sign in', () => {
  it('stores the token, refreshes Apollo state and prevents duplicate submissions', async () => {
    const { request, reset, onSuccess, form } = setup(true)
    fireEvent.submit(form)
    expect(
      (
        screen.getByRole('button', {
          name: /^(Вход…|Войти)$/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
    expect(request).toHaveBeenCalledExactlyOnceWith({
      where: { username: 'owner' },
      data: { password: ' secret ' },
    })
    expect(localStorage.getItem('token')).toBe('test-token')
    expect(reset).toHaveBeenCalledOnce()
  })

  it('shows invalid credentials without storing a token', async () => {
    const { reset, onSuccess } = setup(false)
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Неверный логин или пароль.',
    )
    expect(localStorage.getItem('token')).toBeNull()
    expect(reset).not.toHaveBeenCalled()
    expect(onSuccess).not.toHaveBeenCalled()
    expect(
      (
        screen.getByRole('button', {
          name: /^(Вход…|Войти)$/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false)
  })

  it('allows retry after a network error', async () => {
    const { onSuccess } = setup(false, true)
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Не удалось войти. Попробуйте ещё раз.',
    )
    expect(onSuccess).not.toHaveBeenCalled()
    expect(
      (
        screen.getByRole('button', {
          name: /^(Вход…|Войти)$/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false)
  })

  it('requests a one-time code and signs in with it', async () => {
    const request = vi.fn()
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            request(operation.operationName, operation.variables)
            observer.next({
              data:
                operation.operationName === 'requestEmailLogin'
                  ? { requestEmailLogin: true }
                  : {
                      response: {
                        __typename: 'AuthPayload',
                        success: true,
                        token: 'code-token',
                        message: null,
                      },
                    },
            })
            observer.complete()
          }),
      ),
    })

    const onSuccess = vi.fn()
    render(
      <ApolloProvider client={client}>
        <SignInForm onSuccessHandler={onSuccess} />
      </ApolloProvider>,
    )
    fireEvent.change(screen.getByLabelText('Логин или электронная почта'), {
      target: { value: 'user@example.test' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Забыли пароль? Войти по коду' }),
    )

    // Форма переключается сразу, пароль не требуется.
    expect(screen.queryByLabelText('Пароль')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Получить код' }))

    const codeInput = await screen.findByLabelText('Код из письма')
    expect(request).toHaveBeenCalledWith('requestEmailLogin', {
      identifier: 'user@example.test',
    })
    fireEvent.change(codeInput, { target: { value: '123456' } })
    fireEvent.submit(codeInput.closest('form') as HTMLFormElement)

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
    expect(request).toHaveBeenCalledWith('signinByEmailCode', {
      identifier: 'user@example.test',
      code: '123456',
    })
    expect(localStorage.getItem('token')).toBe('code-token')
  })

  it('shows why no letter was sent instead of a false success', async () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(
        () =>
          new Observable((observer) => {
            observer.next({
              errors: [
                {
                  message: 'Пользователь с таким логином или почтой не найден',
                },
              ],
            })
            observer.complete()
          }),
      ),
    })

    render(
      <ApolloProvider client={client}>
        <SignInForm />
      </ApolloProvider>,
    )
    fireEvent.change(screen.getByLabelText('Логин или электронная почта'), {
      target: { value: 'ghost@example.test' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Забыли пароль? Войти по коду' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Получить код' }))

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Пользователь с таким логином или почтой не найден',
    )
    expect(screen.queryByLabelText('Код из письма')).toBeNull()
    expect(screen.queryByText(/Письмо с кодом отправлено/)).toBeNull()
  })

  it('switches to the code form even when the login field is empty', async () => {
    const client = new ApolloClient({
      cache: new InMemoryCache(),
      link: ApolloLink.empty(),
    })

    render(
      <ApolloProvider client={client}>
        <SignInForm />
      </ApolloProvider>,
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Забыли пароль? Войти по коду' }),
    )
    expect(screen.queryByLabelText('Пароль')).toBeNull()
    expect(screen.getByLabelText('Логин или электронная почта')).toHaveProperty(
      'value',
      '',
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
