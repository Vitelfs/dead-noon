import * as THREE from 'three';
import type { GeometryBuilder } from '../assets/GeometryBuilder.ts';

type Parapet = 'flat' | 'stepped' | 'arched' | 'peaked';

export interface BuildingSpec {
  /** Centre of the façade; the building faces the street from the given side. */
  side: 'left' | 'right';
  z: number;
  width: number;
  depth: number;
  height: number;
  parapet: Parapet;
  wall: string;
  trim: string;
  sign: string;
  stories: 1 | 2;
  porch: boolean;
  balcony?: boolean;
  brick?: boolean;
  door: 'panel' | 'batwing' | 'barn' | 'bars';
}

export interface SignSpec {
  text: string;
  matrix: THREE.Matrix4;
  width: number;
  height: number;
  board: string;
  ink: string;
}

export interface DoorSpec {
  matrix: THREE.Matrix4;
  color: string;
}

const FACADE_X = 8.6;
const WOOD = ['#8a6440', '#7c5836', '#93704a'];

function parapetHeight(kind: Parapet, x: number, halfWidth: number): number {
  const u = Math.abs(x) / halfWidth;
  if (kind === 'stepped') return u < 0.42 ? 1.5 : u < 0.74 ? 0.95 : 0.4;
  if (kind === 'arched') return 0.45 + Math.sqrt(Math.max(0, 1 - (u * 1.05) ** 2)) * 1.15;
  if (kind === 'peaked') return 0.3 + (1 - u) * 1.55;
  return 0.95;
}

function facadeWindow(
  b: GeometryBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  trim: string,
  lit: boolean,
) {
  b.box(w, h, 0.05, lit ? '#f0b45a' : '#22303a', { at: [x, y, 0.07], faceVary: 0.05 });
  b.box(w + 0.24, 0.13, 0.16, trim, { at: [x, y + h / 2 + 0.07, 0.1] });
  b.box(w + 0.3, 0.09, 0.22, trim, { at: [x, y - h / 2 - 0.05, 0.12] });
  for (const s of [-1, 1]) {
    b.box(0.1, h, 0.13, trim, { at: [x + s * (w / 2 + 0.05), y, 0.09] });
  }
  b.box(0.045, h, 0.09, trim, { at: [x, y, 0.08] });
  b.box(w, 0.045, 0.09, trim, { at: [x, y + h * 0.1, 0.08] });
}

