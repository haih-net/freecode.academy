import type * as React from 'react'
import { useCallback, useState } from 'react'
import { Button } from 'app/Custom/components/Button'
import { useCallRoomSessionsQuery } from 'app/gql/generated'

const DATE_FORMAT = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeStyle: 'medium',
})

const PAGE_SIZE = 25

const formatDate = (value: string): string =>
  DATE_FORMAT.format(new Date(value))

const CallSessionJournalContent: React.FC<{ roomId: string }> = ({
  roomId,
}) => {
  const [limit, setLimit] = useState(PAGE_SIZE)
  const { data, loading, error } = useCallRoomSessionsQuery({
    variables: { roomId, limit, offset: 0 },
    fetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: true,
  })

  const showMore = useCallback(
    (): void => setLimit((current) => current + PAGE_SIZE),
    [],
  )

  const journal = data?.callRoomSessions

  return (
    <div aria-busy={loading}>
      {!journal && loading && <p>Загрузка журнала…</p>}
      {error && <p role="alert">Не удалось загрузить журнал подключений.</p>}
      {journal && (
        <>
          <dl className="session-summary">
            <div>
              <dt>Всего подключений</dt>
              <dd>{journal.totalCount}</dd>
            </div>
            <div>
              <dt>Анонимных</dt>
              <dd>{journal.anonymousCount}</dd>
            </div>
            <div>
              <dt>Сейчас подключено</dt>
              <dd>{journal.activeCount}</dd>
            </div>
          </dl>
          {journal.items.length === 0 ? (
            <p>Подключений пока не было.</p>
          ) : (
            <div className="session-table-wrap">
              <table className="session-table">
                <caption>История подключений к комнате</caption>
                <thead>
                  <tr>
                    <th scope="col">Участник</th>
                    <th scope="col">Начало</th>
                    <th scope="col">Завершение</th>
                  </tr>
                </thead>
                <tbody>
                  {journal.items.map((session) => (
                    <tr key={session.id}>
                      <th scope="row">
                        {session.userId ? session.participantName : 'Аноним'}
                      </th>
                      <td>
                        <time dateTime={session.connectedAt}>
                          {formatDate(session.connectedAt)}
                        </time>
                      </td>
                      <td>
                        {session.disconnectedAt ? (
                          <time dateTime={session.disconnectedAt}>
                            {formatDate(session.disconnectedAt)}
                          </time>
                        ) : (
                          <span>Подключение активно</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {journal.items.length < journal.totalCount && (
            <Button variant="secondary" disabled={loading} onClick={showMore}>
              {loading ? 'Загрузка…' : 'Показать ещё'}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

export const CallSessionJournal: React.FC<{ roomId: string }> = ({
  roomId,
}) => {
  const [open, setOpen] = useState(false)
  const handleToggle = useCallback(
    (event: React.SyntheticEvent<HTMLDetailsElement>): void =>
      setOpen(event.currentTarget.open),
    [],
  )

  return (
    <details
      className="panel session-journal"
      open={open}
      onToggle={handleToggle}
    >
      <summary>Журнал подключений</summary>
      {open && <CallSessionJournalContent roomId={roomId} />}
    </details>
  )
}
