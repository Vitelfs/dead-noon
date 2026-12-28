import type { MatchPhase } from '@dead-noon/shared-types';

const TRANSITIONS: Record<MatchPhase, readonly MatchPhase[]> = {
  WAITING_FOR_PLAYERS: ['CHARACTER_SELECTION'],
  CHARACTER_SELECTION: ['LOADING', 'WAITING_FOR_PLAYERS'],
  LOADING: ['INTRO', 'CHARACTER_SELECTION', 'MATCH_END'],
  INTRO: ['COUNTDOWN', 'MATCH_END'],
  // A dropped connection restarts the countdown instead of the match.
  COUNTDOWN: ['DRAW', 'ROUND_END', 'COUNTDOWN', 'MATCH_END'],
  DRAW: ['COMBAT', 'FINISHER', 'EXECUTION', 'ROUND_END', 'MATCH_END'],
  COMBAT: ['FINISHER', 'EXECUTION', 'ROUND_END', 'MATCH_END'],
  FINISHER: ['EXECUTION', 'ROUND_END', 'MATCH_END'],
  EXECUTION: ['ROUND_END', 'MATCH_END'],
  ROUND_END: ['COUNTDOWN', 'MATCH_END'],
  MATCH_END: ['LOADING', 'CHARACTER_SELECTION', 'WAITING_FOR_PLAYERS'],
};

export const canTransition = (from: MatchPhase, to: MatchPhase) => TRANSITIONS[from].includes(to);

export class PhaseMachine {
  #phase: MatchPhase = 'WAITING_FOR_PLAYERS';

  get phase(): MatchPhase {
    return this.#phase;
  }

  transition(to: MatchPhase): void {
    if (!canTransition(this.#phase, to)) {
      throw new Error(`Invalid match transition: ${this.#phase} -> ${to}`);
    }
    this.#phase = to;
  }
}
