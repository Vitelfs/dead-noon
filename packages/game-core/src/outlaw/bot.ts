import { type BotLevel, type GunId, type LootItem, type Point, type Supply } from '@dead-noon/shared-types';
import { gaussian, type Rng } from '../rng.ts';
import {
  type Actor,
  BUTTON,
  capacityOf,
  type Command,
  eyePoint,
  gunIn,
  heldBlade,
  heldGun,
  isTwin,
  reserveOf,
  roundsIn,
  spreadOf,
} from './actor.ts';
import { GUNS } from './guns.ts';
import { doorCentre } from './interaction.ts';
import { createWorld } from './maps.ts';
import { Nav } from './nav.ts';
import type { OutlawMap } from './plan.ts';
import type { OutlawRules } from './rules.ts';
import type { World } from './world.ts';

export const BOT_NAMES = [
  'Dente de Ouro',
  'Mão Leve',
  'Zé Pólvora',
  'Cascavel',
  'Corvo Velho',
  'Rita Faísca',
  'Tonho Sem Lei',
  'Dama de Espadas',
  'Sete Vidas',
  'Bigode',
  'Poeira',
  'Maria Bala',
  'Olho de Vidro',
  'Chico Ferradura',
  'Viúva Alegre',
  'Coiote',
] as const;

interface Skill {
  /** Ticks between seeing someone and pulling the trigger. */
  reaction: number;
  /** Error of the aim, in radians, which wanders instead of trembling. */
  error: number;
  /** Part of the way to the target that the aim covers in a tick. */
  turn: number;
  /** Extra ticks between shots. */
  pause: number;
  /** Half of the angle of view. */
  view: number;
  /** Metres at which somebody is noticed. */
  sight: number;
  /** Chance of throwing dynamite at a good moment, and of rolling out of trouble. */
  daring: number;
}

const SKILLS: Record<BotLevel, Skill> = {
  easy: { reaction: 46, error: 0.075, turn: 0.07, pause: 26, view: 0.95, sight: 34, daring: 0.12 },
  medium: { reaction: 24, error: 0.036, turn: 0.13, pause: 9, view: 1.25, sight: 48, daring: 0.35 },
  hard: { reaction: 11, error: 0.014, turn: 0.24, pause: 1, view: 1.7, sight: 65, daring: 0.6 },
};

const LOADOUTS: Record<BotLevel, readonly GunId[]> = {
  easy: ['revolver', 'revolver', 'derringer'],
  medium: ['revolver', 'heavy', 'shotgun', 'rifle'],
  hard: ['revolver', 'heavy', 'shotgun', 'rifle', 'rifle'],
};

export interface BotView {
  me: Actor;
  enemies: readonly { id: string; actor: Actor; shielded: boolean }[];
  items: readonly LootItem[];
  supply: Supply | null;
  now: number;
  map: OutlawMap;
  world: World;
  rules: OutlawRules;
}

/** The ways of each map are the same for every room. */
const ways = new Map<string, Nav>();
function navOf(map: OutlawMap, world: World): Nav {
  let nav = ways.get(`${map.id}/${map.size}`);
  if (!nav) ways.set(`${map.id}/${map.size}`, (nav = new Nav(world, map.spawns[0]!.at)));
  return nav;
}

/** Looks for the ways of a town beforehand, because it takes long enough to be noticed in a match. */
export const prepareWays = (map: OutlawMap): void => void navOf(map, createWorld(map));

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.atan2(-(b.x - a.x), -(b.z - a.z));

/**
 * A player moved by the server. It answers with the same commands that a person sends, so it obeys
 * the same rules: it cannot see through walls, turn at once or fire faster than its gun.
 */
export class OutlawBot {
  readonly #skill: Skill;
  #tick: number;
  #yaw = 0;
  #pitch = 0;
  #path: Point[] = [];
  #goalItem = -1;
  #stuck = 0;
  #last: Point = [0, 0, 0];
  #target: string | null = null;
  #seenFor = 0;
  #wait = 0;
  #strafe = 1;
  #error = { x: 0, y: 0 };
  /** Where somebody was last known to be. */
  #trail: { x: number; z: number; y: number } | null = null;
  #alarm: { x: number; z: number; left: number } | null = null;

  constructor(
    readonly level: BotLevel,
    private readonly rng: Rng,
  ) {
    this.#skill = SKILLS[level];
    // Not all of them think in the same tick.
    this.#tick = Math.floor(rng() * 60);
  }

