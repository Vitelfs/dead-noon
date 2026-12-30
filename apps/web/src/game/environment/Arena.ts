import type { ArenaId, OutlawMapId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { deform, GeometryBuilder } from '../assets/GeometryBuilder.ts';
import { paintedMaterial } from '../assets/materials.ts';
import type { SignSpec } from './buildings.ts';
import * as props from './props.ts';
import { createSky, type SkyPalette } from './sky.ts';

type Vector = readonly [number, number, number];

export interface ArenaPalette {
  sky: SkyPalette;
  /** Tint of dust, smoke and blood in the air. */
  air: string;
  /** Kept square to the street, so both duelists are lit alike. */
  sun: { direction: Vector; color: string; intensity: number };
  fill: { sky: string; ground: string; intensity: number };
  fog: { near: number; far: number };
  ground: { packed: string; street: string; sand: string; ruts: boolean };
}

function noise(x: number, z: number): number {
  return (
    Math.sin(x * 0.31 + z * 0.17) * 0.5 +
    Math.sin(x * 0.83 - z * 0.61 + 2) * 0.3 +
    Math.sin(x * 2.1 + z * 1.7 + 5) * 0.2
  );
}

/** Seeded so that both players always see exactly the same town. */
export function sequence(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function groundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const rnd = sequence(42);
  c.fillStyle = '#e9e9e9';
  c.fillRect(0, 0, 512, 512);
  // Drawn at all wrapped positions so the tile has no seams.
  const dab = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        c.beginPath();
        c.ellipse(x + ox, y + oy, r, r * 0.7, 0, 0, 7);
        c.fill();
      }
    }
  };
  for (let i = 0; i < 260; i++) {
    dab(
      rnd() * 512,
      rnd() * 512,
      14 + rnd() * 46,
      `rgba(${rnd() < 0.5 ? '255,255,255' : '170,160,150'},0.07)`,
    );
  }
  for (let i = 0; i < 900; i++) {
    const v = Math.floor(120 + rnd() * 135);
    dab(rnd() * 512, rnd() * 512, 0.7 + rnd() * 1.9, `rgba(${v},${v - 6},${v - 14},0.6)`);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** `extra` is how much further than usual it is flat, on both sides of the street. */
function createGround(palette: ArenaPalette['ground'], extra: number): THREE.Mesh {
  // Denser near the street: vertices are pulled towards the centre.
  const g = new THREE.PlaneGeometry(2, 2, 150, 150);
  g.rotateX(-Math.PI / 2);
  deform(g, (p) => {
    p.x = Math.sign(p.x) * (Math.abs(p.x) * 26 + Math.abs(p.x) ** 5 * 260);
    p.z = Math.sign(p.z) * (Math.abs(p.z) * 60 + Math.abs(p.z) ** 5 * 230);
    const outside = Math.max(0, Math.abs(p.x) - 24 - extra) + Math.max(0, Math.abs(p.z) - 46);
    p.y = noise(p.x, p.z) * 0.02 + Math.min(1, outside / 40) * (noise(p.x * 0.12, p.z * 0.12) + 0.4) * 3;
    // Wheel ruts, too shallow to hide feet.
    const rut = Math.min(Math.abs(Math.abs(p.x + Math.sin(p.z * 0.07) * 0.8) - 2.7), 0.4);
    if (Math.abs(p.z) < 60) p.y -= (0.4 - rut) * 0.05;
  });
  const position = g.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const uv = new Float32Array(position.count * 2);
  const street = new THREE.Color(palette.street);
  const packed = new THREE.Color(palette.packed);
  const sand = new THREE.Color(palette.sand);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const edge = THREE.MathUtils.smoothstep(Math.abs(x), 4.5, 8.5);
    c.copy(packed)
      .lerp(street, 0.5 + noise(x, z) * 0.5)
      .lerp(sand, Math.max(edge, THREE.MathUtils.smoothstep(Math.abs(z), 40, 60)));
    const rut = Math.abs(Math.abs(x + Math.sin(z * 0.07) * 0.8) - 2.7);
    if (palette.ruts && rut < 0.35 && Math.abs(z) < 60) c.multiplyScalar(0.86);
    // Contact darkening along the building fronts.
    c.multiplyScalar(1 - 0.16 * THREE.MathUtils.smoothstep(Math.abs(x), 7.2, 9) * (Math.abs(z) < 40 ? 1 : 0));
    c.toArray(colors, i * 3);
    uv[i * 2] = x / 5;
    uv[i * 2 + 1] = z / 5;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTexture(), roughness: 1 }),
  );
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}

