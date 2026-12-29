import type { LootKind, OutlawMapId, Point, Surface } from '@dead-noon/shared-types';
import type { Ladder, Solid } from './world.ts';

/** Furniture and street objects: size of the collider (width, height, depth) before turning. */
export const PROPS = {
  barrel: { size: [0.66, 0.92, 0.66], surface: 'wood', shots: true },
  crate: { size: [0.98, 1, 0.98], surface: 'wood', shots: true },
  hay: { size: [1.5, 0.8, 0.9], surface: 'hay', shots: true },
  table: { size: [1.1, 0.8, 1.1], surface: 'wood', shots: true },
  chair: { size: null, surface: 'wood', shots: false },
  trough: { size: [2.05, 0.62, 0.72], surface: 'wood', shots: true },
  hitching: { size: [2.9, 1.05, 0.16], surface: 'wood', shots: false },
  wagon: { size: [2.1, 1.6, 3.5], surface: 'wood', shots: true },
  bed: { size: [1.2, 0.6, 2.1], surface: 'wood', shots: true },
  desk: { size: [1.8, 0.82, 0.85], surface: 'wood', shots: true },
  shelf: { size: [2, 2.1, 0.45], surface: 'wood', shots: true },
  piano: { size: [1.6, 1.3, 0.7], surface: 'wood', shots: true },
  safe: { size: [1, 1.35, 0.85], surface: 'metal', shots: true },
  stove: { size: [0.66, 1, 0.66], surface: 'metal', shots: true },
  pew: { size: [2.5, 0.9, 0.5], surface: 'wood', shots: true },
  cactus: { size: [0.6, 3.2, 0.6], surface: 'hay', shots: true },
  rock: { size: [1.7, 1.15, 1.7], surface: 'stone', shots: true },
  well: { size: [1.9, 1, 1.9], surface: 'stone', shots: true },
  pole: { size: [0.26, 7, 0.26], surface: 'wood', shots: true },
  outhouse: { size: [1.4, 2.5, 1.4], surface: 'wood', shots: true },
  horse: { size: [0.7, 1.75, 2.1], surface: 'hay', shots: true },
  coffin: { size: [0.8, 0.5, 2], surface: 'wood', shots: true },
  grave: { size: [0.8, 1.05, 0.4], surface: 'stone', shots: true },
  tomb: { size: [1.2, 0.95, 2.3], surface: 'stone', shots: true },
  deadtree: { size: [0.62, 3.4, 0.62], surface: 'wood', shots: true },
  boulder: { size: [3.6, 2.5, 3.6], surface: 'stone', shots: true },
  cart: { size: [1.05, 1.05, 1.45], surface: 'metal', shots: true },
  tent: { size: [2.6, 2, 3.5], surface: 'hay', shots: true },
  lantern: { size: null, surface: 'metal', shots: false },
  // Inside the houses. Whatever has no size can be walked through.
  wardrobe: { size: [1.1, 2.05, 0.6], surface: 'wood', shots: true },
  dresser: { size: [1.1, 0.9, 0.5], surface: 'wood', shots: true },
  sofa: { size: [1.7, 0.85, 0.75], surface: 'hay', shots: true },
  armchair: { size: [0.8, 0.9, 0.75], surface: 'hay', shots: true },
  nightstand: { size: [0.45, 0.6, 0.4], surface: 'wood', shots: true },
  bookcase: { size: [1.1, 2, 0.35], surface: 'wood', shots: true },
  gunrack: { size: [1.5, 1.9, 0.35], surface: 'wood', shots: true },
  bathtub: { size: [0.85, 0.62, 1.6], surface: 'metal', shots: true },
  poker: { size: [1.3, 0.8, 1.3], surface: 'wood', shots: true },
  sacks: { size: [0.9, 0.6, 0.7], surface: 'hay', shots: true },
  cupboard: { size: [1.5, 2, 0.5], surface: 'wood', shots: true },
  clock: { size: [0.5, 2, 0.35], surface: 'wood', shots: true },
  anvil: { size: [0.7, 0.8, 0.5], surface: 'metal', shots: true },
  chest: { size: [0.9, 0.6, 0.55], surface: 'wood', shots: true },
  bunk: { size: [1.05, 1.8, 2.1], surface: 'wood', shots: true },
  lectern: { size: [0.6, 1.15, 0.5], surface: 'wood', shots: true },
  workbench: { size: [1.9, 0.9, 0.75], surface: 'wood', shots: true },
  stool: { size: null, surface: 'wood', shots: false },
  plant: { size: null, surface: 'hay', shots: false },
  candles: { size: null, surface: 'metal', shots: false },
  gold: { size: null, surface: 'metal', shots: false },
  rug: { size: null, surface: 'hay', shots: false },
  painting: { size: null, surface: 'wood', shots: false },
  poster: { size: null, surface: 'wood', shots: false },
  trophy: { size: null, surface: 'wood', shots: false },
  wheel: { size: null, surface: 'wood', shots: false },
  skull: { size: null, surface: 'wood', shots: false },
  campfire: { size: null, surface: 'wood', shots: false },
} as const satisfies Record<
  string,
  { size: readonly [number, number, number] | null; surface: Surface; shots: boolean }
