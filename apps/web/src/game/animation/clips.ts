import * as THREE from 'three';
import { type BoneName, HIPS_HEIGHT } from '../characters/rig.ts';

/**
 * Hand-authored key poses, in degrees, baked to clips that run on a regular AnimationMixer.
 * On X, negative swings a limb forward and positive swings it back (knees bend positive).
 * On Z, negative opens the right side outwards and positive opens the left side.
 */
type Angles = readonly [x: number, y: number, z: number];
type Pose = Partial<Record<BoneName, Angles>> & { offset?: readonly [number, number, number] };
interface Key {
  t: number;
  pose: Pose;
  ease?: (k: number) => number;
}

export type ClipName =
  | 'idle'
  | 'stance'
  | 'anticipation'
  | 'draw'
  | 'aim'
  | 'fire'
  | 'reload'
  | 'hit'
  | 'defeatBack'
  | 'defeatKnees'
  | 'victory'
  | 'taunt'
  | 'dare'
  | 'hatIdle'
  | 'hatStance'
  | 'neckIdle'
  | 'neckStance'
  | 'maimed'
  | 'kneel'
  | 'kneeling'
  | 'slump'
  | 'walk'
  | 'overShoulder'
  | 'salute';

const smooth = (k: number) => k * k * (3 - 2 * k);
const out = (k: number) => 1 - (1 - k) ** 3;
const into = (k: number) => k * k;
const D = Math.PI / 180;

const merge = (...poses: Pose[]): Pose => Object.assign({}, ...poses) as Pose;

const CURL: Pose = { fingersR: [0, 0, 62] };
const RELAXED: Pose = { fingersR: [0, 0, 18], fingersL: [0, 0, -18] };

const IDLE: Pose = merge(RELAXED, {
  offset: [0.012, 0, 0],
  hips: [0, 0, -1.5],
  spine: [1, 0, 1.5],
  chest: [2, 0, 1],
  head: [2, 4, 0],
  upperArmR: [4, 0, -11],
  foreArmR: [-14, 0, 0],
  upperArmL: [3, 0, 12],
  foreArmL: [-16, 0, 0],
  thighR: [-2, 0, -5],
  shinR: [4, 0, 0],
  footR: [-2, -12, 5],
  thighL: [1, 0, 6],
  shinL: [2, 0, 0],
  footL: [-3, 14, -5],
});

/** Weight on the back leg, gun side slightly withdrawn and the hand floating by the holster. */
const STANCE: Pose = merge(RELAXED, {
  offset: [0.012, -0.038, 0],
  hips: [2, -7, 1],
  spine: [3, 2, -1],
  chest: [5, 5, -1],
  neck: [-5, 0, 0],
  head: [0, 0, 1.5],
  upperArmR: [18, 0, -17],
  foreArmR: [-42, 0, 7],
  handR: [6, 0, 8],
  fingersR: [0, 0, 14],
  upperArmL: [6, 0, 18],
  foreArmL: [-27, 0, -8],
  handL: [4, 0, -4],
  thighR: [-3, 0, -13],
  shinR: [12, 0, 0],
  footR: [-11, -18, 12],
  thighL: [-13, 0, 11],
  shinL: [17, 0, 0],
  footL: [-6, 14, -12],
});

const TENSE: Pose = merge(STANCE, {
  offset: [0.008, -0.05, 0],
  chest: [8, 5, -1],
  neck: [-8, 0, 0],
  upperArmR: [20, 0, -15],
  foreArmR: [-36, 0, 5],
  fingersR: [0, 0, 5],
  upperArmL: [8, 0, 21],
  foreArmL: [-36, 0, -8],
  thighR: [-6, 0, -14],
  shinR: [19, 0, 0],
  footR: [-15, -18, 13],
  thighL: [-13, 0, 12],
  shinL: [21, 0, 0],
  footL: [-10, 14, -13],
});

