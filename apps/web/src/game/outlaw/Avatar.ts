import { GUNS, OUTLAW_RULES } from '@dead-noon/game-core';
import {
  type BodyPart,
  type HeldId,
  type OutlawPlayer,
  type OutlawTeam,
  POSE,
} from '@dead-noon/shared-types';
import * as THREE from 'three';
import { Character } from '../characters/Character.ts';
import { type BoneName, HIPS_HEIGHT, LEG } from '../characters/rig.ts';
import type { Gore } from '../effects/Gore.ts';
import { Blade, strokeOf } from './blades.ts';
import { dynamiteModel, FUSE, Gun, type Held, heldModel } from './guns.ts';
import { closeHands, gripHand, openHand, reach, supportHand } from './limbs.ts';

const MOVED: BoneName[] = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'upperArmR',
  'foreArmR',
  'handR',
  'fingersR',
  'tipsR',
  'indexR',
  'upperArmL',
  'foreArmL',
  'handL',
  'fingersL',
  'tipsL',
  'thighR',
  'shinR',
  'footR',
  'thighL',
  'shinL',
  'footL',
];
const ROLL_SECONDS = OUTLAW_RULES.roll.time;
/** The eyes of the player are where every shot starts. Shoulders are this much lower than on a real body. */
const SHORTER = 0.12;
const THROW_SECONDS = OUTLAW_RULES.dynamite.time;
const D = Math.PI / 180;
/**
 * Degrees at eight moments of a cycle, which starts when the heel lands. Thighs count forwards, knees
 * count bent, and toes count how much the foot points down.
 */
const WALK = {
  thigh: [26, 17, 4, -9, -13, 6, 25, 29],
  knee: [5, 16, 9, 7, 30, 60, 42, 10],
  toe: [-16, 0, 0, 5, 32, 30, 6, -10],
};
const RUN = {
  thigh: [36, 20, -6, -25, -8, 26, 56, 54],
  knee: [20, 40, 26, 16, 72, 112, 92, 42],
  toe: [-4, 0, 10, 42, 62, 54, 28, 4],
};
/** Value of a cycle at a phase from 0 to 1, with smooth corners. */
function cycle(keys: readonly number[], phase: number): number {
  const n = keys.length;
  const x = phase * n;
  const i = Math.floor(x);
  const t = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => keys[(i + k + n) % n]!) as [number, number, number, number];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
export const TEAM_COLORS = ['', '#c8372a', '#2f6fb3'] as const;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const v = new THREE.Vector3();

export interface AvatarState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  eye: number;
  gun: HeldId;
  pose: number;
}

/** Another player: the same character of the duel, moved by what the server tells about them. */
export class Avatar extends THREE.Group {
  readonly character: Character;
  readonly finish: string;
  /** Turns around its middle during a roll. */
  #spin = new THREE.Group();
  /** Follows the view, and holds the gun. */
  #mount = new THREE.Group();
  #gun: Held;
  /** The second one of a pair, in the other hand. */
  #twin: Held | null = null;
  /** Seconds since the blade started to move. */
  #swung = 9;
  #back = false;
  #flinch = 0;
  #kicks = [0, 0];
  #saved = MOVED.map(() => ({ q: new THREE.Quaternion(), p: new THREE.Vector3() }));
  #dirty = false;
  #alive = true;
  #stride = 0;
  #last = new THREE.Vector3(NaN);
  #velocity = new THREE.Vector3();
  #low = 0;
  #run = 0;
  #aim = 0;
  #air = 0;
  #roll = 0;
  #rollYaw = 0;
  #work = 0;
  /** Cycles walked so far; the heel of the right foot lands at every whole number. */
  #move = 0;
  #gait = 0;
  #turn = 0;
  #facing = 0;
  #turning = 0;
  #ahead = 0;
  #surge = 0;
  #height = HIPS_HEIGHT;
  #wasUp = false;
  /** Knees giving way after a landing. */
  #absorb = 0;
  #throw = 0;
  #push = 0;
  #stick: THREE.Object3D | null = null;
  #bands: THREE.Mesh[] = [];
  #fling: THREE.Vector3 | null = null;
  /** Called when a foot touches the ground, with how hard. */
  onStep: (weight: number) => void = () => {};