>;
export type PropKind = keyof typeof PROPS;

export interface Prop {
  kind: PropKind;
  at: Point;
  /** Quarter turns for whatever is not round. */
  turn: number;
  scale: number;
}

/** A solid that the page draws as boards, steps, rails or bricks. */
export interface Piece {
  kind: 'wall' | 'floor' | 'roof' | 'step' | 'rail' | 'bars' | 'post' | 'counter' | 'fence';
  min: Point;
  max: Point;
  /** Colours of the two large sides: towards the negative and the positive end of the thin axis. */
  colors: readonly [string, string];
  brick: boolean;
}

export interface Door {
  id: number;
  hinge: Point;
  /** Horizontal unit vector along the closed leaf. */
  along: readonly [x: number, z: number];
  width: number;
  height: number;
  style: 'wood' | 'bars' | 'vault';
}

export interface Frame {
  at: Point;
  axis: 'x' | 'z';
  width: number;
  height: number;
  kind: 'window' | 'door' | 'batwing' | 'barn' | 'hole';
  color: string;
  /** Side of the axis that is outdoors; 0 between two rooms. */
  outside: number;
}

export interface SignBoard {
  text: string;
  at: Point;
  /** Horizontal unit vector towards the reader. */
  facing: readonly [x: number, z: number];
  board: string;
}

export interface Gable {
  min: Point;
  max: Point;
  /** Direction of the ridge. */
  ridge: 'x' | 'z';
  color: string;
}

export interface LootPoint {
  at: Point;
  region: string;
  kinds: readonly LootKind[];
}

export interface Spawn {
  at: Point;
  yaw: number;
}

/** Something large that is only looked at. Whatever of it can be touched has its own solids. */
export interface Landmark {
  kind: 'watertower' | 'headframe' | 'rails' | 'locomotive' | 'windmill' | 'wheels';
  at: Point;
  turn: number;
  length: number;
}

export interface OutlawMap {
  id: OutlawMapId;
  name: string;
  solids: Solid[];
  ladders: Ladder[];
  pieces: Piece[];
  props: Prop[];
  doors: Door[];
  frames: Frame[];
  signs: SignBoard[];
  gables: Gable[];
  landmarks: Landmark[];
  /** Where everybody poses before and after a match. The camera looks at it from the south. */
  stage: { x: number; z: number };
  /** Roofed volumes, for light and sound. */
  rooms: { min: Point; max: Point }[];
  loot: LootPoint[];
  spawns: Spawn[];
  bounds: { min: Point; max: Point };
}

export interface Opening {
  kind: Frame['kind'];
  /** Centre along the wall. */
  at: number;
  width?: number;
  sill?: number;
  height?: number;
  /** Hinged leaf that players open and close. */
  leaf?: Door['style'];
}

const OPENINGS: Record<Frame['kind'], { width: number; sill: number; height: number }> = {
  door: { width: 1.25, sill: 0, height: 2.35 },
  batwing: { width: 1.8, sill: 0, height: 2.5 },
  window: { width: 1.2, sill: 0.85, height: 1.4 },
  barn: { width: 3.4, sill: 0, height: 3 },
  hole: { width: 1.3, sill: 0, height: 1.9 },
};

/** Height of a storey, from floor to floor, and of the ground floor above the street. */
export const STOREY = 3.3;
export const GROUND = 0.2;
export const WALL = 0.2;
const RAIL = 1;

