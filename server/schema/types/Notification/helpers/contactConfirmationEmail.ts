import type { Request } from 'express'
import { escapeHtml, renderEmail } from 'server/mail/emailTemplate'
import { contactConfirmationUrl } from './links'

export interface ContactConfirmationLetter {
  subject: string
  html: string
}

/** Письмо подтверждения адреса электронной почты. */
export function buildContactConfirmationEmail(
  req: Request,
  { email, token, code }: { email: string; token: string; code: string },
): ContactConfirmationLetter {
  return {
    subject: 'Подтвердите адрес электронной почты',
    html: renderEmail({
      eyebrow: 'Подтверждение почты',
      heading: 'Подтвердите адрес электронной почты',
      greeting: 'Здравствуйте!',
      paragraphs: [
        `Подтвердите адрес <strong>${escapeHtml(email)}</strong>, чтобы завершить настройку учётной записи.`,
      ],
      details: [
        {
          label: 'Код подтверждения',
          value: `<strong style="font-size:20px;letter-spacing:2px;">${code}</strong>`,
        },
      ],
      action: {
        label: 'Подтвердить email',
        url: contactConfirmationUrl(req, token),
      },
      note: 'Откройте ссылку или введите этот код на странице подтверждения. Если вы не регистрировались на сайте, просто проигнорируйте это письмо.',
    }),
  }
}
