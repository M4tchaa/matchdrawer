import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool
  readonly db: NodePgDatabase<typeof schema>

  constructor(config: ConfigService) {
    this.pool = new Pool({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      max: 5,
    })
    this.db = drizzle(this.pool, { schema })
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end()
  }
}