export interface Style {
  wall: string;
  inner: string;
  trim: string;
  brick?: boolean;
}

type Facing = 'east' | 'west' | 'south' | 'north';
const FACINGS: Record<Facing, { u: readonly [number, number]; v: readonly [number, number] }> = {
  // World direction of the façade (u) and of the way in (v).
  east: { u: [0, 1], v: [-1, 0] },
  west: { u: [0, -1], v: [1, 0] },
  south: { u: [1, 0], v: [0, -1] },
  north: { u: [-1, 0], v: [0, 1] },
};

const FLOOR_COLOR = '#8a6440';

/** Everything of a map, gathered while its buildings are laid out. */
export function emptyMap(
  id: OutlawMapId,
  name: string,
  bounds: OutlawMap['bounds'],
  stage: OutlawMap['stage'],
): OutlawMap {
  return {
    id,
    name,
    bounds,
    stage,
    landmarks: [],
    solids: [],
    ladders: [],
    pieces: [],
    props: [],
    doors: [],
    frames: [],
    signs: [],
    gables: [],
    rooms: [],
    loot: [],
    spawns: [],
  };
}

/**
 * Lays out a building in its own coordinates: u runs along the façade from its centre, v goes in
 * from the façade, y goes up. Walls, floors and stairs become both colliders and pieces to draw,
 * so what is seen and what is solid cannot drift apart.
 */
export class Plan {
  readonly #u: readonly [number, number];
  readonly #v: readonly [number, number];

