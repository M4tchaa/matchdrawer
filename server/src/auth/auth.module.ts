import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database/database.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { GoogleIdentityService } from './google-identity.service'
import { SessionService } from './session.service'

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController],
  providers: [AuthService, GoogleIdentityService, SessionService],
  exports: [SessionService],
})
export class AuthModule {}
