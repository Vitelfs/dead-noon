import { MELEE_IDS } from '@dead-noon/shared-types';
import { describe, expect, it } from 'vitest';
import { DRAWS, flourishCues, flourishPose, INSPECTIONS } from '../src/game/outlaw/flourishes.ts';

const all = MELEE_IDS.flatMap((id) => [
  ...INSPECTIONS[id].map((flourish, i) => ({ name: `${id} ${i + 1}`, flourish, draw: false })),
  ...(DRAWS[id] ?? []).map((flourish, i) => ({ name: `${id}, drawn ${i + 1}`, flourish, draw: true })),
]);

describe('playing with a blade', () => {
  it.each(all)('$name moves without jumps, and is back in the hand at the end', ({ flourish, draw }) => {
    const step = 1 / 120;
    let last = flourishPose(flourish, 0)!;
    // It can only be drawn closed.
    if (!draw) expect(last.steel + last.handle).toBe(0);
    let t = step;
    for (; ; t += step) {
      const pose = flourishPose(flourish, t);
      if (!pose) break;
      for (const [i, value] of pose.look.entries()) {
        // Metres first, and radians after them.
        if (i > 0) expect(Math.abs(value - last.look[i]!)).toBeLessThan(i < 4 ? 0.01 : 0.1);
      }
      // A whole turn is the same place.
      expect(Math.cos(pose.spin - last.spin)).toBeGreaterThan(0.9);
      expect(Math.cos(pose.twirl - last.twirl)).toBeGreaterThan(0.9);
      expect(Math.abs(pose.rise - last.rise)).toBeLessThan(0.03);
      for (const part of ['steel', 'handle'] as const) {
        expect(Math.abs(pose[part] - last[part])).toBeLessThan(0.2);
        // Nothing goes through its stop.
        expect(pose[part]).toBeGreaterThanOrEqual(0);
        expect(pose[part]).toBeLessThanOrEqual(1);
      }
      last = pose;
    }
    expect(Math.cos(last.spin)).toBeGreaterThan(0.999);
    expect(Math.cos(last.twirl)).toBeGreaterThan(0.999);
    expect(last.rise + last.steel + last.handle).toBeLessThan(0.02);
    expect(last.grip).toBe('firm');
    expect(flourishCues(flourish, 0, t)).toHaveLength(flourish.cues.length);
  });
});
