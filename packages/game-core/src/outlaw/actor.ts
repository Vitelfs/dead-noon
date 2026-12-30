import {
  type AmmoType,
  AMMO_TYPES,
  GUN_IDS,
  type GunId,
  type HeldId,
  MELEE_IDS,
  type MeleeId,
  type Point,
  POSE,
} from '@dead-noon/shared-types';
import { type GunConfig, GUNS, STARTER, TWIN } from './guns.ts';
import { type MeleeConfig, MELEES, STARTER_BLADE } from './melee.ts';
import { OUTLAW_DT, type OutlawRules } from './rules.ts';
import type { World } from './world.ts';

/** Bits of a command: what the player is holding down during one tick. */
export const BUTTON = {
  forward: 1,
  back: 2,
  left: 4,
  right: 8,
  run: 16,
  jump: 32,
  crouch: 64,
  roll: 128,
  interact: 256,
  reload: 512,
  heal: 1024,
  slot1: 2048,
  slot2: 4096,
  drop: 8192,
  fire: 16384,
  aim: 32768,
  dynamite: 65536,
  slot3: 131072,
} as const;
export const ALL_BUTTONS = 262_143;

/** One tick of input. Yaw 0 looks towards -Z and grows to the left; pitch grows upwards. */
export interface Command {
  seq: number;
  buttons: number;
  yaw: number;
  pitch: number;
}

/**
 * Everything that input can change in a player, as plain numbers. The same step runs on the server
 * and in the prediction of the client, so both get the same result to the last bit.
 */
export const ACTOR_FIELDS = [
  'x',
  'y',
  'z',
  'vx',
  'vy',
  'vz',
  'yaw',
  'pitch',
  'eye',
  'grounded',
  'crouched',
  'climbing',
  'running',
  'stamina',
  /** Seconds until stamina starts to come back. */
  'rest',
  'winded',
  /** Seconds left of a roll and until the next one. */
  'roll',
  'rollWait',
  /** Seconds left of a vault, and the height it climbs to. */
  'vault',
  'vaultY',
  /** Direction of the roll or vault. */
  'dirX',
  'dirZ',
  'health',
  'bandages',
  'dynamite',
  /** Seconds left of a throw. */
  'toss',
  /** 0 for the long gun, 1 for the handgun and 2 for the blade. */
  'slot',
  /** The blade, as its position in MELEE_IDS plus one, and seconds left of its movement. */
  'blade',
  'swing',
  /** Gun in each slot, as its position in GUN_IDS plus one. 0 is an empty slot. */
  'gun0',
  'gun1',
  /** 1 when there are two of that gun, one for each hand. */
  'twin0',
  'twin1',
  'rounds0',
  'rounds1',
  'reserve0',
  'reserve1',
  'reserve2',
  /** Remembers a trigger pulled slightly before the gun was ready. */
  'want',
  'cooldown',
  'reload',
  'equip',
  'heal',
  /** From 0, at the hip, to 1, sights at the eye. */
  'aim',
  'bloom',
  'kick',
  'kickYaw',
  'shots',
  'buttons',
] as const;
export type Actor = Record<(typeof ACTOR_FIELDS)[number], number>;

export const packActor = (a: Actor): number[] => ACTOR_FIELDS.map((f) => a[f]);
export const unpackActor = (values: readonly number[]): Actor =>
  Object.fromEntries(ACTOR_FIELDS.map((f, i) => [f, values[i] ?? 0])) as Actor;

/** What happened during a step, for sounds, animation and the authority. */
export const ACT = {
  shot: 1,
  dry: 2,
  reloadStart: 4,
  round: 8,
  switched: 16,
  healStart: 32,
  healed: 64,
  roll: 128,
  jump: 256,
  land: 512,
  vault: 1024,
  interact: 2048,
  drop: 4096,
  tossStart: 8192,
  toss: 16384,
  swing: 32768,
  strike: 65536,
} as const;

