import { BotBrain, BOTS, MatchEngine } from '@dead-noon/game-core';
import {
  type BotDifficulty,
  CHARACTER_IDS,
  type GameEvent,
  type Intent,
  type MatchSnapshot,
  ARENA_IDS,
  type Cosmetics,
  WEAPON_IDS,
} from '@dead-noon/shared-types';
import type { Profile } from '../../stores/settings.ts';
import { type Action, type DuelSession, isSequenced } from './DuelSession.ts';

const BOT_NAMES: Record<BotDifficulty, string> = {
  novice: 'Zé Pangaré',
  gunslinger: 'Silas Crowe',
  legendary: 'Mãe da Morte',
};
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const STEP_MS = 1000 / 120;

/** Offline duel: the real match engine runs in the page, against the rule-based bot. */
export class TrainingSession implements DuelSession {
  readonly kind = 'training';
  readonly localId = 'player';
  readonly roomCode = null;
  paused = false;
  onEvent: (event: GameEvent) => void = () => {};
  onStatus = () => {};
  #engine = new MatchEngine({
    seed: Math.floor(Math.random() * 2 ** 31),
    mode: 'training',
    arena: pick(ARENA_IDS),
  });
  #bot: BotBrain;
  #now = 1000;
  #accumulator = 0;
  #seq = 0;

  constructor(profile: Profile, cosmetics?: Cosmetics) {
    const { name, character, weapon, difficulty } = profile;
    this.#engine.addPlayer({ id: this.localId, name, character, weapon, cosmetics }, this.#now);
    this.#engine.addPlayer(
      {
        id: 'bot',
        name: BOT_NAMES[difficulty],
        character: pick(CHARACTER_IDS.filter((c) => c !== character)),
        weapon: pick(WEAPON_IDS),
        isBot: true,
      },
      this.#now,
    );
    this.#bot = new BotBrain(this.#engine, 'bot', BOTS[difficulty], Math.floor(Math.random() * 1e6));
    this.send({ type: 'PLAYER_READY', ready: true });
  }

  now(): number {
    return this.#now + this.#accumulator;
  }

  snapshot(): MatchSnapshot {
    return this.#engine.snapshot();
  }

  send(action: Action): number {
    if (this.paused) return 0;
    const seq = isSequenced(action) ? ++this.#seq : 0;
    const intent = (seq ? { ...action, seq } : action) as Intent;
    this.#engine.handle(this.localId, intent, { now: this.now() });
    this.#flush();
    return seq;
  }

  update(dt: number): void {
    if (this.paused) return;
    // Fixed steps, so the simulation does not depend on the frame rate.
    this.#accumulator += Math.min(dt * 1000, 250);
    while (this.#accumulator >= STEP_MS) {
      this.#accumulator -= STEP_MS;
      this.#now += STEP_MS;
      this.#bot.tick(this.#now);
      this.#engine.tick(this.#now);
    }
    this.#flush();
  }

  #flush(): void {
    for (const event of this.#engine.drainEvents()) this.onEvent(event);
  }

  leave(): void {
    this.paused = true;
  }
}
