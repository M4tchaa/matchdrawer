import { Controller, Get } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { DatabaseService } from '../database/database.service'
import { Public } from '../common/public.decorator'

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Public()
  @Get()
  async check() {
    await this.database.db.execute(sql`select 1`)
    return { ok: true, time: Date.now() }
  }
}
