import {
  type Actor,
  cooldownOf,
  GUNS,
  heldBlade,
  heldGun,
  heldId,
  isTwin,
  lookDirection,
  OUTLAW_RULES,
  reloadTimeOf,
  type World,
} from '@dead-noon/game-core';
import type { CharacterId, Cosmetics, HeldId } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ArenaPalette } from '../environment/Arena.ts';
import { type CharacterPart, characterTemplate, OUTLINE } from '../characters/buildCharacter.ts';
import type { BoneName } from '../characters/rig.ts';
import type { OutlawSettings } from '../../stores/settings.ts';
import { FABRICS } from '../assets/fabrics.ts';
import { GeometryBuilder, loft } from '../assets/GeometryBuilder.ts';
import { characterMaterial, outlineMaterial } from '../assets/materials.ts';
import { Blade, strokeOf } from './blades.ts';
import {
  DRAWS,
  type Flourish,
  type FlourishCue,
  flourishCues,
  flourishPose,
  INSPECTIONS,
} from './flourishes.ts';
import { dynamiteModel, FUSE, Gun, type Held, heldModel } from './guns.ts';
import { closeHands, gripHand, openHand, reach, supportHand } from './limbs.ts';

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const bump = (k: number) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
const STILL = 0.0001;
/** Half steps, in radians, for each metre on foot. */
export const STRIDE = 1.35;
const PACE = OUTLAW_RULES.move.walk;

/**
 * Hands and gun of the player, in a scene of their own that is drawn over the town. The space is
 * that of the eyes: +X right, +Y up and -Z ahead. It shares nothing with the body others see.
 */
