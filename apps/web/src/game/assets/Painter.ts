import * as THREE from 'three';

type Rgb = readonly [number, number, number];
const parsed = new Map<string, Rgb>();
const scratch = new THREE.Color();

/** sRGB bytes of a CSS colour. */
export function rgb(color: string): Rgb {
  let c = parsed.get(color);
  if (!c) {
    const hex = scratch.set(color).getHex(THREE.SRGBColorSpace);
    parsed.set(color, (c = [hex >> 16, (hex >> 8) & 255, hex & 255]));
  }
  return c;
}

export const mix = (a: string, b: string, k: number): string => {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i]! - v) * k)).join(',')})`;
};

/** Repeatable noise in [0, 1). */
export function hash(x: number, y: number, seed = 0): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Smooth noise in [0, 1). */
export function noise(x: number, y: number, seed = 0): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = hash(ix, iy, seed) * (1 - u) + hash(ix + 1, iy, seed) * u;
  const bottom = hash(ix, iy + 1, seed) * (1 - u) + hash(ix + 1, iy + 1, seed) * u;
  return top * (1 - v) + bottom * v;
}

/**
 * Pixel art drawn straight into a texture. It needs no canvas, so models can also be built where
 * there is no browser. Y grows upwards, like texture coordinates.
 */
export class Painter {
  readonly data: Uint8Array;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8Array(width * height * 4).fill(255);
  }

  blend(x: number, y: number, color: string, alpha = 1): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const i = (y * this.width + x) * 4;
    const c = rgb(color);
    const k = Math.min(1, alpha);
    for (let n = 0; n < 3; n++) this.data[i + n]! += (c[n]! - this.data[i + n]!) * k;
  }

  /** Paints a rectangle pixel by pixel. The function returns a colour and its opacity. */
  fill(
    x0: number,
    y0: number,
    w: number,
    h: number,
    fn: (u: number, v: number, x: number, y: number) => readonly [string, number] | null,
  ): void {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = fn((x + 0.5) / w, (y + 0.5) / h, x, y);
        if (c) this.blend(x0 + x, y0 + y, c[0], c[1]);
      }
    }
  }

  /** `soft` is the fraction of the radius over which it fades. */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, alpha = 1, soft = 0): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d > 1) continue;
        this.blend(x, y, color, alpha * (soft ? Math.min(1, (1 - d) / soft) : 1));
      }
    }
  }

  stroke(points: readonly (readonly [number, number])[], width: number, color: string, alpha = 1): void {
    const done = new Set<number>();
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 1;
      for (let s = 0; s <= steps; s++) {
        const x = a[0] + ((b[0] - a[0]) * s) / steps;
        const y = a[1] + ((b[1] - a[1]) * s) / steps;
        const r = width / 2;
        for (let dy = Math.ceil(-r); dy <= r; dy++) {
          for (let dx = Math.ceil(-r); dx <= r; dx++) {
            const [px, py] = [Math.round(x + dx), Math.round(y + dy)];
            // Each pixel only once, or transparent strokes would darken along the way.
            if (Math.hypot(dx, dy) > r + 0.2 || done.has(py * 4096 + px)) continue;
            done.add(py * 4096 + px);
            this.blend(px, py, color, alpha);
          }
        }
      }
    }
  }

  texture(): THREE.DataTexture {
    const t = new THREE.DataTexture(this.data, this.width, this.height);
    t.colorSpace = THREE.SRGBColorSpace;
    // Visible pixels up close and no shimmer from the other side of the street.
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
}