const GRIP: Pose = merge(TENSE, CURL, {
  chest: [6, -4, -3],
  upperArmR: [24, 0, -9],
  foreArmR: [-28, 0, 4],
  handR: [0, 0, 0],
});

const HIP: Pose = merge(STANCE, CURL, {
  chest: [2, 6, -2],
  upperArmR: [30, 0, -10],
  foreArmR: [-102, 0, 4],
});

/** Side on to the opponent, with the free arm back for balance. */
const AIM: Pose = merge(STANCE, CURL, {
  offset: [0.006, -0.036, 0.012],
  spine: [1, 7, 0],
  chest: [1, 12, 0],
  neck: [-1, -8, 0],
  head: [1, -5, -5],
  upperArmR: [-86, 0, 0],
  foreArmR: [-4, 0, 0],
  handR: [0, 0, 0],
  upperArmL: [24, 0, 20],
  foreArmL: [-52, 0, -12],
});

const LOAD: Pose = merge(STANCE, CURL, {
  chest: [6, 0, 0],
  head: [16, -6, 0],
  upperArmR: [-28, 0, 4],
  foreArmR: [-68, 0, 26],
  handR: [-22, 0, 0],
  upperArmL: [-32, 0, -2],
  foreArmL: [-82, 0, -34],
  fingersL: [0, 0, -50],
});

/** Doubled over, with the remaining hand on the wound. */
const MAIMED: Pose = merge(STANCE, {
  offset: [0.02, -0.09, 0.02],
  spine: [10, 0, 0],
  chest: [18, -12, -6],
  neck: [6, 0, 0],
  head: [4, -14, -6],
  upperArmR: [6, 0, -14],
  foreArmR: [-10, 0, 0],
  upperArmL: [-44, 0, -26],
  foreArmL: [-84, 0, -52],
  fingersL: [0, 0, -40],
  thighR: [-20, 0, -12],
  shinR: [34, 0, 0],
  footR: [-14, -16, 12],
  thighL: [-14, 0, 12],
  shinL: [28, 0, 0],
  footL: [-14, 16, -12],
});

const KNEES: Pose = merge(RELAXED, {
  offset: [0, -0.45, 0.03],
  hips: [4, 0, 0],
  spine: [4, 0, 0],
  chest: [12, 0, 0],
  head: [6, 0, 0],
  upperArmR: [6, 0, -16],
  foreArmR: [-14, 0, 0],
  upperArmL: [-26, 0, -8],
  foreArmL: [-98, 0, -34],
  thighR: [-5, 0, -9],
  shinR: [98, 0, 0],
  footR: [40, 0, 0],
  thighL: [-5, 0, 9],
  shinL: [98, 0, 0],
  footL: [40, 0, 0],
});

const FACE_DOWN: Pose = {
  offset: [0, -0.815, 0.43],
  hips: [90, 0, 6],
  head: [-8, 58, 0],
  hat: [18, 0, 30],
  upperArmR: [4, 0, -68],
  foreArmR: [0, 0, 28],
  upperArmL: [8, 0, 38],
  foreArmL: [0, 0, 22],
  thighR: [0, 0, -10],
  shinR: [2, 0, 0],
  footR: [66, 0, 0],
  thighL: [0, 0, 10],
  shinL: [3, 0, 0],
  footL: [66, 0, 0],
};

/** One half of the walk; the other is its mirror image. */
const stride = (right: 1 | -1): Pose =>
  merge(STANCE, CURL, {
    offset: [0.015 * right, -0.03, 0],
    spine: [2, 4 * right, 0],
    head: [4, -3 * right, 0],
    upperArmR: [2 + 10 * right, 0, -10],
    foreArmR: [-16, 0, 0],
    upperArmL: [2 - 16 * right, 0, 10],
    foreArmL: [-20, 0, 0],
    thighR: [-24 * right, 0, -4],
    shinR: [right > 0 ? 8 : 26, 0, 0],
    footR: [right > 0 ? -8 : 14, -8, 4],
    thighL: [24 * right, 0, 4],
    shinL: [right > 0 ? 26 : 8, 0, 0],
    footL: [right > 0 ? 14 : -8, 8, -4],
  });