export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.01, 5);
  readonly sun = new THREE.DirectionalLight('#ffdcae', 3.2);
  readonly glint = new THREE.PointLight('#fff6e0', 0, 0.6, 1.6);
  readonly fill = new THREE.HemisphereLight('#d3e0e2', '#b58a62', 2);
  /** Lit by the shot for an instant. */
  readonly flash = new THREE.PointLight('#ffb35c', 0, 3, 1.5);
  #arms: THREE.Object3D;
  #skeleton: THREE.Skeleton;
  #bones = new Map<BoneName, THREE.Bone>();
  #gun: Held;
  /** Seconds since the blade started to move. */
  #swung = 9;
  #back = false;
  #mount = new THREE.Group();
  /** The second one of a pair, in the left hand. */
  #twin: Gun | null = null;
  #twinMount = new THREE.Group();
  #twinKick = 0;
  #twinAway = 0;
  #roll: THREE.Mesh;
  #shell: THREE.Mesh;
  #stick = dynamiteModel();
  #time = 0;
  #stride = 0;
  #sway = new THREE.Vector2();
  #lastYaw = 0;
  #lastPitch = 0;
  #kick = 0;
  #kickSpeed = 0;
  #run = 0;
  #aim = 0;
  #near = 0;
  #roll01 = 0;
  #fall = 0;
  #sinceShot = 9;
  #grab = 0;
  #shade = 1;
  #finish: string;

  constructor(
    look: { character: CharacterId; cosmetics: Cosmetics },
    gun: HeldId,
    private readonly palette: ArenaPalette,
  ) {
    this.sun.color.set(palette.sun.color);
    this.fill.color.set(palette.fill.sky);
    this.fill.groundColor.set(palette.fill.ground);
    this.#finish = look.cosmetics.gun;
    this.#arms = clone(characterTemplate({ ...look.cosmetics, character: look.character }));
    const skeletons = new Set<THREE.Skeleton>();
    let own: THREE.Skeleton | null = null;
    this.#arms.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.#bones.set(o.name as BoneName, o as THREE.Bone);
      if (!(o instanceof THREE.SkinnedMesh)) return;
      skeletons.add(o.skeleton);
      own ??= o.skeleton;
      o.castShadow = o.receiveShadow = false;
      if (o.name !== OUTLINE)
        o.visible = (['gunArm', 'offArm'] as CharacterPart[]).includes(o.name as CharacterPart);
    });
    this.#skeleton = own!;
    this.#arms.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) o.skeleton = this.#skeleton;
    });
    for (const s of skeletons) if (s !== this.#skeleton) s.dispose();
    for (const side of ['R', 'L'] as const) this.#sleeve(side);
    // Shoulders below and behind the eyes; the character faces +Z and the view looks to -Z.
    this.#arms.rotation.y = Math.PI;
    this.#arms.position.set(0, -1.4, 0.12);
    this.#gun = heldModel(gun, this.#finish);
    this.#mount.add(this.#gun);
    this.#gun.cock();
    const cloth = new THREE.MeshStandardMaterial({ color: '#ece3cc', roughness: 0.95 });
    this.#roll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), cloth);
    this.#shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: '#d3a94f', metalness: 0.6, roughness: 0.35 }),
    );
    this.#roll.visible = this.#shell.visible = this.#stick.visible = false;
    this.sun.position.set(0.4, 1, 0.5);
    this.scene.add(
      this.#arms,
      this.#mount,
      this.#twinMount,
      this.#stick,
      this.#roll,
      this.#shell,
      this.sun,
      this.fill,
      this.flash,
      this.glint,
    );
  }

  #bone = (name: BoneName) => this.#bones.get(name)!;

  /** Arms end at the elbow. When they stretch, the rest of the sleeve has to be there. */
  #sleeve(side: 'R' | 'L'): void {
    let cuff: THREE.SkinnedMesh | null = null;
    this.#arms.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh && o.name === (side === 'R' ? 'gunArm' : 'offArm')) cuff = o;
    });
    if (!cuff) return;
    const { position, color } = (cuff as THREE.SkinnedMesh).geometry.attributes as Record<
      string,
      THREE.BufferAttribute
    >;
    let top = 0;
    for (let i = 1; i < position!.count; i++) if (position!.getY(i) > position!.getY(top)) top = i;
    const rim: THREE.Vector3[] = [];
    for (let i = 0; i < position!.count; i++)
      if (position!.getY(i) > position!.getY(top) - 0.02)
        rim.push(new THREE.Vector3().fromBufferAttribute(position!, i));
    const middle = new THREE.Box3().setFromPoints(rim).getCenter(new THREE.Vector3());
    const radius = Math.max(...rim.map((p) => Math.hypot(p.x - middle.x, p.z - middle.z)));
    const elbow = this.#bone(`foreArm${side}`).position.length();
    const b = new GeometryBuilder({ tile: FABRICS.shirt });
    const tone = new THREE.Color().fromBufferAttribute(color!, top);
    const rings = [-elbow - 0.03, -elbow, -elbow * 0.4, 0.7].map((y, i) => {
      const size = radius * [0.8, 1.02, 0.98, 0.85][i]!;
      return { y, rx: size, rz: size };
    });
    b.add(loft(rings, 12), tone, { smooth: 1 });
    const geometry = b.build();
    const sleeve = new THREE.Mesh(geometry, characterMaterial);
    sleeve.add(new THREE.Mesh(geometry, outlineMaterial));
    this.#sleeves.push(geometry);
    this.#bone(`upperArm${side}`).add(sleeve);
  }
  #sleeves: THREE.BufferGeometry[] = [];

  fire(left = false): void {
    this.#sinceShot = 0;
    if (left && this.#twin) {
      this.#twin.fire();
      this.#twinKick = 1;
    } else {
      this.#gun.fire();
      this.#kickSpeed += 13;
    }
    this.flash.intensity = 5;
  }

  /** End of the fuse of the stick in the hand, as it is seen in the main camera. */
  fuse(target: THREE.Camera, out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.#stick.visible) return null;
    return this.#seen(target, this.#stick.localToWorld(out.copy(FUSE)));
  }

  /** What the hand is doing with the blade for the pleasure of it, and for how many seconds. */
  #flourish: Flourish | null = null;
  #played = 0;
  /** Fingers that let go of the blade while it turns, and the one that it turns around. */
  #open = 0;
  #hook = 0;
  /** From 0 to 1 while the light runs along the steel. */
  #shine = 1;
  onFlourish: (cue: FlourishCue) => void = () => {};

  /** A closer look at the blade in hand. It only happens on this screen. */
  inspect(): void {
    const busy = (this.#flourish && this.#played < 0.4) || this.#swung < 0.3;
    if (this.#gun instanceof Blade && !busy) this.#begin(INSPECTIONS[this.#gun.model]);
  }

  /** Any of them but the last one. */
  #begin(options: readonly Flourish[] = []): void {
    const fresh = options.filter((o) => options.length === 1 || o !== this.#last);
    this.#flourish = fresh[Math.floor(Math.random() * fresh.length)] ?? null;
    this.#last = this.#flourish ?? this.#last;
    this.#played = 0;
  }
  #last: Flourish | null = null;

  /** The blade starts to move. A stab in the back is another movement. */
  swing(back: boolean): void {
    this.#flourish = null;
    this.#swung = 0;
    this.#back = back;
  }

  /** One of the hands leaves the gun for a moment to take something. */
  grab(): void {
    this.#grab = 0.001;
  }

  land(speed: number): void {
    this.#fall = Math.min(1, speed / 9);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    // Narrow windows would hide the gun.
    this.camera.fov = aspect < 1.3 ? 64 : 52;
    this.camera.updateProjectionMatrix();
  }

  /** Muzzle as seen on screen, in the space of the main camera. */
  muzzle(target: THREE.Camera, out: THREE.Vector3, left = false): THREE.Vector3 {
    return this.#seen(target, ((left && this.#twin) || this.#gun).muzzle.getWorldPosition(out));
  }

  #seen(target: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
    // The two cameras have different lenses, so the point is moved to where it is seen.
    const main = target as THREE.PerspectiveCamera;
    const k = Math.tan((main.fov * Math.PI) / 360) / Math.tan((this.camera.fov * Math.PI) / 360);
    out.x *= k;
    out.y *= k;
    return out.applyMatrix4(target.matrixWorld);
  }

  update(
    dt: number,
    a: Actor,
    { world, motion, light }: { world: World; motion: Pick<OutlawSettings, 'weaponMotion'>; light: number },
  ): void {
    this.#time += dt;
    this.#sinceShot += dt;
    const config = heldGun(a);
    const blade = heldBlade(a);
    // Anything else that the hands have to do comes first.
    if (a.toss > 0 || a.heal > 0 || a.roll > 0 || a.vault > 0 || a.climbing) this.#flourish = null;
    this.#swung += dt;
    if (this.#gun.model !== heldId(a)) {
      this.#gun.removeFromParent();
      this.#gun = heldModel(heldId(a), this.#finish);
      this.#swung = 9;
      this.#open = this.#hook = 0;
      this.#begin(blade ? DRAWS[blade.id] : []);
      this.#away.fill(0);
      this.#pace.fill(0);
      this.#mount.add(this.#gun);
      this.#gun.cock();
    }
    const pair = isTwin(a);
    if (this.#twin && (!pair || this.#twin.model !== config.id)) {
      this.#twin.removeFromParent();
      this.#twin = null;
    }
    if (pair && !this.#twin) {
      this.#twin = new Gun(config.id, config.id === 'revolver' ? this.#finish : 'default');
      this.#twinMount.add(this.#twin);
      this.#twin.cock();
      this.#twinAway = 1;
    }
    const gun = this.#gun;
    const amount = motion.weaponMotion;

    // Rooms are darker than the street.
    this.#shade += (light - this.#shade) * ease(5, dt);
    this.sun.intensity = this.palette.sun.intensity * 0.88 * Math.max(0, this.#shade * 1.6 - 0.6);
    this.fill.intensity = 0.9 + 1.2 * this.#shade;
    this.flash.intensity *= Math.exp(-28 * dt);

    // Motion
    const pace = Math.hypot(a.vx, a.vz);
    if (a.grounded) this.#stride += pace * STRIDE * dt;
    this.#run += (a.running - this.#run) * ease(9, dt);
    this.#aim += (a.aim - this.#aim) * ease(30, dt);
    this.#fall *= Math.exp(-7 * dt);
    let turn = a.yaw - this.#lastYaw;
    if (Math.abs(turn) > Math.PI) turn -= Math.sign(turn) * Math.PI * 2;
    const nod = a.pitch - this.#lastPitch;
    this.#lastYaw = a.yaw;
    this.#lastPitch = a.pitch;
    const rate = dt > STILL ? 1 / dt : 0;
    this.#sway.x += (THREE.MathUtils.clamp(turn * rate * 0.012, -0.05, 0.05) - this.#sway.x) * ease(10, dt);
    this.#sway.y += (THREE.MathUtils.clamp(nod * rate * 0.012, -0.05, 0.05) - this.#sway.y) * ease(10, dt);
    this.#kickSpeed += (-260 * this.#kick - 21 * this.#kickSpeed) * dt;
    this.#kick += this.#kickSpeed * dt;

    // Close to a wall the gun is pulled back instead of going through it.
    const [dx, dy, dz] = lookDirection(a.yaw, a.pitch);
    const room = world.raycast([a.x, a.y + a.eye, a.z], [dx, dy, dz], 2).distance;
    const length = gun.muzzle.position.z + 0.32;
    this.#near += (THREE.MathUtils.clamp((length + 0.15 - room) / 0.55, 0, 1) - this.#near) * ease(12, dt);

    const rolled = a.roll > 0 || a.vault > 0 || a.climbing ? 1 : 0;
    this.#roll01 += (rolled - this.#roll01) * ease(14, dt);

    const aim = this.#aim * (1 - this.#near);
    const hip = 1 - aim;
    const heavy = blade ? 0 : config.recoil / 0.05;
    const long = gun.long && !pair;
    const run = this.#run;
    const bob = Math.min(1, pace / PACE) * amount * (1 - aim * 0.85);
    const s = Math.sin(this.#stride);
    // The hand draws an eight: once from side to side for every two steps.
    const c = Math.cos(this.#stride * 2);
    const breath = Math.sin(this.#time * 1.5) * amount * (0.35 + 0.65 * hip);

    const place = this.#mount.position.set(
      // Aiming brings the gun closer to the middle but always under it, so nothing covers the target.
      THREE.MathUtils.lerp(pair ? 0.27 : long ? 0.17 : 0.2, pair ? 0.2 : long ? 0.085 : 0.1, aim),
      THREE.MathUtils.lerp(long ? -0.25 : -0.29, -gun.sight - (long ? 0.085 : 0.075), aim),
      THREE.MathUtils.lerp(gun.long ? -0.4 : -0.6, gun.long ? -0.37 : -0.57, aim),
    );
    const angle = this.#mount.rotation.set(0, Math.PI, 0, 'YXZ');
    angle.y += hip * 0.035 + aim * 0.05;
    angle.x -= aim * 0.03;
    place.x += s * 0.009 * bob - this.#sway.x * 0.55 * amount;
    place.y += (c - 1) * 0.0065 * bob + breath * 0.0018 - this.#fall * 0.07 * amount;
    place.y -= this.#sway.y * 0.35 * amount;
    angle.y += this.#sway.x * 0.9 * amount * (1 - aim * 0.7);
    angle.x += this.#sway.y * 0.6 * amount * (1 - aim * 0.7) + breath * 0.002;
    angle.x += c * 0.006 * bob;
    angle.z += s * 0.016 * bob + this.#sway.x * 0.8 * amount;

    // Running: across the chest for long guns, muzzle down for handguns.
    const beat = run * amount;
    // The arm pumps: ahead and up, then back and down, with the wrist a little behind it.
    const late = Math.sin(this.#stride - 0.5);
    if (long) {
      place.x += run * 0.02 + beat * s * 0.036;
      place.y += run * 0.03 + beat * (c * 0.018 - 0.01);
      place.z += beat * s * 0.018;
      angle.y += run * 0.62 + beat * late * 0.07;
      angle.x += run * 0.12 + beat * c * 0.035;
      angle.z += run * 0.16 + beat * late * 0.1;
    } else {
      place.x += run * -0.015 + beat * s * 0.022;
      place.y += run * -0.055 + beat * (s * 0.032 + c * 0.012);
      place.z -= beat * s * 0.075;
      angle.y += run * 0.16 + beat * late * 0.08;
      angle.x += run * 0.5 - beat * late * 0.22;
      angle.z += beat * late * 0.09;
    }

    // Close to a wall, or with the hands on something else.
    place.z += this.#near * 0.16;
    place.y -= this.#near * 0.06 + this.#roll01 * 0.4;
    angle.x += (long ? -0.75 : -0.65) * this.#near + this.#roll01 * 0.9;

    // Recoil, on top of the climb of the view that the simulation already has.
    place.z += this.#kick * 0.075 * Math.min(2, heavy);
    place.y += this.#kick * 0.012 * heavy;
    angle.x -= this.#kick * 0.16 * Math.min(2, heavy);

    // Bringing the gun up
    const equip = smooth(a.equip / (blade ?? config).equipTime);
    place.y -= equip * 0.32;
    angle.x += equip * 0.8;

    if (gun instanceof Gun) this.#handle(a, gun, dt);
    else this.#wield(gun, dt);
    this.#pair(a, dt);
    this.#hands(a, gun, dt, amount);
    gun.update(dt);
    this.#twin?.update(dt);
  }

  /** The left hand mirrors the right one, with a recoil and a step of its own. */
  #pair(a: Actor, dt: number): void {
    this.#twinKick *= Math.exp(-11 * dt);
    const busy = a.toss > 0 || a.heal > 0 || this.#push > 0 || this.#grab > 0 ? 1 : 0;
    this.#twinAway += (busy - this.#twinAway) * ease(busy ? 20 : 9, dt);
    const twin = this.#twin;
    if (!twin) return;
    const [from, turn] = [this.#mount.position, this.#mount.rotation];
    const kick = this.#twinKick - this.#kick * 0.9;
    const swing = Math.sin(this.#stride) * this.#run;
    this.#twinMount.position.set(-from.x, from.y - this.#twinAway * 0.5, from.z + swing * 0.12 + kick * 0.06);
    this.#twinMount.rotation.set(turn.x - kick * 0.14, Math.PI * 2 - turn.y, -turn.z, 'YXZ');
    twin.visible = this.#twinAway < 0.9;
  }

  /** Upright in the fist and leaning ahead, until it is used. */
  #wield(blade: Blade, dt: number): void {
    const place = this.#mount.position;
    const angle = this.#mount.rotation;
    this.#tilt += (0 - this.#tilt) * ease(10, dt);
    this.#shell.visible = false;
    this.#supportAt.copy(blade.support);
    this.#free += ((this.#grab > 0 ? 1 : 0) - this.#free) * ease(16, dt);
    if (this.#grab > 0) {
      this.#grab += dt / 0.4;
      if (this.#grab >= 1) this.#grab = 0;
      this.#supportAt.lerp(new THREE.Vector3(0.2, -0.12, 0.55), bump(this.#grab));
    }
    const big = blade.model === 'axe' || blade.model === 'machete' ? 1 : 0;
    place.x += 0.02;
    place.y += 0.055 - big * 0.02;
    place.z += 0.06;
    angle.x += 0.55 - big * 0.12 - this.#run * 0.35;
    angle.y += 0.28;
    angle.z += 0.1;
    this.#look(blade, dt);
    const s = strokeOf(blade.model, this.#back, this.#swung);
    if (!s) return;
    place.x += s.right;
    place.y += s.up;
    place.z -= s.ahead * 0.75;
    angle.x += s.tip;
    angle.z += s.lean;
  }

  /** How far the hand is from where it rests, and how fast it goes: three metres and three angles. */
  #away = [0, 0, 0, 0, 0, 0];
  #pace = [0, 0, 0, 0, 0, 0];

  /** The hand follows the inspection as if on a spring, so it never starts, stops or breaks off at once. */
  #look(blade: Blade, dt: number): void {
    const before = this.#played;
    this.#played += dt;
    const flourish = this.#flourish;
    const pose = flourish && flourishPose(flourish, this.#played);
    if (!pose) this.#flourish = null;
    blade.play(pose, flourish?.pivot ?? 0, dt);
    const grip = pose?.grip ?? 'firm';
    // Fingers make way for a handle that comes round, and close on it when it arrives.
    const swinging = pose && [pose.steel, pose.handle].some((k) => k > 0.08 && k < 0.92);
    const open = grip !== 'firm' ? 1 : swinging ? 0.6 : 0;
    this.#open += (open - this.#open) * ease(open ? 20 : 30, dt);
    this.#hook += ((grip === 'finger' ? 1 : 0) - this.#hook) * ease(22, dt);
    for (const cue of flourish ? flourishCues(flourish, before, this.#played) : []) {
      this.onFlourish(cue);
      const heavy = blade.model === 'axe' || blade.model === 'machete' ? 1.7 : 1;
      if (cue === 'show') this.#shine = 0;
      if (cue === 'spin') this.#pace[1]! += 0.2 * heavy;
      if (cue === 'catch') {
        this.#pace[1]! -= 0.5 * heavy;
        this.#pace[3]! += 1.1 * heavy;
      }
      if (cue === 'clack') this.#pace[3]! += 0.7;
      if (cue === 'open') this.#pace[5]! += 1.6;
    }
    // A light that runs from the guard to the point, so that the steel shines when it is shown.
    this.#shine = Math.min(1, this.#shine + dt / 0.6);
    this.glint.intensity = Math.sin(this.#shine * Math.PI) * 0.5;
    this.glint.position.set(-0.06, 0.04 + this.#shine * blade.muzzle.position.y, 0.05);
    const { position, rotation } = this.#mount;
    const rest = [position.x, position.y, position.z, rotation.x, rotation.y - Math.PI, rotation.z];
    // An attack does not wait for the hand to come back.
    const firm = this.#swung < 0.6 ? 34 : 19;
    // Small steps, because springs run away on slow computers.
    const steps = Math.ceil(dt / 0.008);
    const h = dt / Math.max(1, steps);
    for (let i = 0; i < 6; i++) {
      const goal = pose ? pose.look[i + 1]! - rest[i]! : 0;
      for (let n = 0; n < steps; n++) {
        this.#pace[i]! += ((goal - this.#away[i]!) * firm * firm - this.#pace[i]! * 1.5 * firm) * h;
        this.#away[i]! += this.#pace[i]! * h;
      }
    }
    const [x, y, z, tip, turn, lean] = this.#away as [number, number, number, number, number, number];
    position.set(position.x + x, position.y + y, position.z + z);
    rotation.set(rotation.x + tip, rotation.y + turn, rotation.z + lean);
  }

  #supportAt = new THREE.Vector3();
  #free = 0;

  /** What each kind of gun does between shots and while it is loaded. */
  #handle(a: Actor, gun: Gun, dt: number): void {
    const config = GUNS[gun.model];
    const place = this.#mount.position;
    const angle = this.#mount.rotation;
    let open = 0;
    let lever = 0;
    const at = this.#supportAt.copy(gun.support);
    this.#shell.visible = false;
    let free = 0;

    const cooldown = cooldownOf(a);
    const pair = this.#twin !== null;
    const cycle = this.#sinceShot / cooldown;
    if (config.animation === 'lever' && cycle > 0.22 && cycle < 0.85) {
      lever = bump((cycle - 0.22) / 0.63);
      place.y -= lever * 0.03;
      angle.z -= lever * 0.12;
      angle.x += lever * 0.06;
    }
    if (config.animation === 'handgun' && cycle > 0.35 && cycle < 0.8)
      angle.x -= bump((cycle - 0.35) / 0.45) * 0.08;
    if (this.#sinceShot > cooldown * 0.6 && this.#sinceShot - dt <= cooldown * 0.6) {
      gun.cock();
      this.#twin?.cock();
    }

    if (a.reload > 0) {
      // The whole load is two trips of the hand from the belt to the gun.
      const k = 1 - Math.min(1, a.reload / reloadTimeOf(a));
      const tilt = smooth(Math.min(k, 1 - k) * 6);
      this.#tilt += (tilt - this.#tilt) * ease(12, dt);
      const trip = smooth(Math.abs(Math.sin(k * Math.PI * 2)) * 1.25);
      const belt = new THREE.Vector3(0.12, -0.3, 0.02);
      const breech = {
        handgun: new THREE.Vector3(0.09, 0.09, 0.1),
        lever: new THREE.Vector3(0.09, 0.06, 0.11),
        break: new THREE.Vector3(0.05, 0.17, 0.07),
        muzzle: new THREE.Vector3(0.02, 0.1, 0.5),
      }[config.animation];
      at.copy(belt).lerp(breech, trip);
      free = 1;
      if (config.animation === 'break') open = tilt;
      if (config.animation === 'handgun') open = this.#tilt;
      this.#shell.visible = !pair && k > 0.08 && k < 0.92;
    } else this.#tilt += (0 - this.#tilt) * ease(10, dt);

    const t = this.#tilt;
    if (t > 0.01 && pair) {
      // Both go down to the belt and come back loaded.
      place.y -= t * 0.2;
      angle.x += t * 0.75;
    } else if (t > 0.01) {
      const [px, py, pz, rx, ry, rz] = {
        handgun: [-0.04, 0.03, 0.06, -0.55, -0.35, -0.55],
        lever: [-0.05, 0.02, 0.02, -0.12, -0.35, -0.75],
        break: [-0.04, 0.0, 0.02, 0.18, 0.2, -0.25],
        muzzle: [-0.06, -0.06, 0.02, -0.85, -0.15, 0],
      }[config.animation] as [number, number, number, number, number, number];
      place.x += px * t;
      place.y += py * t;
      place.z += pz * t;
      angle.x += rx * t;
      angle.y += ry * t;
      angle.z += rz * t;
    }
    gun.pose(lever, open);
    this.#twin?.pose(lever, open);

    if (this.#grab > 0) {
      this.#grab += dt / 0.4;
      if (this.#grab >= 1) this.#grab = 0;
      at.lerp(new THREE.Vector3(0.2, -0.12, 0.55), bump(this.#grab));
      free = Math.max(free, this.#grab > 0 ? 1 : 0);
    }
    this.#free += (free - this.#free) * ease(16, dt);
  }

  #tilt = 0;
  #heal = 0;

  #hands(a: Actor, gun: Held, dt: number, motion: number): void {
    this.#heal += ((a.heal > 0 ? 1 : 0) - this.#heal) * ease(10, dt);
    const heal = this.#heal;
    if (heal > 0.01) {
      // The gun goes down while one hand wraps the other forearm.
      this.#mount.position.x += heal * 0.02;
      this.#mount.position.y -= heal * 0.2;
      this.#mount.rotation.x += heal * 0.9;
    }
    const toss = a.toss > 0 ? 1 - a.toss / OUTLAW_RULES.dynamite.time : 0;
    const throwing = Math.sin(toss * Math.PI);
    this.#mount.position.y -= Math.min(1, throwing * 1.6) * 0.09;
    this.#mount.rotation.z -= throwing * 0.2;
    this.scene.updateMatrixWorld(true);
    const twin = this.#twin;
    const long = gun.long && !twin;
    const closed = long ? 38 + this.#free * 18 : 58;
    closeHands(this.#bone, 62 - this.#open * 46, closed * (1 - Math.min(1, bump(this.#push) * 1.6) * 0.85));
    // The blade turns around this one, so it stays bent while the others are out of the way.
    if (this.#open > 0.01)
      this.#bone('indexR').rotation.z = (38 - this.#open * 26 + this.#hook * 44) * (Math.PI / 180);
    const grip = gripHand(gun, this.#bone);
    if (heal > 0.01) {
      const wrist = new THREE.Vector3(0.13, -0.15, -0.4);
      grip.wrist.lerp(wrist, heal);
      grip.hand.slerp(WRAPPED, heal);
    }
    reach(this.#bone, 'R', grip.wrist, grip.hand, RIGHT_ELBOW, true);
    const support = supportHand(gun, this.#supportAt, long);
    if (long && this.#free > 0.01) {
      // A hand that carries something has its back to the player.
      const loading = supportHand(gun, this.#supportAt, false);
      support.wrist.lerp(loading.wrist, this.#free);
      support.hand.slerp(loading.hand, this.#free);
    }
    // Handguns are fired with one hand from the hip; the other joins to aim or to load.
    const joined = long ? 1 : Math.max(this.#aim, this.#free);
    if (joined < 1) support.wrist.lerp(AWAY, (1 - joined) ** 1.5);
    if (joined < 1 && this.#run > 0.05) {
      // The other arm shows up at the end of every swing.
      const swing = -Math.sin(this.#stride) * motion;
      const wrist = new THREE.Vector3(-0.27, -0.36 + swing * 0.12, -0.24 - swing * 0.16);
      support.wrist.lerp(wrist, this.#run * (1 - joined));
      support.hand.slerp(RUNNING, this.#run * (1 - joined));
    }
    if (twin && this.#twinAway < 0.98) {
      const hold = gripHand(twin, this.#bone, 'L');
      support.wrist.copy(hold.wrist);
      support.hand.copy(hold.hand);
    }
    if (this.#push > 0) {
      // A palm against whatever is in front.
      this.#push = Math.max(0, this.#push - dt / 0.42);
      const k = bump(this.#push);
      support.wrist.lerp(new THREE.Vector3(-0.1, -0.17, -0.5), k);
      support.hand.slerp(PALM, k);
    }
    const stab = this.#back && gun instanceof Blade ? strokeOf(gun.model, true, this.#swung) : null;
    if (stab) {
      // The other hand holds them still by the shoulder.
      const k = Math.min(1, Math.max(0, stab.ahead + 0.02) * 4);
      support.wrist.lerp(new THREE.Vector3(-0.17, -0.13, -0.52), k);
      support.hand.slerp(PALM, k);
    }
    this.#stick.visible = false;
    if (toss > 0) this.#toss(toss, support);
    if (heal > 0.01) {
      const turn = this.#time * 7.5;
      const wrist = new THREE.Vector3(-0.02 + Math.cos(turn) * 0.04, -0.12 + Math.sin(turn) * 0.045, -0.36);
      support.wrist.lerp(wrist, heal);
      support.hand.slerp(WINDING, heal);
    }
    reach(this.#bone, 'L', support.wrist, support.hand, LEFT_ELBOW, true);
    const palm = this.#bone('handL').localToWorld(new THREE.Vector3(-0.07, -0.13, 0));
    this.#roll.visible = heal > 0.5;
    this.#stick.position.copy(palm);
    this.#bone('handL').getWorldQuaternion(this.#stick.quaternion).multiply(ACROSS);
    this.#roll.position.copy(palm);
    this.#roll.rotation.set(0.6, 0, this.#time * 7.5);
    if (this.#shell.visible) {
      this.#shell.position.copy(palm);
      this.#shell.rotation.x = Math.PI / 2;
    }
  }

  #push = 0;
  /** The free hand pushes a door. */
  push(): void {
    this.#push = 1;
  }

  /** The left hand comes up with a lit stick, goes back over the shoulder and throws it. */
  #toss(k: number, hand: { wrist: THREE.Vector3; hand: THREE.Quaternion }): void {
    const { release, time } = OUTLAW_RULES.dynamite;
    const gone = release / time;
    const keys: [number, THREE.Vector3][] = [
      [0, new THREE.Vector3(-0.3, -0.5, -0.25)],
      [gone * 0.45, new THREE.Vector3(-0.17, -0.14, -0.4)],
      [gone * 0.78, new THREE.Vector3(-0.29, 0, -0.24)],
      [gone * 1.08, new THREE.Vector3(-0.15, -0.05, -0.47)],
      [1, new THREE.Vector3(-0.02, -0.55, -0.4)],
    ];
    const i = Math.max(
      1,
      keys.findIndex(([t]) => k <= t),
    );
    const [[t0, from], [t1, to]] = [keys[i - 1]!, keys[i]!];
    hand.wrist.lerpVectors(from, to, smooth((k - t0) / (t1 - t0)));
    hand.hand.copy(HOLDING).slerp(THROWN, smooth((k - gone * 0.75) / (gone * 0.5)));
    this.#stick.visible = k < gone;
  }

  dispose(): void {
    this.#skeleton.dispose();
    for (const g of this.#sleeves) g.dispose();
    for (const mesh of [this.#roll, this.#shell]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }
}

const RIGHT_ELBOW = new THREE.Vector3(0.6, -0.8, 0.1);
const LEFT_ELBOW = new THREE.Vector3(-0.6, -0.8, 0.1);
/** Out of the picture. */
const AWAY = new THREE.Vector3(-0.3, -0.55, -0.1);
const RUNNING = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.75, 0.25, 0.1));
const PALM = openHand(-1);
const HOLDING = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.5, 0.3, -0.35));
const THROWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.5, 0.2, -0.2));
/** From the direction of the fingers to that of what the fist closes on. */
const ACROSS = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const WINDING = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.35, -0.2, -0.95));
const WRAPPED = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.35, 0.2, 1.05));
