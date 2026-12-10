import type { Request } from 'express'

export type AuthenticatedUser = {
  id: number
  email: string
  displayName: string | null
}

export type RequestWithAuth = Request & {
  user: AuthenticatedUser
  token: string
}
