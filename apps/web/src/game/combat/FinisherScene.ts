import { FINISHERS, toWorld } from '@dead-noon/game-core';
import type { BodyPart, FinisherId, Slot } from '@dead-noon/shared-types';
import * as THREE from 'three';
import type { AudioSystem } from '../audio/AudioSystem.ts';
import type { Character } from '../characters/Character.ts';
import type { GameView } from '../core/GameView.ts';

export interface FinisherCast {
  executioner: Character;
  victim: Character;
  /** Slot of the victim: the whole scene is laid out around them. */
  slot: Slot;
  /** `still` keeps the pose of the executioner instead of the aiming stance. */
  shoot: (part: BodyPart, still: boolean) => void;
}

interface Cue {
  at: number;
  run: () => void;
}

/** Leaves room for the longest barrel and the widest hat between the gun and the head. */
const POINTBLANK_DISTANCE = 1.85;
const point = new THREE.Vector3();
const { clamp, lerp, smoothstep } = THREE.MathUtils;

/**
 * Staging of a finisher. Its length and shots come from the rules, and everything follows the
 * match clock, so both players and the crowd see the same scene at the same time.
 */
export class FinisherScene {
  #cues: Cue[];
  #next = 0;
  #frame: (ms: number) => void = () => {};
  #slowUntil = 0;
  #lastStep = 0;

  constructor(
    id: FinisherId,
    private readonly view: GameView,
    private readonly audio: AudioSystem,
    private readonly cast: FinisherCast,
  ) {
    const { shots } = FINISHERS[id];
    const cues = this[id]();
    for (const { atMs, part } of shots) {
      cues.push({
        at: atMs,
        run: () => {
          cast.shoot(part, id === 'overshoulder');
          if (part === 'head') this.#fatal(atMs);
          else if (part.endsWith('Arm')) view.director.shake(0.35);
        },
      });
    }
    this.#cues = cues.sort((a, b) => a.at - b.at);
    if (!['kneel', 'kneeling'].includes(cast.victim.animation.state ?? '')) cast.victim.kneel();
  }

  update(ms: number): void {
    this.#frame(ms);
    while (this.#next < this.#cues.length && ms >= this.#cues[this.#next]!.at)
      this.#cues[this.#next++]!.run();
    if (this.#slowUntil && ms >= this.#slowUntil) {
      this.#slowUntil = 0;
      this.view.timeScale = 1;
    }
  }

  /** Puts the executioner in front of the victim (positive) or behind (negative). */
  #stand(forward: number, right: number, facingVictim: boolean): void {
    const { executioner, slot } = this.cast;
    const p = toWorld(this.view.arena, slot, { x: right, y: 0, z: forward });
    executioner.position.set(p.x, p.y, p.z);
    const towards = slot === 0 ? 0 : Math.PI;
    executioner.rotation.y = facingVictim ? towards : towards + Math.PI;
  }

