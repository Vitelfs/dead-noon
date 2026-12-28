import * as THREE from 'three';
import { Arena, createSign, sequence } from './Arena.ts';
import { GeometryBuilder } from '../assets/GeometryBuilder.ts';
import { paintedMaterial } from '../assets/materials.ts';
import { addBuilding, type DoorSpec, type SignSpec, TOWN } from './buildings.ts';
import * as props from './props.ts';

interface Tumbleweed {
  mesh: THREE.Mesh;
  z: number;
  speed: number;
  phase: number;
}

/** First arena: the main street of a small town, generated entirely by code. */
export class Dustfall extends Arena {
  readonly arenaId = 'dustfall';
  #doors: { pivot: THREE.Group; phase: number }[] = [];
  #blades = new THREE.Group();
  #hanging: THREE.Mesh[] = [];
  #tumbleweeds: Tumbleweed[] = [];

  constructor() {
    super({
      sky: {
        horizon: '#efc08a',
        middle: '#b9c0b4',
        zenith: '#2f7fa8',
        glow: '#ffb866',
        clouds: 0.75,
        stars: 0,
      },
      air: '#ffffff',
      sun: { direction: [0.84, 0.5, 0], color: '#ffd7a1', intensity: 3.7 },
      fill: { sky: '#c9dbe0', ground: '#c9905c', intensity: 1.7 },
      fog: { near: 45, far: 300 },
      ground: { packed: '#dcb380', street: '#cf9f6b', sand: '#c98a55', ruts: true },
    });

    const near = new GeometryBuilder();
    const signs: SignSpec[] = [];
    const doors: DoorSpec[] = [];
    for (const spec of TOWN) {
      const built = addBuilding(near, spec);
      signs.push(built.sign);
      doors.push(...built.doors);
    }
    this.#dress(near);
    this.addPainted(near, true);
    for (const sign of signs) this.add(createSign(sign));
    this.#addDoors(doors);

    const far = new GeometryBuilder();
    this.#landscape(far);
    this.addPainted(far, false);

    this.#addWindmill();
    this.#addWires();
    this.addGrass();
    this.#addTumbleweeds();
    this.own();
  }

  #dress(b: GeometryBuilder): void {
    // Kept off the line between the duelists, so nothing ever covers a target.
    props.barrel(b, [-5.6, 0, 5.3], 10);
    props.barrel(b, [-5.4, 0, 4.4], 40, 0.92);
    props.barrel(b, [-5.7, 0, -5.4], 80);
    props.crate(b, [-5.6, 0, -6.6], 14);
    props.crate(b, [-5.55, 0.82, -6.55], 40, 0.55);
    props.crate(b, [-5.5, 0, 18.4], 20, 0.95);
    props.crate(b, [-5.3, 0, 19.7], -12, 0.7);
    props.barrel(b, [5.7, 0, 12.4], 0);
    props.barrel(b, [5.3, 0, 13.2], 30, 0.9);
    props.crate(b, [6.1, 0, -10.2], 8, 0.9);
    props.barrel(b, [5.9, 0, -23.6], 0);
    props.barrel(b, [-5.7, 0, -17.2], 25);
    props.crate(b, [5.6, 0, 33], 25, 1);
    props.hitchingPost(b, [-5.35, 0, 1.9], 90);
    props.hitchingPost(b, [5.4, 0, 18], 90);
    props.hitchingPost(b, [-5.3, 0, -14.6], 90);
    props.trough(b, [5.7, 0, 9.4], 90);
    props.trough(b, [-5.4, 0, 11], 90);
    props.horse(b, [4.4, 0, 17.4], 90, '#7a4a2a', '#23160f');
    props.horse(b, [-4.3, 0, -14.2], -90, '#b99a77', '#4a3423');
    props.wagon(b, [10.4, 0, -4.8], 62);
    props.wagon(b, [5.9, 0, -33.5], 6, false);
    props.wagon(b, [-5.6, 0, 30.4], 176, false);

