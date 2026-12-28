import { type Credentials, credentialsSchema, type PlayerProfile } from '@dead-noon/protocol';
import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.ts';
import { SESSION_COOKIE, SESSION_DAYS } from './config.ts';
import type { User } from './generated/client.ts';
import { sessionToken, ZodPipe } from './http.ts';
import { toProfile } from './players.service.ts';

@Controller('api/auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async register(
    @Body(new ZodPipe(credentialsSchema)) body: Credentials,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PlayerProfile> {
    return this.#enter(await this.auth.register(body), req, res);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(
    @Body(new ZodPipe(credentialsSchema)) body: Credentials,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PlayerProfile> {
    return this.#enter(await this.auth.login(body), req, res);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.closeSession(sessionToken(req));
    res.clearCookie(SESSION_COOKIE, { path: '/api' });
  }

  async #enter(user: User, req: Request, res: Response): Promise<PlayerProfile> {
    res.cookie(SESSION_COOKIE, await this.auth.openSession(user.id), {
      httpOnly: true,
      // Lax keeps other sites from posting with this cookie. Secure follows the visitor's protocol,
      // because the game may also be played over plain HTTP on a local network.
      sameSite: 'lax',
      secure: req.secure,
      path: '/api',
      maxAge: SESSION_DAYS * 86_400_000,
    });
    return toProfile(user);
  }
}
