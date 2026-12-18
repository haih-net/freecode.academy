const fontFamily = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export interface EmailDetailRow {
  label: string
  value: string
}

export interface EmailAction {
  label: string
  url: string
}

export interface EmailContent {
  /** Надзаголовок мелким шрифтом, например название продукта. */
  eyebrow?: string
  heading: string
  greeting?: string
  paragraphs?: string[]
  details?: EmailDetailRow[]
  /** Многострочный текст с сохранением переносов (сообщения, заявки). */
  preformatted?: string
  /** Одноразовый код: крупный блок, который удобно скопировать. */
  code?: string
  /** Подпись над кодом, по умолчанию «Код». */
  codeLabel?: string
  note?: string
  action?: EmailAction
}

const renderDetails = (rows: EmailDetailRow[]): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 24px;font-size:15px;">
      ${rows
        .map(
          ({ label, value }) =>
            `<tr><td style="padding:6px 12px 6px 0;color:#71717a;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:6px 0;color:#27272a;">${value}</td></tr>`,
        )
        .join('\n      ')}
    </table>`

const renderAction = ({ label, url }: EmailAction): string =>
  `<p style="margin:0 0 24px;">
      <a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#c2410c;color:#ffffff;font-weight:600;text-decoration:none;">${escapeHtml(label)}</a>
    </p>`

/**
 * Блок с кодом. Код — один текстовый узел, поэтому двойной щелчок выделяет
 * его целиком, а user-select:all позволяет выделить весь код одним щелчком.
 */
const renderCode = (code: string, label: string): string =>
  `<div style="margin:0 0 24px;padding:20px 16px;border:1px dashed #c2410c;border-radius:10px;background:#fff7ed;text-align:center;">
      <div style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#9a3412;">${escapeHtml(label)}</div>
      <div class="email-code" style="margin-top:8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:6px;color:#18181b;user-select:all;-webkit-user-select:all;">${escapeHtml(code)}</div>
    </div>`

const renderFallbackLink = (url: string): string =>
  `<p style="margin:0;padding-top:16px;border-top:1px solid #e4e4e7;font-size:13px;line-height:1.5;color:#71717a;">
      Если кнопка не открывается, перейдите по ссылке:<br />
      <a href="${escapeHtml(url)}" style="color:#c2410c;text-decoration:underline;word-break:break-all;">${escapeHtml(url)}</a>
    </p>`

/** Подвал письма. Ссылка на сайт берётся из `siteUrl`, если он известен. */
export const renderEmailFooter = (siteUrl?: string): string => {
  const link = siteUrl
    ? `<p style="margin:8px 0 0;">Сайт: <a href="${escapeHtml(siteUrl)}" style="color:#c2410c;text-decoration:underline;word-break:break-all;">${escapeHtml(siteUrl)}</a></p>`
    : ''

  return `<div style="max-width:560px;margin:24px auto 0;padding:16px 0 0;border-top:1px solid #e4e4e7;font-family:${fontFamily};font-size:13px;line-height:1.5;color:#71717a;">
  <p style="margin:0;">Это автоматическое письмо, отвечать на него не нужно.</p>
  ${link}
</div>`
}

/** Тело письма без подвала: подвал добавляет транспорт отправки. */
export const renderEmail = (content: EmailContent): string => {
  const blocks: string[] = []

  if (content.eyebrow) {
    blocks.push(
      `<p style="margin:0 0 8px;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#71717a;">${escapeHtml(content.eyebrow)}</p>`,
    )
  }

  blocks.push(
    `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;color:#18181b;">${escapeHtml(content.heading)}</h1>`,
  )

  if (content.greeting) {
    blocks.push(
      `<p style="margin:0 0 20px;">${escapeHtml(content.greeting)}</p>`,
    )
  }

  for (const paragraph of content.paragraphs ?? []) {
    blocks.push(`<p style="margin:0 0 20px;">${paragraph}</p>`)
  }

  if (content.details?.length) {
    blocks.push(renderDetails(content.details))
  }

  if (content.preformatted) {
    blocks.push(
      `<div style="margin:0 0 24px;padding:16px;border-radius:8px;background:#f4f4f5;font-size:15px;line-height:1.55;color:#27272a;white-space:pre-wrap;word-break:break-word;">${escapeHtml(content.preformatted)}</div>`,
    )
  }

  if (content.code) {
    blocks.push(renderCode(content.code, content.codeLabel ?? 'Код'))
  }

  if (content.action) {
    blocks.push(renderAction(content.action))
    blocks.push(renderFallbackLink(content.action.url))
  }

  if (content.note) {
    blocks.push(
      `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#71717a;">${escapeHtml(content.note)}</p>`,
    )
  }

  return `<div style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:${fontFamily};color:#27272a;font-size:16px;line-height:1.55;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:28px 24px;">
    ${blocks.join('\n    ')}
  </div>
</div>`
}

/**
 * HTML-версия произвольного plain-текста: экранирует разметку и сохраняет
 * переносы. Готовый HTML письма через неё пропускать нельзя — теги будут
 * показаны как текст. Текстовую часть письма передавайте как есть.
 */
export const renderPlainText = (value: string): string =>
  `<div style="margin:0;font-family:${fontFamily};font-size:15px;line-height:1.55;color:#27272a;white-space:pre-wrap;word-break:break-word;">${escapeHtml(value)}</div>`

/** Подвал текстовой части письма. Симметричен HTML-подвалу. */
export const renderTextFooter = (siteUrl?: string): string =>
  [
    'Это автоматическое письмо, отвечать на него не нужно.',
    ...(siteUrl ? [`Сайт: ${siteUrl}`] : []),
  ].join('\n')