export function createSign(spec: SignSpec): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.height = 128;
  canvas.width = Math.round((128 * spec.width) / spec.height);
  const c = canvas.getContext('2d')!;
  const rnd = sequence(spec.text.length * 991);
  c.fillStyle = new THREE.Color(spec.board).multiplyScalar(0.5).getStyle();
  c.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,230,190'},${rnd() * 0.08})`;
    c.fillRect(rnd() * canvas.width, rnd() * 128, 30 + rnd() * 200, 1 + rnd() * 2);
  }
  c.fillStyle = 'rgba(0,0,0,0.35)';
  for (const y of [42, 85]) c.fillRect(0, y, canvas.width, 2);
  c.strokeStyle = spec.ink;
  c.lineWidth = 3;
  c.strokeRect(9, 9, canvas.width - 18, 110);
  c.font = '74px Rye';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const fit = Math.min(1, (canvas.width - 56) / c.measureText(spec.text).width);
  c.save();
  c.translate(canvas.width / 2, 68);
  c.scale(fit, 1);
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillText(spec.text, 3, 4);
  c.fillStyle = spec.ink;
  c.fillText(spec.text, 0, 0);
  c.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width, spec.height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 }),
  );
  mesh.applyMatrix4(spec.matrix);
  mesh.receiveShadow = true;
  return mesh;
}

/** What every place has: sky, ground, light and cleanup. The street itself is the same in all. */
export abstract class Arena extends THREE.Group {
  abstract readonly arenaId: ArenaId | OutlawMapId;
  readonly sun: THREE.DirectionalLight;
  readonly fog: THREE.Fog;
  readonly air: string;
  protected time = 0;
  #sky: THREE.Mesh;
  #owned: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  constructor(
    readonly palette: ArenaPalette,
    extra = 0,
  ) {
    super();
    this.sun = new THREE.DirectionalLight(palette.sun.color, palette.sun.intensity);
    this.air = palette.air;
    this.fog = new THREE.Fog(palette.sky.horizon, palette.fog.near, palette.fog.far);
    this.#sky = createSky(palette.sky, palette.sun.direction);
    this.add(this.#sky, createGround(palette.ground, extra));
    this.#addLights();
  }

  /** Call once everything is in place: records what has to be freed later. */
  protected own(): void {
    this.traverse((o) => {
      if (!(o instanceof THREE.Mesh) && !(o instanceof THREE.LineSegments)) return;
      this.#owned.push(o.geometry as THREE.BufferGeometry);
      const material = o.material as THREE.MeshStandardMaterial;
      if (material === paintedMaterial) return;
      this.#owned.push(material);
      if (material.map) this.#owned.push(material.map);
    });
  }

  protected addPainted(b: GeometryBuilder, shadows: boolean): THREE.Mesh {
    const mesh = new THREE.Mesh(b.build(), paintedMaterial);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.matrixAutoUpdate = false;
    this.add(mesh);
    return mesh;
  }

  protected addGrass(density = 1): void {
    const rnd = sequence(5);
    const count = Math.round(520 * density);
    const mesh = new THREE.InstancedMesh(props.grassGeometry(), paintedMaterial, count);
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      const s = rnd() < 0.5 ? -1 : 1;
      const street = i < count / 4;
      const x = street ? s * (4.6 + rnd() * 1.5) : s * (9 + rnd() ** 1.5 * 48);
      const z = (rnd() - 0.5) * (street ? 80 : 150);
      const size = 0.6 + rnd() * 1.2;
      matrix.compose(
        new THREE.Vector3(x, 0, z),
        rotation.setFromAxisAngle(up, rnd() * 6.3),
        new THREE.Vector3(size, size, size),
      );
      mesh.setMatrixAt(i, matrix);
    }
    mesh.receiveShadow = true;
    this.add(mesh);
  }

  #addLights(): void {
    const { fill, sun: light } = this.palette;
    this.add(new THREE.HemisphereLight(fill.sky, fill.ground, fill.intensity));
    const { sun } = this;
    sun.position
      .set(...light.direction)
      .normalize()
      .multiplyScalar(60);
    sun.castShadow = true;
    const camera = sun.shadow.camera;
    camera.left = -44;
    camera.right = 44;
    camera.top = 22;
    camera.bottom = -22;
    camera.near = 5;
    camera.far = 110;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.add(sun, sun.target);
  }

  setShadowQuality(size: number): void {
    const { shadow } = this.sun;
    this.sun.castShadow = size > 0;
    if (size === 0 || shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  update(dt: number): void {
    this.time += dt;
    (this.#sky.material as THREE.ShaderMaterial).uniforms.uTime!.value = this.time;
  }

  override dispose(): void {
    for (const resource of this.#owned) resource.dispose();
    this.sun.shadow.map?.dispose();
    this.removeFromParent();
  }
}
