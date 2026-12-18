import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useApolloClient } from '@apollo/client/react'
import { MeDocument, useConfirmContactMutation } from 'app/gql/generated'
import { ConfirmContactPageStyled } from './styles'

type State = 'pending' | 'success' | 'error'

export const ConfirmContactPage: React.FC = () => {
  const [params] = useSearchParams()
  const token = params.get('token')
  const client = useApolloClient()
  const [confirmByToken] = useConfirmContactMutation()
  const started = useRef(false)
  const [state, setState] = useState<State>('pending')
  const [message, setMessage] = useState<string | null>(null)

  const refetchProfile = useCallback(async (): Promise<void> => {
    await client
      .refetchQueries({ include: [MeDocument] })
      .catch(() => undefined)
  }, [client])

  useEffect(() => {
    if (started.current) {
      return
    }
    started.current = true
    if (!token) {
      setState('error')
      setMessage('В ссылке нет токена подтверждения.')
      return
    }
    void (async () => {
      try {
        const result = await confirmByToken({ variables: { token } })
        if (!result.data?.confirmContact) {
          throw new Error('Не удалось подтвердить email')
        }
        setState('success')
        await refetchProfile()
      } catch (caught) {
        setState('error')
        setMessage(
          caught instanceof Error
            ? caught.message
            : 'Не удалось подтвердить email',
        )
      }
    })()
  }, [token, confirmByToken, refetchProfile])

  return (
    <ConfirmContactPageStyled>
      <h1>Подтверждение email</h1>
      {state === 'pending' && <p role="status">Проверяем ссылку…</p>}
      {state === 'success' && (
        <p role="status">Адрес электронной почты подтверждён. Спасибо!</p>
      )}
      {state === 'error' && (
        <p role="alert">{message ?? 'Не удалось подтвердить email.'}</p>
      )}
      <p>
        <Link to="/panel/profile">Профиль</Link>
      </p>
    </ConfirmContactPageStyled>
  )
}
