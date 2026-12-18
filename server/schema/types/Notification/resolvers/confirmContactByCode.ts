import { builder } from '../../../builder'
import { confirmContactByCode } from '../../User/helpers/contactConfirmation'

builder.mutationField('confirmContactByCode', (t) =>
  t.field({
    type: 'Boolean',
    args: {
      email: t.arg.string({ required: true }),
      code: t.arg.string({ required: true }),
    },
    resolve: async (_root, { email, code }, ctx) => {
      await confirmContactByCode(ctx.db, email, code)
      return true
    },
  }),
)
