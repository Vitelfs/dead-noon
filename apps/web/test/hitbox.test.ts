import { type BodyAt, castBody, DEFAULT_COSMETICS, OUTLAW_RULES } from '@dead-noon/game-core';
import { POSE } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OUTLINE } from '../src/game/characters/buildCharacter.ts';
import { Avatar } from '../src/game/outlaw/Avatar.ts';

const { eye, crouchEye, rollEye, walk, run } = OUTLAW_RULES.move;
const { grounded, aiming, running, rolling } = POSE;

/** Rays from three sides, against the drawn body and against the one of the server. */
function compare(pose: Pick<BodyAt, 'eye' | 'pose' | 'speed'>, seconds: number) {
  const avatar = new Avatar({ character: 'cowboy', cosmetics: DEFAULT_COSMETICS, gun: 'revolver' });
  let z = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    z -= pose.speed / 60;
    avatar.update(1 / 60, {
      x: 0,
      y: 0,
      z,
      yaw: 0,
      pitch: 0,
      eye: pose.eye,
      gun: 'revolver',
      pose: pose.pose,
    });
  }
  avatar.updateMatrixWorld(true);
  const meshes: THREE.SkinnedMesh[] = [];
  avatar.traverse((o) => {
    // Hats never counted: a shot through one is a good story.
    if (!(o instanceof THREE.SkinnedMesh) || o.name === OUTLINE || o.name === 'hat') return;
    o.skeleton.update();
    o.computeBoundingSphere();
    meshes.push(o);
  });
  let [seen, missed, heads, wrong] = [0, 0, 0, 0];
  for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    const d = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const across = new THREE.Vector3(d.z, 0, -d.x);
    for (let u = -0.6; u <= 0.6; u += 0.1) {
      for (let y = 0.07; y < 2; y += 0.1) {
        const from = new THREE.Vector3(0, y, z).addScaledVector(d, -8).addScaledVector(across, u);
        const [shown] = new THREE.Raycaster(from, d).intersectObjects(meshes, false);
        if (!shown) continue;
        seen++;
        const hit = castBody(from.toArray(), d.toArray(), { x: 0, y: 0, z, yaw: 0, ...pose }, 20);
        if (!hit) missed++;
        if (shown.object.name !== 'head') continue;
        heads++;
        if (hit?.zone !== 'head') wrong++;
      }
    }
  }
  avatar.dispose();
  return { missed: missed / seen, heads, wrong: wrong / heads };
}

describe('the body that the server judges', () => {
  it.each([
    ['standing', { eye, pose: grounded, speed: 0 }],
    ['aiming', { eye, pose: grounded | aiming, speed: 0 }],
    ['walking', { eye, pose: grounded, speed: walk }],
    ['running', { eye, pose: grounded | running, speed: run }],
    ['crouched', { eye: crouchEye, pose: grounded, speed: 0 }],
  ] as const)(
    'is where it is drawn: %s',
    (_, pose) => {
      const { missed, heads, wrong } = compare(pose, 1.1);
      expect(missed).toBeLessThan(0.12);
      expect(heads).toBeGreaterThan(8);
      expect(wrong).toBeLessThan(0.25);
    },
    60_000,
  );

  it('is where it is drawn: rolling', () => {
    expect(compare({ eye: rollEye, pose: grounded | rolling, speed: 9 }, 0.2).missed).toBeLessThan(0.18);
  }, 60_000);
});
