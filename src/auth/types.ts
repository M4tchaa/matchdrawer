export type AuthUser = {
  id: number
  email: string
  displayName: string | null
}

export type StoredSession = {
  token: string
  expiresAt: number
  user: AuthUser
}

export type SignInResponse = {
  token: string
  expiresAt: number
  user: AuthUser
}
