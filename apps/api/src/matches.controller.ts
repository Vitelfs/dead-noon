import { timingSafeEqual } from 'node:crypto';
import { type MatchReport, matchReportSchema, type MatchRewards } from '@dead-noon/protocol';
import { sharedSecret } from '@dead-noon/protocol/ticket';
import { Body, Controller, Headers, HttpCode, Inject, Post, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ZodPipe } from './http.ts';
import { MatchesService } from './matches.service.ts';

/** Called by the game server only. It lives outside /api, the one path the proxies expose. */
@Controller('internal/matches')
@SkipThrottle()
export class MatchesController {
  readonly #expected = Buffer.from(`Bearer ${sharedSecret(process.env)}`);

  constructor(@Inject(MatchesService) private readonly matches: MatchesService) {}

  @Post()
  @HttpCode(200)
  record(
    @Headers('authorization') authorization: string | undefined,
    @Body(new ZodPipe(matchReportSchema)) report: MatchReport,
  ): Promise<MatchRewards> {
    const given = Buffer.from(authorization ?? '');
    if (given.length !== this.#expected.length || !timingSafeEqual(given, this.#expected)) {
      throw new UnauthorizedException();
    }
    return this.matches.record(report);
  }
}
