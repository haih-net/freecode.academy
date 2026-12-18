/**
 * Включена ли механика подтверждения контактов (email).
 * Значение запекается на сборке клиента; сервер читает ту же переменную в рантайме.
 */
export const isContactConfirmationEnabled = (): boolean => {
  const value = String(import.meta.env.VITE_CONTACT_CONFIRMATION_ENABLED ?? '')
    .trim()
    .toLowerCase()

  return value === 'true' || value === '1'
}
