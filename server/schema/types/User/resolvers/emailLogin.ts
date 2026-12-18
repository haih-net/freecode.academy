import { builder } from '../../../builder'
import { AuthPayload } from '../inputs'
import {
  requestEmailLogin,
  signinByEmailCode,
  signinByEmailToken,
} from '../helpers/emailLogin'

builder.mutationField('requestEmailLogin', (t) =>
  t.field({
    type: 'Boolean',
    args: { identifier: t.arg.string({ required: true }) },
    resolve: async (_root, { identifier }, ctx) => {
      await requestEmailLogin(ctx.db, identifier, ctx.req)
      return true
    },
  }),
)

builder.mutationField('signinByEmailCode', (t) =>
  t.field({
    type: AuthPayload,
    args: {
      identifier: t.arg.string({ required: true }),
      code: t.arg.string({ required: true }),
    },
    resolve: async (_root, { identifier, code }, ctx) => ({
      success: true,
      message: null,
      token: await signinByEmailCode(ctx.db, identifier, code),
    }),
  }),
)

builder.mutationField('signinByEmailToken', (t) =>
  t.field({
    type: AuthPayload,
    args: { token: t.arg.string({ required: true }) },
    resolve: async (_root, { token }, ctx) => ({
      success: true,
      message: null,
      token: await signinByEmailToken(ctx.db, token),
    }),
  }),
)