  #walkTo(ms: number, from: number, to: number, start: number, end: number): number {
    const k = clamp((ms - start) / (end - start), 0, 1);
    if (k > 0 && k < 1 && ms - this.#lastStep > 525) {
      this.#lastStep = ms;
      this.audio.step();
    }
    return lerp(from, to, smoothstep(k, 0, 1) * 0.3 + k * 0.7);
  }

  #aimAt(part: BodyPart): void {
    const bone = {
      head: 'head',
      gunArm: 'foreArmR',
      offArm: 'foreArmL',
      gunLeg: 'thighR',
      offLeg: 'thighL',
    } as const;
    this.cast.victim.bone(bone[part]).getWorldPosition(point);
    if (part === 'head') point.y += 0.09;
    this.cast.executioner.aimAtPoint(point);
  }

  #fatal(at: number): void {
    const { view, audio, cast } = this;
    view.director.shake(0.6);
    if (view.director.cinematicMotion) {
      view.timeScale = 0.3;
      this.#slowUntil = at + 750;
    }
    cast.victim.slump();
    this.#cues.push({
      at: at + 1300,
      run: () => {
        cast.victim.bone('chest').getWorldPosition(point).setY(0.1);
        audio.bodyFall();
        view.effects.fallDust(point);
        view.effects.gore.pool(point, 0.75);
      },
    });
    this.#cues.sort((a, b) => a.at - b.at);
  }

  // ---------------------------------------------------------------- scenes

  /** Walks up to the victim, points at their forehead from an arm's length, and waits. */
  private pointblank(): Cue[] {
    const { executioner, slot } = this.cast;
    const { director } = this.view;
    this.#frame = (ms) => {
      this.#stand(this.#walkTo(ms, 5.2, POINTBLANK_DISTANCE, 0, 2600), 0.18, true);
      if (ms > 2500) this.#aimAt('head');
    };
    return [
      {
        at: 0,
        run: () => {
          executioner.walk();
          // From behind the shoulder of the one on their knees.
          director.play(director.staged(slot, [0.75, 1.05, -1.5], [0.6, 1.15, -1.25], [0, 1.35, 2.5], 40, 2));
        },
      },
      {
        at: 1700,
        run: () =>
          director.play(
            director.staged(slot, [-0.55, 1.12, 1.25], [-0.42, 1.18, 1.05], [0.02, 1.2, 0], 28, 1.2),
          ),
      },
      {
        at: 2600,
        run: () => {
          executioner.takeAim();
          this.audio.click(0.35, 1500, 0.4);
          director.play(director.staged(slot, [3.2, 1.35, 1.05], [2.8, 1.3, 0.98], [0, 1.18, 0.95], 38, 2));
        },
      },
      {
        at: 5000,
        run: () => {
          executioner.animation.play('idle', { fade: 0.5 });
          director.play(director.staged(slot, [-1.3, 0.55, -1.5], [-1.1, 0.6, -1.3], [0.1, 1.15, 1], 44, 2));
        },
      },
    ];
  }

  /** Takes the victim apart from a distance, one piece at a time. */
  private butcher(): Cue[] {
    const { executioner, victim, slot } = this.cast;
    const { director } = this.view;
    const order = FINISHERS.butcher.shots;
    this.#frame = (ms) => {
      this.#stand(4.3, 0, true);
      const next = order.find((s) => ms < s.atMs + 120);
      if (next) this.#aimAt(next.part);
    };
    return [
      {
        at: 0,
        run: () => {
          executioner.takeAim();
          director.play(
            director.staged(slot, [1.7, 1.25, 1.9], [1.45, 1.15, 1.7], [-0.05, 0.95, 0], 40, 2.6),
          );
        },
      },
      ...order.slice(0, 3).map(({ atMs }) => ({
        at: atMs + 30,
        run: () => victim.animation.play('kneel', { restart: true, fade: 0.1, offset: 0.45 }, 'kneeling'),
      })),
      {
        at: 2650,
        run: () =>
          director.play(director.staged(slot, [-0.72, 1.62, 5.7], [-0.62, 1.6, 5.3], [0.05, 1, 0], 27, 1.2)),
      },
      {
        at: 3480,
        run: () =>
          director.play(
            director.staged(slot, [-2.1, 1.15, 2.3], [-1.9, 1.05, 2.1], [0.1, 0.62, 0.25], 46, 1.6),
          ),
      },
    ];
  }

  /** Walks past, and fires over the shoulder without looking back. */
  private overshoulder(): Cue[] {
    const { executioner, slot } = this.cast;
    const { director } = this.view;
    this.#frame = (ms) => {
      const forward =
        ms < 4100 ? this.#walkTo(ms, 3.4, -1.55, 0, 2300) : this.#walkTo(ms, -1.55, -4.2, 4100, 5700);
      // Drifts back into line behind the victim after passing by the side.
      const right = lerp(0.85, 0.24, smoothstep(-forward, 0.2, 1.4));
      this.#stand(forward, right, true);
    };
    return [
      {
        at: 0,
        run: () => {
          executioner.walk();
          director.play(
            director.staged(slot, [-1.35, 1.25, 1.9], [-1.1, 1.2, 1.7], [0.15, 1.15, 0], 44, 2.2),
          );
        },
      },
      {
        at: 2150,
        run: () => {
          executioner.aimBehind();
          this.audio.click(0.5, 1500, 0.4);
          // Both faces in frame: the one who will die and the one who will not look.
          director.play(
            director.staged(slot, [0.28, 1.12, 2.3], [0.22, 1.18, 2.05], [0.1, 1.3, -0.8], 38, 2.2),
          );
        },
      },
      { at: 4100, run: () => executioner.walk() },
    ];
  }
}
