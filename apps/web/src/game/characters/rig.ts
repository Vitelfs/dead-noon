import * as THREE from 'three';

type Triple = readonly [x: number, y: number, z: number];

/**
 * Every piece is sculpted on a body of ordinary proportions, which is easy to measure, and each bone
 * then carries its part to the stylised one: big head, hands and boots on short, thick limbs. Per
 * bone: its place in the sculpture, its place in the character, and how much its part grows.
 *
 * In metres. The character faces +Z, so its right side is on negative x.
 */
const BONES = [
  ['hips', null, [0, 0.94, 0], [0, 0.7, 0], [1.34, 1, 1.42]],
  ['spine', 'hips', [0, 1.06, 0], [0, 0.82, 0], [1.34, 1.05, 1.46]],
  ['chest', 'spine', [0, 1.24, 0], [0, 1, 0], [1.32, 1.06, 1.46]],
  ['neck', 'chest', [0, 1.49, 0], [0, 1.26, 0], [1.5, 1, 1.5]],
  ['head', 'neck', [0, 1.56, 0], [0, 1.345, 0.01], [1.95, 1.95, 1.85]],
  ['hat', 'head', [0, 1.735, -0.004], [0, 1.686, 0.003], [1.93, 1.8, 1.85]],
  ['upperArmR', 'chest', [-0.205, 1.42, 0], [-0.262, 1.19, 0], [1.42, 0.833, 1.42]],
  ['foreArmR', 'upperArmR', [-0.205, 1.15, 0], [-0.262, 0.965, 0], [1.42, 0.82, 1.42]],
  ['handR', 'foreArmR', [-0.205, 0.9, 0], [-0.262, 0.76, 0], [1.62, 1.5, 1.55]],
  ['fingersR', 'handR', [-0.205, 0.815, 0], [-0.262, 0.6325, 0], [1.62, 1.35, 1.55]],
  ['tipsR', 'fingersR', [-0.205, 0.779, 0], [-0.262, 0.584, 0], [1.62, 1.35, 1.55]],
  ['indexR', 'handR', [-0.205, 0.815, 0.031], [-0.262, 0.6325, 0.048], [1.62, 1.35, 1.55]],
  ['gunHand', 'handR', [-0.17, 0.836, 0.012], [-0.206, 0.664, 0.019], [1, 1, 1]],
  ['upperArmL', 'chest', [0.205, 1.42, 0], [0.262, 1.19, 0], [1.42, 0.833, 1.42]],
  ['foreArmL', 'upperArmL', [0.205, 1.15, 0], [0.262, 0.965, 0], [1.42, 0.82, 1.42]],
  ['handL', 'foreArmL', [0.205, 0.9, 0], [0.262, 0.76, 0], [1.62, 1.5, 1.55]],
  ['fingersL', 'handL', [0.205, 0.815, 0], [0.262, 0.6325, 0], [1.62, 1.35, 1.55]],
  ['tipsL', 'fingersL', [0.205, 0.779, 0], [0.262, 0.584, 0], [1.62, 1.35, 1.55]],
  ['thighR', 'hips', [-0.1, 0.9, 0], [-0.128, 0.67, 0], [1.34, 0.695, 1.36]],
  ['shinR', 'thighR', [-0.1, 0.49, 0], [-0.128, 0.385, 0], [1.48, 0.7, 1.46]],
  ['footR', 'shinR', [-0.1, 0.09, 0], [-0.128, 0.105, 0], [1.72, 1.167, 1.36]],
  ['thighL', 'hips', [0.1, 0.9, 0], [0.128, 0.67, 0], [1.34, 0.695, 1.36]],
  ['shinL', 'thighL', [0.1, 0.49, 0], [0.128, 0.385, 0], [1.48, 0.7, 1.46]],
  ['footL', 'shinL', [0.1, 0.09, 0], [0.128, 0.105, 0], [1.72, 1.167, 1.36]],
  ['gunHolster', 'thighR', [-0.228, 0.875, -0.082], [-0.3, 0.675, -0.1], [1.25, 1.2, 1.25]],
  /** Loose cloth below the waist. It swings on its own, outside the clips. */
  ['tails', 'hips', [0, 1, 0], [0, 0.76, 0], [1.36, 0.74, 1.44]],
] as const satisfies readonly (readonly [string, string | null, Triple, Triple, Triple])[];

export type BoneName = (typeof BONES)[number][0];
export const BONE_NAMES = BONES.map((b) => b[0]) as BoneName[];

/** Half of the distance between the shoulders of the sculpture. */
export const SHOULDER = 0.205;

const restOf = (name: BoneName) => BONES.find((b) => b[0] === name)![3];
/** Measures of the character that stands in the game. */
export const HIPS_HEIGHT = restOf('hips')[1];
export const ARM = { x: restOf('upperArmL')[0], y: restOf('upperArmL')[1] };
export const LEG = {
  /** From the hips down to the joint, and each stretch from there. */
  drop: HIPS_HEIGHT - restOf('thighR')[1],
  thigh: restOf('thighR')[1] - restOf('shinR')[1],
  shin: restOf('shinR')[1] - restOf('footR')[1],
  foot: restOf('footR')[1],
};

export const boneIndex = (name: BoneName) => BONE_NAMES.indexOf(name);

/** Bones that hold a gun. Guns point along +Z with +Y up; hands and holster point it down. */
export const SOCKETS = { dominantHand: 'gunHand', holster: 'gunHolster' } as const;

const isArm = (name: string) => /Arm|hand|Hand|fingers|tips|index/.test(name);
/** `shoulders` moves both arms closer to the body or away from it. */
const spread = (name: string, x: number, half: number, shoulders: number) =>
  isArm(name) ? x + Math.sign(x) * half * (shoulders - 1) : x;

export function createBones(shoulders = 1): THREE.Bone[] {
  const bones = new Map<string, THREE.Bone>();
  const rest = new Map<string, THREE.Vector3>();
  for (const [name, parent, , [x, y, z]] of BONES) {
    const bone = new THREE.Bone();
    bone.name = name;
    const position = new THREE.Vector3(spread(name, x, ARM.x, shoulders), y, z);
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

/** Takes the sculpture to the proportions of the character, each vertex with the bones that move it. */
export function stylize(shoulders: number) {
  const maps = BONES.map(([name, , from, to, scale]) => ({
    from: [spread(name, from[0], SHOULDER, shoulders), from[1], from[2]] as const,
    to: [spread(name, to[0], ARM.x, shoulders), to[1], to[2]] as const,
    scale,
  }));
  return (p: THREE.Vector3, n: THREE.Vector3, bones: readonly number[], weights: readonly number[]): void => {
    const at = [0, 0, 0];
    const up = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = weights[k]!;
      if (!w) continue;
      const { from, to, scale } = maps[bones[k]!]!;
      for (let i = 0; i < 3; i++) {
        at[i]! += w * (to[i]! + scale[i]! * (p.getComponent(i) - from[i]!));
        up[i]! += (w * n.getComponent(i)) / scale[i]!;
      }
    }
    p.fromArray(at);
    n.fromArray(up).normalize();
  };
}