const code = (id: GunId) => GUN_IDS.indexOf(id) + 1;
type SlotIndex = 0 | 1;

export const gunIn = (a: Actor, slot: number): GunId | null =>
  slot === 2 ? null : (GUN_IDS[(slot ? a.gun1 : a.gun0) - 1] ?? null);
/** The blade, while it is in hand. */
export const heldBlade = (a: Actor): MeleeConfig | null =>
  a.slot === 2 ? MELEES[MELEE_IDS[a.blade - 1] ?? STARTER_BLADE] : null;
export const heldId = (a: Actor): HeldId => heldBlade(a)?.id ?? heldGun(a).id;
/** The gun in hand. With a blade in it, the one that would be there without it. */
export const heldGun = (a: Actor): GunConfig =>
  GUNS[gunIn(a, a.slot) ?? gunIn(a, 1) ?? gunIn(a, 0) ?? STARTER];
export const roundsIn = (a: Actor, slot: number) => (slot === 2 ? 0 : slot ? a.rounds1 : a.rounds0);

export const isTwin = (a: Actor, slot = a.slot) => slot !== 2 && (slot ? a.twin1 : a.twin0) === 1;
export const capacityOf = (a: Actor, slot = a.slot) =>
  GUNS[gunIn(a, slot) ?? STARTER].capacity * (isTwin(a, slot) ? 2 : 1);
export const reloadTimeOf = (a: Actor) => heldGun(a).reloadTime * (isTwin(a) ? TWIN.reload : 1);
export const cooldownOf = (a: Actor) => heldGun(a).cooldown * (isTwin(a) ? TWIN.cooldown : 1);
export const zoomOf = (a: Actor) => (a.slot === 2 ? 1 : isTwin(a) ? TWIN.zoom : heldGun(a).zoom);
/** Two guns take turns. This tells which hand has just fired. */
export const firedLeft = (a: Actor) => isTwin(a) && roundsIn(a, a.slot) % 2 === 1;

export function setGun(a: Actor, slot: number, gun: GunId | null, rounds: number, twin = false): void {
  a[`twin${slot as SlotIndex}`] = twin ? 1 : 0;
  a[`gun${slot as SlotIndex}`] = gun ? code(gun) : 0;
  a[`rounds${slot as SlotIndex}`] = rounds;
}

const reserveKey = (type: AmmoType) => `reserve${AMMO_TYPES.indexOf(type) as 0 | 1 | 2}` as const;
export const reserveOf = (a: Actor, type: AmmoType) => a[reserveKey(type)];

/** Adds ammunition up to the limit and tells how much fitted. */
export function addReserve(a: Actor, type: AmmoType, amount: number, rules: OutlawRules): number {
  const key = reserveKey(type);
  const taken = Math.max(0, Math.min(amount, rules.maxAmmo[type] - a[key]));
  a[key] += taken;
  return taken;
}

/** Hands over the gun that a player chose. A long one comes with the revolver in the belt. */
export function equip(a: Actor, gun: GunId, rules: OutlawRules): void {
  const { slot } = GUNS[gun];
  a.gun0 = a.gun1 = a.twin0 = a.twin1 = a.rounds0 = a.rounds1 = 0;
  a.reserve0 = a.reserve1 = a.reserve2 = 0;
  if (slot === 0) setGun(a, GUNS[STARTER].slot, STARTER, GUNS[STARTER].capacity);
  setGun(a, slot, gun, GUNS[gun].capacity);
  a.slot = slot;
  const spare = (id: GunId, magazines: number) =>
    addReserve(a, GUNS[id].ammo, GUNS[id].capacity * magazines, rules);
  spare(gun, GUNS[gun].magazines);
  if (slot === 0) spare(STARTER, rules.start.sidearm);
}