    // Corral and water tower in the gap that lets the sun reach the duel.
    props.fence(b, [9.2, 0, -8.6], [9.2, 0, -1.6]);
    props.fence(b, [9.2, 0, 1.6], [9.2, 0, 9]);
    props.fence(b, [9.2, 0, 9], [24, 0, 9]);
    props.fence(b, [9.2, 0, -8.6], [24, 0, -8.6]);
    props.waterTower(b, [19, 0, 6.6]);
    props.saguaro(b, [15.5, 0, -6.6], 20, 1.05);
    props.rock(b, [13, 0, 6.6], 0.6, 20);

    for (const z of [-46, -23, 22, 45]) props.telegraphPole(b, [7.1, 0, z]);
    for (const z of [-2.3, 2.3]) props.lantern(b, [-6.5, 2.72, z]);
    props.church(b, [-15, 0, -58], 16);
    const rnd = sequence(77);
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1;
      const z = -70 + rnd() * 140;
      const x = s * (24 + rnd() * 30);
      if (i % 3) props.saguaro(b, [x, 0, z], rnd() * 360, 0.8 + rnd() * 0.7);
      else props.rock(b, [x, 0, z], 0.6 + rnd() * 1.8, rnd() * 360);
    }
    for (const [x, z] of [
      [-10, 52],
      [11, 56],
      [9, -50],
      [-8, 66],
      [14, -64],
    ] as const) {
      props.saguaro(b, [x, 0, z], x * 20, 1.1);
    }
  }

  #landscape(b: GeometryBuilder): void {
    const buttes: [number, number, number, number][] = [
      [-40, -205, 34, 46],
      [36, -230, 26, 60],
      [92, -190, 40, 34],
      [-120, -170, 44, 38],
      [44, 210, 34, 50],
      [-30, 235, 27, 62],
      [-96, 190, 42, 36],
      [120, 165, 44, 40],
      [-190, -40, 48, 52],
      [-205, 60, 40, 40],
      [200, -70, 44, 36],
      [215, 50, 50, 30],
      [170, 0, 20, 24],
    ];
    buttes.forEach(([x, z, r, h], i) => props.mesa(b, [x, -2, z], r, h, i + 1));
  }

  #addDoors(specs: DoorSpec[]): void {
    specs.forEach((spec, index) => {
      const b = new GeometryBuilder();
      for (let i = 0; i < 6; i++)
        b.box(0.115, 0.95, 0.035, '#8d5a34', { at: [0.1 + i * 0.122, 0.48, 0], vary: 0.12 });
      b.box(0.78, 0.1, 0.055, spec.color, { at: [0.42, 0.1, 0] });
      b.box(0.78, 0.1, 0.055, spec.color, { at: [0.42, 0.88, 0] });
      const pivot = new THREE.Group();
      pivot.applyMatrix4(spec.matrix);
      const swing = new THREE.Group();
      const mesh = new THREE.Mesh(b.build(), paintedMaterial);
      mesh.castShadow = true;
      swing.add(mesh);
      pivot.add(swing);
      this.add(pivot);
      this.#doors.push({ pivot: swing, phase: index * 0.7 });
    });
    // Hanging shop signs that creak in the wind.
    for (const [x, z, turn] of [
      [-6.4, -9.4, 0],
      [6.4, 13, 0],
      [-6.4, 21.4, 0],
    ] as const) {
      const b = new GeometryBuilder();
      b.box(0.03, 0.42, 0.8, '#5b3a22', { at: [0, -0.4, 0] });
      b.box(0.04, 0.3, 0.66, '#d6bd86', { at: [0, -0.4, 0] });
      for (const s of [-1, 1]) b.box(0.012, 0.22, 0.012, '#2d2826', { at: [0, -0.1, s * 0.3] });
      const mesh = new THREE.Mesh(b.build(), paintedMaterial);
      mesh.position.set(x, 3.1, z);
      mesh.rotation.y = turn;
      mesh.castShadow = true;
      this.add(mesh);
      this.#hanging.push(mesh);
    }
  }

  #addWindmill(): void {
    const tower = new GeometryBuilder();
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        tower.box(0.13, 9.2, 0.13, '#6f5238', { at: [x * 0.75, 4.5, z * 0.75], rot: [z * -7, 0, x * 7] });
      }
    }
    for (let i = 0; i < 4; i++) {
      const w = 2.6 - i * 0.5;
      for (const s of [-1, 1]) {
        tower.box(w, 0.08, 0.08, '#7d5d3e', { at: [0, 1.4 + i * 2.1, (s * w) / 2] });
        tower.box(0.08, 0.08, w, '#7d5d3e', { at: [(s * w) / 2, 1.4 + i * 2.1, 0] });
      }
    }
    tower.box(1.7, 0.9, 0.04, '#a8432f', { at: [1.6, 9.1, 0] });
    tower.box(1.2, 0.07, 0.07, '#3f3a36', { at: [0.4, 9.1, 0] });
    const mesh = this.addPainted(tower, true);
    mesh.position.set(27, 0, -6);
    mesh.updateMatrix();
    const blades = new GeometryBuilder();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 360;
      const r = (a * Math.PI) / 180;
      blades.box(0.04, 1.15, 0.3, i % 7 ? '#c9bfa8' : '#a8432f', {
        at: [0, Math.cos(r) * 0.95, Math.sin(r) * 0.95],
        rot: [a, 22, 0],
        vary: 0.08,
      });
    }
    this.#blades.add(new THREE.Mesh(blades.build(), paintedMaterial));
    this.#blades.position.set(26.1, 9.1, -6);
    this.add(this.#blades);
  }

  #addWires(): void {
    const points: THREE.Vector3[] = [];
    const poles = [-46, -23, 22, 45];
    for (let i = 0; i < poles.length - 1; i++) {
      const [a, b] = [poles[i]!, poles[i + 1]!];
      for (const x of [-0.75, 0.75]) {
        for (let k = 0; k < 14; k++) {
          for (const u of [k / 14, (k + 1) / 14]) {
            const sag = (1 - (2 * u - 1) ** 2) * (b - a) * 0.03;
            points.push(new THREE.Vector3(7.1 + x, 6.85 - sag, a + (b - a) * u));
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: '#3a2c22' });
    this.add(new THREE.LineSegments(geometry, material));
  }

  #addTumbleweeds(): void {
    const geometry = props.tumbleweedGeometry();
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(geometry, paintedMaterial);
      mesh.castShadow = true;
      this.add(mesh);
      this.#tumbleweeds.push({
        mesh,
        // Lanes behind the duelists, never between them.
        z: [-19, 17, -31, 29][i]!,
        speed: 1.5 + i * 0.35,
        phase: i * 13,
      });
    }
  }

  override update(dt: number): void {
    super.update(dt);
    const t = this.time;
    const gust = Math.max(0, Math.sin(t * 0.31) + Math.sin(t * 0.83) * 0.5);
    for (const { pivot, phase } of this.#doors) {
      pivot.rotation.y = Math.sin(t * 1.9 + phase) * (0.05 + gust * 0.16);
    }
    for (const [i, sign] of this.#hanging.entries()) {
      sign.rotation.z = Math.sin(t * 2.1 + i) * (0.05 + gust * 0.14);
    }
    this.#blades.rotation.x -= dt * (0.5 + gust * 1.1);
    for (const weed of this.#tumbleweeds) {
      const span = 34;
      const x = ((t * weed.speed + weed.phase) % span) - span / 2;
      const hop = Math.abs(Math.sin(t * 2.3 + weed.phase));
      // Blown from the open lot across the street.
      weed.mesh.position.set(-x, 0.36 + hop * hop * 0.3, weed.z + Math.sin(t * 0.5 + weed.phase) * 1.2);
      weed.mesh.rotation.set(0.2, 0, t * weed.speed * 2.4);
      // Buildings stand beyond this point.
      weed.mesh.visible = Math.abs(x) < 6;
    }
  }
}
