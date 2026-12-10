import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHash, randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { DatabaseService } from '../database/database.service'
import { sessions, users } from '../database/schema'
import type { AuthenticatedUser } from './auth.types'

const DAY_MS = 86_400_000
const SLIDING_THRESHOLD_MS = 7 * DAY_MS

@Injectable()
export class SessionService {
  private readonly sessionDays: number

  constructor(
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    const configured = Number(config.get<string>('SESSION_DAYS') ?? 30)
    this.sessionDays =
      Number.isFinite(configured) && configured > 0 ? configured : 30
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }

  async create(userId: number): Promise<{ token: string; expiresAt: number }> {
    const token = randomBytes(32).toString('base64url')
    const now = Date.now()
    const expiresAt = now + this.sessionDays * DAY_MS

    await this.database.db.insert(sessions).values({
      tokenHash: this.hash(token),
      userId,
      createdAt: now,
      expiresAt,
      lastSeenAt: now,
    })

    return { token, expiresAt }
  }

  async validate(token: string): Promise<AuthenticatedUser | null> {
    const tokenHash = this.hash(token)
    const [row] = await this.database.db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1)

    if (!row) return null

    const now = Date.now()
    if (row.expiresAt <= now) {
      await this.database.db
        .delete(sessions)
        .where(eq(sessions.tokenHash, tokenHash))
      return null
    }

    const expiresAt =
      row.expiresAt - now < SLIDING_THRESHOLD_MS
        ? now + this.sessionDays * DAY_MS
        : row.expiresAt

    await this.database.db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt })
      .where(eq(sessions.tokenHash, tokenHash))

    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
    }
  }

  async revoke(token: string): Promise<void> {
    await this.database.db
      .delete(sessions)
      .where(eq(sessions.tokenHash, this.hash(token)))
  }
}