export function createActor(
  rules: OutlawRules,
  x: number,
  y: number,
  z: number,
  yaw: number,
  gun: GunId = STARTER,
  blade: MeleeId = STARTER_BLADE,
): Actor {
  const a = unpackActor([]);
  Object.assign(a, { x, y, z, yaw, eye: rules.move.eye, grounded: 1, stamina: rules.stamina.max });
  a.health = rules.maxHealth;
  a.dynamite = rules.dynamite.start;
  a.blade = MELEE_IDS.indexOf(blade) + 1;
  equip(a, gun, rules);
  return a;
}

export function bodyHeight(a: Actor, { move }: OutlawRules): number {
  return a.roll > 0 ? move.rollHeight : a.crouched ? move.crouchHeight : move.height;
}

export const lookDirection = (yaw: number, pitch: number): Point => [
  -Math.sin(yaw) * Math.cos(pitch),
  Math.sin(pitch),
  -Math.cos(yaw) * Math.cos(pitch),
];

/** Where a bullet goes before dispersion. The recoil is part of it, and of the view. */
export const shotDirection = (a: Actor): Point =>
  lookDirection(a.yaw + a.kickYaw, Math.min(1.55, a.pitch + a.kick));
export const eyePoint = (a: Actor): Point => [a.x, a.y + a.eye, a.z];

/** Half-angle of the dispersion at this instant. The crosshair shows this same number. */
export function spreadOf(a: Actor, rules: OutlawRules): number {
  if (a.slot === 2) return 0.012;
  const gun = heldGun(a);
  const pace = Math.min(1.4, Math.hypot(a.vx, a.vz) / rules.move.walk);
  const stance = a.crouched ? 0.75 : 1;
  const still = isTwin(a)
    ? (gun.hipSpread + 0.012) * TWIN.spread * (1 - TWIN.aim * a.aim)
    : gun.hipSpread + (gun.aimSpread - gun.hipSpread) * a.aim;
  return (
    still * stance +
    gun.moveSpread * pace * (1 - a.aim * 0.75) +
    a.bloom * (1 - a.aim * 0.6) +
    (a.grounded ? 0 : 0.05)
  );
}

export function poseOf(a: Actor): number {
  return (
    (a.grounded ? POSE.grounded : 0) |
    (a.running ? POSE.running : 0) |
    (a.aim > 0.5 ? POSE.aiming : 0) |
    (a.reload > 0 ? POSE.reloading : 0) |
    (a.heal > 0 ? POSE.healing : 0) |
    (a.roll > 0 ? POSE.rolling : 0) |
    (a.climbing ? POSE.climbing : 0) |
    (a.toss > 0 ? POSE.throwing : 0) |
    (isTwin(a) ? POSE.twin : 0)
  );
}

const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const countDown = (value: number, dt: number) => (value > dt ? value - dt : 0);

/**
 * Before the signal everyone may look around but not leave. What is held down meanwhile does not count
 * as pressed when the signal comes.
 */
export function stepWaiting(a: Actor, command: Command, world: World, rules: OutlawRules): void {
  stepActor(a, { ...command, buttons: 0 }, world, rules);
  a.buttons = command.buttons;
}

/** Advances a player by one tick and returns bits of ACT. */
export function stepActor(
  a: Actor,
  command: Pick<Command, 'buttons' | 'yaw' | 'pitch'>,
  world: World,
  rules: OutlawRules,
  dt = OUTLAW_DT,
): number {
  const { buttons } = command;
  const pressed = buttons & ~a.buttons;
  a.buttons = buttons;
  a.yaw = command.yaw;
  a.pitch = command.pitch;
  a.want = pressed & BUTTON.fire ? 0.16 : countDown(a.want, dt);
  let acts = 0;
  if (pressed & BUTTON.interact) acts |= ACT.interact;
  if (pressed & BUTTON.drop) acts |= ACT.drop;
  acts |= move(a, buttons, pressed, world, rules, dt);
  acts |= handle(a, buttons, pressed, rules, dt);
  return acts;
}

