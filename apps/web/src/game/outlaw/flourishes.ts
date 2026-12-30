import type { MeleeId } from '@dead-noon/shared-types';

/** What is heard at some point of a flourish. */
export type FlourishCue = 'show' | 'spin' | 'catch' | 'fold' | 'open' | 'clack';
/** Seconds, then the fist in front of the eyes in metres, and how it is turned in radians. */
type Look = readonly [at: number, x: number, y: number, z: number, tip: number, turn: number, lean: number];
/** The blade leaves the fingers: it goes round, up in the air or only around one of them. */
interface Flip {
  from: number;
  to: number;
  /** Metres that it goes up. Without them it stays on the finger. */
  height: number;
  /** End over end. Half a turn leaves it upside down in the fist. */
  turns: number;
  /** Around its own length. */
  twirls?: number;
}
/** A piece that turns around a pin until it stops against another: 0 is open and 1 is closed. */
type Move = readonly [from: number, to: number, value: number];

/** What a hand does with a blade only for the pleasure of it. */
export interface Flourish {
  seconds: number;
  /** The hand never stops on these: it goes through them. */
  looks: readonly Look[];
  flips?: readonly Flip[];
  /** Height of the handle that everything goes round. */
  pivot: number;
  /** The steel against the handle in the fist, and the second handle of a butterfly against the steel. */
  steel?: readonly Move[];
  handle?: readonly Move[];
  cues: readonly (readonly [at: number, cue: FlourishCue])[];
}

/** Moves that happened before the beginning: the blade comes out closed. */
const CLOSED: Move = [-2, -1, 1];

