import { Injectable, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { DatabaseService } from '../database/database.service'
import { shares } from '../database/schema'
import type { CreateShareDto } from './dto'

@Injectable()
export class SharesService {
  constructor(private readonly database: DatabaseService) {}

  async create(
    userId: number,
    dto: CreateShareDto,
  ): Promise<{ id: string; createdAt: number; expiresAt: number | null }> {
    const id = randomUUID()
    const createdAt = Date.now()

    await this.database.db.insert(shares).values({
      id,
      userId,
      ciphertext: dto.ciphertext,
      mime: dto.mime ?? 'application/octet-stream',
      name: null,
      createdAt,
      expiresAt: dto.expiresAt ?? null,
    })

    return { id, createdAt, expiresAt: dto.expiresAt ?? null }
  }

  async get(id: string) {
    const [share] = await this.database.db
      .select()
      .from(shares)
      .where(eq(shares.id, id))
      .limit(1)

    if (!share) throw new NotFoundException('Share not found')

    if (share.expiresAt && share.expiresAt <= Date.now()) {
      await this.database.db.delete(shares).where(eq(shares.id, id))
      throw new NotFoundException('Share expired')
    }

    return {
      id: share.id,
      ciphertext: share.ciphertext,
      mime: share.mime,
      createdAt: share.createdAt,
      expiresAt: share.expiresAt,
    }
  }

  async remove(userId: number, id: string): Promise<{ ok: true }> {
    const deleted = await this.database.db
      .delete(shares)
      .where(and(eq(shares.id, id), eq(shares.userId, userId)))
      .returning({ id: shares.id })

    if (deleted.length === 0) throw new NotFoundException('Share not found')
    return { ok: true }
  }

  async list(userId: number) {
    const rows = await this.database.db
      .select({
        id: shares.id,
        mime: shares.mime,
        createdAt: shares.createdAt,
        expiresAt: shares.expiresAt,
      })
      .from(shares)
      .where(eq(shares.userId, userId))

    return { shares: rows }
  }
}
