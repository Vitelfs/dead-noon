import { type AmmoType, GUN_IDS, type GunId, type OutlawZone } from '@dead-noon/shared-types';

const DEG = Math.PI / 180;

/** What changes with an equal gun in each hand: twice the rounds and almost twice the pace, badly aimed. */
export const TWIN = { cooldown: 0.55, spread: 1.9, aim: 0.4, reload: 1.35, zoom: 0.88 };

export interface GunConfig {
  id: GunId;
  name: string;
  /** Long guns and handguns do not share a place on the body. */
  slot: 0 | 1;
  ammo: AmmoType;
  /**
   * Rounds that the real gun takes at once, and how many times it can be filled again: a Colt Single
   * Action Army or a Walker hold 6, a Winchester 1873 carbine 10, a coach gun and a Remington 95 have
   * two barrels, and a blunderbuss or a Sharps only one.
   */
  capacity: number;
  magazines: number;
  /** Damage of one pellet to the chest, up close. */
  damage: number;
  pellets: number;
  headMultiplier: number;
  /** Up to this distance, in metres, one hit in the head kills whatever the health. */
  headKill: number;
  /** Metres of solid wood that a bullet goes through. See MATERIALS. */
  power: number;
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
  /** Relative chance in the loot, or 0 for what only comes in the supply crate, and how many may lie in the town at once. */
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
    magazines: 6,
    damage: 38,
    pellets: 1,
    headMultiplier: 2.2,
    headKill: 7,
    power: 0.3,
    range: [20, 48],
    farDamage: 0.6,
    cooldown: 0.34,
    reloadTime: 1.3,
    reloadStart: 0.1,
    reloadsAll: true,
    equipTime: 0.25,
    aimTime: 0.12,
    hipSpread: 1.1 * DEG,
    aimSpread: 0.12 * DEG,
    bloom: 1 * DEG,
    moveSpread: 0.8 * DEG,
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
    capacity: 6,
    magazines: 4,
    damage: 58,
    pellets: 1,
    headMultiplier: 1.7,
    headKill: 16,
    power: 0.5,
    range: [24, 55],
    farDamage: 0.65,
    cooldown: 0.72,
    reloadTime: 1.9,
    reloadStart: 0.15,
    reloadsAll: true,
    equipTime: 0.4,
    aimTime: 0.18,
    hipSpread: 1.9 * DEG,
    aimSpread: 0.12 * DEG,
    bloom: 2.2 * DEG,
    moveSpread: 1.2 * DEG,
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
    capacity: 1,
    magazines: 12,
    damage: 15,
    pellets: 16,
    headMultiplier: 1.3,
    headKill: 4,
    power: 0.12,
    range: [10, 24],
    farDamage: 0.25,
    cooldown: 0.8,
    reloadTime: 1.55,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.5,
    aimTime: 0.2,
    hipSpread: 6.2 * DEG,
    aimSpread: 4.6 * DEG,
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
    capacity: 2,
    magazines: 9,
    damage: 11,
    pellets: 9,
    headMultiplier: 1.4,
    headKill: 6,
    power: 0.14,
    range: [9, 26],
    farDamage: 0.25,
    cooldown: 0.5,
    reloadTime: 1.45,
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
    capacity: 10,
    magazines: 3,
    damage: 52,
    pellets: 1,
    headMultiplier: 1.8,
    headKill: 70,
    power: 0.9,
    range: [45, 90],
    farDamage: 0.8,
    cooldown: 0.85,
    reloadTime: 2.1,
    reloadStart: 0.1,
    reloadsAll: true,
    equipTime: 0.44,
    aimTime: 0.21,
    hipSpread: 3 * DEG,
    aimSpread: 0.05 * DEG,
    bloom: 1.4 * DEG,
    moveSpread: 1.8 * DEG,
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
    capacity: 2,
    magazines: 12,
    damage: 46,
    pellets: 1,
    headMultiplier: 2.1,
    headKill: 5,
    power: 0.15,
    range: [8, 22],
    farDamage: 0.35,
    cooldown: 0.26,
    reloadTime: 0.85,
    reloadStart: 0,
    reloadsAll: true,
    equipTime: 0.12,
    aimTime: 0.08,
    hipSpread: 1.3 * DEG,
    aimSpread: 0.5 * DEG,
    bloom: 0.9 * DEG,
    moveSpread: 0.5 * DEG,
    settle: 0.3,
    recoil: 3 * DEG,
    zoom: 0.76,
    mobility: 1.05,
    rarity: 3,
    limit: 4,
    animation: 'handgun',
  },
  // Only comes in the supply crate. One bullet for a buffalo, and a long time until the next.
  sharps: {
    id: 'sharps',
    name: 'Sharps de búfalo',
    slot: 0,
    ammo: 'rifle',
    capacity: 1,
    magazines: 10,
    damage: 125,
    pellets: 1,
    headMultiplier: 1.6,
    headKill: 120,
    power: 2.2,
    range: [60, 120],
    farDamage: 0.75,
    cooldown: 0.5,
    reloadTime: 1.7,
    reloadStart: 0.15,
    reloadsAll: true,
    equipTime: 0.6,
    aimTime: 0.28,
    hipSpread: 4.2 * DEG,
    aimSpread: 0.03 * DEG,
    bloom: 1 * DEG,
    moveSpread: 2.4 * DEG,
    settle: 0.7,
    recoil: 8 * DEG,
    zoom: 0.34,
    mobility: 0.88,
    rarity: 0,
    limit: 0,
    animation: 'break',
  },
};

/** Guns that a player may be born with. The others have to be found. */
export const LOADOUT_GUNS = GUN_IDS.filter((id) => GUNS[id].rarity > 0);

export const STARTER: GunId = 'revolver';

export const ZONE_DAMAGE: Record<Exclude<OutlawZone, 'head'>, number> = { torso: 1, arm: 0.75, leg: 0.7 };

/** What a hit in the head is worth when it kills by itself. */
const FATAL = 1_000;

/**
 * Damage of one pellet after the distance, the part of the body and what it had to go through.
 * `left` is the part of its power that it still has.
 */
export function pelletDamage(gun: GunConfig, zone: OutlawZone, distance: number, left = 1): number {
  if (zone === 'head' && distance <= gun.headKill && left >= 0.5) return FATAL;
  const [near, far] = gun.range;
  const k = Math.min(1, Math.max(0, (distance - near) / (far - near)));
  const base = gun.damage * (1 + (gun.farDamage - 1) * k) * left;
  return base * (zone === 'head' ? gun.headMultiplier : ZONE_DAMAGE[zone]);
}

/** Traits of a gun next to the others, from 0.1 (worst) to 1 (best), for whoever has to choose. */
export function gunTraits(
  gun: GunConfig,
): Record<'damage' | 'range' | 'rate' | 'accuracy' | 'piercing', number> {
  const rank = (value: (g: GunConfig) => number) => {
    const all = Object.values(GUNS).map(value);
    const [min, max] = [Math.min(...all), Math.max(...all)];
    return 0.1 + (0.9 * (value(gun) - min)) / (max - min);
  };
  return {
    damage: rank((g) => Math.sqrt(g.damage * g.pellets)),
    range: rank((g) => Math.sqrt(g.range[1])),
    rate: rank((g) => 1 / g.cooldown),
    accuracy: rank((g) => -Math.sqrt(g.aimSpread + g.hipSpread * 0.3)),
    piercing: rank((g) => Math.sqrt(g.power)),
  };
}
