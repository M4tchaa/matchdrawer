import { Injectable } from '@nestjs/common'
import { and, eq, gt, inArray, sql } from 'drizzle-orm'
import { DatabaseService } from '../database/database.service'
import { tabs, workspaces } from '../database/schema'
import type { SyncPushDto } from './dto'

const PULL_OVERLAP_MS = 2_000

export type AppliedTab = {
  id: string
  rev: number
  updatedAt: number
}

@Injectable()
export class SyncService {
  constructor(private readonly database: DatabaseService) {}

  async push(
    userId: number,
    dto: SyncPushDto,
  ): Promise<{ applied: AppliedTab[]; serverTime: number }> {
    const serverTime = Date.now()

    return this.database.db.transaction(async (tx) => {
      const applied: AppliedTab[] = []

      if (dto.tabs?.length) {
        const rows = await tx
          .insert(tabs)
          .values(
            dto.tabs.map((tab) => ({
              id: tab.id,
              userId,
              name: tab.name,
              scene: tab.scene,
              createdAt: serverTime,
              updatedAt: serverTime,
              rev: 1,
              deleted: false,
            })),
          )
          .onConflictDoUpdate({
            target: tabs.id,
            set: {
              name: sql`excluded.name`,
              scene: sql`excluded.scene`,
              updatedAt: serverTime,
              rev: sql`${tabs.rev} + 1`,
              deleted: false,
            },
          })
          .returning({
            id: tabs.id,
            rev: tabs.rev,
            updatedAt: tabs.updatedAt,
          })
        applied.push(...rows)
      }

      if (dto.deletes?.length) {
        const rows = await tx
          .update(tabs)
          .set({
            deleted: true,
            scene: '',
            updatedAt: serverTime,
            rev: sql`${tabs.rev} + 1`,
          })
          .where(and(eq(tabs.userId, userId), inArray(tabs.id, dto.deletes)))
          .returning({
            id: tabs.id,
            rev: tabs.rev,
            updatedAt: tabs.updatedAt,
          })
        applied.push(...rows)
      }

      if (dto.workspace) {
        await tx
          .insert(workspaces)
          .values({
            userId,
            tabIds: dto.workspace.tabIds,
            activeTabId: dto.workspace.activeTabId,
            theme: dto.workspace.theme,
            updatedAt: serverTime,
          })
          .onConflictDoUpdate({
            target: workspaces.userId,
            set: {
              tabIds: dto.workspace.tabIds,
              activeTabId: dto.workspace.activeTabId,
              theme: dto.workspace.theme,
              updatedAt: serverTime,
            },
          })
      }

      return { applied, serverTime }
    })
  }

  async pull(userId: number, since: number) {
    const effectiveSince =
      since > 0 ? Math.max(0, since - PULL_OVERLAP_MS) : 0

    const rows = await this.database.db
      .select({
        id: tabs.id,
        name: tabs.name,
        scene: tabs.scene,
        createdAt: tabs.createdAt,
        updatedAt: tabs.updatedAt,
        rev: tabs.rev,
        deleted: tabs.deleted,
      })
      .from(tabs)
      .where(
        and(eq(tabs.userId, userId), gt(tabs.updatedAt, effectiveSince)),
      )

    const [workspace] = await this.database.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.userId, userId))
      .limit(1)

    return {
      tabs: rows
        .filter((tab) => !tab.deleted)
        .map(({ deleted: _deleted, ...tab }) => tab),
      deleted: rows
        .filter((tab) => tab.deleted)
        .map((tab) => ({ id: tab.id, updatedAt: tab.updatedAt })),
      workspace:
        workspace && workspace.updatedAt > effectiveSince
          ? {
              tabIds: workspace.tabIds,
              activeTabId: workspace.activeTabId,
              theme: workspace.theme,
              updatedAt: workspace.updatedAt,
            }
          : null,
      serverTime: Date.now(),
    }
  }
}