function spend(a: Actor, amount: number, rules: OutlawRules): void {
  a.stamina = Math.max(0, a.stamina - amount);
  a.rest = rules.stamina.rest;
  if (a.stamina === 0) a.winded = 1;
}

function move(
  a: Actor,
  buttons: number,
  pressed: number,
  world: World,
  rules: OutlawRules,
  dt: number,
): number {
  const { move: m, roll: r, stamina: s } = rules;
  let acts = 0;
  const ahead = (buttons & BUTTON.forward ? 1 : 0) - (buttons & BUTTON.back ? 1 : 0);
  const aside = (buttons & BUTTON.right ? 1 : 0) - (buttons & BUTTON.left ? 1 : 0);
  const sin = Math.sin(a.yaw);
  const cos = Math.cos(a.yaw);
  let wx = -sin * ahead + cos * aside;
  let wz = -cos * ahead - sin * aside;
  const length = Math.hypot(wx, wz);
  if (length > 0) {
    wx /= length;
    wz /= length;
  }

  a.rollWait = countDown(a.rollWait, dt);
  const ladder = a.roll > 0 || a.vault > 0 ? null : world.ladderAt(a.x, a.y, a.z, m.radius);
  const toward = ladder ? wx * ladder.toward[0] + wz * ladder.toward[1] : 0;
  a.climbing = ladder && (toward > 0.3 || !a.grounded) ? 1 : 0;

  // Roll
  if (
    pressed & BUTTON.roll &&
    a.grounded &&
    !a.climbing &&
    a.roll === 0 &&
    a.rollWait === 0 &&
    a.vault === 0 &&
    a.stamina >= s.roll * 0.6
  ) {
    a.roll = r.time;
    a.rollWait = r.cooldown;
    a.dirX = length ? wx : -sin;
    a.dirZ = length ? wz : -cos;
    a.reload = a.heal = a.toss = a.swing = 0;
    spend(a, s.roll, rules);
    acts |= ACT.roll;
  }

  // Jump, or climb over what is in front
  const wantsUp = (buttons & BUTTON.jump) !== 0 && a.roll === 0 && a.vault === 0;
  if (wantsUp && a.climbing && pressed & BUTTON.jump) {
    a.climbing = 0;
    a.vx = -ladder!.toward[0] * 3.4;
    a.vz = -ladder!.toward[1] * 3.4;
    a.vy = 1.5;
    a.grounded = 0;
  } else if (wantsUp && !a.climbing && (!a.grounded || pressed & BUTTON.jump)) {
    if (length > 0 && a.stamina >= 1 && vaultOver(a, wx, wz, world, rules)) {
      spend(a, s.vault, rules);
      acts |= ACT.vault;
    } else if (a.grounded) {
      a.vy = m.jump;
      a.grounded = 0;
      spend(a, s.jump, rules);
      acts |= ACT.jump;
    }
  }

  // Stance
  const low = (buttons & BUTTON.crouch) !== 0 || a.vault > 0;
  if (low) a.crouched = 1;
  else if (a.crouched && a.roll === 0 && world.isFree(a.x, a.y + 0.01, a.z, m.radius * 0.95, m.height - 0.02))
    a.crouched = 0;
  // Someone who rolled under something stays low.
  if (a.roll > 0 && a.roll <= dt && !world.isFree(a.x, a.y + 0.01, a.z, m.radius * 0.95, m.height - 0.02))
    a.crouched = 1;

  // Pace
  if (a.winded && a.stamina >= s.recovered) a.winded = 0;
  // A blade has no sights to look through.
  const aiming = (buttons & BUTTON.aim) !== 0 && a.slot !== 2;
  const busy = a.reload > 0 || a.toss > 0 || a.swing > 0 || a.want > 0 || aiming;
  a.running =
    buttons & BUTTON.run &&
    ahead > 0 &&
    !busy &&
    !a.crouched &&
    !a.winded &&
    !a.climbing &&
    a.roll === 0 &&
    a.vault === 0
      ? 1
      : 0;
  if (a.running) {
    a.heal = 0;
    spend(a, s.run * dt, rules);
  }
  if (a.rest > 0) a.rest = countDown(a.rest, dt);
  else a.stamina = Math.min(s.max, a.stamina + s.regen * dt);

  let speed = a.running ? m.run : a.crouched ? m.crouch : m.walk;
  if (!a.running) {
    if (ahead < 0) speed *= m.backwards;
    if (aiming) speed *= m.aiming;
    if (a.heal > 0) speed *= m.healing;
  }
  speed *= (heldBlade(a) ?? heldGun(a)).mobility;

  const eye = a.roll > 0 ? m.rollEye : a.crouched ? m.crouchEye : m.eye;
  a.eye += (eye - a.eye) * approach(m.eyeRate, dt);

  if (a.vault > 0) {
    a.vault = countDown(a.vault, dt);
    if (a.y < a.vaultY) {
      a.y = Math.min(a.vaultY, a.y + m.vaultRise * dt);
      a.vx = a.vz = 0;
    } else {
      a.vx = a.dirX * m.vaultSpeed;
      a.vz = a.dirZ * m.vaultSpeed;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      world.pushOut(a, m.radius, m.crouchHeight, m.step);
    }
    a.vy = 0;
    a.grounded = 0;
    return acts;
  }

  if (a.roll > 0) {
    const pace = r.endSpeed + (r.speed - r.endSpeed) * (a.roll / r.time);
    a.vx = a.dirX * pace;
    a.vz = a.dirZ * pace;
    a.roll = countDown(a.roll, dt);
    if (a.roll === 0) a.equip = Math.max(a.equip, r.recovery);
  } else if (a.climbing) {
    a.vx = wx * m.walk * 0.45;
    a.vz = wz * m.walk * 0.45;
    a.vy = toward > 0.3 ? m.climb : toward < -0.3 ? -m.climb : 0;
  } else {
    const k = approach(!a.grounded ? m.airRate : length ? m.groundRate : m.stopRate, dt);
    if (a.grounded || length) {
      a.vx += (wx * speed - a.vx) * k;
      a.vz += (wz * speed - a.vz) * k;
    }
  }
  return acts | displace(a, world, rules, dt);
}

