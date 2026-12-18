import { GraphQLError } from 'graphql'
import { builder } from '../../../builder'
import { resendContactConfirmation } from '../../User/helpers/contactConfirmation'

builder.mutationField('resendContactConfirmation', (t) =>
  t.field({
    authScopes: { active: true },
    type: 'Boolean',
    resolve: async (_root, _args, ctx) => {
      if (!ctx.currentUser) {
        throw new GraphQLError('Authorization required', {
          extensions: { code: 'UNAUTHENTICATED' },
        })
      }
      await resendContactConfirmation(ctx.db, ctx.currentUser, ctx.req)
      return true
    },
  }),
)
