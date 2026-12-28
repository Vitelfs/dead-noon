import type { MatchReport, MatchReward, MatchRewards } from '@dead-noon/protocol';
import { Inject, Injectable } from '@nestjs/common';
import type { User } from './generated/client.ts';
import { PrismaService } from './prisma.ts';
import { ratingChange, reputationFor } from './rewards.ts';

@Injectable()
export class MatchesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Stores a finished match and pays its rewards, all or nothing and only once. */
  async record(report: MatchReport): Promise<MatchRewards> {
    return this.prisma.$transaction(async (tx) => {
      const { players, ...match } = report;
      const { count } = await tx.match.createMany({ data: match, skipDuplicates: true });
      if (count === 0)
        return this.#storedRewards(await tx.matchPlayer.findMany({ where: { matchId: match.id } }));

      // Locked in a fixed order, so two matches ending together cannot deadlock or lose an update.
      const ids = players.flatMap((p) => p.userId ?? []).sort();
      const users = new Map<string, User>();
      for (const id of ids) {
        await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${id}::uuid FOR UPDATE`;
        const user = await tx.user.findUnique({ where: { id } });
        if (user) users.set(id, user);
      }
      // Playing against oneself is recorded but worth nothing.
      const distinct = new Set(ids).size === ids.length;
      const ranked = match.mode === 'ranked' && distinct && users.size === 2;
      const draw = !players.some((p) => p.won);

      const rewards: MatchRewards = {};
      for (const [slot, player] of players.entries()) {
        const user = users.get(player.userId ?? '');
        const rival = users.get(players[1 - slot]!.userId ?? '');
        const reward: MatchReward = { reputation: 0, ratingBefore: null, ratingAfter: null };
        // Guests cannot be told apart, so only matches between two accounts pay.
        if (user && rival && distinct) reward.reputation = reputationFor(player, report);
        if (user && rival && ranked) {
          const score = draw ? 0.5 : player.won ? 1 : 0;
          reward.ratingBefore = user.rating;
          reward.ratingAfter = Math.max(
            0,
            user.rating + ratingChange(user.rating, rival.rating, score, user.rankedMatches),
          );
        }
        await tx.matchPlayer.create({
          data: { ...player, userId: user?.id ?? null, matchId: match.id, slot, ...reward },
        });
        if (!user) continue;
        rewards[user.id] = reward;
        const best = [user.bestReactionMs, player.bestReactionMs].filter((x) => x !== null);
        await tx.user.update({
          where: { id: user.id },
          data: {
            reputation: { increment: reward.reputation },
            rating: reward.ratingAfter ?? user.rating,
            rankedMatches: { increment: ranked ? 1 : 0 },
            matches: { increment: 1 },
            wins: { increment: player.won ? 1 : 0 },
            shots: { increment: player.shots },
            hits: { increment: player.hits },
            headshots: { increment: player.headshots },
            finishers: { increment: player.finishers },
            bestReactionMs: best.length ? Math.min(...best) : null,
          },
        });
      }
      return rewards;
    });
  }

  #storedRewards(rows: (MatchReward & { userId: string | null })[]): MatchRewards {
    return Object.fromEntries(
      rows.flatMap(({ userId, reputation, ratingBefore, ratingAfter }) =>
        userId ? [[userId, { reputation, ratingBefore, ratingAfter }]] : [],
      ),
    );
  }
}
