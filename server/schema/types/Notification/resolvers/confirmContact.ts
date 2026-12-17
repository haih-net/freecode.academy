import { builder } from '../../../builder'
import { confirmContactByToken } from '../../User/helpers/contactConfirmation'

builder.mutationField('confirmContact', (t) =>
  t.field({
    type: 'Boolean',
    args: { token: t.arg.string({ required: true }) },
    resolve: async (_root, { token }, ctx) => {
      await confirmContactByToken(ctx.db, token)
      return true
    },
  }),
)
