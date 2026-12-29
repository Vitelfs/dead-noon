import type { OutlawMapId } from '@dead-noon/shared-types';
import { buildBoothill } from './boothill.ts';
import { buildDustfall } from './dustfall.ts';
import type { OutlawMap } from './plan.ts';
import { buildRedmesa } from './redmesa.ts';
import { buildSilvergulch } from './silvergulch.ts';
import { World } from './world.ts';

/** Places where Outlaw can be played. Each one is a function that lays it out from scratch. */
const BUILDERS: Record<OutlawMapId, () => OutlawMap> = {
  dustfall: buildDustfall,
  boothill: buildBoothill,
  silvergulch: buildSilvergulch,
  redmesa: buildRedmesa,
};

const built = new Map<OutlawMapId, OutlawMap>();
/** A layout never changes, so it is built once. Doors belong to the World, which is per match. */
export function outlawMap(id: OutlawMapId = 'dustfall'): OutlawMap {
  let map = built.get(id);
  if (!map) built.set(id, (map = BUILDERS[id]()));
  return map;
}
export const createWorld = (map = outlawMap()): World => new World(map.solids, map.ladders);
