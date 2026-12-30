import * as THREE from 'three';
import type { BoneName } from '../characters/rig.ts';

type Bones = (name: BoneName) => THREE.Bone;

const DOWN = new THREE.Vector3(0, -1, 0);
/** Guns sit in the hand with their barrel along the fingers. */
const GUN_TO_HAND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const bend = new THREE.Vector3();
const elbow = new THREE.Vector3();
const q = new THREE.Quaternion();
const parent = new THREE.Quaternion();
const basis = new THREE.Matrix4();

/** Turns a bone, whose limb hangs along -Y, so that it points along a world direction. */
function point(bone: THREE.Bone, direction: THREE.Vector3, hinge: THREE.Vector3): void {
  // Complete frame, so that sleeves do not twist: -Y along the limb and X across the elbow.
  const y = c.copy(direction).negate().normalize();
  const x = b.copy(hinge).addScaledVector(y, -hinge.dot(y)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  q.setFromRotationMatrix(basis.makeBasis(x, y, z));
  bone.parent!.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent.multiply(q));
  bone.updateWorldMatrix(false, false);
}

/** Bends an arm so that its hand reaches a place, with the elbow towards `pole`. */
export function reach(
  bones: Bones,
  side: 'R' | 'L',
  wrist: THREE.Vector3,
  hand: THREE.Quaternion,
  pole: THREE.Vector3,
  /** Arms with nothing in view behind the elbow may come forward as much as they need. */
  stretch = false,
): void {
  const upper = bones(`upperArm${side}`);
  const fore = bones(`foreArm${side}`);
  const end = bones(`hand${side}`);
  upper.parent!.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, false);
  if (stretch) {
    let rest = upper.userData.rest as THREE.Vector3 | undefined;
    if (!rest) upper.userData.rest = rest = upper.position.clone();
    upper.position.copy(rest);
    upper.updateWorldMatrix(false, false);
    const from = upper.getWorldPosition(new THREE.Vector3());
    const missing = from.distanceTo(wrist) - (fore.position.length() + end.position.length()) * 0.9;
    if (missing > 0) {
      from.addScaledVector(new THREE.Vector3().subVectors(wrist, from).normalize(), missing);
      upper.position.copy(upper.parent!.worldToLocal(from));
      upper.updateWorldMatrix(false, false);
    }
  }
  const shoulder = upper.getWorldPosition(a.clone());
  const scale = upper.getWorldScale(new THREE.Vector3()).x;
  const l1 = fore.position.length() * scale;
  const l2 = end.position.length() * scale;
  const to = new THREE.Vector3().subVectors(wrist, shoulder);
  const distance = Math.min(to.length(), (l1 + l2) * 0.998);
  to.normalize();
  bend.copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
  const cos = (l1 * l1 + distance * distance - l2 * l2) / (2 * l1 * Math.max(distance, 0.05));
  const along = l1 * Math.min(1, Math.max(-1, cos));
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  elbow.copy(shoulder).addScaledVector(to, along).addScaledVector(bend, out);
  const hinge = new THREE.Vector3().crossVectors(bend, to).normalize();
  point(upper, new THREE.Vector3().subVectors(elbow, shoulder), hinge);
  const target = new THREE.Vector3().copy(shoulder).addScaledVector(to, distance);
  point(fore, target.sub(elbow), hinge);
  fore.getWorldQuaternion(parent).invert();
  end.quaternion.copy(parent.multiply(q.copy(hand)));
  end.updateWorldMatrix(false, true);
}

/** Where the wrist has to be for the grip of a gun to rest in the palm. */
export function gripHand(
  gun: THREE.Object3D,
  bones: Bones,
  side: 'R' | 'L' = 'R',
): { wrist: THREE.Vector3; hand: THREE.Quaternion } {
  const hand = gun.getWorldQuaternion(new THREE.Quaternion()).multiply(GUN_TO_HAND);
  const palm = bones('gunHand').position.clone();
  if (side === 'L') palm.x *= -1;
  palm.applyQuaternion(hand);
  return { wrist: gun.getWorldPosition(new THREE.Vector3()).sub(palm), hand };
}

/** The other hand: palm up under the barrel, or around the fingers of the first on a handgun. */
export function supportHand(
  gun: THREE.Object3D,
  at: THREE.Vector3,
  long: boolean,
): { wrist: THREE.Vector3; hand: THREE.Quaternion } {
  const world = gun.getWorldQuaternion(new THREE.Quaternion());
  // Directions in the frame of the gun: where the fingers point, and where the back of the hand looks.
  const fingers = long ? new THREE.Vector3(-0.72, 0.3, 0.62) : new THREE.Vector3(-0.6, -0.1, 0.8);
  const back = long ? new THREE.Vector3(0.25, -0.95, 0.1) : new THREE.Vector3(0.8, -0.2, 0.55);
  const y = fingers.normalize().negate();
  // The back of the left hand is its +X.
  const x = back.addScaledVector(y, -back.dot(y)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  const hand = world.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(x, y, z)));
  // From the wrist to the middle of the palm.
  const palm = DOWN.clone()
    .multiplyScalar(0.115)
    .add(new THREE.Vector3(-0.038, 0, 0))
    .applyQuaternion(hand);
  return { wrist: gun.localToWorld(at.clone()).sub(palm), hand };
}

/** Closes the fingers around whatever the hands hold. */
export function closeHands(bones: Bones, right: number, left: number): void {
  const D = Math.PI / 180;
  bones('fingersR').rotation.set(0, 0, right * D);
  bones('tipsR').rotation.set(0, 0, right * 1.1 * D);
  bones('indexR').rotation.set(0, 0, Math.min(38, right) * D);
  bones('fingersL').rotation.set(0, 0, -left * D);
  bones('tipsL').rotation.set(0, 0, -left * 1.1 * D);
}

/**
 * Left hand that pushes something in front: fingers up and a little inwards, palm away from the body.
 * `ahead` is the direction of the front along Z. The hand hangs along -Y, with its back on +X.
 */
export function openHand(ahead: 1 | -1): THREE.Quaternion {
  const fingers = new THREE.Vector3(-0.22 * ahead, 1, 0.12 * ahead).normalize();
  const back = new THREE.Vector3(0, 0, -ahead);
  const y = fingers.clone().negate();
  const x = back.addScaledVector(y, -back.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)),
  );
}