/** The gun comes over the shoulder and points behind and slightly down. */
const BEHIND: Pose = merge(IDLE, CURL, {
  chest: [2, -8, 0],
  head: [-2, 0, 0],
  upperArmR: [-158, 0, -8],
  foreArmR: [-126, 0, 0],
});

const SKYWARD: Pose = merge(IDLE, CURL, {
  chest: [-4, 6, 0],
  head: [-12, -8, 0],
  upperArmR: [-172, 0, -8],
  foreArmR: [-4, 0, 0],
});

function sway(base: Pose, amount: number): Pose {
  const add = (bone: BoneName, x: number, y = 0, z = 0): Angles => {
    const b = base[bone] ?? [0, 0, 0];
    return [b[0] + x * amount, b[1] + y * amount, b[2] + z * amount];
  };
  const o = base.offset ?? [0, 0, 0];
  return merge(base, {
    offset: [o[0], o[1] - 0.004 * amount, o[2]],
    chest: add('chest', -1.6),
    spine: add('spine', 0.6),
    head: add('head', 1, 2),
    upperArmR: add('upperArmR', 0.8, 0, -1.6),
    upperArmL: add('upperArmL', 0.8, 0, 1.6),
    foreArmR: add('foreArmR', -1.6),
    foreArmL: add('foreArmL', -1.4),
  });
}

/** Small habits of someone who waits. They only use the free hand and the head. */
const touchHat = (base: Pose): { duration: number; keys: Key[] } => {
  const reach = merge(base, {
    chest: [3, 2, 0],
    head: [13, 8, 3],
    hat: [3, 0, 0],
    upperArmL: [-110, 0, 40],
    foreArmL: [-120, 0, -45],
    handL: [0, 0, 0],
    fingersL: [0, 0, -22],
  });
  return {
    duration: 2.5,
    keys: [
      { t: 0, pose: base },
      { t: 0.3, pose: reach, ease: smooth },
      { t: 0.42, pose: merge(reach, { head: [17, 8, 3], hat: [7, 0, 0] }), ease: smooth },
      { t: 0.6, pose: merge(reach, { head: [8, 5, 0], hat: [0, 0, 0] }), ease: smooth },
      { t: 1, pose: base, ease: smooth },
    ],
  };
};
const rollNeck = (base: Pose): { duration: number; keys: Key[] } => ({
  duration: 2.3,
  keys: [
    { t: 0, pose: base },
    { t: 0.24, pose: merge(base, { neck: [2, 0, -9], head: [4, 6, -14] }), ease: smooth },
    { t: 0.38, pose: merge(base, { neck: [2, 0, -10], head: [5, 7, -18] }), ease: out },
    { t: 0.66, pose: merge(base, { neck: [-2, 0, 8], head: [-2, -7, 13], chest: [1, -2, 2] }), ease: smooth },
    { t: 1, pose: base, ease: smooth },
  ],
});
/** Both arms open: come and get it. */
const OPEN: Pose = merge(STANCE, {
  chest: [-7, 3, 0],
  neck: [0, 0, 0],
  head: [-9, 0, 5],
  upperArmR: [-12, 0, -44],
  foreArmR: [-34, 0, -14],
  handR: [0, -70, 0],
  fingersR: [0, 0, 4],
  upperArmL: [-12, 0, 46],
  foreArmL: [-34, 0, 14],
  handL: [0, 70, 0],
  fingersL: [0, 0, -4],
});

/** Fraction of the salute at which the gun goes off. */
export const SALUTE_SHOT = 0.34;

