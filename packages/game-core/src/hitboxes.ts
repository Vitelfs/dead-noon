import type { HitZone, Slot, Vec3 } from '@dead-noon/shared-types';
import type { ArenaConfig } from './arena.ts';

/**
 * Hit detection happens in the shooter's frame: x right, y up, z towards the opponent, feet at y 0.
 * The opponent faces the shooter, so their right (gun) arm is on negative x.
 */
export interface Capsule {
  zone: HitZone;
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  radius: number;
}

export const HITBOXES: readonly Capsule[] = [
  { zone: 'head', a: [0, 1.49, 0], b: [0, 1.62, 0], radius: 0.165 },
  { zone: 'torso', a: [0, 0.82, 0], b: [0, 1.08, 0], radius: 0.24 },
  { zone: 'gunArm', a: [-0.29, 1.17, 0], b: [-0.37, 0.68, 0], radius: 0.09 },
  { zone: 'offArm', a: [0.29, 1.17, 0], b: [0.37, 0.68, 0], radius: 0.09 },
  { zone: 'gunLeg', a: [-0.14, 0.6, 0], b: [-0.25, 0.09, 0], radius: 0.115 },
  { zone: 'offLeg', a: [0.14, 0.6, 0], b: [0.25, 0.09, 0], radius: 0.115 },
];

/** The gun arm while it points at the shooter: from there, a small circle beside the chest. */
export const AIMED_GUN_ARM: Capsule = {
  zone: 'gunArm',
  a: [-0.27, 1.18, -0.1],
  b: [-0.27, 1.19, -0.55],
  radius: 0.09,
};

export interface TargetPose {
  aiming: boolean;
  lostGunArm: boolean;
  lostOffArm: boolean;
}
const AT_REST: TargetPose = { aiming: false, lostGunArm: false, lostOffArm: false };

export function duelDistance(arena: ArenaConfig): number {
  return Math.abs(arena.spawns[0].z - arena.spawns[1].z);
}

export function aimDirection(yaw: number, pitch: number): Vec3 {
  return {
    x: Math.sin(yaw) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: Math.cos(yaw) * Math.cos(pitch),
  };
}

/** Yaw and pitch that point the aiming ray at a height (and lateral offset) of the opponent. */
export function anglesTo(arena: ArenaConfig, x: number, y: number): { yaw: number; pitch: number } {
  const { right, up, back } = arena.aimOrigin;
  const dx = x - right;
  const dz = duelDistance(arena) + back;
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(y - up, Math.hypot(dx, dz)) };
}

function raySphere(o: Vec3, d: Vec3, cx: number, cy: number, cz: number, r: number): number {
  const x = o.x - cx;
  const y = o.y - cy;
  const z = o.z - cz;
  const b = x * d.x + y * d.y + z * d.z;
  const h = b * b - (x * x + y * y + z * z - r * r);
  if (h < 0) return Infinity;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : Infinity;
}

export function rayCapsule(o: Vec3, d: Vec3, c: Capsule, dz: number): number {
  const [ax, ay, az] = c.a;
  const [bx, by, bz] = c.b;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const oax = o.x - ax;
  const oay = o.y - ay;
  const oaz = o.z - az - dz;
  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * d.x + bay * d.y + baz * d.z;
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = d.x * oax + d.y * oay + d.z * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const qa = baba - bard * bard;
  const qb = baba * rdoa - baoa * bard;
  const qc = baba * oaoa - baoa * baoa - c.radius * c.radius * baba;
  const h = qb * qb - qa * qc;
  if (qa > 1e-9) {
    if (h < 0) return Infinity;
    const t = (-qb - Math.sqrt(h)) / qa;
    const y = baoa + t * bard;
    if (t >= 0 && y > 0 && y < baba) return t;
  }
  return Math.min(raySphere(o, d, ax, ay, az + dz, c.radius), raySphere(o, d, bx, by, bz + dz, c.radius));
}

export interface RayResult {
  zone: HitZone | null;
  /** End of the shot in the shooter's frame. */
  point: Vec3;
}

const MAX_RANGE = 60;

export function castShot(
  arena: ArenaConfig,
  yaw: number,
  pitch: number,
  target: TargetPose = AT_REST,
): RayResult {
  const { right, up, back } = arena.aimOrigin;
  const o: Vec3 = { x: right, y: up, z: -back };
  const d = aimDirection(yaw, pitch);
  const distance = duelDistance(arena);
  let best = Infinity;
  let zone: HitZone | null = null;
  for (const box of HITBOXES) {
    if ((box.zone === 'gunArm' && target.lostGunArm) || (box.zone === 'offArm' && target.lostOffArm))
      continue;
    const c = box.zone === 'gunArm' && target.aiming ? AIMED_GUN_ARM : box;
    const t = rayCapsule(o, d, c, distance);
    if (t < best) {
      best = t;
      zone = c.zone;
    }
  }
  if (!zone) {
    best = MAX_RANGE;
    if (d.y < 0) best = Math.min(best, -o.y / d.y);
  }
  return { zone, point: { x: o.x + d.x * best, y: o.y + d.y * best, z: o.z + d.z * best } };
}

/** Converts a point from the frame of the given slot to world space. */
export function toWorld(arena: ArenaConfig, slot: Slot, p: Vec3): Vec3 {
  const s = arena.spawns[slot];
  const forward = slot === 0 ? -1 : 1;
  // Right of a duelist facing -Z is +X; facing +Z it is -X.
  return { x: s.x + p.x * -forward, y: s.y + p.y, z: s.z + p.z * forward };
}
