import type { HitZone, OutlawZone, Point } from '@dead-noon/shared-types';
import { type Capsule, HITBOXES, rayCapsule } from '../hitboxes.ts';

/** Where a body was at some instant. */
export interface BodyAt {
  x: number;
  y: number;
  z: number;
  yaw: number;
  eye: number;
}

const ZONES: Record<HitZone, OutlawZone> = {
  head: 'head',
  torso: 'torso',
  gunArm: 'arm',
  offArm: 'arm',
  gunLeg: 'leg',
  offLeg: 'leg',
};
/** Same body as in the duel, except that both arms hold the gun in front of the chest. */
const BODY: readonly Capsule[] = [
  ...HITBOXES.filter((b) => !b.zone.endsWith('Arm')).map((b) =>
    b.zone === 'torso' ? { ...b, radius: 0.22 } : b,
  ),
  { zone: 'gunArm', a: [-0.24, 1.38, 0], b: [-0.12, 1.26, 0.36], radius: 0.08 },
  { zone: 'offArm', a: [0.24, 1.38, 0], b: [0.02, 1.26, 0.42], radius: 0.08 },
];
const STANDING_EYE = 1.62;

/** Distance at which a ray meets a body, and where. Crouching and rolling lower every part of it. */
export function castBody(
  origin: Point,
  d: Point,
  body: BodyAt,
  limit: number,
): { distance: number; zone: OutlawZone; part: HitZone } | null {
  const dx = origin[0] - body.x;
  const dz = origin[2] - body.z;
  // Cheap rejection: the ray passes far from the vertical axis of the body.
  if (Math.abs(dx * d[2] - dz * d[0]) > 0.75 * Math.hypot(d[0], d[2]) + 0.01 && Math.hypot(dx, dz) > 1)
    return null;
  // Into the frame of the body, which faces +Z there with its right hand on -X.
  const sin = Math.sin(body.yaw);
  const cos = Math.cos(body.yaw);
  const turn = (x: number, z: number) => [-(x * cos - z * sin), -(x * sin + z * cos)] as const;
  const [ox, oz] = turn(dx, dz);
  const [vx, vz] = turn(d[0], d[2]);
  const o = { x: ox, y: origin[1] - body.y, z: oz };
  const v = { x: vx, y: d[1], z: vz };
  const low = body.eye / STANDING_EYE;
  let distance = limit;
  let part: HitZone | null = null;
  for (const c of BODY) {
    const t = rayCapsule(
      o,
      v,
      { ...c, a: [c.a[0], c.a[1] * low, c.a[2]], b: [c.b[0], c.b[1] * low, c.b[2]] },
      0,
    );
    if (t < distance) {
      distance = t;
      part = c.zone;
    }
  }
  return part && { distance, zone: ZONES[part], part };
}
