import * as THREE from 'three';
import type { ClipName } from '../animation/clips.ts';
import type { BoneName } from './rig.ts';

const D = Math.PI / 180;
/** How much of it each pose takes. Anything else is an action that must play as authored. */
const AMOUNT: Partial<Record<ClipName, number>> = {
  idle: 1,
  stance: 0.75,
  anticipation: 0.45,
  aim: 0.3,
  kneeling: 0.6,
  maimed: 0.6,
};
const BONES = [
  'spine',
  'chest',
  'neck',
  'head',
  'upperArmR',
  'upperArmL',
  'foreArmL',
  'fingersR',
  'fingersL',
  'tails',
] as const satisfies readonly BoneName[];
type Lively = (typeof BONES)[number];

const euler = new THREE.Euler();
const turn = new THREE.Quaternion();
const place = new THREE.Vector3();
const local = new THREE.Quaternion();

/**
 * What nobody does on purpose: breathing, looking around, shifting weight, restless fingers, and a
 * coat that lags behind. Added over the clips, so two duelists never move in step.
 */
export class Liveliness {
  #rest = new Map<Lively, THREE.Quaternion>();
  #time = Math.random() * 100;
  #amount = 0;
  #gaze = { x: 0, y: 0 };
  #gazeTarget = { x: 0, y: 0 };
  #nextGaze = 0;
  #nextHabit = this.#time + 5 + Math.random() * 6;
  /** Swing of the loose cloth and its speed, forwards and sideways. */
  #swing = new THREE.Vector2();
  #speed = new THREE.Vector2();
  #last = new THREE.Vector3();
  #placed = false;

  constructor(
    private readonly root: THREE.Object3D,
    private readonly bone: (name: BoneName) => THREE.Bone,
  ) {
    for (const name of BONES) this.#rest.set(name, bone(name).quaternion.clone());
  }

  /** Takes last frame's movement off: the mixer only writes the bones whose clip has changed. */
  restore(): void {
    for (const [name, rest] of this.#rest) this.bone(name).quaternion.copy(rest);
  }

  #add(name: Lively, x: number, y = 0, z = 0): void {
    this.bone(name).quaternion.multiply(turn.setFromEuler(euler.set(x * D, y * D, z * D)));
  }

  apply(dt: number, state: ClipName | null): void {
    for (const [name, rest] of this.#rest) rest.copy(this.bone(name).quaternion);
    this.#time += dt;
    const t = this.#time;
    const goal = (state && AMOUNT[state]) ?? 0;
    this.#amount += (goal - this.#amount) * (1 - Math.exp(-6 * dt));
    const k = this.#amount;

    if (t > this.#nextGaze) {
      this.#nextGaze = t + 1.2 + Math.random() * 3;
      // In a duel the eyes hardly leave the opponent.
      const range = state === 'idle' ? 11 : 2.5;
      this.#gazeTarget.y = (Math.random() - 0.5) * 2 * range;
      this.#gazeTarget.x = (Math.random() - 0.5) * range * 0.6;
    }
    const follow = 1 - Math.exp(-4.5 * dt);
    this.#gaze.x += (this.#gazeTarget.x - this.#gaze.x) * follow;
    this.#gaze.y += (this.#gazeTarget.y - this.#gaze.y) * follow;

    const breath = Math.sin(t * 1.7);
    const weight = Math.sin(t * 0.43) + 0.5 * Math.sin(t * 0.71 + 2);
    this.#add('spine', breath * 0.5 * k, weight * 0.7 * k, weight * 0.8 * k);
    this.#add('chest', -breath * 1.3 * k, 0, -weight * 0.5 * k);
    this.#add('neck', breath * 0.5 * k, this.#gaze.y * 0.35 * k, 0);
    this.#add('head', this.#gaze.x * k, this.#gaze.y * 0.65 * k, -weight * 0.5 * k);
    this.#add('upperArmR', 0, 0, (-breath * 0.9 + Math.sin(t * 0.9) * 0.6) * k);
    this.#add('upperArmL', Math.sin(t * 0.62) * 1.4 * k, 0, breath * 0.9 * k);
    this.#add('foreArmL', Math.sin(t * 0.83 + 1) * 1.8 * k);
    // Fingers rest, then tap in short bursts.
    const burst = Math.max(0, Math.sin(t * 0.77)) ** 6;
    this.#add('fingersR', 0, 0, (Math.sin(t * 1.3) * 4 + Math.sin(t * 13) * 7 * burst) * k);
    this.#add('fingersL', 0, 0, Math.sin(t * 0.9 + 3) * -5 * k);
    this.#sway(dt);
  }

  #sway(dt: number): void {
    const hips = this.bone('hips');
    hips.getWorldPosition(place);
    this.root.getWorldQuaternion(local).invert();
    const moved = place.clone().sub(this.#last).applyQuaternion(local);
    this.#last.copy(place);
    // Placing a character somewhere else is not movement.
    const still = !this.#placed || moved.length() > 0.5 || dt <= 0;
    this.#placed = true;
    const wind = Math.sin(this.#time * 0.8) * 2 + Math.sin(this.#time * 2.3) * 1.1;
    const pull = still ? 0 : THREE.MathUtils.clamp((moved.z / dt) * 7, -16, 16);
    const side = still ? 0 : THREE.MathUtils.clamp((-moved.x / dt) * 7, -12, 12);
    const step = Math.min(dt, 1 / 30);
    this.#speed.x += ((wind + 1.5 + pull - this.#swing.x) * 42 - this.#speed.x * 5) * step;
    this.#speed.y += ((wind * 0.7 + side - this.#swing.y) * 42 - this.#speed.y * 5) * step;
    this.#swing.addScaledVector(this.#speed, step);
    this.#add('tails', this.#swing.x, 0, this.#swing.y);
  }

  /** From time to time, someone who waits fixes the hat or stretches the neck. */
  habit(state: ClipName | null): ClipName | null {
    if (state !== 'idle' && state !== 'stance') return null;
    if (this.#nextHabit > this.#time) return null;
    this.#nextHabit = this.#time + 7 + Math.random() * 9;
    const pose = state === 'idle' ? 'Idle' : 'Stance';
    return `${Math.random() < 0.5 ? 'hat' : 'neck'}${pose}`;
  }
}
