import React, { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from 'app/Custom/components/Button'
import { Pagination } from 'app/Custom/components/Pagination'
import { MessageRow } from './MessageRow'
import {
  ChatSortOrder,
  useChatMessageIndexesCountQuery,
  useChatMessageIndexesQuery,
} from 'app/gql/generated'

const PAGE_SIZE = 10

export const MessageList: React.FC = () => {
  const [params] = useSearchParams()
  const parsedPage = Number(params.get('page'))
  const currentPage =
    Number.isSafeInteger(parsedPage) &&
    parsedPage > 0 &&
    parsedPage <= 214_748_365
      ? parsedPage
      : 1

  const { data, loading, error, refetch } = useChatMessageIndexesQuery({
    variables: {
      orderBy: { createdAt: ChatSortOrder.DESC },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    },
    fetchPolicy: 'network-only',
  })

  const {
    data: countData,
    loading: countLoading,
    refetch: refetchCount,
  } = useChatMessageIndexesCountQuery({ fetchPolicy: 'network-only' })

  const entries = data?.chatMessageIndexes ?? []
  const total = countData?.chatMessageIndexesCount ?? 0
  const totalPages = Math.ceil(total / PAGE_SIZE)

  const usage = {
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    recorded: 0,
  }

  for (const entry of entries) {
    if (entry.usage) {
      usage.recorded += 1
      usage.inputTokens += entry.usage.inputTokens ?? 0
      usage.cachedTokens += entry.usage.cachedTokens ?? 0
      usage.outputTokens += entry.usage.outputTokens ?? 0
    }
  }

  const refresh = useCallback(() => {
    void Promise.all([refetch(), refetchCount()]).catch(() => undefined)
  }, [refetch, refetchCount])

  return (
    <>
      <Button onClick={refresh} disabled={loading || countLoading}>
        Обновить
      </Button>
      {loading && <p role="status">Загрузка журнала…</p>}
      {error && <p role="alert">Не удалось загрузить журнал сообщений</p>}
      {!loading && !error && total === 0 && <p>В журнале пока нет сообщений</p>}
      {total > 0 && (
        <>
          <p>Всего сообщений: {total}</p>
          <div className="usage-summary">
            <strong>Использование токенов на странице</strong>
            <span>Входные: {usage.inputTokens.toLocaleString('ru-RU')}</span>
            <span>
              Из них кешированные: {usage.cachedTokens.toLocaleString('ru-RU')}
            </span>
            <span>Выходные: {usage.outputTokens.toLocaleString('ru-RU')}</span>
            <span>
              Сообщений со статистикой: {usage.recorded} из {entries.length}
            </span>
            <small>
              Суммы по записанным данным на текущей странице. Пропущенные
              значения не учитываются.
            </small>
          </div>
          <div className="message-grid">
            {entries.map((entry) => (
              <MessageRow key={entry.id} entry={entry} />
            ))}
          </div>
        </>
      )}
      <Pagination currentPage={currentPage} totalPages={totalPages} />
    </>
  )
}
