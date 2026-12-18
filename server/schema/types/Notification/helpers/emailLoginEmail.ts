import type { Request } from 'express'
import { escapeHtml, renderEmail } from 'server/mail/emailTemplate'
import { emailLoginUrl } from './links'

export interface EmailLoginLetter {
  subject: string
  html: string
}

/**
 * Письмо для входа по одноразовому коду.
 * Код вынесен в отдельный блок и стоит выше кнопки: его копируют чаще, чем ссылку.
 */
export function buildEmailLoginEmail(
  req: Request,
  {
    email,
    token,
    code,
    ttlMinutes,
  }: { email: string; token: string; code: string; ttlMinutes: number },
): EmailLoginLetter {
  return {
    subject: 'Код для входа на сайт',
    html: renderEmail({
      eyebrow: 'Вход по коду',
      heading: 'Вход по одноразовому коду',
      greeting: 'Здравствуйте!',
      paragraphs: [
        'Запрошен вход в учётную запись ' +
          '<strong>' +
          escapeHtml(email) +
          '</strong>. Введите код из письма в форме входа или откройте ссылку ниже.',
      ],
      code,
      codeLabel: 'Код для входа',
      action: {
        label: 'Войти по ссылке',
        url: emailLoginUrl(req, token),
      },
      note:
        'Код действует ' +
        ttlMinutes +
        ' мин и подходит для одного входа. Если вы не запрашивали вход, просто проигнорируйте письмо — пароль останется прежним.',
    }),
  }
}
