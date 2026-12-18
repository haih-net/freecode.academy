import type { Request } from 'express'

/** Базовый URL сайта для ссылок в письмах — из заголовков запроса. */
export function getSiteOrigin(req: Request): string {
  const get =
    typeof req?.get === 'function' ? req.get.bind(req) : () => undefined

  const origin =
    get('origin') || `${req?.protocol || 'http'}://${get('host') || 'unknown'}`

  return origin.replace(/\/$/, '')
}
