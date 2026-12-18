import type { MetaFunction } from 'react-router'
import { ConfirmContactPage } from 'app/Custom/pages/ConfirmContact'

export const meta: MetaFunction = () => [
  { title: 'Подтверждение email' },
  { name: 'robots', content: 'noindex, nofollow' },
]

export default ConfirmContactPage