/** Moves by the velocity with collisions, steps, floor and ceiling. */
function displace(a: Actor, world: World, rules: OutlawRules, dt: number): number {
  const { move: m } = rules;
  const height = bodyHeight(a, rules);
  const [fromX, fromZ] = [a.x, a.z];
  // In the air only what is already under the feet can be stepped on.
  const step = a.grounded || a.climbing ? m.step : 0.06;
  a.x += a.vx * dt;
  a.z += a.vz * dt;
  world.pushOut(a, m.radius, height, step);
  const foot = m.radius * 0.9;

  if (a.grounded && !a.climbing) {
    const floor = world.floor(a.x, a.z, foot, a.y + step);
    if (floor > a.y && world.ceiling(a.x, a.z, foot, a.y + height * 0.6) < floor + height) {
      // No room for the head up there.
      a.x = fromX;
      a.z = fromZ;
      a.vx = a.vz = 0;
      return 0;
    }
    if (floor >= a.y - m.step) {
      a.y = floor;
      a.vy = 0;
      return 0;
    }
    a.grounded = 0;
  }

  if (!a.climbing) a.vy -= m.gravity * dt;
  const before = a.y;
  a.y += a.vy * dt;
  if (a.vy > 0) {
    const ceiling = world.ceiling(a.x, a.z, foot, before + height - 0.05);
    if (a.y + height > ceiling) {
      a.y = Math.max(before, ceiling - height);
      a.vy = 0;
    }
  }
  const floor = world.floor(a.x, a.z, foot, before + step);
  if (a.y > floor) return 0;
  const fell = a.vy < -3.2;
  a.y = floor;
  a.vy = 0;
  a.grounded = 1;
  return fell ? ACT.land : 0;
}

