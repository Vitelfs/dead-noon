import { type ArenaConfig, DUSTFALL } from '@dead-noon/game-core';
import type { ArenaId, Slot } from '@dead-noon/shared-types';
import * as THREE from 'three';
import type { Quality, Settings } from '../../stores/settings.ts';
import { preloadAssets } from '../assets/manifest.ts';
import { CameraDirector } from '../camera/CameraDirector.ts';
import { Character, type CharacterLook, lookKey } from '../characters/Character.ts';
import { Effects } from '../effects/Effects.ts';
import type { Arena } from '../environment/Arena.ts';
import { BootHill } from '../environment/BootHill.ts';
import { Dustfall } from '../environment/Dustfall.ts';
import { SilverGulch } from '../environment/SilverGulch.ts';

const ARENA_VIEWS: Record<ArenaId, new () => Arena> = {
  dustfall: Dustfall,
  boothill: BootHill,
  silvergulch: SilverGulch,
};

const QUALITY: Record<Quality, { pixelRatio: number; shadows: number }> = {
  low: { pixelRatio: 0.75, shadows: 0 },
  medium: { pixelRatio: 1.25, shadows: 2048 },
  high: { pixelRatio: 2, shadows: 4096 },
};

export type Stage = 'menu' | 'lobby' | 'duel';

/** The 3D side of the game: renderer, scene, characters and frame loop. It holds no rules. */
export class GameView {
  /** Every arena shares this geometry; only the scenery changes. */
  readonly arena: ArenaConfig = DUSTFALL;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.08, 900);
  readonly director = new CameraDirector(this.camera, this.arena);
  readonly effects = new Effects();
  readonly renderer: THREE.WebGLRenderer;
  /** Runs before every render with the real elapsed seconds. */
  onFrame: (dt: number) => void = () => {};
  /** Runs once the camera of the frame is final, for elements that follow the 3D scene. */
  onCamera: () => void = () => {};
  /** Another mode with a scene of its own draws the frames while this is set. */
  takeOver: { frame(dt: number): void; resize(width: number, height: number): void } | null = null;
  /** Slows the presentation down (never the match clock). */
  timeScale = 1;

  #place!: Arena;
  /** Built on the first visit and kept, so going back is instant. */
  #places = new Map<ArenaId, Arena>();
  #shadows = 0;
  #characters: [Character | null, Character | null] = [null, null];
  #stage: Stage = 'menu';
  /** Extra turn given by the player to the hero of the menu, in radians. */
  #heroTurn = 0;
  #last = 0;
  #resize: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.setArena('dustfall');
    this.scene.add(this.effects);
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#resize.observe(canvas.parentElement!);
  }

  setArena(id: ArenaId): void {
    if (this.#place?.arenaId === id) return;
    this.#place?.removeFromParent();
    let arena = this.#places.get(id);
    if (!arena) this.#places.set(id, (arena = new ARENA_VIEWS[id]()));
    arena.setShadowQuality(this.#shadows);
    this.#place = arena;
    this.scene.fog = arena.fog;
    this.effects.light.set(arena.air);
    this.scene.add(arena);
    this.effects.gore.wash();
  }

  /** Builds every mesh and compiles shaders up front, so the first duel does not stutter. */
  async preload(): Promise<void> {
    const warm = new THREE.Group();
    warm.add(...preloadAssets());
    this.scene.add(warm);
    await this.renderer.compileAsync(this.scene, this.camera);
    warm.removeFromParent();
    warm.clear();
  }

  start(): void {
    this.#last = performance.now();
    this.renderer.setAnimationLoop((time) => this.#frame(time));
  }

  configure(settings: Settings): void {
    const q = QUALITY[settings.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio));
    this.#shadows = q.shadows;
    this.#place.setShadowQuality(q.shadows);
    this.effects.gore.enabled = settings.gore;
    this.director.shakeEnabled = settings.cameraShake;
    this.director.cinematicMotion = settings.cinematicMotion;
    this.#fit();
  }

  /** Size of the shadow map for the chosen quality; 0 means none. */
  get shadows(): number {
    return this.#shadows;
  }

  #fit(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.effects.setViewport(h * this.renderer.getPixelRatio());
    this.takeOver?.resize(w, h);
  }

  character(slot: Slot): Character | null {
    return this.#characters[slot];
  }

  setCharacter(slot: Slot, look: CharacterLook | null): void {
    const current = this.#characters[slot];
    if (!look || (current && current.key !== lookKey(look))) {
      current?.dispose();
      this.#characters[slot] = null;
    }
    if (!look) return;
    if (!this.#characters[slot]) {
      const character = new Character(look);
      this.#characters[slot] = character;
      this.scene.add(character);
      this.#stand(slot);
    }
    this.#characters[slot]!.setWeapon(look.weapon, look.cosmetics?.gun);
  }

  turnHero(radians: number, relative = true): void {
    this.#heroTurn = relative ? this.#heroTurn + radians : radians;
    this.#stand(0);
  }

  setStage(stage: Stage): void {
    this.#stage = stage;
    this.#stand(0);
    this.#stand(1);
  }

  #stand(slot: Slot): void {
    const c = this.#characters[slot];
    if (!c) return;
    if (this.#stage === 'duel') {
      const s = this.arena.spawns[slot];
      c.position.set(s.x, s.y, s.z);
      c.rotation.y = slot === 0 ? Math.PI : 0;
    } else if (this.#stage === 'lobby') {
      c.position.set(slot === 0 ? -1 : 1, 0, 2);
      c.rotation.y = slot === 0 ? 0.3 : -0.3;
    } else {
      c.position.set(0.72, 0, 2);
      c.rotation.y = -0.12 + this.#heroTurn;
    }
  }

  #frame(time: number): void {
    // Long gaps (hidden tab, breakpoint) must not be simulated in one go.
    const dt = Math.min(0.1, Math.max(0, (time - this.#last) / 1000));
    this.#last = time;
    if (this.takeOver) return this.takeOver.frame(dt);
    this.onFrame(dt);
    const scaled = dt * this.timeScale;
    this.#place.update(dt);
    for (const c of this.#characters) c?.update(scaled);
    this.effects.update(scaled);
    this.director.update(dt);
    this.camera.updateMatrixWorld();
    this.onCamera();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.#resize.disconnect();
    this.setCharacter(0, null);
    this.setCharacter(1, null);
    this.effects.dispose();
    for (const arena of this.#places.values()) arena.dispose();
    this.renderer.dispose();
  }
}
