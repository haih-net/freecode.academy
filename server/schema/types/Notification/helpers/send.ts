import { errorReporter } from 'server/errorLogging'
import { sendEmail } from 'server/mail/sendEmail'

export interface NotificationRecipient {
  id: string
  email: string
  name: string
}

export interface NotificationLetter {
  subject: string
  html: string
}

/** Отправляет письмо каждому получателю; сбой доставки одному не мешает остальным. */
export async function sendToRecipients(
  recipients: NotificationRecipient[],
  build: (recipient: NotificationRecipient) => NotificationLetter,
  siteUrl?: string,
): Promise<void> {
  await Promise.all(
    recipients.map(async (recipient) => {
      const { subject, html } = build(recipient)
      try {
        await sendEmail({ to: recipient.email, subject, text: html, siteUrl })
      } catch (error) {
        errorReporter.error(
          'Не удалось отправить уведомление',
          { userId: recipient.id },
          error,
        )
      }
    }),
  )
}
