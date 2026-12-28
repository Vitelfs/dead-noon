import * as THREE from 'three';
import { type ClipName, getClip } from './clips.ts';

const LOOPS: ReadonlySet<ClipName> = new Set([
  'idle',
  'stance',
  'anticipation',
  'aim',
  'maimed',
  'kneeling',
  'walk',
]);

export interface PlayOptions {
  fade?: number;
  /** Seconds the clip should take; defaults to its authored length. */
  duration?: number;
  /** Seconds already elapsed, for actions learned from the network after they began. */
  offset?: number;
  restart?: boolean;
}

/** One per character: owns its mixer and crossfades between named states. */
export class AnimationController {
  readonly mixer: THREE.AnimationMixer;
  #current: THREE.AnimationAction | null = null;
  #name: ClipName | null = null;
  #next: ClipName | null = null;

  constructor(root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
    this.mixer.addEventListener('finished', (event) => {
      if (event.action === this.#current && this.#next) this.play(this.#next, { fade: 0.18 });
    });
  }

  get state(): ClipName | null {
    return this.#name;
  }

  /** Progress of the current clip, from 0 to 1. */
  get progress(): number {
    return this.#current ? this.#current.time / this.#current.getClip().duration : 0;
  }

  play(name: ClipName, options: PlayOptions = {}, next: ClipName | null = null): void {
    this.#next = next;
    if (name === this.#name && !options.restart) return;
    const clip = getClip(name);
    const action = this.mixer.clipAction(clip);
    const previous = this.#current;
    action.reset();
    action.setLoop(LOOPS.has(name) ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.timeScale = options.duration ? clip.duration / options.duration : 1;
    action.time = Math.min(clip.duration, (options.offset ?? 0) * action.timeScale);
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.play();
    if (previous && previous !== action) {
      const fade = options.fade ?? 0.2;
      if (fade > 0) previous.crossFadeTo(action, fade, false);
      else previous.stop();
    }
    this.#current = action;
    this.#name = name;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