/** Looking at the blade. With more than one, the same never comes twice in a row. */
export const INSPECTIONS: Record<MeleeId, readonly Flourish[]> = {
  knife: [
    // Around the finger, one side, over into the reverse grip for the other side, and thrown back.
    {
      seconds: 4.3,
      pivot: 0.01,
      looks: [
        [0, 0.12, -0.19, -0.5, 0.2, 0.7, 0],
        [0.45, 0.08, -0.14, -0.46, 0.3, 1.2, 0.05],
        [0.95, 0.06, -0.12, -0.43, 0.62, 1.45, 0.14],
        [1.4, 0.055, -0.12, -0.42, 0.72, 1.55, 0.18],
        [1.75, 0.07, -0.13, -0.44, 0.3, 1.3, 0.05],
        [2.15, 0.06, -0.05, -0.43, -0.35, 1.2, -0.12],
        [2.65, 0.05, -0.035, -0.42, -0.5, 0.75, -0.2],
        [3, 0.07, -0.09, -0.45, -0.1, 1.1, -0.05],
        [3.25, 0.08, -0.15, -0.47, 0.1, 1.2, 0],
        [3.7, 0.09, -0.15, -0.47, 0.42, 1.1, 0.06],
        [4.3, 0.12, -0.18, -0.5, 0.3, 0.8, 0],
      ],
      flips: [
        { from: 0.14, to: 0.66, height: 0, turns: 1 },
        { from: 1.7, to: 2.02, height: 0.035, turns: 0.5 },
        { from: 2.95, to: 3.55, height: 0.15, turns: 1.5 },
      ],
      cues: [
        [0.14, 'spin'],
        [0.66, 'catch'],
        [0.95, 'show'],
        [1.7, 'spin'],
        [2.02, 'catch'],
        [2.3, 'show'],
        [2.95, 'spin'],
        [3.2, 'spin'],
        [3.55, 'catch'],
      ],
    },
    // Both sides without letting go, a corkscrew in the air, and two turns around the finger.
    {
      seconds: 4.1,
      pivot: 0.02,
      looks: [
        [0, 0.12, -0.19, -0.5, 0.2, 0.7, 0],
        [0.5, 0.07, -0.13, -0.45, 0.55, 1.4, 0.12],
        [0.9, 0.055, -0.12, -0.43, 0.68, 1.55, 0.16],
        [1.25, 0.055, -0.115, -0.43, 0.2, 0.3, 0.05],
        [1.55, 0.06, -0.12, -0.44, -0.45, -1.15, 0],
        [1.95, 0.045, -0.115, -0.43, -0.62, -1.45, -0.06],
        [2.25, 0.08, -0.17, -0.47, -0.1, 0.1, 0],
        [2.5, 0.09, -0.14, -0.48, 0.05, 1, 0],
        [2.95, 0.09, -0.17, -0.48, 0.2, 1.15, 0],
        [3.5, 0.09, -0.15, -0.47, 0.35, 1.15, 0.05],
        [4.1, 0.12, -0.18, -0.5, 0.3, 0.8, 0],
      ],
      flips: [
        { from: 2.36, to: 2.92, height: 0.14, turns: 1, twirls: 1 },
        { from: 3, to: 3.62, height: 0, turns: 2 },
      ],
      cues: [
        [0.5, 'show'],
        [1.65, 'show'],
        [2.36, 'spin'],
        [2.92, 'catch'],
        [3, 'spin'],
        [3.28, 'spin'],
        [3.62, 'catch'],
      ],
    },
  ],
  // It closes and springs out twice, with a small jump in the middle.
  switchblade: [
    {
      seconds: 3,
      pivot: 0,
      looks: [
        [0, 0.12, -0.18, -0.45, 0.2, 0.7, 0],
        [0.4, 0.06, -0.12, -0.38, 0.45, 1.3, 0.1],
        [0.8, 0.05, -0.11, -0.37, 0.3, 1.45, 0.12],
        [1, 0.06, -0.09, -0.38, 0.62, 1.4, 0.1],
        [1.35, 0.07, -0.13, -0.4, 0.2, 1.1, 0.05],
        [1.75, 0.06, -0.12, -0.39, 0.1, 1, 0],
        [2.1, 0.06, -0.11, -0.38, 0.45, 1.35, 0.1],
        [2.5, 0.07, -0.12, -0.4, 0.4, 1.2, 0.08],
        [3, 0.1, -0.16, -0.44, 0.3, 0.8, 0],
      ],
      flips: [{ from: 1.3, to: 1.85, height: 0.09, turns: 2 }],
      steel: [
        [0.38, 0.62, 1],
        [0.92, 0.98, 0],
        [1.98, 2.16, 1],
        [2.34, 2.4, 0],
      ],
      cues: [
        [0.1, 'show'],
        [0.6, 'fold'],
        [0.92, 'open'],
        [1.3, 'spin'],
        [1.57, 'spin'],
        [1.85, 'catch'],
        [2.15, 'fold'],
        [2.34, 'open'],
      ],
    },
  ],
  // The whole length of it across the view, then thrown and caught.
  machete: [
    {
      seconds: 3.2,
      pivot: 0.15,
      looks: [
        [0, 0.15, -0.23, -0.55, 0.2, 0.6, 0],
        [0.5, 0.17, -0.17, -0.55, 0.95, 1.35, 0.1],
        [1, 0.17, -0.15, -0.54, 1.2, 1.5, 0.15],
        [1.4, 0.13, -0.27, -0.61, 0.25, 1.15, 0.05],
        [1.62, 0.12, -0.22, -0.62, -0.05, 1.1, 0],
        [2.1, 0.12, -0.25, -0.62, 0, 1.1, 0],
        [2.3, 0.12, -0.25, -0.62, 0.05, 1.05, 0],
        [2.7, 0.14, -0.2, -0.58, 0.45, 0.9, 0.05],
        [3.2, 0.16, -0.22, -0.56, 0.4, 0.6, 0],
      ],
      flips: [{ from: 1.6, to: 2.25, height: 0.27, turns: 1 }],
      cues: [
        [0.4, 'show'],
        [1.6, 'spin'],
        [2.25, 'catch'],
      ],
    },
  ],
  // Its edge from close, and a throw that looks lighter than it is.
  axe: [
    {
      seconds: 3.3,
      pivot: 0.2,
      looks: [
        [0, 0.15, -0.28, -0.6, 0.2, 0.5, 0],
        [0.5, 0.14, -0.28, -0.53, 0.45, 1.3, 0.1],
        [0.95, 0.13, -0.27, -0.5, 0.55, 1.5, 0.12],
        [1.4, 0.12, -0.36, -0.64, 0.15, 1.25, 0],
        [1.65, 0.12, -0.3, -0.66, -0.05, 1.2, 0],
        [2.15, 0.12, -0.33, -0.66, 0, 1.2, 0],
        [2.4, 0.12, -0.33, -0.66, 0.05, 1.1, 0],
        [2.8, 0.14, -0.27, -0.62, 0.4, 0.9, 0.05],
        [3.3, 0.15, -0.28, -0.6, 0.35, 0.6, 0],
      ],
      flips: [{ from: 1.62, to: 2.32, height: 0.28, turns: 1 }],
      cues: [
        [0.4, 'show'],
        [1.62, 'spin'],
        [2.32, 'catch'],
      ],
    },
  ],
  // The wrist leads: it tips one way, and the handles come round after it.
  butterfly: [
    // Closed and opened, faster the second time, both sides, and thrown with the handles loose.
    {
      seconds: 5,
      pivot: 0.05,
      looks: [
        [0, 0.12, -0.18, -0.45, 0.2, 0.8, 0],
        [0.35, 0.07, -0.11, -0.4, -0.1, 1.3, 0.05],
        [0.7, 0.06, -0.1, -0.39, 0.4, 1.4, 0.08],
        [0.98, 0.065, -0.1, -0.39, -0.15, 1.4, 0.05],
        [1.25, 0.06, -0.105, -0.39, 0.35, 1.35, 0.05],
        [1.5, 0.065, -0.095, -0.39, -0.12, 1.4, 0.04],
        [1.75, 0.06, -0.1, -0.39, 0.3, 1.45, 0.08],
        [2.2, 0.05, -0.09, -0.37, 0.55, 1.5, 0.14],
        [2.6, 0.055, -0.09, -0.38, -0.1, 0.2, 0],
        [2.9, 0.05, -0.09, -0.38, -0.5, -1.2, -0.05],
        [3.2, 0.07, -0.13, -0.41, -0.05, 0.4, 0],
        [3.42, 0.075, -0.1, -0.42, 0.05, 1.25, 0],
        [3.95, 0.075, -0.13, -0.42, 0.1, 1.3, 0],
        [4.3, 0.07, -0.11, -0.41, 0.4, 1.3, 0.08],
        [5, 0.1, -0.16, -0.44, 0.3, 0.8, 0],
      ],
      flips: [{ from: 3.32, to: 3.98, height: 0.15, turns: 2 }],
      handle: [
        [0.22, 0.55, 1],
        [0.9, 1.22, 0],
        [1.3, 1.52, 1],
        [1.66, 1.92, 0],
        [3.32, 3.6, 0.55],
        [3.66, 3.98, 0],
      ],
      steel: [
        [0.34, 0.68, 1],
        [0.8, 1.1, 0],
        [1.36, 1.6, 1],
        [1.6, 1.82, 0],
        [3.38, 3.62, 0.3],
        [3.62, 3.9, 0],
      ],
      cues: [
        [0.25, 'spin'],
        [0.68, 'clack'],
        [0.85, 'spin'],
        [1.22, 'clack'],
        [1.32, 'spin'],
        [1.6, 'clack'],
        [1.66, 'spin'],
        [1.92, 'clack'],
        [2.15, 'show'],
        [2.85, 'show'],
        [3.32, 'spin'],
        [3.62, 'spin'],
        [3.98, 'clack'],
        [3.985, 'catch'],
      ],
    },
    // Closed, rolled over the finger, and thrown so that it opens in the air.
    {
      seconds: 4.4,
      pivot: 0.03,
      looks: [
        [0, 0.12, -0.18, -0.45, 0.2, 0.8, 0],
        [0.35, 0.07, -0.11, -0.4, -0.1, 1.3, 0.05],
        [0.7, 0.065, -0.1, -0.39, 0.35, 1.4, 0.08],
        [1.05, 0.06, -0.09, -0.38, 0.1, 1.4, 0],
        [1.5, 0.065, -0.13, -0.4, -0.05, 1.3, 0],
        [1.72, 0.07, -0.1, -0.41, 0, 1.3, 0],
        [2.25, 0.07, -0.125, -0.41, 0.15, 1.35, 0],
        [2.65, 0.055, -0.09, -0.38, 0.6, 1.5, 0.15],
        [3.05, 0.055, -0.09, -0.38, 0.5, 1.45, 0.12],
        [3.3, 0.065, -0.1, -0.39, -0.12, 1.4, 0.04],
        [3.65, 0.065, -0.105, -0.4, 0.38, 1.3, 0.06],
        [4.4, 0.1, -0.16, -0.44, 0.3, 0.8, 0],
      ],
      flips: [
        { from: 0.82, to: 1.36, height: 0, turns: 2 },
        { from: 1.62, to: 2.3, height: 0.18, turns: 2 },
      ],
      handle: [
        [0.22, 0.55, 1],
        [1.86, 2.28, 0],
        [3, 3.24, 1],
        [3.36, 3.66, 0],
      ],
      steel: [
        [0.34, 0.68, 1],
        [1.72, 2.12, 0],
        [3.08, 3.3, 1],
        [3.3, 3.54, 0],
      ],
      cues: [
        [0.25, 'spin'],
        [0.68, 'clack'],
        [0.82, 'spin'],
        [1.08, 'spin'],
        [1.36, 'catch'],
        [1.62, 'spin'],
        [1.94, 'spin'],
        [2.28, 'clack'],
        [2.3, 'catch'],
        [2.6, 'show'],
        [3.02, 'spin'],
        [3.3, 'clack'],
        [3.36, 'spin'],
        [3.66, 'clack'],
      ],
    },
    // The fan: it never stops, each turn a little faster than the one before.
    {
      seconds: 4.8,
      pivot: 0.03,
      looks: [
        [0, 0.12, -0.18, -0.45, 0.2, 0.8, 0],
        [0.35, 0.07, -0.1, -0.4, -0.12, 1.3, 0.05],
        [0.7, 0.065, -0.095, -0.39, 0.35, 1.4, 0.08],
        [1, 0.06, -0.09, -0.39, -0.12, 1.45, 0.02],
        [1.28, 0.06, -0.095, -0.38, 0.32, 1.45, 0.08],
        [1.53, 0.055, -0.085, -0.38, -0.1, 1.45, 0.02],
        [1.76, 0.055, -0.09, -0.38, 0.28, 1.45, 0.08],
        [1.96, 0.055, -0.085, -0.38, -0.08, 1.45, 0.02],
        [2.16, 0.055, -0.085, -0.37, 0.3, 1.45, 0.08],
        [2.6, 0.045, -0.08, -0.36, 0.6, 1.55, 0.18],
        [3.05, 0.06, -0.1, -0.39, 0.1, 1.35, 0.04],
        [3.5, 0.065, -0.105, -0.4, 0.1, 1.3, 0],
        [4, 0.07, -0.11, -0.4, 0.38, 1.25, 0.06],
        [4.8, 0.1, -0.16, -0.44, 0.3, 0.8, 0],
      ],
      flips: [{ from: 3, to: 3.8, height: 0.02, turns: 3 }],
      handle: [
        [0.22, 0.54, 1],
        [0.76, 1.06, 0],
        [1.08, 1.32, 1],
        [1.4, 1.62, 0],
        [1.63, 1.82, 1],
        [1.92, 2.16, 0],
      ],
      steel: [
        [0.32, 0.66, 1],
        [0.68, 0.94, 0],
        [1.14, 1.38, 1],
        [1.38, 1.54, 0],
        [1.68, 1.87, 1],
        [1.87, 2.04, 0],
      ],
      cues: [
        [0.25, 'spin'],
        [0.66, 'clack'],
        [0.74, 'spin'],
        [1.06, 'clack'],
        [1.12, 'spin'],
        [1.38, 'clack'],
        [1.42, 'spin'],
        [1.62, 'clack'],
        [1.66, 'spin'],
        [1.87, 'clack'],
        [1.92, 'spin'],
        [2.16, 'clack'],
        [2.55, 'show'],
        [3, 'spin'],
        [3.22, 'spin'],
        [3.5, 'spin'],
        [3.8, 'catch'],
      ],
    },
  ],
};

