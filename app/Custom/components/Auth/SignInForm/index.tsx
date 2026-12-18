import { TextField } from '../../controls/TextField'
import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  Controller,
  FormProvider,
  useForm,
  type ControllerProps,
} from 'react-hook-form'
import { yupResolver } from '@hookform/resolvers/yup'
import { useApolloClient } from '@apollo/client/react'
import {
  useRequestEmailLoginMutation,
  useSigninByEmailCodeMutation,
  useSigninMutation,
  type SigninMutation,
} from 'app/gql/generated'
import { Button } from '../../Button'
import { SignInFormData } from './interfaces'
import { signInSchema } from './schema'
import { SignInFormStyled, SignInSwitchStyled } from './styles'

export interface SignInFormProps {
  onSuccessHandler?: (data: SigninMutation['response']) => void
  loading?: boolean
}

type Mode = 'password' | 'code'

const CODE_PATTERN = /^\d{6}$/
const RESEND_COOLDOWN_MS = 60_000

export const SignInForm: React.FC<SignInFormProps> = ({
  onSuccessHandler,
  loading = false,
}) => {
  const id = useId()
  const client = useApolloClient()
  const [signin] = useSigninMutation()
  const [requestEmailLogin, { loading: requestPending }] =
    useRequestEmailLoginMutation()

  const [signinByEmailCode, { loading: codePending }] =
    useSigninByEmailCodeMutation()

  const [mode, setMode] = useState<Mode>('password')
  const [error, setError] = useState<string | null>(null)
  const [codeIdentifier, setCodeIdentifier] = useState('')
  const [code, setCode] = useState('')
  const [codeSentAt, setCodeSentAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const pending = useRef(false)
  const form = useForm<SignInFormData>({
    defaultValues: { username: '', password: '' },
    mode: 'all',
    reValidateMode: 'onChange',
    resolver: yupResolver(signInSchema),
  })

  const [certificatePending, setCertificatePending] = useState(false)
  const disabled = loading || certificatePending || form.formState.isSubmitting

  useEffect(() => {
    if (!codeSentAt) {
      return
    }
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [codeSentAt])

  const resendIn = codeSentAt
    ? Math.max(0, Math.ceil((codeSentAt + RESEND_COOLDOWN_MS - now) / 1000))
    : 0

  const finishSignIn = useCallback(
    async (token: string): Promise<void> => {
      localStorage.setItem('token', token)
      await client.resetStore()
      onSuccessHandler?.({ success: true, message: null, token })
    },
    [client, onSuccessHandler],
  )

  const onSubmit = useCallback(
    async ({ username, password }: SignInFormData): Promise<void> => {
      if (loading || pending.current) {
        return
      }
      pending.current = true
      setError(null)
      try {
        const { data } = await signin({
          variables: {
            where: username.includes('@') ? { email: username } : { username },
            data: { password },
          },
        })

        const response = data?.response
        if (!response?.success || !response.token) {
          setError('Неверный логин или пароль.')
          return
        }
        await finishSignIn(response.token)
      } catch {
        setError('Не удалось войти. Попробуйте ещё раз.')
      } finally {
        pending.current = false
      }
    },
    [loading, signin, finishSignIn],
  )

  /** Письмо с кодом: принимаем и логин, и почту — сервер сам найдёт адрес. */
  const sendCode = useCallback(
    async (identifier: string): Promise<void> => {
      const value = identifier.trim()
      if (!value) {
        setError('Укажите логин или электронную почту.')
        return
      }
      setError(null)
      try {
        await requestEmailLogin({ variables: { identifier: value } })
        setCodeIdentifier(value)
        setCode('')
        setCodeSentAt(Date.now())
        setNow(Date.now())
        setMode('code')
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : 'Не удалось отправить письмо с кодом.',
        )
      }
    },
    [requestEmailLogin],
  )

  /** Переключает форму в режим кода, не требуя пароля и валидации логина. */
  const startCodeSignIn = useCallback(() => {
    const username = form.getValues('username').trim()
    setError(null)
    setCode('')
    setCodeSentAt(null)
    setCodeIdentifier(username)
    setMode('code')
  }, [form])

  const resendCode = useCallback(
    () => sendCode(codeIdentifier),
    [sendCode, codeIdentifier],
  )

  const onIdentifierChange = useCallback(
    (event: React.SyntheticEvent<HTMLInputElement>) => {
      setCodeIdentifier(event.currentTarget.value)
    },
    [],
  )

  const onSubmitCode = useCallback(
    async (event: React.SyntheticEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault()
      if (pending.current) {
        return
      }
      if (!codeSentAt) {
        await sendCode(codeIdentifier)
        return
      }
      const value = code.trim()
      if (!CODE_PATTERN.test(value)) {
        setError('Введите 6-значный код из письма.')
        return
      }
      pending.current = true
      setError(null)
      try {
        const { data } = await signinByEmailCode({
          variables: { identifier: codeIdentifier, code: value },
        })

        const response = data?.response
        if (!response?.success || !response.token) {
          setError(response?.message ?? 'Не удалось войти по коду.')
          return
        }
        await finishSignIn(response.token)
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : 'Не удалось войти по коду.',
        )
      } finally {
        pending.current = false
      }
    },
    [
      code,
      codeIdentifier,
      codeSentAt,
      sendCode,
      signinByEmailCode,
      finishSignIn,
    ],
  )

  const certificateSignIn = useCallback(async () => {
    if (pending.current) {
      return
    }
    pending.current = true
    setCertificatePending(true)
    setError(null)
    try {
      const request = async (force: boolean) => {
        const response = await fetch('/api/client-certificate/signin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force }),
        })

        const result = await response.json()
        if (!response.ok) {
          throw new Error(result.message)
        }
        return result
      }

      let result = await request(false)
      if (result.kind === 'confirm') {
        if (
          !window.confirm(
            'На сайте уже есть пользователь с правами sudo. Создать ещё одного?',
          )
        ) {
          return
        }
        result = await request(true)
      }
      if (typeof result.token !== 'string') {
        throw new Error('Не удалось войти по сертификату.')
      }
      await finishSignIn(result.token)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Не удалось войти по сертификату.',
      )
    } finally {
      pending.current = false
      setCertificatePending(false)
    }
  }, [finishSignIn])

  const fieldRenderer = useCallback<ControllerProps<SignInFormData>['render']>(
    ({ field, fieldState: { error } }) => {
      const isPassword = field.name === 'password'
      const fieldId = id + '-' + field.name
      return (
        <>
          <label htmlFor={fieldId}>
            {isPassword ? 'Пароль' : 'Логин или электронная почта'}
          </label>
          <TextField
            {...field}
            id={fieldId}
            type={isPassword ? 'password' : 'text'}
            autoComplete={isPassword ? 'current-password' : 'username'}
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? fieldId + '-error' : undefined}
          />
          {error && (
            <p id={fieldId + '-error'} role="alert">
              {error.message}
            </p>
          )}
        </>
      )
    },
    [disabled, id],
  )

  const onCodeChange = useCallback(
    (event: React.SyntheticEvent<HTMLInputElement>) => {
      setCode(event.currentTarget.value)
    },
    [],
  )

  const backToPassword = useCallback(() => {
    setError(null)
    setMode('password')
  }, [])

  if (mode === 'code') {
    const busy = codePending || requestPending
    const codeSent = codeSentAt !== null

    return (
      <SignInFormStyled onSubmit={onSubmitCode} noValidate aria-busy={busy}>
        <p>
          {codeSent
            ? 'Письмо с кодом отправлено. Введите код из него или откройте ссылку — она войдёт автоматически.'
            : 'Укажите логин или электронную почту — пришлём код и ссылку для входа без пароля.'}
        </p>
        <label htmlFor={id + '-identifier'}>Логин или электронная почта</label>
        <TextField
          id={id + '-identifier'}
          name="identifier"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          disabled={busy || codeSent}
          value={codeIdentifier}
          onChange={onIdentifierChange}
        />
        {codeSent && (
          <>
            <label htmlFor={id + '-code'}>Код из письма</label>
            <TextField
              id={id + '-code'}
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              required
              disabled={busy}
              value={code}
              onChange={onCodeChange}
            />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <Button
          type="submit"
          disabled={busy || (!codeSent && !codeIdentifier.trim())}
        >
          {requestPending
            ? 'Отправляем код…'
            : codePending
              ? 'Вход…'
              : codeSent
                ? 'Войти'
                : 'Получить код'}
        </Button>
        {codeSent && (
          <SignInSwitchStyled
            type="button"
            disabled={busy || resendIn > 0}
            onClick={resendCode}
          >
            {resendIn > 0
              ? 'Отправить код ещё раз через ' + resendIn + ' с'
              : 'Отправить код ещё раз'}
          </SignInSwitchStyled>
        )}
        <SignInSwitchStyled type="button" onClick={backToPassword}>
          Войти с паролем
        </SignInSwitchStyled>
      </SignInFormStyled>
    )
  }

  return (
    <SignInFormStyled
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      aria-busy={disabled}
    >
      <FormProvider {...form}>
        <Controller
          name="username"
          control={form.control}
          render={fieldRenderer}
        />
        <Controller
          name="password"
          control={form.control}
          render={fieldRenderer}
        />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={disabled}>
          {disabled ? 'Вход…' : 'Войти'}
        </Button>
        {import.meta.env.VITE_CLIENT_CERT_LOGIN === 'true' && (
          <Button type="button" disabled={disabled} onClick={certificateSignIn}>
            Войти по сертификату
          </Button>
        )}
        <SignInSwitchStyled
          type="button"
          disabled={disabled || requestPending}
          onClick={startCodeSignIn}
        >
          {requestPending ? 'Отправляем код…' : 'Забыли пароль? Войти по коду'}
        </SignInSwitchStyled>
      </FormProvider>
    </SignInFormStyled>
  )
}
