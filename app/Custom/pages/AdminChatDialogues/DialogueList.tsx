import type React from 'react'
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from 'app/Custom/components/Button'
import { Pagination } from 'app/Custom/components/Pagination'
import {
  ChatSortOrder,
  useChatDialoguesCountQuery,
  useChatDialoguesQuery,
} from 'app/gql/generated'
import { DialogueCard } from './DialogueCard'

const PAGE_SIZE = 20

export const DialogueList: React.FC = () => {
  const [params] = useSearchParams()
  const parsedPage = Number(params.get('page'))
  const currentPage =
    Number.isSafeInteger(parsedPage) &&
    parsedPage > 0 &&
    parsedPage <= 214_748_365
      ? parsedPage
      : 1

  const { data, loading, error, refetch } = useChatDialoguesQuery({
    variables: {
      orderBy: { createdAt: ChatSortOrder.DESC, id: ChatSortOrder.ASC },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    },
    fetchPolicy: 'network-only',
  })

  const {
    data: countData,
    loading: countLoading,
    refetch: refetchCount,
  } = useChatDialoguesCountQuery({ fetchPolicy: 'network-only' })

  const dialogues = data?.chatDialogues ?? []
  const total = countData?.chatDialoguesCount ?? 0
  const totalPages = Math.ceil(total / PAGE_SIZE)

  const refresh = useCallback(() => {
    void Promise.all([refetch(), refetchCount()]).catch(() => undefined)
  }, [refetch, refetchCount])

  return (
    <>
      <Button onClick={refresh} disabled={loading || countLoading}>
        Обновить
      </Button>
      {loading ? (
        <p role="status">Загрузка диалогов…</p>
      ) : error ? (
        <p role="alert">Не удалось загрузить диалоги</p>
      ) : (
        <>
          <p>Всего диалогов: {total}</p>
          {total === 0 && <p>Диалогов пока нет</p>}
          {total > 0 && (
            <div className="dialogue-grid">
              {dialogues.map((dialogue) => (
                <DialogueCard key={dialogue.id} dialogue={dialogue} />
              ))}
            </div>
          )}
        </>
      )}
      <Pagination currentPage={currentPage} totalPages={totalPages} />
    </>
  )
}
