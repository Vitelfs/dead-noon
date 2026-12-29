import type { AmmoType, GunId, OutlawZone } from '@dead-noon/shared-types';

const DEG = Math.PI / 180;

/** Every gun of this mode fires this much before it has to be loaded again. */
export const MAGAZINE = 60;

/** What changes with an equal gun in each hand: twice the rounds and almost twice the pace, badly aimed. */
export const TWIN = { cooldown: 0.55, spread: 1.9, aim: 0.4, reload: 1.35, zoom: 0.88 };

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
  /** Relative chance in the loot, and how many may lie in the town at once. */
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
    capacity: MAGAZINE,
    damage: 34,
    pellets: 1,
    headMultiplier: 2.1,
    range: [20, 48],
    farDamage: 0.6,
    cooldown: 0.34,
    reloadTime: 1.35,
    reloadStart: 0.1,
    reloadsAll: true,
    equipTime: 0.25,
    aimTime: 0.12,
    hipSpread: 1.5 * DEG,
    aimSpread: 0.22 * DEG,
    bloom: 1.5 * DEG,
    moveSpread: 1.1 * DEG,
    settle: 0.34,
    recoil: 2.3 * DEG,
    zoom: 0.68,
    mobility: 1,
    rarity: 4,
    limit: 4,
    animation: 'handgun',
  },
  heavy: {
    id: 'heavy',
    name: 'Revólver pesado',
    slot: 1,
    ammo: 'revolver',
    capacity: MAGAZINE,
    damage: 56,
    pellets: 1,
    headMultiplier: 2,
    range: [24, 55],
    farDamage: 0.65,
    cooldown: 0.72,
    reloadTime: 1.7,
    reloadStart: 0.15,
    reloadsAll: true,
    equipTime: 0.4,
    aimTime: 0.18,
    hipSpread: 2.5 * DEG,
    aimSpread: 0.25 * DEG,
    bloom: 3 * DEG,
    moveSpread: 1.6 * DEG,
    settle: 0.55,
    recoil: 5.4 * DEG,
    zoom: 0.66,
    mobility: 0.97,
    rarity: 4,
    limit: 4,
    animation: 'handgun',
  },
  blunderbuss: {
    id: 'blunderbuss',
    name: 'Trabuco',
    slot: 0,
    ammo: 'shell',
    capacity: MAGAZINE,
    damage: 12,
    pellets: 14,
    headMultiplier: 1.3,
    range: [6, 17],
    farDamage: 0.12,
    cooldown: 1.3,
    reloadTime: 2.4,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.5,
    aimTime: 0.2,
    hipSpread: 7.2 * DEG,
    aimSpread: 6 * DEG,
    bloom: 0,
    moveSpread: 0.6 * DEG,
    settle: 0.6,
    recoil: 9 * DEG,
    zoom: 0.8,
    mobility: 0.9,
    rarity: 2,
    limit: 3,
    animation: 'muzzle',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Espingarda de cano duplo',
    slot: 0,
    ammo: 'shell',
    capacity: MAGAZINE,
    damage: 10,
    pellets: 9,
    headMultiplier: 1.4,
    range: [9, 26],
    farDamage: 0.25,
    cooldown: 0.78,
    reloadTime: 1.9,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.42,
    aimTime: 0.18,
    hipSpread: 4 * DEG,
    aimSpread: 3.1 * DEG,
    bloom: 0.7 * DEG,
    moveSpread: 0.5 * DEG,
    settle: 0.5,
    recoil: 6 * DEG,
    zoom: 0.76,
    mobility: 0.94,
    rarity: 3,
    limit: 4,
    animation: 'break',
  },
  rifle: {
    id: 'rifle',
    name: 'Rifle de alavanca',
    slot: 0,
    ammo: 'rifle',
    capacity: MAGAZINE,
    damage: 52,
    pellets: 1,
    headMultiplier: 2,
    range: [45, 90],
    farDamage: 0.8,
    cooldown: 0.85,
    reloadTime: 1.8,
    reloadStart: 0.1,
    reloadsAll: true,
    equipTime: 0.44,
    aimTime: 0.21,
    hipSpread: 3.6 * DEG,
    aimSpread: 0.05 * DEG,
    bloom: 2 * DEG,
    moveSpread: 2.4 * DEG,
    settle: 0.5,
    recoil: 3.4 * DEG,
    zoom: 0.42,
    mobility: 0.93,
    rarity: 4,
    limit: 4,
    animation: 'lever',
  },
  derringer: {
    id: 'derringer',
    name: 'Derringer',
    slot: 1,
    ammo: 'revolver',
    capacity: MAGAZINE,
    damage: 38,
    pellets: 1,
    headMultiplier: 2.2,
    range: [8, 22],
    farDamage: 0.35,
    cooldown: 0.26,
    reloadTime: 1,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.12,
    aimTime: 0.08,
    hipSpread: 1.7 * DEG,
    aimSpread: 0.9 * DEG,
    bloom: 1.2 * DEG,
    moveSpread: 0.5 * DEG,
    settle: 0.3,
    recoil: 3 * DEG,
    zoom: 0.76,
    mobility: 1.05,
    rarity: 3,
    limit: 4,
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
