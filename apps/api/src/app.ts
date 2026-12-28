import 'reflect-metadata';
import { Controller, Get, Inject, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SkipThrottle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller.ts';
import { AuthService } from './auth.service.ts';
import { ErrorFilter } from './http.ts';
import { MatchesController } from './matches.controller.ts';
import { MatchesService } from './matches.service.ts';
import { PlayersController } from './players.controller.ts';
import { PlayersService } from './players.service.ts';
import { PrismaService } from './prisma.ts';

@Controller('health')
@SkipThrottle()
class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async health(): Promise<{ status: 'ok' }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 240 }])],
  controllers: [HealthController, AuthController, PlayersController, MatchesController],
  providers: [
    PrismaService,
    AuthService,
    PlayersService,
    MatchesService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
  });
  // Reached only through the page's proxy, which appends the visitor's address.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  return app;
}