  constructor(
    private readonly map: OutlawMap,
    private readonly region: string,
    facing: Facing,
    private readonly x: number,
    private readonly z: number,
    readonly width: number,
    readonly depth: number,
    readonly style: Style,
  ) {
    ({ u: this.#u, v: this.#v } = FACINGS[facing]);
  }

  point(u: number, y: number, v: number): Point {
    return [this.x + this.#u[0] * u + this.#v[0] * v, y, this.z + this.#u[1] * u + this.#v[1] * v];
  }

  #span(u0: number, u1: number, v0: number, v1: number, y0: number, y1: number) {
    const a = this.point(u0, y0, v0);
    const b = this.point(u1, y1, v1);
    return {
      min: [Math.min(a[0], b[0]), y0, Math.min(a[2], b[2])] as Point,
      max: [Math.max(a[0], b[0]), y1, Math.max(a[2], b[2])] as Point,
    };
  }

  /** A solid block, drawn as the given kind of piece. */
  block(
    kind: Piece['kind'],
    u: readonly [number, number],
    v: readonly [number, number],
    y: readonly [number, number],
    o: { colors?: readonly [string, string]; surface?: Surface; shots?: boolean; brick?: boolean } = {},
  ): void {
    const box = this.#span(u[0], u[1], v[0], v[1], y[0], y[1]);
    const color = this.style.trim;
    this.map.pieces.push({ kind, ...box, colors: o.colors ?? [color, color], brick: o.brick ?? false });
    this.map.solids.push({ ...box, surface: o.surface ?? 'wood', shots: o.shots ?? true });
  }

  /**
   * Wall along u (at a fixed v) or along v (at a fixed u), with its openings. `outside` tells on
   * which side of the fixed coordinate the street is.
   */
  wall(
    along: 'u' | 'v',
    at: number,
    span: readonly [number, number],
    y: readonly [number, number],
    openings: readonly Opening[] = [],
    outside: -1 | 0 | 1 = 0,
  ): void {
    const { wall, inner, trim, brick = false } = this.style;
    const surface: Surface = brick ? 'stone' : 'wood';
    // The fixed axis may point the other way in the world.
    const fixed = along === 'u' ? this.#v : this.#u;
    const sign = fixed[0] + fixed[1];
    const out = outside * sign;
    const colors = [out < 0 ? wall : inner, out > 0 ? wall : inner] as const;
    const put = (from: number, to: number, y0: number, y1: number) => {
      if (to - from < 0.01 || y1 - y0 < 0.01) return;
      const across = [at - WALL / 2, at + WALL / 2] as const;
      const options = { colors, surface, brick: brick && outside !== 0 };
      if (along === 'u') this.block('wall', [from, to], across, [y0, y1], options);
      else this.block('wall', across, [from, to], [y0, y1], options);
    };
    let from = span[0];
    for (const o of openings.toSorted((a, b) => a.at - b.at)) {
      const size = { ...OPENINGS[o.kind], ...o };
      const floor = y[0] + WALL;
      const [a, b] = [o.at - size.width / 2, o.at + size.width / 2];
      const bottom = floor + size.sill;
      const top = bottom + size.height;
      put(from, a, y[0], y[1]);
      put(a, b, y[0], bottom);
      put(a, b, top, y[1]);
      from = b;
      const place = (k: number, h: number) => (along === 'u' ? this.point(k, h, at) : this.point(at, h, k));
      const run = along === 'u' ? this.#u : this.#v;
      this.map.frames.push({
        at: place(o.at, bottom),
        axis: run[0] ? 'x' : 'z',
        width: size.width,
        height: size.height,
        kind: o.kind,
        color: trim,
        outside: out,
      });
      if (o.leaf) {
        const id = this.map.doors.length;
        this.map.doors.push({
          id,
          hinge: place(a, bottom),
          along: run,
          width: size.width,
          height: size.height,
          style: o.leaf,
        });
        const thin = 0.05;
        const box =
          along === 'u'
            ? this.#span(a, b, at - thin, at + thin, bottom, top)
            : this.#span(at - thin, at + thin, a, b, bottom, top);
        this.map.solids.push({
          ...box,
          surface: o.leaf === 'wood' ? 'wood' : 'metal',
          shots: o.leaf !== 'bars',
          door: id,
        });
      }
    }
    put(from, span[1], y[0], y[1]);
  }

  /** The four outer walls of a storey. Openings are given by side; sides run along v. */
  storey(
    y: readonly [number, number],
    o: {
      front?: readonly Opening[];
      back?: readonly Opening[];
      left?: readonly Opening[];
      right?: readonly Opening[];
    },
  ): void {
    const half = this.width / 2;
    const t = WALL / 2;
    this.wall('u', t, [-half, half], y, o.front, -1);
    this.wall('u', this.depth - t, [-half, half], y, o.back, 1);
    this.wall('v', -half + t, [WALL, this.depth - WALL], y, o.left, -1);
    this.wall('v', half - t, [WALL, this.depth - WALL], y, o.right, 1);
  }

  /** Floor whose top is at `top`, around an optional hole for the stairs. */
  floor(
    top: number,
    hole?: { u: readonly [number, number]; v: readonly [number, number] },
    area: { u: readonly [number, number]; v: readonly [number, number] } = {
      u: [-this.width / 2 + WALL, this.width / 2 - WALL],
      v: [WALL, this.depth - WALL],
    },
    kind: 'floor' | 'roof' = 'floor',
  ): void {
    const y = [top - (top <= GROUND ? GROUND : WALL), top] as const;
    const colors = [this.style.inner, FLOOR_COLOR] as const;
    const put = (u: readonly [number, number], v: readonly [number, number]) => {
      if (u[1] - u[0] > 0.01 && v[1] - v[0] > 0.01) this.block(kind, u, v, y, { colors });
    };
    if (!hole) return put(area.u, area.v);
    put(area.u, [area.v[0], hole.v[0]]);
    put(area.u, [hole.v[1], area.v[1]]);
    put([area.u[0], hole.u[0]], hole.v);
    put([hole.u[1], area.u[1]], hole.v);
  }

  /** Straight flight from `from` to `to` along an axis, rising from y0 to y1. */
  stairs(
    along: 'u' | 'v',
    from: number,
    to: number,
    across: readonly [number, number],
    y0: number,
    y1: number,
  ): void {
    const steps = Math.ceil((y1 - y0) / 0.3 - 0.001);
    for (let i = 0; i < steps; i++) {
      const a = from + ((to - from) * i) / steps;
      const b = from + ((to - from) * (i + 1)) / steps;
      const run = [Math.min(a, b), Math.max(a, b)] as const;
      const y = [Math.max(0, y0 - 0.01), y0 + ((y1 - y0) * (i + 1)) / steps] as const;
      const colors = [FLOOR_COLOR, FLOOR_COLOR] as const;
      if (along === 'u') this.block('step', run, across, y, { colors });
      else this.block('step', across, run, y, { colors });
    }
  }

  rail(
    along: 'u' | 'v',
    at: number,
    span: readonly [number, number],
    y: number,
    kind: 'rail' | 'bars' = 'rail',
  ) {
    const across = [at - 0.05, at + 0.05] as const;
    const height = [y, y + (kind === 'bars' ? STOREY - WALL : RAIL)] as const;
    const options = { shots: false, surface: kind === 'bars' ? ('metal' as const) : ('wood' as const) };
    if (along === 'u') this.block(kind, span, across, height, options);
    else this.block(kind, across, span, height, options);
  }

  /** Covered boardwalk along the façade, with a balcony on top when asked. */
  porch(depth: number, balcony?: { open?: 'left' | 'right' }): void {
    const half = this.width / 2;
    this.block('floor', [-half, half], [-depth, 0], [0, GROUND], { colors: [FLOOR_COLOR, FLOOR_COLOR] });
    const posts = Math.max(3, Math.round(this.width / 3.4)) + 1;
    for (let i = 0; i < posts; i++) {
      const u = -half + 0.12 + ((this.width - 0.24) * i) / (posts - 1);
      this.block('post', [u - 0.08, u + 0.08], [-depth + 0.04, -depth + 0.2], [GROUND, STOREY]);
    }
    this.block('roof', [-half, half], [-depth, 0], [STOREY, STOREY + WALL], {
      colors: [this.style.trim, FLOOR_COLOR],
    });
    if (!balcony) return;
    const y = STOREY + WALL;
    this.rail('u', -depth + 0.06, [-half, half], y);
    if (balcony.open !== 'left') this.rail('v', -half + 0.05, [-depth, 0], y);
    if (balcony.open !== 'right') this.rail('v', half - 0.05, [-depth, 0], y);
  }

  /** Flat roof, with a false front and, where people can stand, low walls around it. */
  flatRoof(top: number, front: number, edge = 0, gap?: { side: 'back'; u: readonly [number, number] }): void {
    const half = this.width / 2;
    this.floor(top, undefined, { u: [-half, half], v: [0, this.depth] }, 'roof');
    const { wall, brick = false } = this.style;
    const o = {
      colors: [wall, wall] as const,
      brick,
      surface: brick ? ('stone' as const) : ('wood' as const),
    };
    this.block('wall', [-half, half], [0, WALL], [top, top + front], o);
    if (!edge) return;
    for (const s of [-1, 1]) {
      const u = s < 0 ? ([-half, -half + WALL] as const) : ([half - WALL, half] as const);
      this.block('wall', u, [WALL, this.depth], [top, top + edge], o);
    }
    const back = [this.depth - WALL, this.depth] as const;
    const [a, b] = gap?.u ?? [half, half];
    this.block('wall', [-half, a], back, [top, top + edge], o);
    if (gap) this.block('wall', [b, half], back, [top, top + edge], o);
  }

  /** Pitched roof that nobody can walk on, over a flat ceiling. */
  gable(y: number, height: number, ridge: 'u' | 'v', color: string): void {
    const half = this.width / 2;
    this.floor(y, undefined, { u: [-half, half], v: [0, this.depth] }, 'roof');
    const box = this.#span(-half - 0.25, half + 0.25, -0.25, this.depth + 0.25, y, y + height);
    const axis = (ridge === 'u' ? this.#u : this.#v)[0] ? 'x' : 'z';
    this.map.gables.push({ ...box, ridge: axis, color });
    // Three stacked blocks are close enough for bullets.
    for (let i = 0; i < 3; i++) {
      const k = 1 - (i + 0.5) / 3;
      const y0 = y + (height * i) / 3;
      const u = ridge === 'u' ? ([-half, half] as const) : ([-half * k, half * k] as const);
      const middle = this.depth / 2;
      const v =
        ridge === 'v' ? ([0, this.depth] as const) : ([middle - middle * k, middle + middle * k] as const);
      this.map.solids.push({
        ...this.#span(u[0], u[1], v[0], v[1], y0, y0 + height / 3),
        surface: 'wood',
        shots: true,
      });
    }
  }

  /** Ladder against the outside of the back wall, up to a roof at `top`. */
  ladder(u: number, top: number): void {
    const v = this.depth;
    const box = this.#span(u - 0.35, u + 0.35, v, v + 0.55, 0, top - 0.05);
    this.map.ladders.push({ ...box, toward: [-this.#v[0], -this.#v[1]] });
  }

  prop(kind: PropKind, u: number, v: number, y: number, turn = 0, scale = 1): void {
    // Turn 0 faces the way in, whatever the direction of the building.
    const angle = Math.round((Math.atan2(this.#v[0], this.#v[1]) * 180) / Math.PI);
    putProp(this.map, kind, this.point(u, y, v), turn + angle, scale);
  }

  /** Furniture with its back to a wall of the building, or a picture that hangs from it at `y`. */
  against(kind: PropKind, side: 'front' | 'back' | 'left' | 'right', k: number, y: number): void {
    const gap = WALL + (PROPS[kind].size?.[2] ?? 0.05) / 2 + 0.025;
    const half = this.width / 2;
    if (side === 'front') this.prop(kind, k, gap, y);
    else if (side === 'back') this.prop(kind, k, this.depth - gap, y, 180);
    else if (side === 'left') this.prop(kind, -half + gap, k, y, 90);
    else this.prop(kind, half - gap, k, y, -90);
  }

  sign(text: string, y: number, v = 0): void {
    const at = this.point(0, y, v - 0.08);
    this.map.signs.push({ text, at, facing: [-this.#v[0], -this.#v[1]], board: this.style.wall });
  }

  room(y0: number, y1: number): void {
    this.map.rooms.push(this.#span(-this.width / 2, this.width / 2, 0, this.depth, y0, y1));
  }

  loot(u: number, v: number, y: number, ...kinds: LootKind[]): void {
    this.map.loot.push({ at: this.point(u, y, v), region: this.region, kinds });
  }
}

export function putProp(map: OutlawMap, kind: PropKind, at: Point, turn = 0, scale = 1): void {
  map.props.push({ kind, at, turn, scale });
  const { size, surface, shots } = PROPS[kind];
  if (!size) return;
  const sideways = Math.abs(Math.round(turn / 90)) % 2 === 1;
  const w = ((sideways ? size[2] : size[0]) * scale) / 2;
  const d = ((sideways ? size[0] : size[2]) * scale) / 2;
  map.solids.push({
    min: [at[0] - w, at[1], at[2] - d],
    max: [at[0] + w, at[1] + size[1] * scale, at[2] + d],
    surface,
    shots,
  });
}

export function putFence(
  map: OutlawMap,
  from: readonly [number, number],
  to: readonly [number, number],
  kind: 'fence' | 'bars' = 'fence',
): void {
  const min = [Math.min(from[0], to[0]) - 0.06, 0, Math.min(from[1], to[1]) - 0.06] as const;
  const max = [Math.max(from[0], to[0]) + 0.06, 1.15, Math.max(from[1], to[1]) + 0.06] as const;
  map.pieces.push({ kind, min, max, colors: ['#8b653d', '#8b653d'], brick: false });
  map.solids.push({ min, max, surface: kind === 'bars' ? 'metal' : 'wood', shots: false });
}

/** Tank on four legs that one can hide behind. */
export function putTower(map: OutlawMap, tx: number, tz: number): void {
  map.landmarks.push({ kind: 'watertower', at: [tx, 0, tz], turn: 0, length: 0 });
  for (const x of [-1.2, 1.2]) {
    for (const z of [-1.2, 1.2]) {
      map.solids.push({
        min: [tx + x - 0.16, 0, tz + z - 0.16],
        max: [tx + x + 0.16, 6, tz + z + 0.16],
        surface: 'wood',
        shots: true,
      });
    }
  }
  map.solids.push({
    min: [tx - 1.75, 6, tz - 1.75],
    max: [tx + 1.75, 9, tz + 1.75],
    surface: 'wood',
    shots: true,
  });
}

/** Invisible limits around the playable ground. */
export function closeMap(map: OutlawMap): OutlawMap {
  const { min, max } = map.bounds;
  const edge = (a: readonly [number, number], b: readonly [number, number]) =>
    map.solids.push({
      min: [a[0], -1, a[1]],
      max: [b[0], 30, b[1]],
      surface: 'stone',
      // Bullets fly out of the town.
      shots: false,
    });
  edge([min[0] - 1, min[2] - 1], [min[0], max[2] + 1]);
  edge([max[0], min[2] - 1], [max[0] + 1, max[2] + 1]);
  edge([min[0] - 1, min[2] - 1], [max[0] + 1, min[2]]);
  edge([min[0] - 1, max[2]], [max[0] + 1, max[2] + 1]);
  return map;
}
