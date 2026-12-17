import { type SyntheticEvent, useCallback, useEffect, useState } from 'react'
import { useApolloClient } from '@apollo/client/react'
import { useAppContext } from 'app/Custom/components/AppContext'
import { Button } from 'app/Custom/components/Button'
import {
  MeDocument,
  useConfirmContactByCodeMutation,
  useResendContactConfirmationMutation,
} from 'app/gql/generated'
import { isContactConfirmationEnabled } from 'app/Custom/helpers/contactConfirmation'
import { EmailConfirmationNoticeStyled } from './styles'

const PROFILE_POLL_INTERVAL_MS = 5000
const CODE_PATTERN = /^\d{6}$/

export const EmailConfirmationNotice: React.FC = () => {
  const { user } = useAppContext() ?? {}
  const client = useApolloClient()
  const [resend, { loading }] = useResendContactConfirmationMutation()
  const [confirmByCode, { loading: codeLoading }] =
    useConfirmContactByCodeMutation()

  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [showCodeForm, setShowCodeForm] = useState(false)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)

  const availableAt = user?.emailConfirmationResendAvailableAt
    ? new Date(user.emailConfirmationResendAvailableAt).getTime()
    : null

  const needsConfirmation = Boolean(
    isContactConfirmationEnabled() &&
    user &&
    user.email &&
    user.emailConfirmed === false,
  )

  useEffect(() => {
    if (!availableAt || availableAt <= Date.now()) {
      return
    }
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [availableAt])

  // Пока адрес не подтверждён, периодически перезапрашиваем профиль:
  // подтверждение могло прийти из другой вкладки или с другого устройства.
  useEffect(() => {
    if (!needsConfirmation) {
      return
    }
    const timer = setInterval(() => {
      void client
        .refetchQueries({ include: [MeDocument] })
        .catch(() => undefined)
    }, PROFILE_POLL_INTERVAL_MS)

    return () => clearInterval(timer)
  }, [needsConfirmation, client])

  const remaining = availableAt
    ? Math.max(0, Math.ceil((availableAt - now) / 1000))
    : 0

  const refetchProfile = useCallback(async (): Promise<void> => {
    await client
      .refetchQueries({ include: [MeDocument] })
      .catch(() => undefined)
  }, [client])

  const handleResend = useCallback(async () => {
    setError(null)
    setSent(false)
    setShowCodeForm(true)
    try {
      const result = await resend()
      if (!result.data?.resendContactConfirmation) {
        throw new Error('Не удалось отправить письмо')
      }
      setSent(true)
      await refetchProfile()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Не удалось отправить письмо',
      )
    }
  }, [resend, refetchProfile])

  const toggleCodeForm = useCallback(() => {
    setShowCodeForm((value) => !value)
  }, [])

  const onCodeChange = useCallback(
    (event: SyntheticEvent<HTMLInputElement>) => {
      setCode(event.currentTarget.value)
    },
    [],
  )

  const submitCode = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault()
      setCodeError(null)
      const email = user?.email ?? ''
      if (!email || !CODE_PATTERN.test(code.trim())) {
        setCodeError('Введите 6-значный код из письма.')
        return
      }
      try {
        const result = await confirmByCode({
          variables: { email, code: code.trim() },
        })

        if (!result.data?.confirmContactByCode) {
          throw new Error('Не удалось подтвердить email')
        }
        await refetchProfile()
      } catch (caught) {
        setCodeError(
          caught instanceof Error
            ? caught.message
            : 'Не удалось подтвердить email',
        )
      }
    },
    [user?.email, code, confirmByCode, refetchProfile],
  )

  if (!needsConfirmation) {
    return null
  }

  return (
    <EmailConfirmationNoticeStyled
      role="region"
      aria-labelledby="email-confirmation-heading"
    >
      <div className="email-confirmation-text">
        <h2 id="email-confirmation-heading">
          Подтвердите адрес электронной почты
        </h2>
        <p>
          Мы отправили письмо на <b>{user?.email}</b>. Перейдите по ссылке из
          письма или введите 6-значный код из него.
        </p>
        <p>
          Если письма нет во «Входящих», проверьте папку «Спам» и отметьте его
          как «Не спам».
        </p>
        {error && <p role="alert">{error}</p>}
        {sent && !error && <p>Письмо отправлено повторно.</p>}
        {!showCodeForm && (
          <button
            type="button"
            className="email-confirmation-link"
            onClick={toggleCodeForm}
          >
            Ввести код вручную
          </button>
        )}
        {showCodeForm && (
          <form className="email-confirmation-form" onSubmit={submitCode}>
            <label>
              Код из письма
              <input
                type="text"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={onCodeChange}
                autoFocus
                required
              />
            </label>
            {codeError && <p role="alert">{codeError}</p>}
            <Button type="submit" disabled={codeLoading}>
              {codeLoading ? 'Проверяем…' : 'Подтвердить код'}
            </Button>
          </form>
        )}
      </div>
      <Button
        type="button"
        variant="warning"
        onClick={handleResend}
        disabled={loading || remaining > 0}
      >
        {remaining > 0
          ? `Отправить ещё раз через ${remaining} с`
          : 'Отправить письмо ещё раз'}
      </Button>
    </EmailConfirmationNoticeStyled>
  )
}