const DEFS: Record<ClipName, { duration: number; keys: Key[] }> = {
  idle: {
    duration: 4.2,
    keys: [
      { t: 0, pose: IDLE },
      { t: 0.45, pose: sway(IDLE, 1.3), ease: smooth },
      { t: 1, pose: IDLE, ease: smooth },
    ],
  },
  stance: {
    duration: 2.8,
    keys: [
      { t: 0, pose: STANCE },
      { t: 0.45, pose: sway(STANCE, 1), ease: smooth },
      { t: 1, pose: STANCE, ease: smooth },
    ],
  },
  anticipation: {
    duration: 1.6,
    keys: [
      { t: 0, pose: TENSE },
      { t: 0.22, pose: merge(TENSE, { fingersR: [0, 0, 30] }), ease: smooth },
      { t: 0.4, pose: merge(sway(TENSE, 0.8), { fingersR: [0, 0, -2] }), ease: smooth },
      { t: 0.62, pose: merge(sway(TENSE, 0.8), { fingersR: [0, 0, 24] }), ease: smooth },
      { t: 1, pose: TENSE, ease: smooth },
    ],
  },
  // One second long; the controller scales it to the draw time of the weapon.
  draw: {
    duration: 1,
    keys: [
      { t: 0, pose: TENSE },
      { t: 0.3, pose: GRIP, ease: out },
      { t: 0.62, pose: HIP, ease: into },
      { t: 1, pose: AIM, ease: out },
    ],
  },
  aim: {
    duration: 2.4,
    keys: [
      { t: 0, pose: AIM },
      { t: 0.5, pose: sway(AIM, 0.6), ease: smooth },
      { t: 1, pose: AIM, ease: smooth },
    ],
  },
  fire: {
    duration: 0.34,
    keys: [
      { t: 0, pose: AIM },
      {
        t: 0.18,
        pose: merge(AIM, { chest: [-6, 12, 0], head: [5, -6, -3], hips: [-1, 0, 0], foreArmR: [-16, 0, 0] }),
        ease: out,
      },
      { t: 1, pose: AIM, ease: smooth },
    ],
  },
  reload: {
    duration: 1.6,
    keys: [
      { t: 0, pose: AIM },
      { t: 0.16, pose: LOAD, ease: smooth },
      { t: 0.27, pose: merge(LOAD, { foreArmL: [-68, 0, -20], upperArmL: [-14, 0, 6] }), ease: smooth },
      { t: 0.4, pose: merge(LOAD, { handR: [-30, 0, 0] }), ease: smooth },
      { t: 0.52, pose: merge(LOAD, { foreArmL: [-68, 0, -20], upperArmL: [-14, 0, 6] }), ease: smooth },
      { t: 0.66, pose: LOAD, ease: smooth },
      { t: 0.78, pose: merge(LOAD, { handR: [-4, 0, -24], foreArmL: [-60, 0, -14] }), ease: out },
      { t: 1, pose: AIM, ease: smooth },
    ],
  },
  hit: {
    duration: 0.5,
    keys: [
      { t: 0, pose: AIM },
      {
        t: 0.2,
        pose: merge(AIM, {
          offset: [0.01, -0.06, -0.05],
          hips: [-4, 8, 0],
          chest: [-15, 24, 5],
          head: [16, -12, 5],
          upperArmL: [-34, 0, 46],
          foreArmR: [-34, 0, 0],
        }),
        ease: out,
      },
      { t: 1, pose: AIM, ease: smooth },
    ],
  },
  defeatBack: {
    duration: 1.5,
    keys: [
      { t: 0, pose: AIM },
      {
        t: 0.14,
        pose: merge(AIM, {
          offset: [0, 0, -0.1],
          hips: [-14, 0, 0],
          chest: [-24, 0, 0],
          head: [-22, 0, 0],
          upperArmR: [-120, 0, -34],
          foreArmR: [-30, 0, 0],
          upperArmL: [-60, 0, 62],
          hat: [-20, 0, 0],
        }),
        ease: out,
      },
      {
        t: 0.4,
        pose: {
          offset: [0, -0.46, -0.46],
          hips: [-54, 0, 3],
          chest: [-6, 0, 0],
          head: [24, 0, 0],
          upperArmR: [-120, 0, -62],
          foreArmR: [-18, 0, 0],
          upperArmL: [-96, 0, 76],
          foreArmL: [-22, 0, 0],
          thighR: [-26, 0, -12],
          shinR: [62, 0, 0],
          thighL: [-6, 0, 12],
          shinL: [52, 0, 0],
          hat: [-60, 20, 10],
        },
        ease: into,
      },
      {
        t: 0.56,
        pose: {
          offset: [0, -0.81, -0.66],
          hips: [-91, 0, 4],
          chest: [3, 0, 0],
          head: [8, 22, 0],
          upperArmR: [-6, 0, -74],
          foreArmR: [-10, 0, 0],
          upperArmL: [-6, 0, 84],
          foreArmL: [-24, 0, 0],
          thighR: [-30, 0, -12],
          shinR: [52, 0, 0],
          footR: [20, -20, 0],
          thighL: [4, 0, 14],
          shinL: [4, 0, 0],
          footL: [24, 26, 0],
        },
        ease: into,
      },
      {
        t: 0.72,
        pose: {
          offset: [0, -0.8, -0.67],
          hips: [-89, 0, 4],
          chest: [-1, 0, 0],
          head: [-2, 40, 0],
          upperArmR: [2, 0, -80],
          foreArmR: [-16, 0, 0],
          upperArmL: [2, 0, 92],
          foreArmL: [-38, 0, 0],
          thighR: [-14, 0, -14],
          shinR: [26, 0, 0],
          footR: [26, -34, 0],
          thighL: [-1, 0, 14],
          shinL: [2, 0, 0],
          footL: [28, 38, 0],
        },
        ease: smooth,
      },
      {
        t: 1,
        pose: {
          offset: [0, -0.815, -0.67],
          hips: [-90, 0, 4],
          head: [-2, 46, 0],
          upperArmR: [3, 0, -82],
          foreArmR: [-16, 0, 0],
          upperArmL: [3, 0, 94],
          foreArmL: [-38, 0, 0],
          thighR: [-1, 0, -16],
          shinR: [3, 0, 0],
          footR: [28, -38, 0],
          thighL: [0, 0, 14],
          shinL: [1, 0, 0],
          footL: [28, 40, 0],
        },
        ease: smooth,
      },
    ],
  },
  defeatKnees: {
    duration: 2.1,
    keys: [
      { t: 0, pose: AIM },
      {
        t: 0.13,
        pose: merge(AIM, {
          offset: [0, -0.08, -0.04],
          chest: [24, 0, 0],
          head: [18, 0, 0],
          upperArmR: [-14, 0, -14],
          foreArmR: [-34, 0, 0],
          upperArmL: [-26, 0, -8],
          foreArmL: [-96, 0, -34],
        }),
        ease: out,
      },
      {
        t: 0.36,
        pose: {
          offset: [0, -0.45, 0.03],
          hips: [4, 0, 0],
          chest: [18, 0, 0],
          head: [26, 0, 0],
          upperArmR: [6, 0, -18],
          foreArmR: [-14, 0, 0],
          upperArmL: [-26, 0, -8],
          foreArmL: [-98, 0, -34],
          thighR: [-5, 0, -9],
          shinR: [98, 0, 0],
          footR: [40, 0, 0],
          thighL: [-5, 0, 9],
          shinL: [98, 0, 0],
          footL: [40, 0, 0],
        },
        ease: into,
      },
      {
        t: 0.58,
        pose: {
          offset: [0, -0.46, 0.05],
          hips: [8, 0, 3],
          chest: [26, 0, 4],
          head: [32, 0, 6],
          upperArmR: [8, 0, -14],
          foreArmR: [-8, 0, 0],
          upperArmL: [-14, 0, 6],
          foreArmL: [-40, 0, -14],
          thighR: [-9, 0, -9],
          shinR: [98, 0, 0],
          footR: [40, 0, 0],
          thighL: [-9, 0, 9],
          shinL: [98, 0, 0],
          footL: [40, 0, 0],
        },
        ease: smooth,
      },
      {
        t: 0.8,
        pose: {
          offset: [0, -0.8, 0.42],
          hips: [88, 0, 6],
          chest: [2, 0, 0],
          head: [-14, 50, 0],
          hat: [14, 0, 24],
          upperArmR: [4, 0, -62],
          foreArmR: [0, 0, 24],
          upperArmL: [14, 0, 36],
          foreArmL: [0, 0, 20],
          thighR: [2, 0, -10],
          shinR: [12, 0, 0],
          footR: [62, 0, 0],
          thighL: [0, 0, 10],
          shinL: [34, 0, 0],
          footL: [62, 0, 0],
        },
        ease: into,
      },
      {
        t: 1,
        pose: {
          offset: [0, -0.815, 0.43],
          hips: [90, 0, 6],
          head: [-8, 58, 0],
          hat: [18, 0, 30],
          upperArmR: [4, 0, -68],
          foreArmR: [0, 0, 28],
          upperArmL: [8, 0, 38],
          foreArmL: [0, 0, 22],
          thighR: [0, 0, -10],
          shinR: [2, 0, 0],
          footR: [66, 0, 0],
          thighL: [0, 0, 10],
          shinL: [3, 0, 0],
          footL: [66, 0, 0],
        },
        ease: smooth,
      },
    ],
  },
  // Spins the gun by the hip, holsters it, and touches the brim of the hat.
  victory: {
    duration: 3.6,
    keys: [
      { t: 0, pose: AIM },
      { t: 0.12, pose: merge(HIP, { gunHand: [90, 0, 0] }), ease: smooth },
      { t: 0.2, pose: merge(HIP, { gunHand: [-30, 0, 0], foreArmR: [-94, 0, 4] }) },
      { t: 0.27, pose: merge(HIP, { gunHand: [-150, 0, 0] }) },
      { t: 0.34, pose: merge(HIP, { gunHand: [-270, 0, 0], foreArmR: [-94, 0, 4] }) },
      { t: 0.41, pose: merge(HIP, { gunHand: [-390, 0, 0] }) },
      { t: 0.48, pose: merge(HIP, { gunHand: [-510, 0, 0], foreArmR: [-90, 0, 4] }) },
      { t: 0.54, pose: merge(HIP, { gunHand: [-630, 0, 0] }), ease: out },
      { t: 0.64, pose: merge(GRIP, { offset: [0, -0.01, 0], gunHand: [-630, 0, 0] }), ease: smooth },
      {
        t: 0.78,
        pose: merge(IDLE, {
          gunHand: [-630, 0, 0],
          head: [14, 6, 0],
          hat: [4, 0, 0],
          upperArmL: [-110, 0, 40],
          foreArmL: [-120, 0, -45],
          fingersL: [0, 0, -24],
        }),
        ease: smooth,
      },
      {
        t: 0.9,
        pose: merge(IDLE, {
          gunHand: [-630, 0, 0],
          head: [18, 6, 0],
          hat: [6, 0, 0],
          upperArmL: [-108, 0, 40],
          foreArmL: [-122, 0, -45],
          fingersL: [0, 0, -24],
        }),
        ease: smooth,
      },
      {
        t: 1,
        pose: merge(IDLE, { gunHand: [-630, 0, 0], upperArmL: [-30, 0, 20], foreArmL: [-60, 0, 0] }),
        ease: smooth,
      },
    ],
  },
  taunt: {
    duration: 1.8,
    keys: [
      { t: 0, pose: STANCE },
      {
        t: 0.25,
        pose: merge(STANCE, {
          head: [-7, 0, 7],
          upperArmL: [-52, 0, 18],
          foreArmL: [-64, 0, 0],
          handL: [0, 90, 0],
          fingersL: [0, 0, 0],
        }),
        ease: smooth,
      },
      ...[0.38, 0.5, 0.62, 0.74].map((t, i): Key => ({
        t,
        pose: merge(STANCE, {
          head: [-7, 0, 7],
          upperArmL: [-52, 0, 18],
          foreArmL: [i % 2 ? -64 : -72, 0, 0],
          handL: [0, 90, 0],
          fingersL: [0, 0, i % 2 ? 0 : -75],
        }),
        ease: smooth,
      })),
      { t: 1, pose: STANCE, ease: smooth },
    ],
  },
  dare: {
    duration: 1.9,
    keys: [
      { t: 0, pose: STANCE },
      { t: 0.24, pose: OPEN, ease: out },
      {
        t: 0.44,
        pose: merge(OPEN, { head: [-12, 0, -4], upperArmR: [-14, 0, -48], upperArmL: [-14, 0, 50] }),
        ease: smooth,
      },
      { t: 0.66, pose: OPEN, ease: smooth },
      { t: 1, pose: STANCE, ease: smooth },
    ],
  },
  hatIdle: touchHat(IDLE),
  hatStance: touchHat(STANCE),
  neckIdle: rollNeck(IDLE),
  neckStance: rollNeck(STANCE),
  maimed: {
    duration: 1.5,
    keys: [
      { t: 0, pose: MAIMED },
      { t: 0.5, pose: merge(sway(MAIMED, 2.6), { head: [10, -18, -8] }), ease: smooth },
      { t: 1, pose: MAIMED, ease: smooth },
    ],
  },
  kneel: {
    duration: 0.9,
    keys: [
      { t: 0, pose: MAIMED },
      {
        t: 0.55,
        pose: merge(KNEES, { offset: [0, -0.47, 0.03], chest: [26, 0, 0], head: [22, 0, 0] }),
        ease: into,
      },
      { t: 1, pose: KNEES, ease: smooth },
    ],
  },
  kneeling: {
    duration: 2,
    keys: [
      { t: 0, pose: KNEES },
      { t: 0.5, pose: merge(sway(KNEES, 1.8), { head: [12, 6, 4] }), ease: smooth },
      { t: 1, pose: KNEES, ease: smooth },
    ],
  },
  slump: {
    duration: 0.95,
    keys: [
      { t: 0, pose: KNEES },
      {
        t: 0.25,
        pose: merge(KNEES, { chest: [-8, 0, 4], upperArmL: [-6, 0, 14], foreArmL: [-20, 0, 0] }),
        ease: out,
      },
      { t: 0.85, pose: merge(FACE_DOWN, { offset: [0, -0.8, 0.42], shinL: [24, 0, 0] }), ease: into },
      { t: 1, pose: FACE_DOWN, ease: smooth },
    ],
  },
  walk: {
    duration: 1.05,
    keys: [
      { t: 0, pose: stride(1) },
      { t: 0.5, pose: stride(-1), ease: smooth },
      { t: 1, pose: stride(1), ease: smooth },
    ],
  },
  overShoulder: {
    duration: 0.8,
    keys: [
      { t: 0, pose: stride(1) },
      {
        t: 0.45,
        pose: merge(IDLE, CURL, { upperArmR: [-70, 0, -10], foreArmR: [-120, 0, 0] }),
        ease: smooth,
      },
      { t: 1, pose: BEHIND, ease: out },
    ],
  },
  salute: {
    duration: 2.6,
    keys: [
      { t: 0, pose: AIM },
      { t: 0.22, pose: SKYWARD, ease: smooth },
      { t: SALUTE_SHOT, pose: SKYWARD },
      { t: SALUTE_SHOT + 0.04, pose: merge(SKYWARD, { foreArmR: [10, 0, 0], chest: [-7, 6, 0] }), ease: out },
      { t: 0.6, pose: SKYWARD, ease: smooth },
      { t: 1, pose: merge(IDLE, CURL), ease: smooth },
    ],
  },
};

