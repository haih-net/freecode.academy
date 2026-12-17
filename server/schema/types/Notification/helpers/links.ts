import type { Request } from 'express'
import { getSiteOrigin } from 'server/helpers/getSiteOrigin'

export const contactConfirmationUrl = (req: Request, token: string): string =>
  `${getSiteOrigin(req)}/confirm-contact?token=${encodeURIComponent(token)}`

export const profileUrl = (req: Request): string =>
  `${getSiteOrigin(req)}/panel/profile`
