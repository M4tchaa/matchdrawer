import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { OAuth2Client } from 'google-auth-library'

export type GoogleIdentity = {
  googleSub: string
  email: string
  displayName: string
}

@Injectable()
export class GoogleIdentityService {
  private readonly client: OAuth2Client
  private readonly clientId: string
  private readonly allowedEmails: Set<string>

  constructor(config: ConfigService) {
    this.clientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID')
    this.client = new OAuth2Client(this.clientId)
    this.allowedEmails = new Set(
      config
        .getOrThrow<string>('ALLOWED_EMAILS')
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    )
  }

  async verify(credential: string): Promise<GoogleIdentity> {
    let payload
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: credential,
        audience: this.clientId,
      })
      payload = ticket.getPayload()
    } catch {
      throw new UnauthorizedException('Invalid Google credential')
    }

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('Incomplete Google account')
    }
    if (payload.email_verified !== true) {
      throw new UnauthorizedException('Google email is not verified')
    }

    const email = payload.email.toLowerCase()
    if (!this.allowedEmails.has(email)) {
      throw new ForbiddenException('This Google account is not allowed')
    }

    return {
      googleSub: payload.sub,
      email,
      displayName: payload.name ?? email,
    }
  }
}