/** Taking the blade in hand. An attack cuts it short, so it costs nothing. */
export const DRAWS: Partial<Record<MeleeId, readonly Flourish[]>> = {
  switchblade: [
    {
      seconds: 0.6,
      pivot: 0,
      looks: [
        [0, 0.12, -0.2, -0.46, -0.1, 0.9, 0],
        [0.22, 0.1, -0.15, -0.43, 0.4, 1, 0.05],
        [0.6, 0.14, -0.2, -0.5, 0.5, 0.5, 0.05],
      ],
      steel: [CLOSED, [0.16, 0.22, 0]],
      cues: [[0.16, 'open']],
    },
  ],
  butterfly: [
    {
      seconds: 0.85,
      pivot: 0.05,
      looks: [
        [0, 0.12, -0.2, -0.46, 0.35, 0.9, 0],
        [0.2, 0.09, -0.13, -0.42, -0.15, 1.2, 0.05],
        [0.48, 0.09, -0.13, -0.42, 0.45, 1.2, 0.06],
        [0.85, 0.14, -0.19, -0.5, 0.45, 0.6, 0.05],
      ],
      handle: [CLOSED, [0.2, 0.48, 0]],
      steel: [CLOSED, [0.08, 0.36, 0]],
      cues: [
        [0.08, 'spin'],
        [0.48, 'clack'],
      ],
    },
    {
      seconds: 1.15,
      pivot: 0.03,
      looks: [
        [0, 0.12, -0.2, -0.46, 0.35, 0.9, 0],
        [0.2, 0.09, -0.13, -0.42, 0, 1.2, 0.05],
        [0.5, 0.085, -0.12, -0.42, -0.12, 1.25, 0.05],
        [0.78, 0.09, -0.13, -0.42, 0.42, 1.2, 0.06],
        [1.15, 0.14, -0.19, -0.5, 0.45, 0.6, 0.05],
      ],
      flips: [{ from: 0.06, to: 0.42, height: 0.03, turns: 1 }],
      handle: [CLOSED, [0.5, 0.78, 0]],
      steel: [CLOSED, [0.38, 0.66, 0]],
      cues: [
        [0.06, 'spin'],
        [0.42, 'spin'],
        [0.78, 'clack'],
      ],
    },
  ],
};

