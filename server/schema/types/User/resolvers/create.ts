import { builder } from '../../../builder'
import { UserCreateDataInput } from '../inputs'
import { insertUser } from '../helpers/insertUser'
import { isContactConfirmationEnabled } from '../helpers/contacts'
import {
  sendContactConfirmation,
  toEmailDeliveryError,
} from '../helpers/contactConfirmation'
import { User } from '../types'

builder.mutationField('createUser', (t) =>
  t.field({
    authScopes: { $all: { active: true, sudo: true } },
    type: User,
    args: { data: t.arg({ type: UserCreateDataInput, required: true }) },
    resolve: async (_root, { data }, ctx) => {
      const user = await insertUser(ctx.db, data)
      if (isContactConfirmationEnabled() && user.email) {
        try {
          await sendContactConfirmation(ctx.db, user, ctx.req)
        } catch (error) {
          throw toEmailDeliveryError(
            error,
            'Пользователь создан, но письмо с подтверждением не отправлено:',
          )
        }
      }
      return user
    },
  }),
)
