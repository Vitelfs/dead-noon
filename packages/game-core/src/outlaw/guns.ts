import type { AmmoType, GunId, OutlawZone } from '@dead-noon/shared-types';

const DEG = Math.PI / 180;

export interface GunConfig {
  id: GunId;
  name: string;
  /** Long guns and handguns do not share a place on the body. */
  slot: 0 | 1;
  ammo: AmmoType;
  capacity: number;
  /** Damage of one pellet to the chest, up close. */
  damage: number;
  pellets: number;
  headMultiplier: number;
  /** Full damage up to the first distance, down to `farDamage` at the second. Metres. */
  range: readonly [near: number, far: number];
  farDamage: number;
  /** Seconds between shots. */
  cooldown: number;
  /** Seconds to load one round, or everything when `reloadsAll`. */
  reloadTime: number;
  /** Seconds before the first round goes in. */
  reloadStart: number;
  reloadsAll: boolean;
  /** Seconds to bring the gun up when switching to it. */
  equipTime: number;
  /** Seconds to bring the sights to the eye. */
  aimTime: number;
  /** Half-angles, in radians. */
  hipSpread: number;
  aimSpread: number;
  /** Added by each shot and by moving at a walk; recovers over `settle` seconds. */
  bloom: number;
  moveSpread: number;
  settle: number;
  /** Climb of the muzzle and of the view, in radians. */
  recoil: number;
  /** Field of view multiplier while aiming. */
  zoom: number;
  /** Multiplier of the movement speed. */
  mobility: number;
  /** Relative chance in the loot, and how many may exist in a match. The starter is never loot. */
  rarity: number;
  limit: number;
  animation: 'handgun' | 'lever' | 'break' | 'muzzle';
}

export const GUNS: Record<GunId, GunConfig> = {
  revolver: {
    id: 'revolver',
    name: 'Revólver',
    slot: 1,
    ammo: 'revolver',
    capacity: 6,
    damage: 34,
    pellets: 1,
    headMultiplier: 2.1,
    range: [20, 48],
    farDamage: 0.6,
    cooldown: 0.4,
    reloadTime: 0.34,
    reloadStart: 0.35,
    reloadsAll: false,
    equipTime: 0.35,
    aimTime: 0.16,
    hipSpread: 1.5 * DEG,
    aimSpread: 0.22 * DEG,
    bloom: 1.5 * DEG,
    moveSpread: 1.1 * DEG,
    settle: 0.34,
    recoil: 2.3 * DEG,
    zoom: 0.68,
    mobility: 1,
    rarity: 0,
    limit: 0,
    animation: 'handgun',
  },
  heavy: {
    id: 'heavy',
    name: 'Revólver pesado',
    slot: 1,
    ammo: 'revolver',
    capacity: 5,
    damage: 56,
    pellets: 1,
    headMultiplier: 2,
    range: [24, 55],
    farDamage: 0.65,
    cooldown: 0.82,
    reloadTime: 0.46,
    reloadStart: 0.45,
    reloadsAll: false,
    equipTime: 0.55,
    aimTime: 0.24,
    hipSpread: 2.5 * DEG,
    aimSpread: 0.25 * DEG,
    bloom: 3 * DEG,
    moveSpread: 1.6 * DEG,
    settle: 0.55,
    recoil: 5.4 * DEG,
    zoom: 0.66,
    mobility: 0.97,
    rarity: 4,
    limit: 3,
    animation: 'handgun',
  },
  blunderbuss: {
    id: 'blunderbuss',
    name: 'Trabuco',
    slot: 0,
    ammo: 'shell',
    capacity: 1,
    damage: 12,
    pellets: 14,
    headMultiplier: 1.3,
    range: [6, 17],
    farDamage: 0.12,
    cooldown: 0.9,
    reloadTime: 2.9,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.7,
    aimTime: 0.28,
    hipSpread: 7.2 * DEG,
    aimSpread: 6 * DEG,
    bloom: 0,
    moveSpread: 0.6 * DEG,
    settle: 0.6,
    recoil: 9 * DEG,
    zoom: 0.8,
    mobility: 0.9,
    rarity: 1,
    limit: 1,
    animation: 'muzzle',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Espingarda de cano duplo',
    slot: 0,
    ammo: 'shell',
    capacity: 2,
    damage: 10,
    pellets: 9,
    headMultiplier: 1.4,
    range: [9, 26],
    farDamage: 0.25,
    cooldown: 0.46,
    reloadTime: 2.1,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.6,
    aimTime: 0.25,
    hipSpread: 4 * DEG,
    aimSpread: 3.1 * DEG,
    bloom: 0.7 * DEG,
    moveSpread: 0.5 * DEG,
    settle: 0.5,
    recoil: 6 * DEG,
    zoom: 0.76,
    mobility: 0.94,
    rarity: 3,
    limit: 2,
    animation: 'break',
  },
  rifle: {
    id: 'rifle',
    name: 'Rifle de alavanca',
    slot: 0,
    ammo: 'rifle',
    capacity: 7,
    damage: 52,
    pellets: 1,
    headMultiplier: 2,
    range: [45, 90],
    farDamage: 0.8,
    cooldown: 0.95,
    reloadTime: 0.42,
    reloadStart: 0.4,
    reloadsAll: false,
    equipTime: 0.62,
    aimTime: 0.3,
    hipSpread: 3.6 * DEG,
    aimSpread: 0.05 * DEG,
    bloom: 2 * DEG,
    moveSpread: 2.4 * DEG,
    settle: 0.5,
    recoil: 3.4 * DEG,
    zoom: 0.42,
    mobility: 0.93,
    rarity: 4,
    limit: 2,
    animation: 'lever',
  },
  derringer: {
    id: 'derringer',
    name: 'Derringer',
    slot: 1,
    ammo: 'revolver',
    capacity: 2,
    damage: 46,
    pellets: 1,
    headMultiplier: 2.2,
    range: [8, 22],
    farDamage: 0.35,
    cooldown: 0.2,
    reloadTime: 0.95,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.16,
    aimTime: 0.1,
    hipSpread: 1.7 * DEG,
    aimSpread: 0.9 * DEG,
    bloom: 1.2 * DEG,
    moveSpread: 0.5 * DEG,
    settle: 0.3,
    recoil: 3 * DEG,
    zoom: 0.76,
    mobility: 1.05,
    rarity: 3,
    limit: 2,
    animation: 'handgun',
  },
};

export const STARTER: GunId = 'revolver';

export const ZONE_DAMAGE: Record<Exclude<OutlawZone, 'head'>, number> = { torso: 1, arm: 0.75, leg: 0.7 };

/** Damage of one pellet after the distance and the part of the body. */
export function pelletDamage(gun: GunConfig, zone: OutlawZone, distance: number): number {
  const [near, far] = gun.range;
  const k = Math.min(1, Math.max(0, (distance - near) / (far - near)));
  const base = gun.damage * (1 + (gun.farDamage - 1) * k);
  return base * (zone === 'head' ? gun.headMultiplier : ZONE_DAMAGE[zone]);
}