const FPS = 30;
const euler = new THREE.Euler();

/** Fingertips close with the fingers, and the index stays on the trigger when they grip. */
function followed(bone: BoneName, pose: Pose): Angles | null {
  if (bone === 'tipsR') return [0, 0, (pose.fingersR?.[2] ?? 0) * 1.1 + 6];
  if (bone === 'tipsL') return [0, 0, (pose.fingersL?.[2] ?? 0) * 1.1 - 6];
  if (bone === 'indexR') return [0, 0, Math.min(38, pose.fingersR?.[2] ?? 0)];
  return null;
}

function toQuaternion(bone: BoneName, pose: Pose): THREE.Quaternion {
  const rest = bone === 'gunHand' || bone === 'gunHolster' ? 90 : 0;
  const [x, y, z] = pose[bone] ?? followed(bone, pose) ?? [rest, 0, 0];
  return new THREE.Quaternion().setFromEuler(euler.set(x * D, y * D, z * D, 'YXZ'));
}

function bake(name: ClipName): THREE.AnimationClip {
  const { duration, keys } = DEFS[name];
  const bones = new Set<BoneName>();
  for (const { pose } of keys) {
    for (const key of Object.keys(pose)) if (key !== 'offset') bones.add(key as BoneName);
  }
  // Every clip drives the same bones, so crossfades never leave one stuck in an old pose.
  for (const bone of Object.keys(merge(STANCE, CURL, { hat: [0, 0, 0], gunHand: [90, 0, 0] }))) {
    if (bone !== 'offset') bones.add(bone as BoneName);
  }
  for (const bone of ['tipsR', 'tipsL', 'indexR'] as const) bones.add(bone);
  const frames = Math.max(2, Math.ceil(duration * FPS) + 1);
  const times = Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * duration);
  const segment = (time: number) => {
    const t = time / duration;
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1]!.t) i++;
    const a = keys[i]!;
    const b = keys[i + 1]!;
    const k = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
    return { a, b, k: b.ease ? b.ease(k) : k };
  };
  const tracks: THREE.KeyframeTrack[] = [];
  for (const bone of bones) {
    const values: number[] = [];
    const result = new THREE.Quaternion();
    for (const time of times) {
      const { a, b, k } = segment(time);
      result.slerpQuaternions(toQuaternion(bone, a.pose), toQuaternion(bone, b.pose), k);
      values.push(...result.toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
  }
  const positions: number[] = [];
  for (const time of times) {
    const { a, b, k } = segment(time);
    const from = a.pose.offset ?? [0, 0, 0];
    const to = b.pose.offset ?? [0, 0, 0];
    positions.push(
      from[0] + (to[0] - from[0]) * k,
      heightOf(from[1] + (to[1] - from[1]) * k),
      from[2] + (to[2] - from[2]) * k,
    );
  }
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, positions));
  return new THREE.AnimationClip(name, duration, tracks);
}

/** The poses were made on longer legs: standing is standing, and the ground is the ground. */
function heightOf(offset: number): number {
  const [tall, lying] = [0.94, 0.12];
  return HIPS_HEIGHT + (offset * (HIPS_HEIGHT - LYING)) / (tall - lying);
}
/** Height of the hips of whoever lies on their back. */
const LYING = 0.15;

const clips = new Map<ClipName, THREE.AnimationClip>();

export function getClip(name: ClipName): THREE.AnimationClip {
  let clip = clips.get(name);
  if (!clip) {
    clip = bake(name);
    clips.set(name, clip);
  }
  return clip;
}

/** Fraction of the draw at which the hand has the gun and it leaves the holster. */
export const DRAW_GRAB = 0.3;
/** Fraction of the victory clip at which the gun is back in the holster. */
export const VICTORY_HOLSTER = 0.62;
