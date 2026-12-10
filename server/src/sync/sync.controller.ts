import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common'
import { CurrentUser } from '../common/current-user.decorator'
import type { AuthenticatedUser } from '../auth/auth.types'
import { SyncPushDto } from './dto'
import { SyncService } from './sync.service'

@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @HttpCode(HttpStatus.OK)
  @Post('push')
  push(@CurrentUser() user: AuthenticatedUser, @Body() dto: SyncPushDto) {
    return this.sync.push(user.id, dto)
  }

  @Get('pull')
  pull(
    @CurrentUser() user: AuthenticatedUser,
    @Query('since') since?: string,
  ) {
    const parsed = since ? Number(since) : 0
    return this.sync.pull(
      user.id,
      Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
    )
  }
}
