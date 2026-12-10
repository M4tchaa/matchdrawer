import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../database/database.service'
import { users } from '../database/schema'
import { GoogleIdentityService } from './google-identity.service'
import { SessionService } from './session.service'
import type { AuthenticatedUser } from './auth.types'

export type SignInResult = {
  token: string
  expiresAt: number
  user: AuthenticatedUser
}

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly google: GoogleIdentityService,
    private readonly sessions: SessionService,
  ) {}

  async signIn(credential: string): Promise<SignInResult> {
    const identity = await this.google.verify(credential)
    const now = Date.now()

    const [user] = await this.database.db
      .insert(users)
      .values({
        googleSub: identity.googleSub,
        email: identity.email,
        displayName: identity.displayName,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: users.googleSub,
        set: {
          email: identity.email,
          displayName: identity.displayName,
        },
      })
      .returning()

    const session = await this.sessions.create(user.id)

    return {
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
    }
  }

  async logout(token: string): Promise<void> {
    await this.sessions.revoke(token)
  }
}
