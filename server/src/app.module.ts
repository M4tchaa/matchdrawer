import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'
import { AuthModule } from './auth/auth.module'
import { BearerAuthGuard } from './auth/bearer-auth.guard'
import { DatabaseModule } from './database/database.module'
import { HealthModule } from './health/health.module'
import { SharesModule } from './shares/shares.module'
import { SyncModule } from './sync/sync.module'

const ENV = process.env.APP_ENV || 'development'

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', `.env.${ENV}`],
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL || 'info',
        transport:
          ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
        serializers: {
          req: (request) => ({
            method: request.method,
            url: request.url,
          }),
          res: (response) => ({
            statusCode: response.statusCode,
          }),
        },
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
      },
    ]),
    DatabaseModule,
    AuthModule,
    SyncModule,
    SharesModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: BearerAuthGuard,
    },
  ],
})
export class AppModule {}
