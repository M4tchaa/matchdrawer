import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { CurrentUser } from '../common/current-user.decorator'
import { Public } from '../common/public.decorator'
import type { AuthenticatedUser } from '../auth/auth.types'
import { CreateShareDto } from './dto'
import { SharesService } from './shares.service'

@Controller('shares')
export class SharesController {
  constructor(private readonly shares: SharesService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateShareDto,
  ) {
    return this.shares.create(user.id, dto)
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.shares.list(user.id)
  }

  @Public()
  @Get(':id')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.shares.get(id)
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.shares.remove(user.id, id)
  }
}
