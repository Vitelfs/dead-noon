import { hash, noise, Painter } from './Painter.ts';

/** Part of a texture, from 0 to 1. */
export type Tile = readonly [u: number, v: number, w: number, h: number];

const SIZE = 128;
const GRID = 4;
const NAMES = [
  'plain',
  'cloth',
  'shirt',
  'stripes',
  'denim',
  'leather',
  'coat',
  'brocade',
  'poncho',
  'felt',
  'hair',
  'skin',
  'metal',
  'worn',
] as const;
export type Fabric = (typeof NAMES)[number];

const gray = (v: number) => {
  const x = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${x},${x},${x})`;
};
/** Soft creases running down and around, as cloth hangs. */
const folds = (u: number, v: number, seed: number) =>
  (noise(u * 7 + v * 2.2, v * 3.5 - u * 1.5, seed) - 0.5) * 0.3 +
  (noise(u * 18, v * 5, seed + 3) - 0.5) * 0.1;
const grain = (x: number, y: number, amount: number) => (hash(x, y) - 0.5) * amount;
/** Row of stitches along a line of the pattern. */
const stitch = (distance: number, along: number) => (distance === 0 && along % 4 < 2 ? -0.2 : 0);

/**
 * Brightness of each fabric. `u` goes from the front (0) to the back (1) of the piece, the same on
 * both sides, and `v` from bottom to top. Colour comes from the vertices.
 */
const PATTERNS: Record<Fabric, (u: number, v: number, x: number, y: number) => number> = {
  plain: () => 0.95,
  cloth: (u, v, x, y) => 0.88 + folds(u, v, 1) + grain(x, y, 0.07),
  shirt: (u, v, x, y) =>
    0.9 + folds(u, v, 2) + grain(x, y, 0.05) - (x === 5 ? 0.22 : 0) + (x < 5 ? 0.04 : 0) - stitch(x - 62, y),
  stripes: (u, v, x, y) => 0.92 + folds(u, v, 4) * 0.6 + grain(x, y, 0.06) - (x % 9 < 2 ? 0.3 : 0),
  denim: (u, v, x, y) =>
    0.82 +
    folds(u, v, 5) +
    grain(x, y, 0.16) +
    (x === 64 ? -0.22 : 0) +
    stitch(x - 67, y) +
    // Faded where the leg bends forward.
    0.16 * Math.exp(-(((v - 0.45) / 0.16) ** 2) - (u / 0.35) ** 2),
  leather: (u, v, x, y) =>
    0.82 +
    (noise(u * 14, v * 14, 7) - 0.5) * 0.24 +
    grain(x, y, 0.06) +
    (noise(u * 46, v * 5, 8) > 0.86 ? 0.13 : 0) +
    (v < 0.06 || v > 0.94 ? 0.12 : 0) +
    stitch(y - 116, x) +
    stitch(y - 11, x),
  coat: (u, v, x, y) =>
    0.85 +
    (noise(u * 10, v * 1.6, 9) - 0.5) * 0.34 +
    grain(x, y, 0.08) +
    (noise(u * 30, v * 9, 10) > 0.88 ? 0.09 : 0) +
    stitch(y - 8, x),
  brocade: (u, v, x, y) => {
    const [a, b] = [Math.abs((x % 16) - 8), Math.abs((y % 20) - 10)];
    const d = a / 8 + b / 10;
    return 0.76 + (d < 0.35 ? 0.24 : Math.abs(d - 0.78) < 0.1 ? 0.17 : 0) + folds(u, v, 11) * 0.4;
  },
  poncho: (u, v, x, y) => {
    const zigzag = Math.abs(((x + 4) % 12) - 6);
    const row = y % 42;
    const band = Math.abs(row - 14 - zigzag) < 2 || row === 4 || row === 5 || row === 30 || row === 31;
    return 0.9 + folds(u, v, 12) * 0.8 + grain(x, y, 0.12) - (band ? 0.34 : 0);
  },
  felt: (u, v, x, y) => 0.88 + (noise(u * 9, v * 9, 13) - 0.5) * 0.22 + grain(x, y, 0.07),
  hair: (u, v, x, y) =>
    0.78 + (hash(x, Math.floor(y / 22), 14) - 0.5) * 0.34 + (noise(u * 12, v * 5, 15) - 0.5) * 0.25,
  skin: (u, v, x, y) => 0.95 + (noise(u * 8, v * 8, 16) - 0.5) * 0.08 + grain(x, y, 0.02),
  metal: (u, v, x, y) => 0.9 + (noise(u * 5, v * 9, 17) - 0.5) * 0.12 + grain(x, y, 0.05),
  worn: (u, v, x, y) => {
    const patch = noise(u * 9, v * 9, 18);
    return 0.8 + folds(u, v, 19) + grain(x, y, 0.12) + (patch > 0.68 ? 0.16 : patch < 0.24 ? -0.16 : 0);
  },
};

/** Draws one pattern in a rectangle of any texture. */
export function paintFabric(p: Painter, name: Fabric, x: number, y: number, w = SIZE, h = SIZE): void {
  p.fill(x, y, w, h, (u, v) => [gray(PATTERNS[name](u, v, Math.floor(u * SIZE), Math.floor(v * SIZE))), 1]);
}

/** A border of two pixels keeps neighbours from bleeding in when the texture is reduced. */
export const tileOf = (x: number, y: number, w: number, h: number, width: number, height: number): Tile => [
  (x + 2) / width,
  (y + 2) / height,
  (w - 4) / width,
  (h - 4) / height,
];

export const FABRICS = Object.fromEntries(
  NAMES.map((name, i) => [
    name,
    tileOf((i % GRID) * SIZE, Math.floor(i / GRID) * SIZE, SIZE, SIZE, SIZE * GRID, SIZE * GRID),
  ]),
) as Record<Fabric, Tile>;

export function fabricTexture() {
  const p = new Painter(SIZE * GRID, SIZE * GRID);
  NAMES.forEach((name, i) => paintFabric(p, name, (i % GRID) * SIZE, Math.floor(i / GRID) * SIZE));
  return p.texture();
}