function vaultOver(a: Actor, wx: number, wz: number, world: World, rules: OutlawRules): boolean {
  const { move: m } = rules;
  // A sill is thin and a crate may still be a step away, so it feels for the edge.
  const top = [0.1, 0.25, 0.45].reduce((found, reach) => {
    if (found) return found;
    const x = a.x + wx * (m.radius + reach);
    const z = a.z + wz * (m.radius + reach);
    const height = world.floor(x, z, 0.06, a.y + m.vault);
    const fits =
      height > a.y + m.step + 0.02 && world.isFree(x, height + 0.01, z, 0.2, m.crouchHeight - 0.05);
    return fits ? height : 0;
  }, 0);
  if (!top) return false;
  if (!world.isFree(a.x, a.y + 0.02, a.z, m.radius * 0.9, top - a.y + m.crouchHeight - 0.05)) return false;
  a.vaultY = top + 0.01;
  a.vault = (top - a.y) / m.vaultRise + 0.3;
  a.dirX = wx;
  a.dirZ = wz;
  a.grounded = 0;
  a.crouched = 1;
  a.heal = a.reload = a.toss = a.swing = 0;
  return true;
}

function selectSlot(a: Actor, slot: number): boolean {
  if (a.slot === slot || (slot !== 2 && !gunIn(a, slot))) return false;
  a.slot = slot;
  raiseGun(a);
  return true;
}

/** Restarts the handling of whatever gun is now in hand. */
export function raiseGun(a: Actor): void {
  a.equip = (heldBlade(a) ?? heldGun(a)).equipTime;
  a.swing = a.reload = a.heal = a.toss = a.aim = a.bloom = a.cooldown = 0;
}

