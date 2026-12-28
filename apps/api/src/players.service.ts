import { allowedCosmetics } from '@dead-noon/game-core';
import type { HistoryEntry, LeaderboardEntry, PlayerProfile } from '@dead-noon/protocol';
import { createTicket, sharedSecret } from '@dead-noon/protocol/ticket';
import type { Cosmetics, GameMode, RoundReason } from '@dead-noon/shared-types';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { TICKET_MINUTES } from './config.ts';
import type { User } from './generated/client.ts';
import { PrismaService } from './prisma.ts';

const cosmeticsOf = (user: Pick<User, 'cosmetics' | 'reputation'>) =>
  allowedCosmetics(user.cosmetics as Partial<Cosmetics>, user.reputation);

export function toProfile(user: User): PlayerProfile {
  return {
    username: user.username,
    reputation: user.reputation,
    rating: user.rating,
    rankedMatches: user.rankedMatches,
    cosmetics: cosmeticsOf(user),
    createdAt: user.createdAt.toISOString(),
    stats: {
      matches: user.matches,
      wins: user.wins,
      shots: user.shots,
      hits: user.hits,
      headshots: user.headshots,
      finishers: user.finishers,
      bestReactionMs: user.bestReactionMs,
    },
  };
}

@Injectable()
export class PlayersService {
  readonly #secret = sharedSecret(process.env);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async profile(username: string): Promise<PlayerProfile> {
    const user = await this.prisma.user.findUnique({
      where: { usernameKey: username.normalize('NFKC').toLowerCase() },
    });
    if (!user) throw new NotFoundException('Ninguém com esse nome por aqui');
    return toProfile(user);
  }

  async equip(user: User, wanted: Cosmetics): Promise<PlayerProfile> {
    const cosmetics = { ...allowedCosmetics(wanted, user.reputation) };
    return toProfile(await this.prisma.user.update({ where: { id: user.id }, data: { cosmetics } }));
  }

  ticket(user: User): string {
    return createTicket(
      {
        userId: user.id,
        username: user.username,
        rating: user.rating,
        cosmetics: cosmeticsOf(user),
        expiresAt: Date.now() + TICKET_MINUTES * 60_000,
      },
      this.#secret,
    );
  }

  async history(username: string): Promise<HistoryEntry[]> {
    const rows = await this.prisma.matchPlayer.findMany({
      where: { user: { usernameKey: username.normalize('NFKC').toLowerCase() } },
      orderBy: { playedAt: 'desc' },
      take: 20,
      include: { match: { include: { players: true } } },
    });
    return rows.map((row) => {
      const rival = row.match.players.find((p) => p.slot !== row.slot);
      return {
        id: row.matchId,
        mode: row.match.mode as GameMode,
        arena: row.match.arena,
        reason: row.match.reason as RoundReason,
        endedAt: row.playedAt.toISOString(),
        won: row.won,
        draw: !row.won && !rival?.won,
        roundsWon: row.roundsWon,
        roundsLost: rival?.roundsWon ?? 0,
        opponent: rival?.name ?? '',
        weapon: row.weapon,
        reputation: row.reputation,
        ratingChange:
          row.ratingAfter === null || row.ratingBefore === null ? null : row.ratingAfter - row.ratingBefore,
      };
    });
  }

  async leaderboard(by: 'rating' | 'reputation'): Promise<LeaderboardEntry[]> {
    const users = await this.prisma.user.findMany({
      where: by === 'rating' ? { rankedMatches: { gt: 0 } } : { reputation: { gt: 0 } },
      orderBy: [{ [by]: 'desc' }, { id: 'asc' }],
      take: 50,
    });
    return users.map((user) => ({
      username: user.username,
      title: cosmeticsOf(user).title,
      rating: user.rating,
      reputation: user.reputation,
      matches: user.matches,
      wins: user.wins,
    }));
  }
}