export function addBuilding(b: GeometryBuilder, spec: BuildingSpec): { sign: SignSpec; doors: DoorSpec[] } {
  const { width: w, depth: d, height: h, wall, trim, stories } = spec;
  const left = spec.side === 'left';
  const base = new THREE.Matrix4()
    .makeRotationY(left ? Math.PI / 2 : -Math.PI / 2)
    .setPosition(left ? -FACADE_X : FACADE_X, 0, spec.z);
  b.transform.copy(base);
  const half = w / 2;
  const doorW = spec.door === 'barn' ? 3.4 : spec.door === 'batwing' ? 1.7 : 1.15;
  const doorH = spec.door === 'barn' ? 3.3 : 2.35;
  const floor = 0.28;

  // Core volume and gabled roof hidden behind the false front.
  b.box(w - 0.1, h, d, new THREE.Color(wall).multiplyScalar(0.72).getStyle(), {
    at: [0, h / 2, -d / 2 - 0.02],
  });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const u = (i + 0.5) / 6;
      b.box(half / 6 / Math.cos(0.36) + 0.06, 0.09, d + 0.5, '#6b4a33', {
        at: [s * (half + 0.15) * u, h + (1 - u) * half * 0.376 + 0.04, -d / 2 - 0.1],
        rot: [0, 0, s * -20.6],
        vary: 0.12,
      });
    }
    b.add(new THREE.CylinderGeometry(half * 1.01, half * 1.01, 0.04, 3), wall, {
      at: [0, h - half * 0.312, -d - 0.02],
      rot: [90, 0, 180],
      scale: [1.15, 1, 0.68],
    });
    // Side boards
    const boards = Math.floor(h / 0.34);
    for (let i = 0; i < boards; i++) {
      b.box(0.06, 0.31, d, wall, {
        at: [s * half, 0.17 + i * 0.34, -d / 2],
        rot: [0, 0, s * 3],
        vary: 0.1,
      });
    }
  }

  // Façade: individual boards, or courses of brick.
  if (spec.brick) {
    const rows = Math.ceil((h + 1.2) / 0.3);
    for (let r = 0; r < rows; r++) {
      const y = 0.15 + r * 0.3;
      const count = Math.round(w / 0.75);
      for (let i = 0; i < count; i++) {
        const x = -half + ((i + 0.5 + (r % 2 ? 0.25 : -0.25)) * w) / count;
        if (y > h + parapetHeight(spec.parapet, x, half)) continue;
        if (Math.abs(x) < doorW / 2 + 0.3 && y < doorH + floor) continue;
        b.box(w / count - 0.03, 0.27, 0.12, wall, { at: [x, y, 0], vary: 0.13 });
      }
    }
    b.box(w, h + 0.3, 0.05, new THREE.Color(wall).multiplyScalar(0.55).getStyle(), {
      at: [0, (h + 0.3) / 2, -0.03],
    });
  } else {
    const count = Math.round(w / 0.3);
    for (let i = 0; i < count; i++) {
      const x = -half + ((i + 0.5) * w) / count;
      const top = h + parapetHeight(spec.parapet, x, half);
      const from = Math.abs(x) < doorW / 2 ? doorH + floor : 0;
      b.box(w / count - 0.018, top - from, 0.09, wall, { at: [x, (top + from) / 2, 0], vary: 0.11 });
    }
    b.box(w, h, 0.04, new THREE.Color(wall).multiplyScalar(0.45).getStyle(), { at: [0, h / 2, -0.05] });
  }
  // Cornice follows the parapet
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const x = -half + ((i + 0.5) * w) / steps;
    const y = h + parapetHeight(spec.parapet, x, half);
    b.box(w / steps + 0.01, 0.14, 0.34, trim, { at: [x, y + 0.05, 0.05] });
  }
  b.box(w + 0.24, 0.16, 0.3, trim, { at: [0, h + 0.05, 0.1] });
  for (const s of [-1, 1]) b.box(0.24, h + 0.4, 0.2, trim, { at: [s * (half - 0.1), (h + 0.4) / 2, 0.05] });

  // Door
  const doors: DoorSpec[] = [];
  b.box(doorW, doorH, 0.05, '#17100c', { at: [0, floor + doorH / 2, -0.02] });
  for (const s of [-1, 1]) {
    b.box(0.14, doorH + 0.1, 0.2, trim, { at: [s * (doorW / 2 + 0.05), floor + doorH / 2, 0.08] });
  }
  b.box(doorW + 0.4, 0.18, 0.24, trim, { at: [0, floor + doorH + 0.08, 0.09] });
  if (spec.door === 'batwing') {
    b.box(doorW, 1.0, 0.02, '#e39a45', { at: [0, floor + 1.75, 0.0] });
    for (const s of [-1, 1]) {
      const matrix = new THREE.Matrix4()
        .makeRotationY(s < 0 ? 0 : Math.PI)
        .setPosition(s * (doorW / 2 - 0.02), floor + 0.55, 0.1)
        .premultiply(base);
      doors.push({ matrix, color: trim });
    }
  } else if (spec.door === 'barn') {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        b.box(0.32, doorH - 0.1, 0.07, '#5d3524', {
          at: [s * (0.18 + i * 0.335), floor + doorH / 2 - 0.05, 0.05],
          vary: 0.12,
        });
      }
      b.box(2.9, 0.16, 0.05, trim, { at: [s * 0.86, floor + doorH / 2, 0.11], rot: [0, 0, s * 58] });
      b.box(1.65, 0.16, 0.06, trim, { at: [s * 0.86, floor + 0.2, 0.11] });
      b.box(1.65, 0.16, 0.06, trim, { at: [s * 0.86, floor + doorH - 0.2, 0.11] });
    }
  } else {
    const color = spec.door === 'bars' ? '#4c3527' : '#5a3a24';
    b.box(doorW - 0.08, doorH - 0.06, 0.07, color, { at: [0, floor + doorH / 2 - 0.03, 0.04] });
    for (const y of [0.55, 1.6]) b.box(doorW - 0.42, 0.72, 0.03, '#432a1a', { at: [0, floor + y, 0.085] });
    b.add(new THREE.SphereGeometry(0.045, 6, 5), '#c9a04a', { at: [doorW / 2 - 0.2, floor + 1.1, 0.11] });
    if (spec.door === 'bars') {
      for (let i = -2; i <= 2; i++)
        b.cylinder(0.018, 0.018, 0.7, 5, '#22201f', { at: [i * 0.13, floor + 1.6, 0.13] });
    }
  }

  // Windows
  const slots = w > 9 ? [-0.36, -0.2, 0.2, 0.36] : [-0.3, 0.3];
  if (spec.door !== 'barn') {
    slots.forEach((u, i) =>
      facadeWindow(b, u * w, floor + 1.45, w > 9 ? 1.05 : 1.15, 1.35, trim, i % 3 === 1),
    );
  }
  if (stories === 2) {
    const upper = w > 9 ? [-0.36, -0.13, 0.13, 0.36] : [-0.26, 0.26];
    upper.forEach((u, i) => facadeWindow(b, u * w, 4.65, 0.95, 1.4, trim, i % 3 === 0));
  }

  // Porch
  if (spec.porch) {
    const depth = 2.3;
    const roofY = 3.25;
    const planks = Math.round(w / 0.32);
    for (let i = 0; i < planks; i++) {
      b.box(w / planks - 0.02, 0.12, depth, WOOD[i % 3]!, {
        at: [-half + ((i + 0.5) * w) / planks, floor - 0.08, depth / 2],
        vary: 0.12,
      });
    }
    b.box(w, 0.2, 0.1, '#5a3d27', { at: [0, 0.1, depth - 0.04] });
    b.box(1.7, 0.13, 0.4, WOOD[0]!, { at: [0, 0.07, depth + 0.2], vary: 0.1 });
    const posts = Math.max(3, Math.round(w / 2.6)) + 1;
    for (let i = 0; i < posts; i++) {
      const x = -half + 0.15 + ((w - 0.3) * i) / (posts - 1);
      b.box(0.15, roofY - floor, 0.15, trim, { at: [x, (roofY + floor) / 2, depth - 0.12], vary: 0.06 });
      for (const s of [-1, 1]) {
        if ((i === 0 && s < 0) || (i === posts - 1 && s > 0)) continue;
        b.box(0.52, 0.08, 0.08, trim, { at: [x + s * 0.2, roofY - 0.26, depth - 0.12], rot: [0, 0, s * 45] });
      }
      if (i < posts - 1) {
        const next = x + (w - 0.3) / (posts - 1);
        const middle = (x + next) / 2;
        if (Math.abs(middle) > 1.2) {
          b.box(next - x, 0.07, 0.09, trim, { at: [middle, floor + 0.85, depth - 0.12] });
          for (let k = 1; k < 5; k++) {
            b.box(0.045, 0.8, 0.045, trim, { at: [x + ((next - x) * k) / 5, floor + 0.44, depth - 0.12] });
          }
        }
      }
    }
    if (spec.balcony) {
      b.box(w, 0.14, depth, '#6f4e32', { at: [0, roofY + 0.05, depth / 2] });
      b.box(w, 0.08, 0.1, trim, { at: [0, roofY + 1.02, depth - 0.1] });
      const bars = Math.round(w / 0.42);
      for (let i = 0; i <= bars; i++) {
        b.box(i % 4 ? 0.05 : 0.12, 0.95, i % 4 ? 0.05 : 0.12, trim, {
          at: [-half + 0.06 + ((w - 0.12) * i) / bars, roofY + 0.55, depth - 0.1],
        });
      }
    } else {
      for (let i = 0; i < planks; i++) {
        b.box(w / planks + 0.01, 0.06, depth + 0.35, '#7a5638', {
          at: [-half + ((i + 0.5) * w) / planks, roofY + 0.24, depth / 2 + 0.05],
          rot: [10, 0, 0],
          vary: 0.16,
        });
      }
    }
  }

  const signH = 0.95;
  const signY = stories === 2 ? h + 0.32 : h - 0.1;
  const signW = Math.min(w * 0.72, spec.sign.length * 0.62 + 0.9);
  b.box(signW + 0.18, signH + 0.18, 0.1, '#3b2516', { at: [0, signY, 0.2] });
  b.transform.identity();
  return {
    doors,
    sign: {
      text: spec.sign,
      width: signW,
      height: signH,
      board: wall,
      ink: '#f0dfb4',
      matrix: new THREE.Matrix4().setPosition(0, signY, 0.26).premultiply(base),
    },
  };
}

