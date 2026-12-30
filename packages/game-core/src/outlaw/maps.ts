import type { MapSize, OutlawMapId, Point } from '@dead-noon/shared-types';
import { buildBoothill } from './boothill.ts';
import { buildDustfall } from './dustfall.ts';
import { objectOf, PANES } from './objects.ts';
import type { OutlawMap } from './plan.ts';
import { buildRedmesa } from './redmesa.ts';
import { buildSilvergulch } from './silvergulch.ts';
import { World } from './world.ts';

/** Places where Outlaw can be played. Each one is a function that lays it out from scratch. */
const BUILDERS: Record<OutlawMapId, (size: MapSize) => OutlawMap> = {
  dustfall: buildDustfall,
  boothill: buildBoothill,
  silvergulch: buildSilvergulch,
  redmesa: buildRedmesa,
};

const built = new Map<string, OutlawMap>();
/** A layout never changes, so it is built once. Doors belong to the World, which is per match. */
export function outlawMap(id: OutlawMapId = 'dustfall', size: MapSize = 'medium'): OutlawMap {
  const key = `${id}/${size}`;
  let map = built.get(key);
  if (!map) built.set(key, (map = glaze(arm(secure(BUILDERS[id](size))))));
  return map;
}

/** Every other barrel in the street is full of powder, away from where people are born. */
function arm(map: OutlawMap): OutlawMap {
  const inside = ([x, y, z]: Point) =>
    map.rooms.some(
      ({ min, max }) =>
        x > min[0] && x < max[0] && y + 0.5 > min[1] && y < max[1] && z > min[2] && z < max[2],
    );
  let n = 0;
  for (const [i, prop] of map.props.entries()) {
    const { kind, at } = prop;
    // One that holds something cannot go off.
    if (!map.solids.some((s) => s.object === i)) continue;
    if (kind !== 'barrel' || inside(at)) continue;
    if (map.spawns.some((s) => Math.hypot(s.at[0] - at[0], s.at[2] - at[2]) < 3.5)) continue;
    if (n++ % 2 === 0) prop.kind = 'keg';
  }
  return map;
}

/** Glass in the windows. Bullets meet it and people do not: whoever jumps through takes it along. */
function glaze(map: OutlawMap): OutlawMap {
  for (const frame of map.frames) {
    if (frame.kind !== 'window') continue;
    const id = PANES + map.panes.push(frame) - 1;
    const [x, y, z] = frame.at;
    const [w, d] = frame.axis === 'x' ? [frame.width / 2, 0.015] : [0.015, frame.width / 2];
    map.solids.push({
      min: [x - w, y, z - d],
      max: [x + w, y + frame.height, z + d],
      surface: 'glass',
      shots: true,
      ghost: true,
      object: id,
    });
  }
  return map;
}

/** Whatever holds an item, a spawn or an ornament has to last, so it does not break. */
function secure(map: OutlawMap): OutlawMap {
  const ornaments = map.props.filter((p) => !objectOf(p.kind).size && !objectOf(p.kind).health);
  const held = [...map.loot, ...map.spawns, ...ornaments].map((p) => p.at);
  for (const s of map.solids) {
    const holds = ([x, y, z]: Point) =>
      Math.abs(y - s.max[1]) < 0.15 && x > s.min[0] && x < s.max[0] && z > s.min[2] && z < s.max[2];
    if (s.object !== undefined && held.some(holds)) delete s.object;
  }
  return map;
}

export const createWorld = (map = outlawMap()): World => new World(map.solids, map.ladders);
