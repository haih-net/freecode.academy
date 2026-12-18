import type { AgentUser, ToolScope } from '../types'

export interface ToolAccess {
  authenticated: boolean
  active: boolean
  sudo: boolean
}

const guestAccess: ToolAccess = {
  authenticated: false,
  active: false,
  sudo: false,
}

export function resolveToolAccess(user?: AgentUser | null): ToolAccess {
  if (!user) {
    return guestAccess
  }
  return {
    authenticated: Boolean(user.id),
    active: user.status === 'active',
    sudo: user.sudo === true,
  }
}

export function hasToolAccess(
  scopes: readonly ToolScope[] | undefined,
  access: ToolAccess,
): boolean {
  return (scopes ?? ['guest']).every(
    (scope) => scope === 'guest' || access[scope],
  )
}

export function toolAccessKey(access: ToolAccess): string {
  return `${access.authenticated ? 1 : 0}:${access.active ? 1 : 0}:${
    access.sudo ? 1 : 0
  }`
}