  /** Forgets the last life, and picks the gun of the next one. */
  reborn(): GunId {
    this.#path = [];
    this.#target = this.#trail = this.#alarm = null;
    this.#seenFor = this.#stuck = 0;
    this.#yaw = NaN;
    const guns = LOADOUTS[this.level];
    return guns[Math.floor(this.rng() * guns.length)]!;
  }

  /** Shots tell where they come from. */
  hurt(from: { x: number; z: number }): void {
    this.#alarm = { x: from.x, z: from.z, left: 50 };
  }

  think(view: BotView): Omit<Command, 'seq'> {
    const { me } = view;
    this.#tick += 1;
    if (Number.isNaN(this.#yaw)) [this.#yaw, this.#pitch] = [me.yaw, 0];
    // Looking around costs rays, and nobody reacts sixty times a second.
    if (this.#tick % 4 === 0) this.#look(view);
    const enemy = view.enemies.find((e) => e.id === this.#target);
    let buttons = this.#arm(me, enemy ? Math.hypot(enemy.actor.x - me.x, enemy.actor.z - me.z) : 20);
    buttons |= enemy ? this.#fight(view, enemy.actor) : this.#wander(view);
    this.#pitch = Math.min(1.4, Math.max(-1.4, this.#pitch));
    return { buttons, yaw: wrap(this.#yaw), pitch: this.#pitch };
  }

  #look({ me, enemies, world }: BotView): void {
    const { view, sight } = this.#skill;
    const eye = eyePoint(me);
    let closest = Infinity;
    let found: BotView['enemies'][number] | null = null;
    for (const e of enemies) {
      const { actor: a } = e;
      const d = Math.hypot(a.x - me.x, a.z - me.z);
      if (e.shielded || d > sight || d >= closest) continue;
      const known = e.id === this.#target || d < 3.5;
      if (!known && Math.abs(wrap(yawTo(me, a) - this.#yaw)) > view) continue;
      if (!world.sees(eye, [a.x, a.y + a.eye * 0.75, a.z]) && !world.sees(eye, eyePoint(a))) continue;
      [closest, found] = [d, e];
    }
    if (found?.id !== this.#target) this.#seenFor = 0;
    if (found) {
      const { x, y, z } = found.actor;
      this.#trail = { x, y, z };
      this.#alarm = null;
    } else if (this.#target) this.#path = [];
    this.#target = found?.id ?? null;
  }

  #fight({ me, rules, world }: BotView, foe: Actor): number {
    const { reaction, error, turn, pause, daring } = this.#skill;
    const gun = heldGun(me);
    const blade = heldBlade(me);
    let buttons = 0;
    this.#seenFor += 1;
    this.#wait = Math.max(0, this.#wait - 1);
    if (this.#tick % 22 === 0) {
      this.#error = { x: gaussian(this.rng) * error, y: gaussian(this.rng) * error };
      if (this.rng() < 0.35) this.#strafe = -this.#strafe;
    }
    const d = Math.hypot(foe.x - me.x, foe.z - me.z);
    const eye = me.y + me.eye;
    // Good shots go for the head now and then, and the others for the middle of the body.
    const height = this.level === 'hard' && gun.pellets === 1 && d < 25 ? 0.86 : 0.68;
    const wantYaw = yawTo(me, foe) + this.#error.x - me.kickYaw;
    const wantPitch = Math.atan2(foe.y + foe.eye * height - eye, d) + this.#error.y - me.kick;
    this.#turn(wantYaw, turn);
    this.#pitch += (wantPitch - this.#pitch) * turn;
    if (blade) {
      // Straight at them, and one blow for each time that it can.
      const ready = d < blade.reach + 0.25 && me.cooldown === 0 && me.equip === 0;
      if (ready && this.#seenFor > reaction * 0.5 && !(me.buttons & BUTTON.fire)) buttons |= BUTTON.fire;
      if (d > 0.9) buttons |= BUTTON.forward;
      return d > 4 ? buttons | BUTTON.run : buttons;
    }

    if (d > 9 && !isTwin(me)) buttons |= BUTTON.aim;
    const size = Math.atan2(0.32, d);
    const off = Math.abs(wrap(wantYaw - this.#yaw)) + Math.abs(wantPitch - this.#pitch) * 0.6;
    const steady = spreadOf(me, rules) < size * 2 + (gun.pellets > 1 ? 0.08 : 0.012);
    const reaches = d < gun.range[1] * (gun.pellets > 1 ? 0.9 : 1.3);
    if (this.#seenFor > reaction && this.#wait === 0 && off < size * 1.7 + 0.01 && steady && reaches) {
      // The trigger has to be let go between two shots.
      if (me.cooldown === 0 && !(me.buttons & BUTTON.fire)) {
        buttons |= BUTTON.fire;
        this.#wait = Math.round(pause * (0.6 + this.rng() * 0.8));
      }
    }
    if (d > 8 && d < 18 && me.dynamite && this.#seenFor % 90 === 50 && this.rng() < daring)
      buttons |= BUTTON.dynamite;

    const side = this.#strafe > 0 ? BUTTON.right : BUTTON.left;
    // Not into a wall, nor off a roof.
    const [rx, rz] = [Math.cos(this.#yaw) * this.#strafe, -Math.sin(this.#yaw) * this.#strafe];
    const safe =
      world.isFree(me.x + rx * 0.7, me.y + 0.45, me.z + rz * 0.7, 0.3, 1.2) &&
      world.floor(me.x + rx * 0.9, me.z + rz * 0.9, 0.2, me.y + 0.4) > me.y - 0.8;
    if (safe) buttons |= side;
    else if (this.#tick % 10 === 0) this.#strafe = -this.#strafe;
    const near = gun.pellets > 1 ? 5 : 9;
    if (d > Math.max(near, gun.range[0] * 0.8)) buttons |= BUTTON.forward;
    else if (d < 3 && gun.pellets === 1) buttons |= BUTTON.back;
    if (me.health < 60 && safe && this.#tick % 45 === 0 && this.rng() < daring) buttons |= BUTTON.roll;
    return buttons;
  }

  #wander(view: BotView): number {
    const { me, world, map, items } = view;
    let buttons = 0;
    this.#seenFor = 0;
    if (this.#alarm) {
      this.#turn(yawTo(me, this.#alarm), this.#skill.turn);
      if (--this.#alarm.left <= 0) {
        this.#trail = { x: this.#alarm.x, y: me.y, z: this.#alarm.z };
        this.#alarm = null;
        this.#path = [];
      }
      return BUTTON.aim;
    }
    if (me.health < 76 && me.bandages && !me.heal && this.#tick % 20 === 0) buttons |= BUTTON.heal;
    // Something that everybody wants is worth standing still for.
    const crate = view.supply;
    if (crate && view.now >= crate.landsAt && Math.hypot(crate.x - me.x, crate.z - me.z) < 1.5) {
      this.#yaw = yawTo(me, crate);
      this.#pitch = Math.atan2(crate.y + 0.45 - me.y - me.eye, Math.hypot(crate.x - me.x, crate.z - me.z));
      this.#path = [];
      return buttons | BUTTON.interact;
    }
    if (me.slot !== 2 && roundsIn(me, me.slot) < capacityOf(me) * 0.4 && !me.reload && this.#tick % 30 === 0)
      buttons |= BUTTON.reload;
    if (!this.#path.length && this.#tick % 6 === 0) this.#plan(view);
    const next = this.#path[0];
    if (next && !me.heal) {
      const d = Math.hypot(next[0] - me.x, next[2] - me.z);
      if (d < 0.4) this.#path.shift();
      this.#turn(yawTo(me, { x: next[0], z: next[2] }), 0.3);
      this.#pitch *= 0.9;
      // Tight corners are taken slowly.
      const straight = Math.abs(wrap(yawTo(me, { x: next[0], z: next[2] }) - this.#yaw)) < 0.7;
      if (straight || d > 0.6) buttons |= BUTTON.forward;
      if (straight && me.stamina > 40 && !me.reload && this.#path.length > 4) buttons |= BUTTON.run;
      const door = map.doors.find((x) => {
        const at = doorCentre(x, false);
        return (
          !world.isOpen(x.id) &&
          Math.hypot(at[0] - me.x, at[2] - me.z) < 1.5 &&
          Math.abs(at[1] - 1.1 - me.y) < 1
        );
      });
      if (door && this.#tick % 14 === 0) buttons |= BUTTON.interact;
    }
    const item = items.find(
      (i) =>
        i.id === this.#goalItem && Math.hypot(i.x - me.x, i.z - me.z) < 1.7 && Math.abs(i.y - me.y) < 1.6,
    );
    if (item && this.#path.length < 4) {
      this.#yaw = yawTo(me, item);
      this.#pitch = Math.atan2(item.y + 0.12 - me.y - me.eye, Math.hypot(item.x - me.x, item.z - me.z));
      if (this.#tick % 12 === 0) {
        buttons |= BUTTON.interact;
        this.#path = [];
      }
    }
    if (Math.hypot(me.x - this.#last[0], me.z - this.#last[2], me.y - this.#last[1]) < 0.006) {
      this.#stuck += 1;
      if (this.#stuck % 40 === 25) buttons |= BUTTON.jump;
      if (this.#stuck > 80) {
        this.#path = [];
        this.#goalItem = -1;
        this.#stuck = 0;
      }
    } else this.#stuck = 0;
    this.#last = [me.x, me.y, me.z];
    return buttons;
  }

  #turn(to: number, k: number): void {
    this.#yaw += wrap(to - this.#yaw) * k;
  }

  /** The gun that suits the distance and still has something in it. */
  #arm(a: Actor, d: number): number {
    const worth = (slot: number) => {
      const id = gunIn(a, slot);
      if (!id) return -1;
      const g = GUNS[id];
      if (roundsIn(a, slot) + reserveOf(a, g.ammo) === 0) return 0;
      return g.pellets > 1 ? (d < g.range[1] * 0.8 ? 3 : 0.5) : g.slot === 0 ? (d > 6 ? 2 : 0.9) : 1;
    };
    const best = worth(0) > worth(1) ? 0 : 1;
    // With nothing left to fire, or caught with an empty gun, there is still the blade.
    const caught = d < 3 && roundsIn(a, best) === 0;
    const slot = worth(best) <= 0 || caught ? 2 : best;
    if (slot === a.slot || this.#tick % (caught ? 8 : 30)) return 0;
    return [BUTTON.slot1, BUTTON.slot2, BUTTON.slot3][slot]!;
  }

  /** After somebody who got away, for what it lacks, or to see who is around. */
  #plan({ me, items, map, world, enemies, rules, supply }: BotView): void {
    const nav = navOf(map, world);
    const from = nav.nearest([me.x, me.y, me.z]);
    if (from < 0) return;
    const gun = heldGun(me);
    const dry = me.slot === 2 || roundsIn(me, me.slot) + reserveOf(me, gun.ammo) < capacityOf(me) * 2;
    const wants = (i: LootItem) => {
      if (i.kind === 'ammo') return dry && i.type === gun.ammo;
      if (i.kind === 'bandage') return me.bandages < 1 || me.health < 60;
      if (i.kind === 'dynamite') return me.dynamite < rules.dynamite.max;
      const { slot, id } = GUNS[i.type as GunId];
      return gunIn(me, slot) === id
        ? !isTwin(me, slot) && this.level !== 'easy'
        : slot === 0 && !gunIn(me, 0);
    };
    let to = -1;
    this.#goalItem = -1;
    if (this.#trail) {
      to = nav.nearest([this.#trail.x, this.#trail.y, this.#trail.z], 2);
      this.#trail = null;
    }
    if (to < 0 && supply && this.rng() < this.#skill.daring + 0.2)
      to = nav.nearest([supply.x, supply.y, supply.z], 2);
    if (to < 0) {
      // Nobody knows where things are, only what is around.
      const item = items
        .filter((i) => Math.hypot(i.x - me.x, i.z - me.z) < 22 && wants(i))
        .sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
      if (item) {
        this.#goalItem = item.id;
        to = nav.nearest([item.x, item.y, item.z], 2);
      }
    }
    if (to < 0) {
      // Noise and habit bring people together: half of the time it goes where somebody is.
      const foe = enemies[Math.floor(this.rng() * enemies.length)]?.actor;
      const spot = map.loot[Math.floor(this.rng() * map.loot.length)]!.at;
      const at: Point =
        foe && this.rng() < 0.55
          ? [foe.x + gaussian(this.rng) * 5, foe.y, foe.z + gaussian(this.rng) * 5]
          : spot;
      to = nav.nearest(at, 2.5);
    }
    if (to >= 0) this.#path = nav.path(from, to);
  }
}