export const TOWN: BuildingSpec[] = [
  {
    side: 'left',
    z: 0,
    width: 13.5,
    depth: 11,
    height: 6.3,
    parapet: 'stepped',
    wall: '#9c4632',
    trim: '#e2c894',
    sign: 'SALOON',
    stories: 2,
    porch: true,
    balcony: true,
    door: 'batwing',
  },
  {
    side: 'left',
    z: 13.2,
    width: 10.5,
    depth: 10,
    height: 6.6,
    parapet: 'flat',
    wall: '#5f8580',
    trim: '#e0d3ae',
    sign: 'HOTEL',
    stories: 2,
    porch: true,
    balcony: true,
    door: 'panel',
  },
  {
    side: 'left',
    z: 24,
    width: 8.4,
    depth: 9,
    height: 4.3,
    parapet: 'peaked',
    wall: '#c39446',
    trim: '#6e4326',
    sign: 'GENERAL STORE',
    stories: 1,
    porch: true,
    door: 'panel',
  },
  {
    side: 'left',
    z: 34,
    width: 7.2,
    depth: 8,
    height: 4.1,
    parapet: 'arched',
    wall: '#57504b',
    trim: '#a5947a',
    sign: 'UNDERTAKER',
    stories: 1,
    porch: false,
    door: 'panel',
  },
  {
    side: 'left',
    z: -12.2,
    width: 8,
    depth: 9,
    height: 4.4,
    parapet: 'arched',
    wall: '#80654a',
    trim: '#d9c291',
    sign: 'GUNSMITH',
    stories: 1,
    porch: true,
    door: 'panel',
  },
  {
    side: 'left',
    z: -23.4,
    width: 11,
    depth: 12,
    height: 5.2,
    parapet: 'peaked',
    wall: '#8b4530',
    trim: '#d8c39a',
    sign: 'LIVERY',
    stories: 1,
    porch: false,
    door: 'barn',
  },
  {
    side: 'left',
    z: -35,
    width: 8,
    depth: 8,
    height: 4.2,
    parapet: 'flat',
    wall: '#7f8a68',
    trim: '#ddd0a8',
    sign: 'BARBER',
    stories: 1,
    porch: true,
    door: 'panel',
  },
  {
    side: 'right',
    z: 16.4,
    width: 10,
    depth: 9,
    height: 4.5,
    parapet: 'stepped',
    wall: '#8f7048',
    trim: '#4e3826',
    sign: 'SHERIFF',
    stories: 1,
    porch: true,
    door: 'bars',
  },
  {
    side: 'right',
    z: 27.6,
    width: 8.6,
    depth: 9,
    height: 6.2,
    parapet: 'arched',
    wall: '#6b7d8c',
    trim: '#e0d5b8',
    sign: 'ASSAY OFFICE',
    stories: 2,
    porch: true,
    balcony: true,
    door: 'panel',
  },
  {
    side: 'right',
    z: -16.4,
    width: 11,
    depth: 10,
    height: 5.9,
    parapet: 'arched',
    wall: '#b87b57',
    trim: '#ead9b4',
    sign: 'BANK',
    stories: 2,
    porch: false,
    brick: true,
    door: 'panel',
  },
  {
    side: 'right',
    z: -28.2,
    width: 8.6,
    depth: 9,
    height: 4.4,
    parapet: 'stepped',
    wall: '#a56b3a',
    trim: '#e2cf9f',
    sign: 'TELEGRAPH',
    stories: 1,
    porch: true,
    door: 'panel',
  },
];
