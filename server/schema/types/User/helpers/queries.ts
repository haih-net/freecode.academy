import type { Knex } from 'knex'
import { GraphQLError } from 'graphql'
import type { StringFilter, UserRecord } from '../interfaces'
import type { UserWhere, UserWhereUnique } from '../inputs'
import { normalizeEmail } from './contacts'

type UserQuery = Knex.QueryBuilder<UserRecord, UserRecord[]>

export function findUser(db: Knex, where: UserWhereUnique): UserQuery {
  const query = db<UserRecord>('User')
  let supplied = false
  if (where.id !== null && where.id !== undefined) {
    query.where('id', where.id)
    supplied = true
  }
  if (where.username !== null && where.username !== undefined) {
    // Логин сравниваем без учёта регистра: Fi1osof и fi1osof — один аккаунт.
    query.whereRaw('lower(??) = ?', [
      'username',
      where.username.trim().toLowerCase(),
    ])
    supplied = true
  }
  if (where.email !== null && where.email !== undefined) {
    // Источник правды — Contact; legacy-колонка нужна как страховка для
    // записей, которые ещё не получили контакт.
    const value = normalizeEmail(where.email)
    query.where(function () {
      this.whereIn(
        'id',
        db('Contact').select('userId').where({ type: 'email', value }),
      ).orWhereRaw('lower(??) = ?', ['email', value])
    })
    supplied = true
  }
  if (!supplied) {
    throw new GraphQLError('Email, username or id required', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  return query
}

function stringFilter(
  query: UserQuery,
  db: Knex,
  column: string,
  filter: StringFilter,
  inheritedMode = false,
): void {
  const insensitive =
    filter.mode === 'insensitive' ||
    ((filter.mode === null || filter.mode === undefined) && inheritedMode)

  const field = insensitive ? 'lower(??)' : '??'
  const value = (s: string): string => (insensitive ? s.toLowerCase() : s)
  if (filter.equals === null) {
    query.whereNull(column)
  } else if (filter.equals !== undefined) {
    query.whereRaw(`${field} = ?`, [column, value(filter.equals)])
  }
  for (const key of ['in', 'notIn'] as const) {
    const items = filter[key]
    if (items) {
      if (!items.length) {
        if (key === 'in') {
          query.whereRaw('false')
        }
        continue
      }
      query.whereRaw(
        `${field} ${key === 'in' ? 'in' : 'not in'} (${items.map(() => '?').join(',')})`,
        [column, ...items.map(value)],
      )
    }
  }
  for (const [key, operator] of [
    ['lt', '<'],
    ['lte', '<='],
    ['gt', '>'],
    ['gte', '>='],
  ] as const) {
    const item = filter[key]
    if (item !== null && item !== undefined) {
      query.whereRaw(`${field} ${operator} ?`, [column, value(item)])
    }
  }
  for (const key of ['contains', 'startsWith', 'endsWith'] as const) {
    const item = filter[key]
    if (item !== null && item !== undefined) {
      const itemValue = value(item)
      if (key === 'contains') {
        query.whereRaw(
          `${db.client.config.client === 'pg' ? 'strpos' : 'instr'}(${field}, ?) > 0`,
          [column, itemValue],
        )
      } else if (key === 'startsWith') {
        query.whereRaw(`substr(${field}, 1, length(?)) = ?`, [
          column,
          itemValue,
          itemValue,
        ])
      } else {
        query.whereRaw(
          `substr(${field}, length(${field}) - length(?) + 1) = ?`,
          [column, column, itemValue, itemValue],
        )
      }
    }
  }
  const nested = filter.not
  if (nested === null) {
    query.whereNotNull(column)
  } else if (nested) {
    query.whereNot(function () {
      stringFilter(this, db, column, nested, insensitive)
    })
  }
}

export function usersQuery(
  db: Knex,
  where: UserWhere | null | undefined,
  currentUser: UserRecord | null,
): UserQuery {
  const query = db<UserRecord>('User')
  if (!currentUser?.sudo) {
    query.whereNot('status', 'blocked')
  }
  if (where?.status) {
    query.where('status', where.status)
  } else if (!currentUser?.sudo) {
    query.where(function () {
      this.where('status', 'active')
      if (currentUser) {
        this.orWhere('id', currentUser.id)
      }
    })
  }
  const search = where?.search?.trim().toLowerCase()
  if (search) {
    query.where(function () {
      for (const field of ['email', 'username', 'fullname']) {
        this.orWhereRaw(
          `${db.client.config.client === 'pg' ? 'strpos' : 'instr'}(lower(??), ?) > 0`,
          [field, search],
        )
      }
    })
  }
  for (const key of ['id', 'email', 'isAiAgent'] as const) {
    if (where?.[key] !== undefined && where[key] !== null) {
      query.where(key, where[key])
    } else if (key === 'email' && where?.email === null) {
      query.whereNull('email')
    }
  }
  for (const key of [
    'username',
    'fullname',
    'intro',
    'content',
    'image',
  ] as const) {
    const filter = where?.[key]
    if (filter) {
      stringFilter(query, db, key, filter)
    }
  }
  return query
}
