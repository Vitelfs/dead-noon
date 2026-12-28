import { HITBOXES } from '@dead-noon/game-core';
import { CHARACTER_IDS, WEAPON_IDS } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getClip, type ClipName } from '../src/game/animation/clips.ts';
import { ASSETS } from '../src/game/assets/manifest.ts';
import { Character } from '../src/game/characters/Character.ts';
import type { BoneName } from '../src/game/characters/rig.ts';

const settle = (c: Character, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) c.update(1 / 60);
  c.updateMatrixWorld(true);
};
const at = (c: Character, bone: BoneName) => c.bone(bone).getWorldPosition(new THREE.Vector3());

/** Distance from a point to the axis of the closest hitbox of a zone, minus its radius. */
function outside(p: THREE.Vector3, zone: string): number {
  return Math.min(
    ...HITBOXES.filter((h) => h.zone === zone).map((h) => {
      const line = new THREE.Line3(new THREE.Vector3(...h.a), new THREE.Vector3(...h.b));
      return line.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) - h.radius;
    }),
  );
}

describe('character presentation', () => {
  it.each(CHARACTER_IDS)('%s stands inside the hitboxes the server uses', (id) => {
    const c = new Character({ character: id, weapon: 'classic' });
    for (const pose of ['stance', 'anticipation', 'aim'] as const) {
      c.animation.play(pose, { fade: 0 });
      settle(c, 0.6);
      const face = at(c, 'head').add(new THREE.Vector3(0, 0.11, 0));
      expect(outside(face, 'head'), pose).toBeLessThan(0);
      for (const bone of ['spine', 'chest'] as const)
        expect(outside(at(c, bone), 'torso'), pose).toBeLessThan(0);
      for (const bone of ['shinR', 'shinL', 'footR', 'footL'] as const) {
        const leg = bone.endsWith('R') ? 'gunLeg' : 'offLeg';
        expect(outside(at(c, bone), leg), `${pose} ${bone}`).toBeLessThan(0.02);
      }
    }
    c.dispose();
  });

  it('points the gun where the duelist aims', () => {
    const c = new Character({ character: 'cowboy', weapon: 'classic' });
    c.animation.play('aim', { fade: 0 });
    for (const [yaw, pitch] of [
      [0, 0],
      [0.3, -0.2],
      [-0.25, 0.15],
    ] as const) {
      c.aimAt(yaw, pitch);
      settle(c, 1);
      const d = c.gun.muzzle.getWorldDirection(new THREE.Vector3());
      // The character faces +Z, so its right is -X.
      const expected = new THREE.Vector3(
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      );
      expect(d.angleTo(expected)).toBeLessThan(0.06);
    }
  });

  it('takes the gun from the holster only during the draw', () => {
    const c = new Character({ character: 'sheriff', weapon: 'longbarrel' });
    c.reset('stance');
    expect(c.gun.parent?.name).toBe('gunHolster');
    c.draw(400);
    settle(c, 0.06);
    expect(c.gun.parent?.name).toBe('gunHolster');
    settle(c, 0.2);
    expect(c.gun.parent?.name).toBe('gunHand');
    c.reset('stance');
    expect(c.gun.parent?.name).toBe('gunHolster');
  });

  it.each(['defeatBack', 'defeatKnees'] as const)('%s ends lying on the ground, not under it', (style) => {
    const c = new Character({ character: 'cowboy', weapon: 'classic' });
    c.die(style);
    settle(c, 3);
    for (const bone of ['hips', 'chest', 'head', 'handR', 'handL', 'footL', 'footR'] as const) {
      const { y } = at(c, bone);
      expect(y, bone).toBeGreaterThan(-0.02);
      expect(y, bone).toBeLessThan(0.35);
    }
  });
});

describe('asset manifest', () => {
  it('covers every character and weapon with complete credits', () => {
    const ids = ASSETS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of CHARACTER_IDS) expect(ids).toContain(`character-${id}`);
    for (const id of WEAPON_IDS) expect(ids).toContain(`revolver-${id}`);
    for (const asset of ASSETS) {
      expect(asset.author && asset.origin && asset.license).toBeTruthy();
      if (asset.kind !== 'character') continue;
      for (const name of asset.animations)
        expect(getClip(name as ClipName).tracks.length).toBeGreaterThan(10);
    }
  });
});
