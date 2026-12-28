import type { FighterState, HitZone } from '@dead-noon/shared-types';
import type { ArenaConfig } from './arena.ts';
import { anglesTo } from './hitboxes.ts';
import { range, type Rng } from './rng.ts';
import type { Rules } from './rules.ts';
import type { WeaponConfig } from './weapons.ts';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

/**
 * Rules of a single duelist. The server runs these functions as the authority and the client runs
 * the very same ones to predict its own weapon, so both agree without extra traffic.
 */
export function createFighter(
  weapon: WeaponConfig,
  rules: Rules,
  swaySeed: number,
  start: { yaw: number; pitch: number },
): FighterState {
  return {
    health: rules.maxHealth,
    ammo: weapon.magazineCapacity,
    weaponState: 'HOLSTERED',
    readyAt: 0,
    cooldownUntil: 0,
    reloadEndsAt: 0,
    yaw: start.yaw,
    pitch: start.pitch,
    aimAt: 0,
    instability: weapon.initialInstability,
    recoil: 0,
    steady: false,
    breath: rules.aim.maxBreathMs,
    swaySeed,
    lostGunArm: false,
    lostOffArm: false,
  };
}

/** A spot near the opponent, up or down and to either side, always at the same distance. */
export function startingAim(arena: ArenaConfig, rules: Rules, rng: Rng): { yaw: number; pitch: number } {
  const chest = anglesTo(arena, 0, 1.16);
  const side = rng() < 0.5 ? -1 : 1;
  const height = rng() < 0.5 ? -1 : 1;
  // Never straight above, below or beside, where a single movement would be enough.
  const corner = range(rng, 20, 55) * DEG;
  return {
    yaw: chest.yaw + side * Math.cos(corner) * rules.aim.startDistance,
    pitch: chest.pitch + height * Math.sin(corner) * rules.aim.startDistance,
  };
}

export interface AimQuality {
  instability: number;
  recoil: number;
  breath: number;
  steady: boolean;
}

/** Aim quality at an instant, without changing the fighter. */
export function aimQualityAt(f: FighterState, weapon: WeaponConfig, rules: Rules, t: number): AimQuality {
  const dt = Math.max(0, t - f.aimAt);
  const steadyFor = f.steady ? Math.min(dt, f.breath) : 0;
  const normalFor = dt - steadyFor;
  const steady = f.steady && dt < f.breath;
  const effective = steadyFor * rules.aim.steadyRecovery + normalFor;
  return {
    instability: f.instability * Math.exp(-effective / weapon.aimRecovery),
    recoil: f.recoil * Math.exp(-dt / (weapon.aimRecovery * 0.7)),
    breath: Math.min(rules.aim.maxBreathMs, f.breath - steadyFor + normalFor * rules.aim.breathRegen),
    steady,
  };
}

function settleAim(f: FighterState, weapon: WeaponConfig, rules: Rules, t: number): void {
  if (t <= f.aimAt) return;
  const q = aimQualityAt(f, weapon, rules, t);
  f.instability = q.instability;
  f.recoil = q.recoil;
  f.breath = q.breath;
  f.steady = q.steady;
  f.aimAt = t;
}

/** Commits timed transitions (draw and reload completion) that happened up to `t`. */
export function settleWeapon(f: FighterState, weapon: WeaponConfig, rules: Rules, t: number): void {
  if (f.weaponState === 'DRAWING' && t >= f.readyAt) f.weaponState = 'READY';
  if (f.weaponState === 'RELOADING' && t >= f.reloadEndsAt) {
    settleAim(f, weapon, rules, f.reloadEndsAt);
    f.weaponState = 'READY';
    f.ammo = weapon.magazineCapacity;
    f.instability = Math.max(f.instability, rules.aim.reloadInstability);
  }
}

export function startDraw(f: FighterState, weapon: WeaponConfig, t: number): boolean {
  if (f.weaponState !== 'HOLSTERED') return false;
  f.weaponState = 'DRAWING';
  f.readyAt = t + weapon.drawTime;
  f.aimAt = f.readyAt;
  f.instability = weapon.initialInstability;
  f.recoil = 0;
  return true;
}

export type FireCheck = { ok: true; at: number } | { ok: false; reason: string };

/**
 * Decides whether a shot is allowed. `t` is the estimated instant of the click and `now` the
 * authority clock; a click that misses a gate by measurement noise is moved to the gate.
 */
