import * as THREE from 'three';

/** Rest positions in metres. The character faces +Z, so its right side is on negative x. */
const BONES = [
  ['hips', null, 0, 0.94, 0],
  ['spine', 'hips', 0, 1.06, 0],
  ['chest', 'spine', 0, 1.24, 0],
  ['neck', 'chest', 0, 1.49, 0],
  ['head', 'neck', 0, 1.56, 0],
  ['hat', 'head', 0, 1.735, -0.004],
  ['upperArmR', 'chest', -0.205, 1.42, 0],
  ['foreArmR', 'upperArmR', -0.205, 1.15, 0],
  ['handR', 'foreArmR', -0.205, 0.9, 0],
  ['fingersR', 'handR', -0.205, 0.815, 0.0],
  ['tipsR', 'fingersR', -0.205, 0.779, 0.0],
  ['indexR', 'handR', -0.205, 0.815, 0.031],
  ['gunHand', 'handR', -0.17, 0.836, 0.012],
  ['upperArmL', 'chest', 0.205, 1.42, 0],
  ['foreArmL', 'upperArmL', 0.205, 1.15, 0],
  ['handL', 'foreArmL', 0.205, 0.9, 0],
  ['fingersL', 'handL', 0.205, 0.815, 0.0],
  ['tipsL', 'fingersL', 0.205, 0.779, 0.0],
  ['thighR', 'hips', -0.1, 0.9, 0],
  ['shinR', 'thighR', -0.1, 0.49, 0],
  ['footR', 'shinR', -0.1, 0.09, 0],
  ['thighL', 'hips', 0.1, 0.9, 0],
  ['shinL', 'thighL', 0.1, 0.49, 0],
  ['footL', 'shinL', 0.1, 0.09, 0],
  ['gunHolster', 'thighR', -0.228, 0.875, -0.082],
  /** Loose cloth below the waist. It swings on its own, outside the clips. */
  ['tails', 'hips', 0, 1.0, 0],
] as const;

export type BoneName = (typeof BONES)[number][0];
export const BONE_NAMES = BONES.map((b) => b[0]) as BoneName[];
export const HIPS_HEIGHT = 0.94;

export const SHOULDER = 0.205;

export const boneIndex = (name: BoneName) => BONE_NAMES.indexOf(name);

/** Bones that hold a gun. Guns point along +Z with +Y up; hands and holster point it down. */
export const SOCKETS = { dominantHand: 'gunHand', holster: 'gunHolster' } as const;

/** `shoulders` moves both arms closer to the body or away from it. */
export function createBones(shoulders = 1): THREE.Bone[] {
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<string, THREE.Vector3>();
  for (const [name, parent, x, y, z] of BONES) {
    const bone = new THREE.Bone();
    bone.name = name;
    const arm = /Arm|hand|Hand|fingers|tips|index/.test(name);
    const position = new THREE.Vector3(arm ? x + Math.sign(x) * SHOULDER * (shoulders - 1) : x, y, z);
    rest.set(name, position);
    bone.position.copy(position);
    if (parent) {
      bone.position.sub(rest.get(parent)!);
      bones.get(parent)!.add(bone);
    }
    bones.set(name, bone);
  }
  bones.get('gunHand')!.rotation.x = Math.PI / 2;
  bones.get('gunHolster')!.rotation.x = Math.PI / 2;
  return [...bones.values()];
}
