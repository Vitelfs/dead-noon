import { describe, expect, it } from 'vitest';
import { allowedCosmetics, createRng, Crowd, DEFAULT_COSMETICS } from '../src/index.ts';

const filled = (format: 'wanted' | 'tournament', count: number) => {
  const crowd = new Crowd(format, createRng(5));
  for (let i = 0; i < count; i++) crowd.join(`p${i}`, `P${i}`);
  return crowd;
};

describe('wanted', () => {
  it('keeps the winner and rotates challengers', () => {
    const crowd = filled('wanted', 3);
    expect(crowd.next()).toEqual(['p0', 'p1']);
    expect(crowd.next()).toBeNull();
    crowd.report('p1');
    expect(crowd.next()).toEqual(['p1', 'p2']);
    crowd.report('p1');
    expect(crowd.next()).toEqual(['p1', 'p0']);
    expect(crowd.members.find((m) => m.id === 'p1')).toMatchObject({ streak: 2, wins: 2 });
  });

  it('waits for a second person and survives the winner leaving', () => {
    const crowd = filled('wanted', 1);
    expect(crowd.next()).toBeNull();
    crowd.join('x', 'X');
    crowd.join('y', 'Y');
    expect(crowd.next()).toEqual(['p0', 'x']);
    crowd.leave('p0');
    crowd.report('x');
    expect(crowd.next()).toEqual(['x', 'y']);
  });
});

describe('tournament', () => {
  it.each([2, 3, 5, 6, 8])('crowns one champion among %i', (count) => {
    const crowd = filled('tournament', count);
    expect(crowd.next()).toBeNull();
    expect(crowd.start()).toBe(true);
    expect(crowd.canJoin).toBe(false);
    let fights = 0;
    for (let pair = crowd.next(); pair; pair = crowd.next()) {
      crowd.report(pair[fights++ % 2]!);
    }
    expect(fights).toBe(count - 1);
    expect(crowd.members.filter((m) => m.status === 'champion')).toHaveLength(1);
    expect(crowd.members.filter((m) => m.status === 'eliminated')).toHaveLength(count - 1);
    expect(crowd.start()).toBe(true);
  });

  it('goes on when people leave', () => {
    const crowd = filled('tournament', 4);
    crowd.start();
    const [a, b] = crowd.next()!;
    crowd.leave(a);
    crowd.report(b);
    crowd.leave(crowd.members.find((m) => m.id !== b)!.id);
    expect(crowd.next()).toContain(b);
  });
});

describe('cosmetics', () => {
  it('only allows what the reputation unlocked', () => {
    const wanted = { hat: 'tophat', gun: 'gold', title: 'nope' };
    expect(allowedCosmetics(wanted, 400)).toEqual({ ...DEFAULT_COSMETICS, gun: 'gold' });
    expect(allowedCosmetics(wanted, 450).hat).toBe('tophat');
  });
});
