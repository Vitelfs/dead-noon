import type { MeleeId, OutlawZone, Point } from '@dead-noon/shared-types';
import { type BodyAt, bodyParts, castBody } from './body.ts';
import type { World } from './world.ts';

export interface MeleeConfig {
  id: MeleeId;
  name: string;
  /** Damage to the chest. A stab in the back kills, whatever the blade. */
  damage: number;
  /** Metres from the eyes. */
  reach: number;
  /** Half of the angle that it sweeps, in radians. */
  arc: number;
  /** Seconds of the whole movement, and how many of them pass before it cuts. */
  time: number;
  strike: number;
  /** Seconds between two attacks, never less than `time`. */
  cooldown: number;
  equipTime: number;
  /** Multiplier of the movement speed. */
  mobility: number;
  /** Multiplier of the damage to doors, crates and other things. */
  objects: number;
  /** Whether it takes a limb off with the last blow. */
  severs: boolean;
}

export const MELEES: Record<MeleeId, MeleeConfig> = {
  knife: {
    id: 'knife',
    name: 'Faca',
    damage: 50,
    reach: 1.75,
    arc: 0.22,
    time: 0.4,
    strike: 0.13,
    cooldown: 0.46,
    equipTime: 0.18,
    mobility: 1.08,
    objects: 0.8,
    severs: false,
  },
  switchblade: {
    id: 'switchblade',
    name: 'Canivete',
    damage: 34,
    reach: 1.6,
    arc: 0.18,
    time: 0.27,
    strike: 0.08,
    cooldown: 0.29,
    equipTime: 0.1,
    mobility: 1.12,
    objects: 0.4,
    severs: false,
  },
  butterfly: {
    id: 'butterfly',
    name: 'Butterfly',
    damage: 41,
    reach: 1.66,
    arc: 0.2,
    time: 0.33,
    strike: 0.1,
    cooldown: 0.37,
    equipTime: 0.14,
    mobility: 1.1,
    objects: 0.5,
    severs: false,
  },
  machete: {
    id: 'machete',
    name: 'Facão',
    damage: 62,
    reach: 2.05,
    arc: 0.5,
    time: 0.55,
    strike: 0.2,
    cooldown: 0.66,
    equipTime: 0.26,
    mobility: 1.04,
    objects: 1.4,
    severs: true,
  },
  axe: {
    id: 'axe',
    name: 'Machado',
    damage: 88,
    reach: 1.95,
    arc: 0.36,
    time: 0.78,
    strike: 0.32,
    cooldown: 0.98,
    equipTime: 0.36,
    mobility: 1,
    objects: 2.6,
    severs: true,
  },
};
export const STARTER_BLADE: MeleeId = 'knife';

export const BLADE_ZONES: Record<OutlawZone, number> = { head: 1.25, torso: 1, arm: 0.75, leg: 0.7 };

/** Cosine of the widest angle between where both look for a stab to count as one in the back. */
const BEHIND = 0.45;

/** Whether somebody stands behind a body and looks at its back. */
export function isBehind(a: { x: number; z: number; yaw: number }, body: BodyAt): boolean {
  const [dx, dz] = [body.x - a.x, body.z - a.z];
  const distance = Math.hypot(dx, dz);
  if (distance < 0.05) return false;
  const ahead = (-Math.sin(body.yaw) * dx - Math.cos(body.yaw) * dz) / distance;
  return ahead > BEHIND && Math.cos(a.yaw - body.yaw) > BEHIND;
}

/** What a blade meets in a body: the middle of the sweep first, and never through a wall. */
export function reachBody(
  a: { x: number; y: number; z: number; eye: number; yaw: number; pitch: number },
  { reach, arc }: MeleeConfig,
  body: BodyAt,
  world: World,
): ReturnType<typeof castBody> {
  if (Math.hypot(body.x - a.x, body.z - a.z) > reach + 0.6) return null;
  const from: Point = [a.x, a.y + a.eye, a.z];
  const parts = bodyParts(body);
  for (const turn of [0, -0.5, 0.5, -1, 1]) {
    for (const nod of [0, -0.22, 0.22, -0.5]) {
      const pitch = Math.max(-1.5, Math.min(1.5, a.pitch + nod));
      const yaw = a.yaw + turn * arc;
      const d: Point = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
      const hit = castBody(from, d, body, reach, parts);
      if (hit && world.raycast(from, d, hit.distance).distance >= hit.distance - 0.01) return hit;
    }
  }
  return null;
}

/** Traits of a blade next to the others, from 0.1 (worst) to 1 (best). */
export function meleeTraits(blade: MeleeConfig): Record<'damage' | 'range' | 'rate' | 'objects', number> {
  const rank = (value: (m: MeleeConfig) => number) => {
    const all = Object.values(MELEES).map(value);
    const [min, max] = [Math.min(...all), Math.max(...all)];
    return 0.1 + (0.9 * (value(blade) - min)) / (max - min);
  };
  return {
    damage: rank((m) => m.damage),
    range: rank((m) => m.reach),
    rate: rank((m) => 1 / m.cooldown),
    objects: rank((m) => m.objects),
  };
}
