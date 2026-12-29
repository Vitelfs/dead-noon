import { DEFAULT_COSMETICS } from '@dead-noon/game-core';
import type { BodyPart, CharacterId, Cosmetics, WeaponId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationController } from '../animation/AnimationController.ts';
import { DRAW_GRAB, SALUTE_SHOT, VICTORY_HOLSTER } from '../animation/clips.ts';
import { characterMaterial } from '../assets/materials.ts';
import { createStump, CUTS, freeze, type Gore } from '../effects/Gore.ts';
import { Revolver } from '../weapons/buildRevolver.ts';
import { appearanceKey, type CharacterPart, characterTemplate, OUTLINE } from './buildCharacter.ts';
import { Liveliness } from './Liveliness.ts';
import { ARM, type BoneName, SOCKETS } from './rig.ts';

const DOWN_TO_FORWARD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const IDENTITY = new THREE.Quaternion();
const X_AXIS = new THREE.Vector3(1, 0, 0);
const aimQuaternion = new THREE.Quaternion();
const parentQuaternion = new THREE.Quaternion();
const euler = new THREE.Euler();

export interface CharacterLook {
  character: CharacterId;
  weapon: WeaponId;
  cosmetics?: Cosmetics;
}

export const lookKey = ({ character, cosmetics = DEFAULT_COSMETICS }: CharacterLook) =>
  appearanceKey({ ...cosmetics, character });

const woundGeometry = new THREE.IcosahedronGeometry(1, 1);
const woundMaterial = new THREE.MeshStandardMaterial({ color: '#5a0a07', roughness: 0.4 });
const raycaster = new THREE.Raycaster();

/** A gunslinger in the scene: mesh, animation, gun and the aim overlay on the gun arm. */
export class Character extends THREE.Group {
  readonly animation: AnimationController;
  gun: Revolver;
  #bones = new Map<BoneName, THREE.Bone>();
  #skeleton: THREE.Skeleton;
  #gunInHand = false;
  #aimWeight = 0;
  #aimTarget = 0;
  #yaw = 0;
  #pitch = 0;
  #kick = 0;
  #kickVelocity = 0;
  #lastHolster = false;
  #parts = new Map<CharacterPart, THREE.SkinnedMesh>();
  #lost = new Set<BodyPart>();
  /** Stumps and bullet wounds of the current round. */
  #marks: THREE.Object3D[] = [];
  #saluting = false;
  /** The gun went off by itself, during a victory salute. */
  onSaluteShot: () => void = () => {};
  readonly key: string;

  readonly #life: Liveliness;

