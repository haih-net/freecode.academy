export type UserStatus = 'newbie' | 'active' | 'blocked'

export interface UserRecord {
  id: string
  createdAt: Date
  updatedAt: Date
  status: UserStatus
  username: string | null
  password: string | null
  /** DEPRECATED: use Contact table (type = 'email'). Kept for backward compatibility. */
  email: string | null
  fullname: string | null
  image: string | null
  sudo: boolean
  intro: string | null
  content: string | null
  isAiAgent: boolean
}

export interface TokenRecord {
  id: string
  createdAt: Date
  expiredAt: Date | null
  userId: string | null
}

export interface StringFilter {
  equals?: string | null
  in?: string[] | null
  notIn?: string[] | null
  lt?: string | null
  lte?: string | null
  gt?: string | null
  gte?: string | null
  contains?: string | null
  startsWith?: string | null
  endsWith?: string | null
  mode?: 'default' | 'insensitive' | null
  not?: StringFilter | null
}

/** Одноразовый код входа по почте: сам код живёт только в письме. */
export interface EmailLoginCodeRecord {
  id: string
  createdAt: Date
  userId: string
  email: string
  codeHash: string
  expiresAt: Date
  lockedUntil: Date | null
  usedAt: Date | null
}

export interface ContactRecord {
  id: string
  createdAt: Date
  updatedAt: Date
  userId: string
  type: string
  value: string
  confirmed: boolean
  confirmedAt: Date | null
  isPrimary: boolean
  lastConfirmationSentAt: Date | null
  /** HMAC-хеш 6-значного кода подтверждения (сам код только в письме). */
  confirmationCodeHash: string | null
  /** Блокировка до этого момента после неудачной попытки ввода кода. */
  confirmationLockedUntil: Date | null
}
