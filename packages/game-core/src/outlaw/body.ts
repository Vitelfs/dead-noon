import { type HitZone, type OutlawZone, type Point, POSE } from '@dead-noon/shared-types';
import { type Capsule, rayCapsule } from '../hitboxes.ts';
import { OUTLAW_RULES } from './rules.ts';

/** Where a body was at some instant, and what it was doing. */
export interface BodyAt {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Height of the eyes, which tells how low the body is. */
  eye: number;
  /** Bits of POSE. */
  pose: number;
  /** Metres per second over the ground. */
  speed: number;
}

const ZONES: Record<HitZone, OutlawZone> = {
  head: 'head',
  torso: 'torso',
  gunArm: 'arm',
  offArm: 'arm',
  gunLeg: 'leg',
  offLeg: 'leg',
};
const { eye: STANDING, crouchEye: CROUCHED, walk } = OUTLAW_RULES.move;
/** Each half of a leg, from joint to joint. */
const SHANK = 0.285;

/**
 * The body as others see it, in its own frame: feet at y 0, facing +Z, right hand on -X. It follows
 * the poses of the avatar: a crouched head comes down and forward, and a runner leans. A test of the
 * page compares it with the drawn mesh, so whoever changes one has to look at the other.
 */
export function bodyParts({ eye, pose, speed }: Pick<BodyAt, 'eye' | 'pose' | 'speed'>): Capsule[] {
  // Rolled into a ball there is no telling the parts apart.
  if (pose & POSE.rolling) return [{ zone: 'torso', a: [0, 0.5, 0.08], b: [0, 0.72, -0.08], radius: 0.43 }];
  const low = Math.min(1.1, Math.max(0, (STANDING - eye) / (STANDING - CROUCHED)));
  const run = pose & POSE.running ? 1 : 0;
  const stride = Math.min(1, speed / walk);
  const hips = [0.7 - 0.29 * low - 0.05 * run, -0.07 * low] as const;
  const chest = [1 - 0.29 * low - 0.05 * run, -0.02 * low + 0.06 * run] as const;
  const neck = [1.345 - 0.325 * low - 0.075 * run, 0.12 * low + 0.18 * run] as const;
  const parts: Capsule[] = [
    {
      zone: 'head',
      a: [0, neck[0] + 0.12, neck[1] + 0.02],
      b: [0, neck[0] + 0.24, neck[1] + 0.02],
      radius: 0.215,
    },
    { zone: 'torso', a: [0, hips[0] + 0.02, hips[1]], b: [0, chest[0] + 0.1, chest[1]], radius: 0.25 },
    // Shoulders, and what people wear over them.
    {
      zone: 'torso',
      a: [-0.17, chest[0] + 0.13, chest[1]],
      b: [0.17, chest[0] + 0.13, chest[1]],
      radius: 0.19,
    },
  ];
  const drop = Math.min(2 * SHANK, Math.max(0.05, hips[0] - 0.13)) / 2;
  const knee = Math.sqrt(Math.max(0, SHANK ** 2 - drop ** 2));
  const hand = eye * 0.88 - 0.17 - 0.19 * run;
  for (const side of [-1, 1] as const) {
    const [leg, arm] = side < 0 ? (['gunLeg', 'gunArm'] as const) : (['offLeg', 'offArm'] as const);
    const middle: Point = [side * 0.16, 0.1 + drop, hips[1] / 2 + knee];
    // Legs in motion are nowhere for long, so they count wherever the step may be.
    const radius = 0.13 + 0.05 * stride;
    parts.push(
      { zone: leg, a: [side * 0.13, hips[0] - 0.05, hips[1]], b: middle, radius },
      { zone: leg, a: middle, b: [side * 0.15, 0.1, 0.03], radius },
    );
    const elbow: Point = [side * 0.33, (chest[0] + 0.19 + hand) / 2 - 0.12, chest[1] + 0.08];
    parts.push(
      { zone: arm, a: [side * 0.27, chest[0] + 0.17, chest[1]], b: elbow, radius: 0.105 },
      { zone: arm, a: elbow, b: [side * 0.17, hand, 0.3], radius: 0.1 },
    );
  }
  return parts;
}

/** Distance at which a ray meets a body, and where. `parts` saves work when many rays meet it. */
export function castBody(
  origin: Point,
  d: Point,
  body: BodyAt,
  limit: number,
  parts: readonly Capsule[] = bodyParts(body),
): { distance: number; zone: OutlawZone; part: HitZone } | null {
  const dx = origin[0] - body.x;
  const dz = origin[2] - body.z;
  // Cheap rejection: the ray passes far from the vertical axis of the body.
  if (Math.abs(dx * d[2] - dz * d[0]) > 0.9 * Math.hypot(d[0], d[2]) + 0.01 && Math.hypot(dx, dz) > 1)
    return null;
  const sin = Math.sin(body.yaw);
  const cos = Math.cos(body.yaw);
  const turn = (x: number, z: number) => [-(x * cos - z * sin), -(x * sin + z * cos)] as const;
  const [ox, oz] = turn(dx, dz);
  const [vx, vz] = turn(d[0], d[2]);
  const o = { x: ox, y: origin[1] - body.y, z: oz };
  const v = { x: vx, y: d[1], z: vz };
  let distance = limit;
  let part: HitZone | null = null;
  for (const c of parts) {
    const t = rayCapsule(o, v, c, 0);
    if (t < distance) {
      distance = t;
      part = c.zone;
    }
  }
  return part && { distance, zone: ZONES[part], part };
}
