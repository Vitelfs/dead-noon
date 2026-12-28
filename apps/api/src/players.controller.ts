import {
  cosmeticsSchema,
  type HistoryEntry,
  type LeaderboardEntry,
  type PlayerProfile,
} from '@dead-noon/protocol';
import type { Cosmetics } from '@dead-noon/shared-types';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { User } from './generated/client.ts';
import { CurrentUser, SessionGuard, ZodPipe } from './http.ts';
import { PlayersService, toProfile } from './players.service.ts';

@Controller('api')
export class PlayersController {
  constructor(@Inject(PlayersService) private readonly players: PlayersService) {}

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentUser() user: User): PlayerProfile {
    return toProfile(user);
  }

  @Put('me/cosmetics')
  @UseGuards(SessionGuard)
  equip(
    @CurrentUser() user: User,
    @Body(new ZodPipe(cosmeticsSchema)) body: Cosmetics,
  ): Promise<PlayerProfile> {
    return this.players.equip(user, body);
  }

  @Post('me/ticket')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  ticket(@CurrentUser() user: User): { ticket: string } {
    return { ticket: this.players.ticket(user) };
  }

  @Get('players/:username')
  profile(@Param('username') username: string): Promise<PlayerProfile> {
    return this.players.profile(username);
  }

  @Get('players/:username/matches')
  history(@Param('username') username: string): Promise<HistoryEntry[]> {
    return this.players.history(username);
  }

  @Get('leaderboard')
  leaderboard(
    @Query('by', new ZodPipe(z.enum(['rating', 'reputation']).default('rating'))) by: 'rating' | 'reputation',
  ): Promise<LeaderboardEntry[]> {
    return this.players.leaderboard(by);
  }
}