export interface FlourishPose {
  look: Look;
  /** Radians around the pivot and around its own length, and metres over the hand. */
  spin: number;
  twirl: number;
  rise: number;
  /** From 0, open, to 1. */
  steel: number;
  handle: number;
  /** What the fingers do: they hold on, let it turn around one of them, or wait for it to fall. */
  grip: 'firm' | 'finger' | 'air';
}

const TURN = Math.PI * 2;
const soft = (k: number) => k * k * (3 - 2 * k);
const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));

/** Falls faster and faster against its stop, and bounces off it a little. */
function hinge(moves: readonly Move[] = [], t: number): number {
  let value = 0;
  for (const [from, to, end] of moves) {
    if (t < from) break;
    const start = value;
    const k = part(t, from, to);
    value = start + (end - start) * (0.45 * soft(k) + 0.55 * k * k);
    if (t >= to && (end === 0 || end === 1)) {
      const since = t - to;
      const bounce = 0.07 * Math.exp(-16 * since) * Math.abs(Math.sin(34 * since));
      value = end + (end ? -bounce : bounce);
    }
  }
  return value;
}

/** A curve through every pose, which keeps its speed from one to the next. */
function lookAt(looks: readonly Look[], t: number): Look {
  const next = looks.findIndex(([at]) => t < at);
  const n = next < 0 ? looks.length - 1 : Math.max(1, next);
  const [a, b] = [looks[n - 1]!, looks[n]!];
  const [before, after] = [looks[n - 2] ?? a, looks[n + 1] ?? b];
  const length = b[0] - a[0];
  const k = part(t, a[0], b[0]);
  const [k2, k3] = [k * k, k * k * k];
  return a.map((v, i) => {
    const speed = (p: Look, q: Look) => (q === p ? 0 : ((q[i]! - p[i]!) / (q[0] - p[0])) * length * 0.8);
    return (
      (2 * k3 - 3 * k2 + 1) * v +
      (k3 - 2 * k2 + k) * speed(before, b) +
      (3 * k2 - 2 * k3) * b[i]! +
      (k3 - k2) * speed(a, after)
    );
  }) as unknown as Look;
}

