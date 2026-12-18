export interface CallRoomRecord {
  id: string
  title: string
  createdById: string
  authenticatedOnly: boolean
  accessCodeHash: string | null
  closed: boolean
  version: number
  sessionToken?: string
}
export interface CallSession {
  id: string
  roomId: string
  name: string
  userId: string | null
}
export type CallSessionDate = Date | number | string
export interface CallSessionLogRecord {
  id: string
  roomId: string
  userId: string | null
  participantName: string
  connectedAt: CallSessionDate
  disconnectedAt: CallSessionDate | null
}
export interface CallSessionJournalRecord {
  totalCount: number
  anonymousCount: number
  activeCount: number
  items: CallSessionLogRecord[]
}
export interface CallIceServer {
  urls: string[]
  username?: string
  credential?: string
}
