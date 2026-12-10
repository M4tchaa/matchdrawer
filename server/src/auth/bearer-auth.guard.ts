import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { IS_PUBLIC_KEY } from '../common/public.decorator'
import { SessionService } from './session.service'
import type { AuthenticatedUser } from './auth.types'

type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser
  token?: string
}

@Injectable()
export class BearerAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const header = request.headers.authorization
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null

    if (!token) {
      throw new UnauthorizedException('Missing bearer token')
    }

    const user = await this.sessions.validate(token)
    if (!user) {
      throw new UnauthorizedException('Session expired')
    }

    request.user = user
    request.token = token
    return true
  }
}