/** A flourish at some moment, or null once it is over. */
export function flourishPose(
  { seconds, looks, flips = [], steel, handle }: Flourish,
  t: number,
): FlourishPose | null {
  if (t < 0 || t >= seconds) return null;
  let [turns, twirls, settle, rise] = [0, 0, 0, 0];
  let grip: FlourishPose['grip'] = 'firm';
  for (const flip of flips) {
    if (t < flip.from) break;
    const { from, to, height } = flip;
    const k = part(t, from, to);
    const air = height > 0.05;
    // In the air nothing slows it down. Around a finger it is pushed, and its weight pulls it down in every turn.
    const turned = air
      ? k
      : k * (1.3 - 0.3 * k) - (0.05 / flip.turns) * Math.sin(k * flip.turns * TURN) * (1 - k);
    turns += turned * flip.turns;
    twirls += soft(k) * (flip.twirls ?? 0);
    rise = t < to ? 4 * height * k * (1 - k) : 0;
    grip = t >= to ? 'firm' : air ? 'air' : 'finger';
    // Caught, it goes a little too far and settles.
    settle = t < to ? 0 : 0.3 * Math.exp(-11 * (t - to)) * Math.sin(27 * (t - to));
  }
  return {
    look: lookAt(looks, t),
    spin: (turns % 1) * TURN + settle,
    twirl: (twirls % 1) * TURN,
    rise,
    steel: hinge(steel, t),
    handle: hinge(handle, t),
    grip,
  };
}

/** Sounds between two moments of a flourish. */
export const flourishCues = ({ cues }: Flourish, from: number, to: number): FlourishCue[] =>
  cues.filter(([at]) => at > from && at <= to).map(([, cue]) => cue);