  constructor(look: CharacterLook) {
    super();
    const { character, weapon, cosmetics = DEFAULT_COSMETICS } = look;
    this.key = lookKey(look);
    const root = clone(characterTemplate({ ...cosmetics, character }));
    this.add(root);
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.#bones.set(o.name as BoneName, o as THREE.Bone);
      if (o instanceof THREE.SkinnedMesh && o.name !== OUTLINE) this.#parts.set(o.name as CharacterPart, o);
    });
    // Cloning gives each part a skeleton of its own; one is enough for all.
    this.#skeleton = this.#parts.get('body')!.skeleton;
    for (const mesh of this.#parts.values()) {
      if (mesh.skeleton !== this.#skeleton) mesh.skeleton.dispose();
      mesh.skeleton = this.#skeleton;
      const line = mesh.children[0] as THREE.SkinnedMesh;
      if (line.skeleton !== this.#skeleton) line.skeleton.dispose();
      line.skeleton = this.#skeleton;
      // The rest pose says nothing about where a raycast may hit a moving body.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    }
    this.gun = new Revolver(weapon, cosmetics.gun);
    this.animation = new AnimationController(root);
    this.#life = new Liveliness(this, (name) => this.bone(name));
    this.holster();
    this.animation.play('idle');
  }

  bone(name: BoneName): THREE.Bone {
    return this.#bones.get(name)!;
  }

  setWeapon(weapon: WeaponId, finish = 'default'): void {
    if (this.gun.weapon === weapon && this.gun.finish === finish) return;
    this.gun.removeFromParent();
    this.gun = new Revolver(weapon, finish);
    this.bone(this.#gunInHand ? SOCKETS.dominantHand : SOCKETS.holster).add(this.gun);
  }

  holster(): void {
    this.#gunInHand = false;
    this.bone(SOCKETS.holster).add(this.gun);
  }

  #grab(): void {
    if (this.#gunInHand) return;
    this.#gunInHand = true;
    this.bone(SOCKETS.dominantHand).add(this.gun);
    this.gun.cock();
  }

  /** Back to a holstered pose, dropping everything left from the previous round. */
  reset(pose: 'idle' | 'stance'): void {
    this.#aimTarget = 0;
    this.#aimWeight = 0;
    this.#kick = 0;
    this.#kickVelocity = 0;
    this.#yaw = 0;
    this.#pitch = 0;
    this.#lastHolster = false;
    this.#saluting = false;
    this.#heal();
    this.holster();
    this.animation.play(pose, { fade: 0 });
  }

  hasLost(part: BodyPart): boolean {
    return this.#lost.has(part);
  }

  get hasGun(): boolean {
    return this.#gunInHand && !this.#lost.has('gunArm');
  }

  #heal(): void {
    for (const mesh of this.#parts.values()) mesh.visible = true;
    for (const mark of this.#marks.splice(0)) mark.removeFromParent();
    this.#lost.clear();
    this.gun.visible = true;
  }

  /** Tears a part off: it flies away, the wound bleeds, and a gun in that hand falls. */
  sever(part: BodyPart, direction: THREE.Vector3, gore: Gore, onGunLand: (() => void) | null = null): void {
    if (this.#lost.has(part)) return;
    this.#lost.add(part);
    this.updateMatrixWorld(true);
    const { bone, y } = CUTS[part];
    const joint = this.bone(bone);
    const at = joint.localToWorld(new THREE.Vector3(0, y, 0));
    if (part === 'gunArm') {
      this.#aimTarget = 0;
      this.#aimWeight = 0;
      this.#dropGun(direction, gore, onGunLand);
    }
    if (!gore.enabled) return;

    const stump = createStump(part);
    stump.position.y = y;
    joint.add(stump);
    this.#marks.push(stump);
    // Pulses come out along the +Y of the stump.
    gore.bleed(stump, part === 'head' ? 4.5 : 3.5);

    if (part === 'head') {
      const head = this.bone('head').localToWorld(new THREE.Vector3(0, 0.1, 0.02));
      gore.burstHead(head, direction);
      this.#throw('hat', direction, gore, 0.09, 2.4);
      this.#parts.get('head')!.visible = false;
      return;
    }
    gore.spray(at, direction, 2);
    const group = this.#throw(part, direction, gore, part.endsWith('Leg') ? 0.07 : 0.05, 1.5);
    if (!group) return;
    // The other side of the cut travels with the piece.
    const inner = createStump(part, true);
    const end = new THREE.Group();
    end.position.copy(at).sub(group.position);
    joint.getWorldQuaternion(end.quaternion);
    end.add(inner);
    group.add(end);
  }

  #throw(part: CharacterPart, direction: THREE.Vector3, gore: Gore, radius: number, lift: number) {
    const mesh = this.#parts.get(part);
    if (!mesh?.visible) return null;
    const { geometry, center } = freeze(mesh);
    mesh.visible = false;
    const piece = new THREE.Mesh(geometry, characterMaterial);
    piece.castShadow = true;
    const group = new THREE.Group();
    group.position.copy(center);
    group.add(piece);
    // Direction from one end of the piece to the other, for lying down.
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    const axis = new THREE.Vector3(size.x > size.y && size.x > size.z ? 1 : 0, 0, 0);
    if (!axis.x) axis[size.y > size.z ? 'y' : 'z'] = 1;
    if (part === 'hat') axis.set(1, 0, 0);
    const velocity = direction.clone().multiplyScalar(1.1 + Math.random() * 0.8);
    velocity.y += lift + Math.random();
    velocity.x += (Math.random() - 0.5) * 1.4;
    gore.throw(group, velocity, {
      radius,
      axis,
      spin: part === 'hat' ? 5 : 9,
      bleeds: part === 'hat' ? 0 : 0.06,
      dispose: () => geometry.dispose(),
    });
    return group;
  }

  #dropGun(direction: THREE.Vector3, gore: Gore, onLand: (() => void) | null): void {
    const fallen = new Revolver(this.gun.weapon, this.gun.finish);
    this.gun.getWorldPosition(fallen.position);
    this.gun.getWorldQuaternion(fallen.quaternion);
    this.gun.visible = false;
    // Revolvers lie on their side: their own X points up when they rest.
    const velocity = direction.clone().multiplyScalar(0.7);
    velocity.y += 1.6;
    gore.throw(fallen, velocity, { radius: 0.03, axis: new THREE.Vector3(0, 1, 0), spin: 11, onLand });
  }

  /** Leaves a bullet hole where the shot really meets the body. */
  wound(at: THREE.Vector3, direction: THREE.Vector3, gore: Gore): void {
    if (!gore.enabled) return;
    this.updateMatrixWorld(true);
    raycaster.set(at.clone().addScaledVector(direction, -0.6), direction);
    const hit = raycaster.intersectObjects(
      [...this.#parts.values()].filter((x) => x.visible),
      false,
    )[0];
    if (!hit) return;
    const height = this.worldToLocal(hit.point.clone()).y;
    const bone = this.bone(height > 1.2 ? 'chest' : height > 1 ? 'spine' : 'hips');
    const mark = new THREE.Mesh(woundGeometry, woundMaterial);
    mark.position.copy(hit.point);
    mark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    mark.scale.set(0.022 + Math.random() * 0.014, 0.026 + Math.random() * 0.02, 0.006);
    bone.attach(mark);
    this.#marks.push(mark);
  }

  kneel(): void {
    this.#aimTarget = 0;
    this.animation.play('kneel', { fade: 0.15 }, 'kneeling');
  }

  slump(): void {
    this.#aimTarget = 0;
    this.animation.play('slump', { fade: 0.05 });
  }

  walk(): void {
    this.#aimTarget = 0;
    this.animation.play('walk', { fade: 0.2 });
  }

  aimBehind(): void {
    this.#aimTarget = 0;
    this.animation.play('overShoulder', { fade: 0.2 });
  }

  /** Raises the gun without a draw, for staged scenes. */
  takeAim(): void {
    this.#grab();
    this.animation.play('aim', { fade: 0.25 });
  }

  /** Turns the gun towards a point of the world. */
  aimAtPoint(point: THREE.Vector3): void {
    this.updateMatrixWorld(true);
    const p = this.worldToLocal(point.clone());
    // From the shoulder of the gun arm; the character faces +Z, so its right is -X.
    const [x, y, z] = [p.x + ARM.x, p.y - ARM.y, p.z];
    if (this.#aimWeight < 0.95) return this.aimAt(Math.atan2(-x, z), Math.atan2(y, Math.hypot(x, z)));
    // Up close the gun sits visibly above the arm, so the barrel itself is steered to the point.
    if (Math.abs(this.#kick) > 0.02) return;
    const muzzle = this.worldToLocal(this.gun.muzzle.getWorldPosition(new THREE.Vector3()));
    const barrel = this.gun
      .getWorldDirection(new THREE.Vector3())
      .transformDirection(this.matrixWorld.clone().invert());
    const wanted = p.sub(muzzle).normalize();
    const pace = 0.15;
    this.aimAt(
      this.#yaw + (Math.atan2(-wanted.x, wanted.z) - Math.atan2(-barrel.x, barrel.z)) * pace,
      this.#pitch + (Math.asin(wanted.y) - Math.asin(barrel.y)) * pace,
    );
  }

  taunt(): void {
    const back =
      this.animation.state === 'idle' || this.animation.state?.endsWith('Idle') ? 'idle' : 'stance';
    this.animation.play(Math.random() < 0.5 ? 'taunt' : 'dare', { fade: 0.2 }, back);
  }

  draw(durationMs: number, elapsedMs = 0): void {
    this.animation.play('draw', { duration: durationMs / 1000, offset: elapsedMs / 1000, fade: 0.05 }, 'aim');
  }

  /** `still` keeps the current pose, for shots that are not fired from the aiming stance. */
  fire(still = false): void {
    this.gun.fire();
    this.#kickVelocity += 9;
    if (still) return;
    this.animation.play('fire', { restart: true, fade: 0.03 }, 'aim');
  }

  reload(durationMs: number): void {
    this.#aimTarget = 0;
    this.gun.spinCylinder();
    this.animation.play('reload', { duration: durationMs / 1000, fade: 0.12 }, 'aim');
  }

  hit(): void {
    if (this.#lost.has('gunArm')) {
      this.#aimTarget = 0;
      this.animation.play('maimed', { fade: 0.12 });
    } else if (this.#gunInHand && this.animation.state !== 'reload') {
      this.animation.play('hit', { restart: true, fade: 0.04 }, 'aim');
    }
  }

  die(style: 'defeatBack' | 'defeatKnees'): void {
    this.#aimTarget = 0;
    this.animation.play(style, { fade: 0.08 });
  }

  celebrate(style = 'default'): void {
    if (style === 'salute' && this.hasGun) {
      this.#aimTarget = 0;
      this.#saluting = true;
      this.animation.play('salute', { fade: 0.25 });
    } else if (style !== 'taunt' && this.hasGun) {
      this.#aimTarget = 0;
      this.#lastHolster = true;
      this.animation.play('victory', { fade: 0.25 }, 'idle');
    } else {
      this.animation.play('taunt', { fade: 0.25 }, 'idle');
    }
  }

  /** Direction of the gun in the duelist's own frame: positive yaw is to its right. */
  aimAt(yaw: number, pitch: number): void {
    this.#yaw = yaw;
    this.#pitch = pitch;
  }

  update(dt: number): void {
    this.#life.restore();
    this.animation.update(dt);
    this.#life.apply(dt, this.animation.state);
    const habit = this.#life.habit(this.animation.state);
    if (habit) this.animation.play(habit, { fade: 0.3 }, habit.endsWith('Idle') ? 'idle' : 'stance');
    const { state, progress } = this.animation;
    if (state === 'draw' && progress >= DRAW_GRAB) this.#grab();
    if (this.#lastHolster && state === 'victory' && progress >= VICTORY_HOLSTER) {
      this.#lastHolster = false;
      this.holster();
    }
    if (this.#saluting && state === 'salute' && progress >= SALUTE_SHOT) {
      this.#saluting = false;
      this.gun.fire();
      this.onSaluteShot();
    }
    if (this.#lost.has('gunArm')) this.#aimTarget = 0;
    else if (state === 'draw') this.#aimTarget = progress > 0.6 ? 1 : 0;
    else if (state === 'aim' || state === 'fire' || state === 'hit') {
      this.#aimTarget = state === 'hit' ? 0.6 : 1;
      this.#grab();
    }
    this.#aimWeight += (this.#aimTarget - this.#aimWeight) * (1 - Math.exp(-20 * dt));

    // Recoil is a damped spring on top of the pose.
    this.#kickVelocity += (-190 * this.#kick - 17 * this.#kickVelocity) * dt;
    this.#kick += this.#kickVelocity * dt;
    this.#applyAim();
    this.gun.update(dt);
  }

  #applyAim(): void {
    const w = this.#aimWeight;
    if (w < 0.01) return;
    const upper = this.bone('upperArmR');
    this.updateWorldMatrix(true, false);
    upper.parent!.updateWorldMatrix(true, false);
    // World rotation that points a hanging arm along the aim, seen from the character's root.
    this.getWorldQuaternion(aimQuaternion);
    aimQuaternion.multiply(
      parentQuaternion.setFromEuler(euler.set(-this.#pitch - this.#kick * 0.55, -this.#yaw, 0, 'YXZ')),
    );
    aimQuaternion.multiply(DOWN_TO_FORWARD);
    upper.parent!.getWorldQuaternion(parentQuaternion).invert();
    aimQuaternion.premultiply(parentQuaternion);
    upper.quaternion.slerp(aimQuaternion, w);
    this.bone('foreArmR').quaternion.slerp(IDENTITY, w * 0.9);
    this.bone('handR').quaternion.slerp(parentQuaternion.setFromAxisAngle(X_AXIS, -this.#kick * 0.6), w);
  }

  override dispose(): void {
    this.animation.dispose();
    // Geometry and materials belong to the shared templates; only the skeleton is ours.
    this.#skeleton.dispose();
    this.removeFromParent();
  }
}