  constructor(player: Pick<OutlawPlayer, 'character' | 'cosmetics' | 'gun'>) {
    super();
    this.finish = player.cosmetics.gun;
    this.character = new Character({
      character: player.character,
      cosmetics: player.cosmetics,
      weapon: 'classic',
    });
    this.character.gun.visible = false;
    this.#gun = this.#take(player.gun);
    this.#spin.add(this.character);
    this.add(this.#spin, this.#mount);
  }

  #take(id: HeldId): Held {
    const gun = heldModel(id, this.finish);
    this.#mount.add(gun);
    return gun;
  }

  fire(left = false): void {
    this.#kicks[left ? 1 : 0] = 1;
    this.gunOf(left).fire();
  }

  /** Gun of one of the hands. */
  gunOf(left: boolean): Held {
    return (left && this.#twin) || this.#gun;
  }

  /** The blade starts to move. A stab in the back is another movement. */
  swing(back: boolean): void {
    this.#swung = 0;
    this.#back = back;
  }

  /** A hit is felt by the whole body for a moment. */
  flinch(): void {
    this.#flinch = 1;
  }

  /** The free hand pushes something in front, like a door. */
  reachOut(): void {
    this.#push = 1;
  }

  /** End of a lit fuse in the hand, if there is one. */
  fuse(out: THREE.Vector3): THREE.Vector3 | null {
    return this.#stick?.visible && this.visible ? this.#stick.localToWorld(out.copy(FUSE)) : null;
  }

  /** Bands around both arms tell the gangs apart from any side. */
  setTeam(team: OutlawTeam): void {
    for (const band of this.#bands.splice(0)) band.removeFromParent();
    if (!team) return;
    const material = bandMaterials[team];
    for (const side of ['R', 'L'] as const) {
      const band = new THREE.Mesh(bandGeometry, material);
      band.position.y = -0.1;
      band.castShadow = true;
      this.#bone(`upperArm${side}`).add(band);
      this.#bands.push(band);
    }
  }

  /** Loses parts of the body. Whoever was thrown into the air loses them there. */
  sever(parts: readonly BodyPart[], direction: THREE.Vector3, gore: Gore): void {
    for (const part of parts) {
      this.character.sever(part, direction, gore);
      const arm = part === 'gunArm' ? 'R' : part === 'offArm' ? 'L' : null;
      // The band goes with the sleeve.
      if (arm && gore.enabled)
        this.#bone(`upperArm${arm}`).children.forEach(
          (o) => this.#bands.includes(o as THREE.Mesh) && (o.visible = false),
        );
    }
  }

  /** Falls where it stands, or where a blast takes it. */
  die(direction: { x: number; z: number }, fling: THREE.Vector3 | null = null): void {
    if (!this.#alive) return;
    this.#alive = false;
    this.#restore();
    this.#spin.rotation.set(0, 0, 0);
    this.#spin.position.set(0, 0, 0);
    this.#gun.visible = false;
    if (this.#twin) this.#twin.visible = false;
    if (this.#stick) this.#stick.visible = false;
    this.#fling = fling;
    // Shot from the front, one falls backwards.
    const facing = -Math.sin(this.rotation.y) * direction.x - Math.cos(this.rotation.y) * direction.z;
    this.character.die(facing > 0 ? 'defeatBack' : 'defeatKnees');
  }

  revive(): void {
    this.#alive = true;
    this.#last.set(NaN, 0, 0);
    this.#gun.visible = true;
    if (this.#twin) this.#twin.visible = true;
    this.#fling = null;
    for (const band of this.#bands) band.visible = true;
    this.character.reset('idle');
    this.character.gun.visible = false;
  }

  get alive(): boolean {
    return this.#alive;
  }

  #bone = (name: BoneName) => this.character.bone(name);

  /** The clips only write what changes in them, so they get their own pose back every frame. */
  #restore(): void {
    if (!this.#dirty) return;
    MOVED.forEach((name, i) => {
      this.#bone(name).quaternion.copy(this.#saved[i]!.q);
      this.#bone(name).position.copy(this.#saved[i]!.p);
    });
    this.#dirty = false;
  }

  update(dt: number, s: AvatarState): void {
    this.#restore();
    if (!this.#alive) {
      this.character.update(dt);
      if (this.#fling) this.#fly(dt, this.#fling);
      return;
    }
    this.position.set(s.x, s.y, s.z);
    this.rotation.y = s.yaw + Math.PI;
    if (this.#stick && this.#throw === 0) this.#stick.visible = false;
    this.#swung += dt;
    if (this.#gun.model !== s.gun) {
      this.#swung = 9;
      this.#gun.removeFromParent();
      this.#gun = this.#take(s.gun);
    }
    const pair = (s.pose & POSE.twin) !== 0;
    if (this.#twin && (!pair || this.#twin.model !== s.gun)) {
      this.#twin.removeFromParent();
      this.#twin = null;
    }
    if (pair) this.#twin ??= this.#take(s.gun);
    if (Number.isNaN(this.#last.x)) this.#last.copy(this.position);
    v.subVectors(this.position, this.#last).divideScalar(Math.max(dt, 1e-3));
    this.#last.copy(this.position);
    // A respawn is not a sprint.
    if (v.length() > 25) v.set(0, 0, 0);
    this.#velocity.lerp(v, ease(16, dt));

    const has = (bit: number) => (s.pose & bit) !== 0;
    const rolling = has(POSE.rolling);
    const speed = Math.hypot(this.#velocity.x, this.#velocity.z);
    const grounded = has(POSE.grounded) || has(POSE.climbing);
    this.#low += (THREE.MathUtils.clamp((1.62 - s.eye) / 0.57, 0, 1.2) - this.#low) * ease(18, dt);
    this.#run += ((has(POSE.running) ? 1 : 0) - this.#run) * ease(10, dt);
    this.#aim += ((has(POSE.aiming) ? 1 : 0) - this.#aim) * ease(14, dt);
    this.#air += ((grounded ? 0 : 1) - this.#air) * ease(12, dt);
    this.#work += ((has(POSE.reloading) || has(POSE.healing) ? 1 : 0) - this.#work) * ease(10, dt);
    this.#kicks = this.#kicks.map((k) => k * Math.exp(-9 * dt));
    this.#absorb *= Math.exp(-7 * dt);
    this.#push = Math.max(0, this.#push - dt / 0.45);
    if (this.#wasUp && grounded && this.#velocity.y < -1.5) this.#absorb = Math.min(1, -this.#velocity.y / 7);
    this.#wasUp = !grounded;
    if (has(POSE.throwing)) this.#throw = Math.min(1, this.#throw + dt / THROW_SECONDS);
    else if (this.#throw > 0) this.#throw = this.#throw > 0.9 ? 0 : this.#throw + dt / THROW_SECONDS;

    this.character.update(dt);
    MOVED.forEach((name, i) => {
      this.#saved[i]!.q.copy(this.#bone(name).quaternion);
      this.#saved[i]!.p.copy(this.#bone(name).position);
    });
    this.#dirty = true;

    this.#legs(dt, s, speed, grounded && !rolling);
    this.#tumble(dt, rolling);
    this.#arms(s);
    this.#gun.update(dt);
    this.#twin?.update(dt);
  }

  /**
   * Walking and running are two cycles measured from people, blended by speed. The hips then hang
   * from whichever foot is on the ground, so feet do not sink or float at any speed or stance.
   */
  #legs(dt: number, s: AvatarState, speed: number, stepping: boolean): void {
    // Movement in the frame of the body, which faces +Z there.
    const cos = Math.cos(this.rotation.y);
    const sin = Math.sin(this.rotation.y);
    const climbing = (s.pose & POSE.climbing) !== 0;
    const ahead = climbing ? this.#velocity.y : this.#velocity.x * sin + this.#velocity.z * cos;
    const aside = this.#velocity.x * cos - this.#velocity.z * sin;
    // Turning on the spot takes small steps too.
    let turned = s.yaw - this.#facing;
    if (Math.abs(turned) > Math.PI) turned -= Math.sign(turned) * Math.PI * 2;
    this.#facing = s.yaw;
    this.#turning += (Math.min(6, Math.abs(turned) / Math.max(dt, 1e-3)) - this.#turning) * ease(8, dt);
    const travel = climbing ? Math.abs(this.#velocity.y) * 1.6 : speed;
    const pace = Math.max(travel, this.#turning * 0.22);
    const moving = stepping && pace > 0.25;
    this.#move += ((moving ? Math.min(1, 0.3 + pace / 2.4) : 0) - this.#move) * ease(moving ? 12 : 8, dt);
    this.#gait += (THREE.MathUtils.smoothstep(speed, 2.4, 5.6) - this.#gait) * ease(8, dt);
    const { sprint, low } = { sprint: this.#run, low: this.#low };
    const back = ahead < -0.25 && Math.abs(ahead) > Math.abs(aside) * 0.4 ? -1 : 1;
    const before = this.#stride;
    // Metres of a whole cycle: longer the faster one goes, shorter while crouched.
    if (moving) this.#stride += (pace / ((0.95 + pace * 0.34) * (1 - low * 0.25))) * dt;
    if (Math.floor(before * 2) !== Math.floor(this.#stride * 2))
      this.onStep(low > 0.5 ? 0.35 : sprint > 0.5 ? 1 : 0.65);

    const amount = this.#move * (0.8 + sprint * 0.2) * (1 - low * 0.35);
    const heading = travel > 0.3 ? Math.atan2(aside * back, Math.abs(ahead)) : 0;
    const wanted = THREE.MathUtils.clamp(heading, -1.05, 1.05);
    this.#turn += (wanted - this.#turn) * ease(10, dt);
    const turn = this.#turn;
    // Speeding up leans forward and braking leans back.
    const push = THREE.MathUtils.clamp((ahead - this.#ahead) / Math.max(dt, 1e-3), -14, 14);
    this.#ahead = ahead;
    this.#surge += (push * 0.014 - this.#surge) * ease(7, dt);

    const hips = this.#bone('hips');
    const g = this.#gait;
    let reachDown = 0;
    let flight = 1;
    for (const side of ['R', 'L'] as const) {
      const phase = (((this.#stride * back + (side === 'R' ? 0 : 0.5)) % 1) + 1) % 1;
      const mix = (walk: readonly number[], run: readonly number[]) =>
        (cycle(walk, phase) * (1 - g) + cycle(run, phase) * g) * D;
      const jump = this.#air * (side === 'R' ? 0.95 : 0.35);
      const open = side === 'R' ? -1 : 1;
      const wide = 0.035 * (1 - this.#move * 0.7) + low * 0.13;
      const swing = mix(WALK.thigh, RUN.thigh) * amount * (1 + sprint * 0.12);
      const thigh = -(swing + low * 1.28 + jump) + this.#absorb * -0.5;
      const shin = mix(WALK.knee, RUN.knee) * amount * (1 - low * 0.3) + low * 2 + 0.07 + jump * 1.35;
      const knee = shin + this.#absorb * 0.95;
      const toe = mix(WALK.toe, RUN.toe) * amount + this.#air * 0.5;
      this.#bone(`thigh${side}`).rotation.set(thigh, 0, open * wide);
      this.#bone(`shin${side}`).rotation.set(knee, 0, 0);
      this.#bone(`foot${side}`).rotation.set(toe - thigh - knee, 0, 0);
      // How far down this leg gets, with the heel up when the toes push.
      const heel = LEG.foot + Math.max(0, Math.sin(toe)) * 0.13;
      reachDown = Math.max(reachDown, LEG.thigh * Math.cos(thigh) + LEG.shin * Math.cos(thigh + knee) + heel);
      flight = Math.min(flight, phase < 0.36 ? 0 : 1 - Math.abs(phase - 0.43) / 0.07);
    }
    // Between one foot and the other a runner is in the air.
    const hop = Math.max(0, flight) * g * amount * 0.05 * (1 - low);
    const twice = Math.cos(this.#stride * Math.PI * 4);
    const once = Math.sin(this.#stride * Math.PI * 2);
    const standing = LEG.drop + reachDown;
    this.#height += (standing - this.#height) * ease(26, dt);
    hips.position.set(once * 0.022 * amount * (1 - g * 0.5), this.#height + hop, -low * 0.07);
    hips.rotation.set(
      this.#surge * 0.4 + sprint * 0.08,
      turn * 0.75 + once * (0.09 + g * 0.09) * amount,
      once * (0.05 - g * 0.015) * amount,
    );
    // The chest answers the hips, and the head does neither.
    const lean = sprint * 0.24 + low * 0.44 + g * 0.06 * amount + this.#surge + this.#absorb * 0.28;
    const twist = -once * (0.13 + g * 0.16) * amount * (1 - this.#aim * 0.7);
    const nod = twice * 0.022 * amount;
    this.#bone('spine').rotation.set(lean * 0.6 + nod, -turn * 0.45 + twist * 0.6, -once * 0.04 * amount);
    // With a long gun the other shoulder comes forward, so that the hand gets to the barrel.
    const side = this.#gun.long && !this.#twin ? -0.5 * (1 - sprint * 0.6) : 0;
    this.#bone('chest').rotation.set(lean * 0.4 - s.pitch * 0.25, -turn * 0.3 + twist * 0.55 + side, 0);
    this.#bone('neck').rotation.set(-lean * 0.45 - nod * 0.5, -twist * 0.4 - side, 0);
    this.#bone('head').rotation.set(-lean * 0.5 - s.pitch * 0.5, -twist * 0.35 - once * 0.05 * amount, 0);
  }

  /** Height of the ground under a body in the air. */
  floor: (x: number, y: number, z: number) => number = () => 0;
  #fly(dt: number, speed: THREE.Vector3): void {
    speed.y -= 13 * dt;
    this.position.addScaledVector(speed, dt);
    const ground = this.floor(this.position.x, this.position.y + 0.4, this.position.z);
    if (this.position.y > ground) return;
    this.position.y = ground;
    this.#fling = null;
    this.onStep(1.4);
  }

  #tumble(dt: number, rolling: boolean): void {
    if (rolling && this.#roll === 0) {
      this.#roll = 0.001;
      const heading = Math.atan2(this.#velocity.x, this.#velocity.z);
      this.#rollYaw = Math.hypot(this.#velocity.x, this.#velocity.z) > 0.5 ? heading : this.rotation.y;
    }
    if (this.#roll > 0) {
      this.#roll += dt / ROLL_SECONDS;
      if (this.#roll >= 1) this.#roll = 0;
    }
    const k = this.#roll;
    // Over the shoulder towards where it moves, whatever way it was facing.
    const tuck = Math.sin(Math.min(1, k) * Math.PI);
    const relative = this.#rollYaw - this.rotation.y;
    const axis = v.set(Math.cos(relative), 0, -Math.sin(relative));
    const smooth = k * k * (3 - 2 * k);
    this.#spin.quaternion.setFromAxisAngle(axis, smooth * Math.PI * 2);
    const middle = 0.84 - tuck * 0.36;
    const centre = new THREE.Vector3(0, middle, 0).applyQuaternion(this.#spin.quaternion);
    this.#spin.position.set(-centre.x, (k ? middle - tuck * 0.05 : middle) - centre.y, -centre.z);
    // Upside down, all that is between the ground and the hips is a big head.
    this.#spin.position.y += Math.max(0, -Math.cos(smooth * Math.PI * 2)) ** 1.6 * 0.42;
    if (!k) this.#spin.position.set(0, 0, 0);
    if (tuck > 0.02) {
      for (const side of ['R', 'L'] as const) {
        this.#bone(`thigh${side}`).rotation.x -= tuck * 0.9;
        this.#bone(`shin${side}`).rotation.x += tuck * 0.7;
      }
      this.#bone('spine').rotation.x += tuck * 0.6;
      this.#bone('neck').rotation.x += tuck * 0.9;
    }
  }

  #arms(s: AvatarState): void {
    const gun = this.#gun;
    const rolling = this.#roll > 0;
    const climbing = (s.pose & POSE.climbing) !== 0;
    const animation = gun instanceof Gun ? GUNS[gun.model].animation : null;
    // The gun hangs from the eyes of the player, where the shots really come from.
    const eye = Math.max(0.6, s.eye) * (1 - SHORTER);
    this.#mount.position.set(0, eye, this.#low * 0.1 + this.#run * 0.08);
    this.#mount.rotation.set(-s.pitch, 0, 0);
    const twin = this.#twin;
    const long = gun.long && !twin;
    const [x, y, z] = long
      ? [-0.15 + this.#aim * 0.05, -0.24 + this.#aim * 0.08, 0.17]
      : twin
        ? [-0.24 + this.#aim * 0.06, -0.2 + this.#aim * 0.06, 0.36 + this.#aim * 0.04]
        : [-0.12 + this.#aim * 0.05, -0.16 + this.#aim * 0.06, 0.38 + this.#aim * 0.04];
    const kick = this.#kicks[0]!;
    const tired = this.#run;
    const toss = Math.sin(Math.min(1, this.#throw) * Math.PI);
    const busy = Math.max(this.#work, toss * 0.55);
    // Arms and gun go with the steps: twice a cycle up and down, once from side to side.
    const beat = Math.sin(this.#stride * Math.PI * 2);
    const bounce = Math.cos(this.#stride * Math.PI * 4) * this.#move;
    gun.position.set(
      x + (long ? tired * 0.05 : -tired * 0.05) + beat * (0.012 * this.#move + tired * 0.03),
      y -
        tired * (long ? 0.13 : 0.24) -
        busy * 0.12 +
        kick * 0.03 -
        bounce * (0.008 + tired * 0.02) -
        this.#absorb * 0.08,
      z - tired * (long ? 0.1 : 0.17) - busy * 0.08 - kick * 0.07 + (long ? 0 : beat * tired * 0.17),
    );
    const breaks = animation === 'break' ? 0.35 : 0;
    gun.rotation.set(
      -kick * 0.28 +
        tired * (long ? 0.1 : 0.55 - beat * 0.3) +
        bounce * 0.02 +
        busy * (long ? breaks - 0.3 : -0.5),
      -busy * 0.35 - tired * (long ? 0.95 + beat * 0.08 : 0),
      -busy * 0.3 + (long ? beat * 0.05 * tired : 0),
    );
    gun.pose(0, busy * breaks * 2.8);
    const stroke = gun instanceof Blade ? strokeOf(gun.model, this.#back, this.#swung) : null;
    if (gun instanceof Blade) {
      gun.position.z -= 0.06;
      gun.rotation.x += 0.45 - tired * 0.2;
      gun.rotation.z += 0.12;
    }
    if (stroke) {
      gun.position.x -= stroke.right * 1.2;
      gun.position.y += stroke.up;
      gun.position.z += stroke.ahead * 1.1;
      gun.rotation.x += stroke.tip;
      gun.rotation.z += stroke.lean;
      // The whole back goes with it.
      const twist = -stroke.right * 1.4;
      this.#bone('chest').rotation.y += twist;
      this.#bone('neck').rotation.y -= twist;
      this.#bone('spine').rotation.x += Math.max(0, stroke.ahead) * 0.7;
    }
    if (this.#flinch > 0.01) {
      this.#flinch *= 0.86;
      this.#bone('spine').rotation.x += this.#flinch * 0.22;
      this.#bone('neck').rotation.x -= this.#flinch * 0.3;
    }
    if (climbing) {
      gun.position.set(-0.16, -0.3, 0.2);
      gun.rotation.set(0.9, 0.3, 0);
    }
    if (twin) {
      // The other hand does the same on its side, half a step later.
      const other = this.#kicks[1]! - kick;
      twin.position.set(-gun.position.x, gun.position.y + other * 0.03, gun.position.z - other * 0.07);
      if (!rolling && !climbing) twin.position.z -= 2 * beat * tired * 0.17;
      twin.rotation.set(gun.rotation.x - other * 0.28, -gun.rotation.y, -gun.rotation.z);
      twin.pose(0, busy * breaks * 2.8);
    }
    this.updateWorldMatrix(true, false);
    this.#mount.updateWorldMatrix(false, true);
    this.#spin.updateWorldMatrix(false, true);
    if (rolling) {
      // Held against the chest, and it turns over with it.
      const chest = this.#bone('chest');
      const turn = chest
        .getWorldQuaternion(new THREE.Quaternion())
        .premultiply(this.#mount.getWorldQuaternion(new THREE.Quaternion()).invert());
      for (const [held, side] of [
        [gun, -1],
        [twin, 1],
      ] as const) {
        if (!held) continue;
        held.position.copy(this.#mount.worldToLocal(chest.localToWorld(v.set(side * 0.15, 0, 0.3))));
        held.quaternion.copy(turn);
        held.updateMatrixWorld(true);
      }
    }
    const closed = long ? 38 : twin ? 62 : 58;
    closeHands(this.#bone, 62, closed * (1 - Math.min(1, Math.sin(this.#push * Math.PI) * 1.6) * 0.85));
    const right = v.set(-0.55, -0.8, -0.25).applyQuaternion(this.getWorldQuaternion(new THREE.Quaternion()));
    const grip = gripHand(gun, this.#bone);
    reach(this.#bone, 'R', grip.wrist, grip.hand, right.clone());
    const left = new THREE.Vector3(0.5, -0.85, -0.1).applyQuaternion(
      this.getWorldQuaternion(new THREE.Quaternion()),
    );
    const at = gun.support.clone();
    if (busy > 0.05 && !twin) {
      // Goes to the pouch and back.
      const trip = (Math.sin(performance.now() / 160) * 0.5 + 0.5) * busy;
      at.lerp(new THREE.Vector3(0.12, -0.2, 0.06), trip);
    }
    const free = !long && !twin && (tired > 0.5 || rolling || climbing || gun instanceof Blade);
    if (twin) twin.visible = !(this.#throw > 0 || this.#push > 0);
    if (this.#throw > 0 && !rolling && !climbing) this.#toss(eye, left);
    else if (stroke && this.#back) {
      // The other hand holds them still by the shoulder.
      const wrist = this.localToWorld(
        new THREE.Vector3(0.14, eye - 0.24, 0.2 + Math.max(0, stroke.ahead) * 0.9),
      );
      reach(this.#bone, 'L', wrist, this.getWorldQuaternion(new THREE.Quaternion()).multiply(FLAT), left);
    } else if (this.#push > 0) {
      const k = Math.sin(this.#push * Math.PI);
      const wrist = this.localToWorld(new THREE.Vector3(0.16, eye - 0.36 + k * 0.1, 0.18 + k * 0.32));
      reach(this.#bone, 'L', wrist, this.getWorldQuaternion(new THREE.Quaternion()).multiply(FLAT), left);
    } else if (twin) {
      const hold = gripHand(twin, this.#bone, 'L');
      reach(this.#bone, 'L', hold.wrist, hold.hand, left);
    } else if (free) {
      // Elbow bent, from the hip to the height of the chest, against the other arm.
      const swing = -beat * tired;
      const wrist = this.localToWorld(
        new THREE.Vector3(0.31 - swing * 0.05, eye - 0.44 + swing * 0.13, 0.12 + swing * 0.24),
      );
      reach(
        this.#bone,
        'L',
        wrist,
        this.#mount.getWorldQuaternion(new THREE.Quaternion()).multiply(FIST),
        left,
      );
    } else {
      const hand = supportHand(gun, at, long);
      reach(this.#bone, 'L', hand.wrist, hand.hand, left, long);
    }
  }

  /** Wind-up behind the head, throw over the shoulder, and the arm that follows through. */
  #toss(eye: number, elbow: THREE.Vector3): void {
    const k = this.#throw;
    const release = OUTLAW_RULES.dynamite.release / THROW_SECONDS;
    const point = v.set(0, 0, 0);
    const at = (
      from: readonly [number, number, number],
      to: readonly [number, number, number],
      t: number,
    ) => {
      const c = THREE.MathUtils.smoothstep(t, 0, 1);
      point.set(
        from[0] + (to[0] - from[0]) * c,
        eye + from[1] + (to[1] - from[1]) * c,
        from[2] + (to[2] - from[2]) * c,
      );
    };
    const [rest, wound, ahead, down] = [
      [0.2, -0.45, 0.25],
      [0.32, 0.16, -0.26],
      [0.16, 0.1, 0.5],
      [0.06, -0.5, 0.36],
    ] as const;
    if (k < release * 0.7) at(rest, wound, k / (release * 0.7));
    else if (k < release * 1.12) at(wound, ahead, (k - release * 0.7) / (release * 0.42));
    else at(ahead, down, (k - release * 1.12) / (1 - release * 1.12));
    const lift = new THREE.Vector3(0.9, -0.15, -0.3).applyQuaternion(
      this.getWorldQuaternion(new THREE.Quaternion()),
    );
    const hand = this.getWorldQuaternion(new THREE.Quaternion()).multiply(k < release ? RAISED : FIST);
    reach(this.#bone, 'L', this.localToWorld(point.clone()), hand, k < release * 1.12 ? lift : elbow);
    if (!this.#stick) {
      this.#stick = dynamiteModel();
      this.#stick.position.set(-0.03, -0.09, 0);
      this.#stick.rotation.x = Math.PI / 2;
      this.#bone('handL').add(this.#stick);
    }
    this.#stick.visible = k < release;
  }

  override dispose(): void {
    this.character.dispose();
    this.removeFromParent();
  }
}

const bandGeometry = new THREE.CylinderGeometry(0.096, 0.092, 0.065, 16, 1, true);
const bandMaterials = TEAM_COLORS.map(
  (color) =>
    new THREE.MeshStandardMaterial({ color: color || '#fff', roughness: 0.8, side: THREE.DoubleSide }),
);
/** Palm open, as when pushing. */
const FLAT = openHand(1);
const RAISED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -2.9);
const FIST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.2);
