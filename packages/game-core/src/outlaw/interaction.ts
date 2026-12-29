import type { LootItem, Point } from '@dead-noon/shared-types';
import { type Actor, eyePoint, lookDirection } from './actor.ts';
import type { Door } from './plan.ts';
import type { World } from './world.ts';

export type Target = { kind: 'item'; item: LootItem } | { kind: 'door'; door: Door; open: boolean };

/** Middle of a leaf, where it is now. An open leaf stays against the wall it hangs from. */
export function doorCentre(door: Door, open: boolean): Point {
  const [x, y, z] = door.hinge;
  const half = open ? 0.1 : door.width / 2;
  return [x + door.along[0] * half, y + 1.1, z + door.along[1] * half];
}

/**
 * What the interaction key would act on: the thing closest to the centre of the view, within
 * reach and not behind a wall. The page uses it for the hint and the server for the action.
 */
export function findTarget(
  a: Actor,
  items: readonly LootItem[],
  doors: readonly Door[],
  world: World,
  reach: number,
): Target | null {
  const eye = eyePoint(a);
  const look = lookDirection(a.yaw, a.pitch);
  let best: Target | null = null;
  let score = 0.55;
  const consider = (at: Point, bonus: number, target: () => Target) => {
    const d: Point = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
    const distance = Math.hypot(...d);
    if (Math.hypot(d[0], d[2]) > reach || Math.abs(d[1]) > reach) return;
    const facing = (d[0] * look[0] + d[1] * look[1] + d[2] * look[2]) / Math.max(distance, 0.01);
    if (facing + bonus <= score) return;
    score = facing + bonus;
    best = target();
  };
  for (const item of items) {
    const at: Point = [item.x, item.y + 0.12, item.z];
    // Nothing is taken through a wall or a floor.
    if (Math.hypot(at[0] - eye[0], at[2] - eye[2]) > reach || !world.sees(eye, at)) continue;
    consider(at, 0.08, () => ({ kind: 'item', item }));
  }
  for (const door of doors) {
    const open = world.isOpen(door.id);
    consider(doorCentre(door, open), 0, () => ({ kind: 'door', door, open }));
  }
  return best;
}