function handle(a: Actor, buttons: number, pressed: number, rules: OutlawRules, dt: number): number {
  let acts = 0;
  const handsBusy = a.roll > 0 || a.vault > 0 || a.climbing === 1;
  // A blow can be left in the middle: a key that does nothing feels broken.
  if (!handsBusy && a.toss === 0) {
    if (pressed & BUTTON.slot1 && selectSlot(a, 0)) acts |= ACT.switched;
    else if (pressed & BUTTON.slot2 && selectSlot(a, 1)) acts |= ACT.switched;
    else if (pressed & BUTTON.slot3 && selectSlot(a, 2)) acts |= ACT.switched;
  }
  const gun = heldGun(a);
  const rounds = `rounds${a.slot as SlotIndex}` as const;
  const reserve = reserveKey(gun.ammo);
  const capacity = capacityOf(a);

  a.cooldown = countDown(a.cooldown, dt);
  if (!handsBusy) a.equip = countDown(a.equip, dt);
  a.bloom *= Math.exp((-dt * 2.4) / gun.settle);
  a.kick *= Math.exp(-dt * 5.5);
  a.kickYaw *= Math.exp(-dt * 5.5);
  const sights =
    a.slot !== 2 &&
    buttons & BUTTON.aim &&
    !handsBusy &&
    a.equip === 0 &&
    a.reload === 0 &&
    a.heal === 0 &&
    a.toss === 0;
  a.aim = sights ? Math.min(1, a.aim + dt / gun.aimTime) : Math.max(0, a.aim - dt / (gun.aimTime * 0.8));

  // Dynamite: the stick leaves the hand in the middle of the gesture.
  if (a.toss > 0) {
    if (handsBusy) a.toss = 0;
    else {
      const { time, release } = rules.dynamite;
      const before = a.toss;
      a.toss = countDown(a.toss, dt);
      a.want = 0;
      if (before > time - release && a.toss <= time - release) {
        a.dynamite -= 1;
        acts |= ACT.toss;
      }
      if (a.toss === 0) a.equip = Math.max(a.equip, 0.12);
      return acts;
    }
  } else if (pressed & BUTTON.dynamite && a.dynamite > 0 && !handsBusy) {
    a.toss = rules.dynamite.time;
    a.reload = a.heal = a.swing = 0;
    return acts | ACT.tossStart;
  }

  // Bandage
  if (a.heal > 0) {
    if (pressed & BUTTON.fire || handsBusy) {
      a.heal = 0;
      // The click that puts the bandage away does not shoot.
      a.want = 0;
    } else {
      a.heal = countDown(a.heal, dt);
      if (a.heal === 0) {
        a.bandages -= 1;
        a.health = Math.min(rules.maxHealth, a.health + rules.bandage.heal);
        a.equip = 0.25;
        acts |= ACT.healed;
      }
      return acts;
    }
  } else if (pressed & BUTTON.heal && a.bandages > 0 && a.health < rules.maxHealth && !handsBusy) {
    a.heal = rules.bandage.time;
    a.reload = a.swing = 0;
    return acts | ACT.healStart;
  }
  if (handsBusy) return acts;
  const blade = heldBlade(a);
  if (blade) return acts | swing(a, blade, dt);

  // Reload
  if (a.reload > 0) {
    if (a.want > 0 && a[rounds] > 0) {
      // Closing a half-loaded gun takes a moment, and then the shot comes out.
      a.reload = 0;
      a.equip = 0.12;
      a.want = 0.3;
    } else {
      a.reload = countDown(a.reload, dt);
      if (a.reload === 0) {
        const loaded = Math.min(gun.reloadsAll ? capacity : 1, capacity - a[rounds], a[reserve]);
        a[rounds] += loaded;
        a[reserve] -= loaded;
        acts |= ACT.round;
        if (a[rounds] < capacity && a[reserve] > 0) a.reload = reloadTimeOf(a);
      }
    }
  } else if (a[rounds] < capacity && a[reserve] > 0) {
    if (pressed & BUTTON.reload || (a.want > 0 && a[rounds] === 0)) {
      // Asked too early, e.g. right after a shot, it begins as soon as the hands are free.
      a.reload = Math.max(a.equip, a.cooldown) + gun.reloadStart + reloadTimeOf(a);
      a.want = 0;
      acts |= ACT.reloadStart;
    }
  }

  // Trigger
  if (a.want === 0 || a.reload > 0 || a.equip > 0 || a.cooldown > 0) return acts;
  a.want = 0;
  if (a[rounds] === 0) return acts | ACT.dry;
  a[rounds] -= 1;
  a.cooldown = cooldownOf(a);
  a.shots += 1;
  return acts | ACT.shot;
}

/** A blade cuts once in the middle of its movement, and whatever is there then is what it meets. */
function swing(a: Actor, blade: MeleeConfig, dt: number): number {
  if (a.swing > 0) {
    const before = a.swing;
    const cut = blade.time - blade.strike;
    a.swing = countDown(a.swing, dt);
    return before > cut && a.swing <= cut ? ACT.strike : 0;
  }
  if (a.want === 0 || a.equip > 0 || a.cooldown > 0) return 0;
  a.want = 0;
  a.swing = blade.time;
  a.cooldown = blade.cooldown;
  a.shots += 1;
  return ACT.swing;
}

/** Recoil and lost accuracy. Applied after the direction of the shot has been read. */
export function recoilOf(a: Actor): void {
  const gun = heldGun(a);
  const control = (1 - a.aim * 0.25) * (a.crouched ? 0.85 : 1);
  a.kick += gun.recoil * control;
  a.kickYaw += Math.sin(a.shots * 2.4) * gun.recoil * 0.28 * control;
  a.bloom = Math.min(gun.bloom * 2, a.bloom + gun.bloom);
}