export function checkFire(
  f: FighterState,
  weapon: WeaponConfig,
  rules: Rules,
  t: number,
  now: number,
): FireCheck {
  settleWeapon(f, weapon, rules, now);
  if (f.weaponState === 'HOLSTERED') return { ok: false, reason: 'holstered' };
  if (f.weaponState === 'DISARMED') return { ok: false, reason: 'disarmed' };
  if (f.weaponState === 'RELOADING') return { ok: false, reason: 'reloading' };
  if (f.ammo <= 0) return { ok: false, reason: 'empty' };
  const gate = Math.max(f.readyAt, f.cooldownUntil, f.reloadEndsAt);
  if (t >= gate) return { ok: true, at: t };
  if (gate - now <= rules.gateToleranceMs) return { ok: true, at: gate };
  return { ok: false, reason: f.weaponState === 'DRAWING' ? 'drawing' : 'cooldown' };
}

export function applyFire(f: FighterState, weapon: WeaponConfig, rules: Rules, at: number): void {
  if (f.weaponState === 'DRAWING') f.weaponState = 'READY';
  settleAim(f, weapon, rules, at);
  f.ammo -= 1;
  f.cooldownUntil = at + weapon.fireCooldown;
  f.recoil += weapon.recoil * DEG;
  f.instability = Math.min(rules.aim.maxInstability, f.instability + weapon.recoilInstability);
}

export const reloadTime = (f: FighterState, weapon: WeaponConfig, rules: Rules) =>
  weapon.reloadTime * (f.lostOffArm ? rules.oneArmedReload : 1);

export function startReload(f: FighterState, weapon: WeaponConfig, rules: Rules, t: number): boolean {
  settleWeapon(f, weapon, rules, t);
  if (f.weaponState !== 'READY' || f.ammo >= weapon.magazineCapacity) return false;
  settleAim(f, weapon, rules, t);
  f.weaponState = 'RELOADING';
  f.reloadEndsAt = Math.max(t, f.cooldownUntil) + reloadTime(f, weapon, rules);
  f.steady = false;
  return true;
}

export function setSteady(
  f: FighterState,
  weapon: WeaponConfig,
  rules: Rules,
  active: boolean,
  t: number,
): boolean {
  if (!rules.aim.steadyEnabled) return false;
  if (active && f.weaponState !== 'READY' && f.weaponState !== 'DRAWING') return false;
  settleAim(f, weapon, rules, t);
  f.steady = active && f.breath > 100;
  return true;
}

export function clampAim(rules: Rules, yaw: number, pitch: number) {
  const a = rules.aim;
  return {
    yaw: Math.min(a.maxYaw, Math.max(-a.maxYaw, yaw)),
    pitch: Math.min(a.maxPitch, Math.max(a.minPitch, pitch)),
  };
}

const phase = (seed: number, n: number) => ((Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453) % 1) * TAU;

/** Where the gun really points: requested aim plus sway and recoil. */
export function effectiveAim(
  f: FighterState,
  weapon: WeaponConfig,
  rules: Rules,
  t: number,
): { yaw: number; pitch: number } {
  const q = aimQualityAt(f, weapon, rules, t);
  const amp =
    (rules.aim.baseSway + q.instability * rules.aim.instabilitySway) *
    (q.steady ? rules.aim.steadySwayFactor : 1);
  const s = t / 1000;
  const k = f.swaySeed;
  return {
    yaw:
      f.yaw +
      amp * (0.65 * Math.sin(TAU * 0.31 * s + phase(k, 1)) + 0.35 * Math.sin(TAU * 0.67 * s + phase(k, 2))),
    pitch:
      f.pitch +
      q.recoil +
      amp * (0.65 * Math.sin(TAU * 0.37 * s + phase(k, 3)) + 0.35 * Math.sin(TAU * 0.59 * s + phase(k, 4))),
  };
}

/** Dispersion half-angle at an instant, in radians. Drawn by the HUD as the crosshair gap. */
export function spreadAt(f: FighterState, weapon: WeaponConfig, rules: Rules, t: number): number {
  const q = aimQualityAt(f, weapon, rules, t);
  return weapon.accuracy * DEG + q.instability * rules.aim.instabilitySpread * (q.steady ? 0.6 : 1);
}

export function damageFor(zone: HitZone, weapon: WeaponConfig, rules: Rules): number {
  const base = rules.damage[zone === 'head' || zone === 'torso' ? zone : 'limb'];
  const scaled = Math.round(base * weapon.damageMultiplier);
  return zone === 'head' ? Math.max(base, scaled) : scaled;
}
