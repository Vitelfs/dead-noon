import { DEFAULT_COSMETICS } from '@dead-noon/game-core';
import type { HeldId, WeaponId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { Character, type CharacterLook } from '../characters/Character.ts';
import { Blade } from '../outlaw/blades.ts';
import { heldModel } from '../outlaw/guns.ts';
import { Revolver } from '../weapons/buildRevolver.ts';

/** What a thumbnail shows. */
export type Portrait =
  | { kind: 'bust' | 'head' | 'outfit'; look: CharacterLook }
  | { kind: 'gun'; weapon: WeaponId; finish: string }
  /** Any gun or blade of the Outlaw mode, all at the same scale. */
  | { kind: 'arm'; gun: HeldId };

/** Height of the centre and height covered, in metres. */
const FRAMES = {
  bust: [1.5, 0.84],
  head: [1.6, 0.72],
  outfit: [0.85, 1.6],
  gun: [0, 0.56],
  arm: [0, 0.94],
} as const;
const SIZE = 224;

function keyOf(p: Portrait): string {
  if (p.kind === 'gun') return `gun/${p.weapon}/${p.finish}`;
  if (p.kind === 'arm') return `arm/${p.gun}`;
  const { hat, outfit, face } = p.look.cosmetics ?? DEFAULT_COSMETICS;
  return [p.kind, p.look.character, hat, outfit, face].join('/');
}

/** Draws the options of the wardrobe with the same models used in the duel, one per frame. */
export class Portraits {
  #renderer: THREE.WebGLRenderer | null = null;
  #scene = new THREE.Scene();
  #camera = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  #done = new Map<string, Promise<string>>();
  #queue: Promise<unknown> = Promise.resolve();
  #disposed = false;

  constructor() {
    const key = new THREE.DirectionalLight('#ffe2b8', 3.4);
    key.position.set(-1.6, 2.4, 3);
    const rim = new THREE.DirectionalLight('#9fc4d8', 1.8);
    rim.position.set(2.5, 2, -2);
    this.#scene.add(key, rim, new THREE.HemisphereLight('#dfe6e6', '#a97b52', 1.9));
  }

  get(portrait: Portrait): Promise<string> {
    const key = keyOf(portrait);
    let image = this.#done.get(key);
    if (!image) {
      image = this.#queue.then(async () => {
        await new Promise(requestAnimationFrame);
        return this.#disposed ? '' : this.#draw(portrait);
      });
      this.#queue = image.catch(() => {});
      this.#done.set(key, image);
    }
    return image;
  }

  #draw(portrait: Portrait): string {
    if (!this.#renderer) {
      this.#renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this.#renderer.setSize(SIZE, SIZE, false);
      this.#renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.#renderer.toneMappingExposure = 1.2;
    }
    const [y, height] = FRAMES[portrait.kind];
    const distance = height / 2 / Math.tan(THREE.MathUtils.degToRad(this.#camera.fov / 2));
    this.#camera.position.set(0, y, distance);
    this.#camera.lookAt(0, y, 0);

    let subject: THREE.Object3D;
    if (portrait.kind === 'gun' || portrait.kind === 'arm') {
      const gun =
        portrait.kind === 'gun'
          ? new Revolver(portrait.weapon, portrait.finish)
          : heldModel(portrait.gun, 'default');
      // In profile, barrel to the right, centred on its own size.
      gun.rotation.set(0, Math.PI / 2, 0);
      if (gun instanceof Blade) {
        gun.rotation.set(0, Math.PI / 2, -Math.PI / 2, 'ZYX');
        // The small ones would hardly be seen at the scale of a rifle.
        gun.scale.setScalar(
          { knife: 1.7, switchblade: 1.9, butterfly: 1.9, machete: 1.25, axe: 1.35 }[gun.model],
        );
      }
      gun.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gun);
      gun.position.sub(box.getCenter(new THREE.Vector3()));
      subject = gun;
    } else {
      const character = new Character(portrait.look);
      character.rotation.y = -0.38;
      character.update(0.016);
      subject = character;
    }
    this.#scene.add(subject);
    this.#renderer.render(this.#scene, this.#camera);
    const image = this.#renderer.domElement.toDataURL();
    subject.removeFromParent();
    if (subject instanceof Character) subject.dispose();
    return image;
  }

  dispose(): void {
    this.#disposed = true;
    this.#renderer?.dispose();
    this.#renderer?.forceContextLoss();
  }
}
