import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { CurrentUser } from '../common/current-user.decorator'
import { Public } from '../common/public.decorator'
import { AuthService } from './auth.service'
import { GoogleSignInDto } from './dto/google-sign-in.dto'
import type { AuthenticatedUser, RequestWithAuth } from './auth.types'

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('google')
  google(@Body() dto: GoogleSignInDto) {
    return this.auth.signIn(dto.credential)
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user }
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Req() request: RequestWithAuth) {
    await this.auth.logout(request.token)
    return { ok: true }
  }
}
