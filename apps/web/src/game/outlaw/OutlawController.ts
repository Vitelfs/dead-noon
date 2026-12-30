import {
  ACT,
  type Actor,
  type BodyAt,
  BUTTON,
  capacityOf,
  type Command,
  createActor,
  cooldownOf,
  createWorld,
  doorCentre,
  DOORS,
  findTarget,
  firedLeft,
  gunIn,
  heldBlade,
  heldGun,
  heldId,
  isBehind,
  isTwin,
  LOADOUT_GUNS,
  MELEES,
  OUTLAW_DT,
  rankOutlaws,
  OUTLAW_RULES as RULES,
  type OutlawMap,
  outlawMap,
  recoilOf,
  reloadTimeOf,
  reserveOf,
  roundsIn,
  PANES,
  reachBody,
  spreadOf,
  stepActor,
  stepWaiting,
  supplySolid,
  type World,
  zoomOf,
} from '@dead-noon/game-core';
import {
  type BotLevel,
  type CharacterId,
  type GunId,
  type HeldId,
  MELEE_IDS,
  type OutlawEvent,
  type OutlawMatchSettings,
  type OutlawPlayer,
  type OutlawSnapshot,
  type Point,
  POSE,
  type Surface,
} from '@dead-noon/shared-types';
import * as THREE from 'three';
import { useMatch } from '../../stores/match.ts';
import { type News, type OutlawUi, outlawElements, useOutlaw } from '../../stores/outlaw.ts';
import type { Settings } from '../../stores/settings.ts';
import type { AudioSystem } from '../audio/AudioSystem.ts';
import type { GameView } from '../core/GameView.ts';
import { FpsInput } from '../input/FpsInput.ts';
import type { OutlawSession, SelfState } from '../networking/OutlawSession.ts';
import { Avatar, type AvatarState } from './Avatar.ts';
import { dynamiteModel, FUSE, lootModel, supplyModel } from './guns.ts';
import { Nametags } from './Nametags.ts';
import { ShotEffects } from './ShotEffects.ts';
import { Town } from './Town.ts';
import { STRIDE, ViewModel } from './ViewModel.ts';

/** Commands travel in pairs: half the messages, 17 ms more at worst. */
const TICKS_PER_MESSAGE = 2;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Voices of the ones who are not men of a middle voice. */
const VOICES: Partial<Record<CharacterId, number>> = {
  cowgirl: 1.28,
  soldadera: 1.2,
  widow: 1.32,
  blacksmith: 0.86,
  undertaker: 0.9,
};
/** The network rounds nothing, but shorter numbers keep the messages small. */
const round = (v: number) => Math.round(v * 1e4) / 1e4;
const v = new THREE.Vector3();
const bodyOf = ({ x, y, z, yaw, eye, pose }: AvatarState): BodyAt => ({
  x,
  y,
  z,
  yaw,
  eye,
  pose,
  speed: 0,
});

interface Sample extends AvatarState {
  t: number;
}
interface Other {
  avatar: Avatar;
  look: string;
  samples: Sample[];
  shown: AvatarState;
  alive: boolean;
  reloadClick: number;
  voice: number;
  /** Nobody complains twice in the same breath. */
  silent: number;
}

/** One match of Outlaw on this page: input, prediction, what others do, picture and sound. */
export class OutlawController {
  readonly input: FpsInput;
  #map: OutlawMap = outlawMap();
  #world: World = createWorld(this.#map);
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(62, 1, 0.05, 900);
  #town: Town | null = null;
  readonly #effects = new ShotEffects();
  #hands: ViewModel | null = null;
  #handsLook = '';

  #snapshot: OutlawSnapshot | null = null;
  #others = new Map<string, Other>();
  #castShadows = false;
  #items = new Map<number, THREE.Object3D>();
  #sticks = new Map<number, THREE.Object3D>();
  #tags = new Nametags();

  /** Prediction: the last confirmed state plus every command that the server has not seen yet. */
  #me: Actor = createActor(RULES, 0, 0, 0, 0);
  #before = { x: 0, y: 0, z: 0, eye: RULES.move.eye };
  #alive = false;
  #respawnAt = 0;
  #seq = 0;
  #pending: Command[] = [];
  #outbox: Command[] = [];
  #accumulator = 0;
  /** What a correction moved, given back little by little so that it is not seen as a jump. */
  #offset = new THREE.Vector3();

  #time = 0;
  #stride = 0;
  #bobbing = 0;
  #shake = 0;
  #dip = 0;
  #fov = 62;
  #hitAge = 9;
  #hurtAge = 9;
  #hurtFrom: { x: number; z: number } | null = null;
  #uiKey = '';
  #sinceUi = 0;
  #nextNature = 6;
  #died: { at: THREE.Vector3; age: number } | null = null;
  #lastTick = -1;
  #killId = 0;
  #settings: Settings;

  constructor(
    readonly session: OutlawSession,
    private readonly view: GameView,
    private readonly audio: AudioSystem,
    lock: () => void,
    canvas: HTMLCanvasElement,
    settings: Settings,
  ) {
    this.#settings = settings;
    this.input = new FpsInput(canvas, settings, lock);
    this.input.onInspect = () => {
      if (this.#alive && this.playing) this.#hands?.inspect();
    };
    this.input.onScores = (scores) => useOutlaw.setState({ scores });
    this.input.nextSlot = (step) => {
      const slots = [BUTTON.slot1, BUTTON.slot2, BUTTON.slot3];
      // The second place may be empty.
      const next = (from: number) => (from + step + 3) % 3;
      const to = next(this.#me.slot);
      return slots[to < 2 && !gunIn(this.#me, to) ? next(to) : to]!;
    };
    this.input.pick = (n) => {
      const choosing = this.playing && (!this.#alive || this.#snapshot?.phase === 'COUNTDOWN');
      const gun = [...LOADOUT_GUNS, ...MELEE_IDS][n - 1];
      if (!choosing || !gun) return false;
      this.chooseGun(gun);
      return true;
    };
    this.#scene.add(this.#effects, this.#tags);
    this.#effects.effects.gore.floor = (x, y, z) => this.#world.floor(x, z, 0.02, y + 0.05);
    this.configure(settings);
    session.onSnapshot = (s) => this.#receive(s);
    session.onSelf = (s) => this.#reconcile(s);
    session.onEvent = (e) => this.#event(e);
    session.onStatus = (connection) => useOutlaw.setState({ connection });
    useOutlaw.setState({
      ui: null,
      connection: 'connected',
      kills: [],
      nemesis: null,
      note: null,
      scores: false,
    });
    audio.setMusic('theme');
    audio.prepareShots();
  }

  #disposed = false;
  /** Builds the town that the room chose. Until then the page shows that it is on the way. */
  #enter({ map, size }: OutlawMatchSettings): void {
    this.#town?.dispose();
    for (const model of this.#items.values()) model.removeFromParent();
    this.#items.clear();
    this.#sticks.clear();
    this.#supply?.model.removeFromParent();
    this.#supply = null;
    this.audio.ground = map === 'dustfall' || map === 'redmesa' ? 'sand' : 'earth';
    this.#map = outlawMap(map, size);
    this.#world = createWorld(this.#map);
    const town = (this.#town = new Town(this.#map));
    town.onKnock = (door, open, strength) => {
      const [x, y, z] = doorCentre(door, open);
      this.audio.from({ x, y, z }, 2.5, () =>
        door.style === 'wood' ? this.audio.knock(open, strength) : this.audio.clank(),
      );
    };
    town.setShadowQuality(this.view.shadows);
    this.#effects.tidy();
    this.#effects.effects.light.set(town.palette.air);
    this.#scene.fog = town.fog;
    this.#scene.add(town);
    this.#hands?.dispose();
    this.#hands = null;
    this.#handsLook = '';
    void this.#open(town);
  }

  /** Compiles everything before the first picture, so that the match does not start with a stutter. */
  async #open(town: Town): Promise<void> {
    await this.view.renderer.compileAsync(this.#scene, this.#camera).catch(() => {});
    if (this.#disposed || town !== this.#town) return;
    this.view.takeOver = this;
    const { clientWidth, clientHeight } = this.view.renderer.domElement;
    this.resize(clientWidth, clientHeight);
  }

  configure(settings: Settings): void {
    this.#settings = settings;
    this.input.configure(settings);
    this.#town?.setShadowQuality(this.view.shadows);
    this.#effects.effects.gore.enabled = settings.gore;
    const { clientWidth, clientHeight } = this.view.renderer.domElement;
    this.resize(clientWidth, clientHeight);
  }

  resize(width: number, height: number): void {
    if (!width || !height) return;
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#hands?.resize(width / height);
    this.#effects.effects.setViewport(height * this.view.renderer.getPixelRatio());
  }

  /** Whether the mouse should be captured now. */
  get playing(): boolean {
    const phase = this.#snapshot?.phase;
    return phase === 'PLAYING' || phase === 'COUNTDOWN' || phase === 'ROUND_END';
  }

  get #menuOpen(): boolean {
    return useMatch.getState().settingsOpen;
  }

  // ---------------------------------------------------------------- network

  #reconcile({ lastSeq, respawnAt, actor }: SelfState): void {
    const born = !this.#alive && respawnAt === 0;
    this.#respawnAt = respawnAt;
    this.#alive = respawnAt === 0;
    if (!this.#alive) {
      this.#pending = [];
      this.#outbox = [];
      this.#me = actor;
      return;
    }
    if (born) {
      this.#pending = [];
      this.#outbox = [];
      this.input.yaw = actor.yaw;
      this.input.pitch = 0;
      this.#died = null;
      this.#offset.set(0, 0, 0);
      this.#me = actor;
      // What was pressed while lying there belongs to the life before.
      this.input.forget();
      this.#cycle = null;
      this.#remember();
      useOutlaw.setState({ nemesis: null });
      return;
    }
    this.#pending = this.#pending.filter((c) => c.seq > lastSeq);
    const shown = v.set(this.#me.x, this.#me.y, this.#me.z);
    for (const command of this.#pending) this.#simulate(actor, command);
    shown.x -= actor.x;
    shown.y -= actor.y;
    shown.z -= actor.z;
    const error = shown.length();
    if (error > 1e-6) {
      // Further than this it was not a mistake but a new place.
      if (error < 2) this.#offset.add(shown);
      else this.#offset.set(0, 0, 0);
      this.#before.x -= shown.x;
      this.#before.y -= shown.y;
      this.#before.z -= shown.z;
    }
    this.#me = actor;
  }

  #simulate(a: Actor, command: Command): number {
    if (this.#snapshot?.phase !== 'PLAYING') {
      stepWaiting(a, command, this.#world, RULES);
      return 0;
    }
    const acts = stepActor(a, command, this.#world, RULES);
    if (acts & ACT.shot) recoilOf(a);
    return acts;
  }

  #receive(s: OutlawSnapshot): void {
    const before = this.#snapshot;
    if (before?.settings.map !== s.settings.map || before.settings.size !== s.settings.size)
      this.#enter(s.settings);
    this.#snapshot = s;
    this.#syncDoors(s.doors, before === null || s.phase === 'COUNTDOWN');
    this.#syncBroken(s.broken);
    this.#syncItems(s);
    this.#syncSupply(s);
    for (const p of s.players) this.#syncPlayer(p, s.time);
    for (const [id, other] of this.#others) {
      if (s.players.some((p) => p.id === id)) continue;
      other.avatar.dispose();
      this.#others.delete(id);
    }
    if (before?.phase !== s.phase) this.#phase(s, before?.phase);
    this.#publish();
  }

  #phase(s: OutlawSnapshot, from: OutlawSnapshot['phase'] | undefined): void {
    const { audio } = this;
    this.input.enabled = this.playing && !this.#menuOpen;
    if (s.phase === 'COUNTDOWN' || (s.phase === 'PLAYING' && from !== 'COUNTDOWN')) {
      audio.setMusic(null);
      useOutlaw.setState({ kills: [], nemesis: null });
      this.#effects.tidy();
      for (const o of this.#others.values()) if (!o.avatar.alive) o.avatar.revive();
    }
    if (s.phase === 'PLAYING' && from) audio.bell(0);
    if (s.phase !== 'PLAYING') useOutlaw.setState({ news: null });
    if (s.phase === 'ENDED' || s.phase === 'LOBBY') {
      for (const o of this.#others.values()) if (!o.avatar.alive) o.avatar.revive();
      this.#died = null;
      this.#alive = false;
      if (document.pointerLockElement) document.exitPointerLock();
      useOutlaw.setState({ scores: false });
      audio.setMusic('theme');
    }
    if (s.phase === 'ROUND_END' || s.phase === 'ENDED') {
      const team = s.players.find((p) => p.id === this.session.localId)?.team;
      const won = s.winnerId === this.session.localId || (s.winnerTeam > 0 && s.winnerTeam === team);
      if (won) audio.victory();
      else audio.defeat();
    }
  }

  #syncDoors(doors: number, first: boolean): void {
    const changed = this.#world.doors ^ doors;
    this.#world.doors = doors;
    if (!changed || first) return;
    for (const door of this.#map.doors) {
      if (!(changed & (1 << door.id))) continue;
      const open = this.#world.isOpen(door.id);
      const [x, y, z] = doorCentre(door, open);
      this.audio.from({ x, y, z }, 2.5, () =>
        door.style === 'wood' ? this.audio.door(open) : this.audio.clank(),
      );
      this.#pushDoor({ x, y, z });
    }
  }

  #syncBroken(ids: readonly number[]): void {
    const { broken } = this.#world;
    if (ids.length === broken.size && ids.every((id) => broken.has(id))) return;
    broken.clear();
    for (const id of ids) broken.add(id);
    this.#town?.setBroken(broken);
  }

  /** The crate that is on its way or already there. */
  #supply: { id: number; model: THREE.Group; age: number; puff: number } | null = null;

  #syncSupply(s: OutlawSnapshot): void {
    const crate = s.supplies[0];
    if (this.#supply && this.#supply.id !== crate?.id) {
      this.#supply.model.removeFromParent();
      this.#supply = null;
    }
    // In the way of people from the moment that the server puts it there.
    this.#world.extra = crate && s.time >= crate.landsAt ? supplySolid(crate) : null;
    if (!crate || this.#supply) return;
    const model = supplyModel();
    model.position.set(crate.x, crate.y, crate.z);
    model.visible = false;
    this.#supply = { id: crate.id, model, age: s.time > crate.landsAt ? 9 : 0, puff: 0 };
    this.#scene.add(model);
  }

  /** Red smoke while it is expected, the fall, and the lid that gives in to whoever is on it. */
  #moveSupply(dt: number): void {
    const crate = this.#snapshot?.supplies[0];
    if (!crate || !this.#supply || !this.playing) return;
    const { model } = this.#supply;
    const left = (crate.landsAt - this.session.clock.now()) / 1000;
    if ((this.#supply.puff -= dt) <= 0) {
      this.#supply.puff = left > 0 ? 0.07 : 0.3;
      this.#effects.signal(v.set(crate.x + (left > 0 ? 0 : 0.6), crate.y + 0.1, crate.z).clone());
    }
    model.visible = left < 0.7;
    if (!model.visible) return;
    const fall = Math.max(0, left);
    model.position.y = crate.y + 4.9 * ((0.7 + 0.35) ** 2 - (0.7 + 0.35 - fall) ** 2) * 1.6;
    if (fall === 0 && this.#supply.age === 0) {
      this.#supply.age = 1;
      const at = model.position.clone();
      this.#effects.scuff(at, 3);
      this.audio.from(at, 9, () => {
        this.audio.shatter();
        this.audio.knock(true, 1);
      });
    }
    const before = this.#pried;
    this.#pried = crate.progress;
    const lid = model.children[1]!;
    lid.rotation.x = -crate.progress * 0.55 - (crate.by ? Math.abs(Math.sin(this.#time * 9)) * 0.06 : 0);
    if (crate.by && Math.floor(before * 5) < Math.floor(crate.progress * 5 + 1e-6))
      this.audio.from(model.position, 3, () => this.audio.pry());
  }
  #pried = 0;

  /** Whoever is at the door is who moved it. */
  #pushDoor(at: { x: number; y: number; z: number }): void {
    const reach = (p: { x: number; y: number; z: number }) =>
      Math.abs(p.y + 1 - at.y) < 1.6 ? Math.hypot(p.x - at.x, p.z - at.z) : 9;
    let [closest, who]: [number, Other | null] = [this.#alive ? reach(this.#me) : 9, null];
    for (const [id, o] of this.#others) {
      if (!o.alive || id === this.session.localId || reach(o.shown) >= closest) continue;
      [closest, who] = [reach(o.shown), o];
    }
    if (closest > 2.4) return;
    if (who) who.avatar.reachOut();
    else this.#hands?.push();
  }

  #syncItems(s: OutlawSnapshot): void {
    for (const item of s.items) {
      if (this.#items.has(item.id)) continue;
      const model = lootModel(item);
      model.position.set(item.x, item.y, item.z);
      // The same for everyone, and different for each item.
      model.rotation.y = item.id * 2.4;
      this.#items.set(item.id, model);
      this.#scene.add(model);
    }
    for (const [id, model] of this.#items) {
      if (s.items.some((i) => i.id === id)) continue;
      model.removeFromParent();
      this.#items.delete(id);
    }
  }

  #syncPlayer(p: OutlawPlayer, t: number): void {
    const look = `${p.character}/${p.team}/${JSON.stringify(p.cosmetics)}`;
    let other = this.#others.get(p.id);
    if (other?.look !== look) {
      other?.avatar.dispose();
      const avatar = new Avatar(p);
      avatar.setTeam(p.team);
      avatar.floor = (x, y, z) => this.#world.floor(x, z, 0.1, y);
      other = {
        avatar,
        look,
        samples: [],
        shown: { ...p },
        alive: true,
        reloadClick: 0,
        voice: 1,
        silent: 0,
      };
      other.voice = VOICES[p.character] ?? 0.94 + (p.character.length % 4) * 0.04;
      this.#others.set(p.id, other);
      this.#scene.add(avatar);
      const { shown } = other;
      avatar.onStep = (weight) => this.#footstep(shown, weight, p.id === this.session.localId);
    }
    if (p.alive !== other.alive) {
      other.alive = p.alive;
      // Whoever comes back does not walk there from where they fell.
      other.samples = [];
      if (p.alive && !other.avatar.alive) other.avatar.revive();
    }
    if (!p.alive) return;
    const { x, y, z, yaw, pitch, eye, gun, pose } = p;
    other.samples.push({ t, x, y, z, yaw, pitch, eye, gun, pose });
    if (other.samples.length > 30) other.samples.shift();
  }

  // ---------------------------------------------------------------- events

  #event(e: OutlawEvent): void {
    const { audio } = this;
    const mine = 'to' in e || ('playerId' in e && e.playerId === this.session.localId);
    switch (e.type) {
      case 'SHOT':
        return this.#shot(e, mine);
      case 'HIT':
        this.#hitAge = 0;
        if (outlawElements.hitmarker) outlawElements.hitmarker.dataset.killed = String(e.killed);
        if (this.#settings.outlaw.hitFeedback) audio.confirm(e.killed, e.zone === 'head');
        return;
      case 'HURT':
        this.#hurtAge = 0;
        this.#hurtFrom = e;
        this.#shake = Math.min(1, this.#shake + 0.35 + e.damage / 90);
        audio.hurt();
        this.#complain(this.#others.get(this.session.localId), 0.4);
        return;
      case 'SWING':
        // The own hands did it before asking.
        if (!mine) {
          const other = this.#others.get(e.playerId);
          other?.avatar.swing(e.back);
          if (other) audio.from(other.shown, 3, () => audio.swing(e.tool));
        }
        return;
      case 'STRIKE': {
        const at = new THREE.Vector3(...e.impact.at);
        const { surface } = e.impact;
        const from = mine ? this.#camera.position : (this.#others.get(e.playerId)?.shown ?? at);
        const direction = v
          .set(at.x - from.x, 0, at.z - from.z)
          .normalize()
          .clone();
        this.#effects.impact(e.impact, direction);
        const { back } = this.#stab;
        audio.from(at, 3, () =>
          surface === 'body' ? audio.cut(mine && back) : surface === 'none' ? undefined : audio.chop(surface),
        );
        if (surface === 'body') this.#struck(at);
        else if (mine) this.#shake = Math.min(1, this.#shake + 0.2);
        return;
      }
      case 'WANTED': {
        const who = this.#snapshot?.players.find((p) => p.id === e.playerId);
        if (!who) return;
        audio.wanted();
        this.#report({ kind: 'wanted', name: who.name, mine, bounty: e.bounty });
        return;
      }
      case 'SUPPLY':
        if (e.state === 'coming') {
          audio.announce();
          this.#report({ kind: 'supply', name: '', mine: false, rare: false });
        } else {
          const at = this.#supply?.model.position ?? this.#camera.position;
          audio.from(at, 6, () => audio.shatter());
          this.#effects.shatter(
            [at.x - 0.45, at.y, at.z - 0.3],
            [at.x + 0.45, at.y + 0.5, at.z + 0.3],
            'wood',
          );
          const name = this.#snapshot?.players.find((p) => p.id === e.playerId)?.name ?? '';
          this.#report({ kind: 'opened', name, mine, rare: e.rare });
        }
        return;
      case 'KILL':
        return this.#killed(e);
      case 'BLAST':
        return this.#blast(e);
      case 'BREAK': {
        const solid = this.#solidOf(e.object);
        if (!solid) return;
        const { min, max, surface } = solid;
        this.#effects.shatter(min, max, surface);
        const at = { x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2, z: (min[2] + max[2]) / 2 };
        audio.from(at, 5, () => (surface === 'glass' ? audio.glass() : audio.shatter()));
        return;
      }
      case 'PICKUP':
        this.#hands?.grab();
        audio.pickup(e.kind);
        return;
      case 'REFUSED':
        audio.click(0, 900);
        this.#say(
          {
            full: 'Você não consegue levar mais',
            'last-gun': 'É a sua única arma',
            blade: 'A arma branca fica com você',
            blocked: 'Tem alguém na porta',
          }[e.reason],
        );
        return;
      case 'NOISE': {
        const [x, y, z] = e.at;
        const me = this.#me;
        // The one who made it already heard it from their own hands.
        if (e.sound === 'pickup' && Math.hypot(x - me.x, z - me.z) < 2.6) return;
        audio.from({ x, y, z }, 2, () => (e.sound === 'drop' ? audio.clank() : audio.leather()));
      }
    }
  }

  /** Where a breakable thing stands, so that its pieces come from there. */
  #solidOf(id: number): { min: Point; max: Point; surface: Surface } | undefined {
    const door = this.#map.doors.find((d) => DOORS + d.id === id);
    if (door) {
      const [x, y, z] = doorCentre(door, (this.#world.doors & (1 << door.id)) !== 0);
      const [w, d] = door.along[0] ? [door.width / 2, 0.06] : [0.06, door.width / 2];
      const surface = door.style === 'wood' ? 'wood' : 'metal';
      return { min: [x - w, door.hinge[1], z - d], max: [x + w, y + door.height / 2, z + d], surface };
    }
    const pane = this.#map.panes[id - PANES];
    if (!pane) return this.#map.solids.find((s) => s.object === id);
    const [x, y, z] = pane.at;
    const [w, d] = pane.axis === 'x' ? [pane.width / 2, 0.05] : [0.05, pane.width / 2];
    return { min: [x - w, y, z - d], max: [x + w, y + pane.height, z + d], surface: 'glass' };
  }

  #complain(who: Other | undefined, gain: number): void {
    if (!who || this.#time < who.silent) return;
    who.silent = this.#time + 0.7;
    this.audio.pain(who.voice, gain);
  }

  /** Whoever stands where a body was hit shows and says so. */
  #struck(at: THREE.Vector3): void {
    for (const [id, o] of this.#others) {
      if (!o.alive || id === this.session.localId) continue;
      if (Math.hypot(o.shown.x - at.x, o.shown.z - at.z) > 1 || Math.abs(o.shown.y + 1 - at.y) > 1.6)
        continue;
      o.avatar.flinch();
      this.audio.from(o.shown, 3.4, () => this.#complain(o, 0.6));
      return;
    }
  }

  /** News for the whole town, on the top of the screen. */
  #report(
    news: Omit<Extract<News, { kind: 'wanted' }>, 'id'> | Omit<Extract<News, { rare: boolean }>, 'id'>,
  ): void {
    useOutlaw.setState({ news: { ...news, id: performance.now() } });
  }

  #say(text: string): void {
    useOutlaw.setState({ note: { id: performance.now(), text } });
  }

  #shot(e: Extract<OutlawEvent, { type: 'SHOT' }>, mine: boolean): void {
    const { audio } = this;
    const other = this.#others.get(e.playerId);
    const from = new THREE.Vector3(...e.from);
    const muzzle = new THREE.Vector3();
    if (mine) {
      if (!this.#hands) return;
      this.#hands.muzzle(this.#camera, muzzle, e.left);
    } else {
      other?.avatar.fire(e.left);
      if (other) other.avatar.gunOf(e.left).muzzle.getWorldPosition(muzzle);
      else muzzle.copy(from);
      const first = v
        .set(...e.impacts[0]!.at)
        .sub(from)
        .normalize()
        .clone();
      this.#effects.muzzle(e.gun, muzzle, first, this.#camera);
      const distance = muzzle.distanceTo(this.#camera.position);
      audio.from(from, 9, () => audio.report(e.gun, distance));
    }
    let passed = false;
    let struck = 0;
    let drawn = 0;
    for (const [i, impact] of e.impacts.entries()) {
      const at = new THREE.Vector3(...impact.at);
      const direction = at.clone().sub(from).normalize();
      // Point blank there is nothing to see fly, and what was gone through is not where it ended.
      if (!impact.through && drawn++ < 5 && at.distanceTo(muzzle) > 2.5) this.#effects.tracer(muzzle, at);
      this.#effects.impact(impact, direction);
      if (impact.surface === 'body') {
        if (struck++ === 0) {
          audio.from(at, 3, () => audio.impact(true));
          this.#struck(at);
        }
      } else if (impact.surface !== 'none' && i < 3) {
        const { surface } = impact;
        audio.from(at, 2.2, () => audio.strike(surface));
      }
      if (mine || passed || impact.through) continue;
      // Close to the ear, without having hit.
      const ear = this.#camera.position;
      const along = ear.clone().sub(from).dot(direction);
      if (along < 2 || along > from.distanceTo(at)) continue;
      if (from.clone().addScaledVector(direction, along).distanceTo(ear) > 1.8) continue;
      passed = true;
      audio.whiz();
    }
  }

  #killed(e: Extract<OutlawEvent, { type: 'KILL' }>): void {
    const { localId } = this.session;
    const who = (id: string) => this.#snapshot?.players.find((p) => p.id === id);
    const [killer, dead] = [who(e.killerId), who(e.victimId)];
    const alone = e.killerId === e.victimId;
    const victim = this.#others.get(e.victimId);
    const direction = new THREE.Vector3(...e.direction);
    if (victim) {
      const own = e.victimId === localId;
      const { avatar, shown } = victim;
      if (own) {
        const { x, y, z, yaw } = this.#me;
        Object.assign(shown, { x, y, z, yaw });
      }
      avatar.position.set(shown.x, shown.y, shown.z);
      avatar.rotation.y = shown.yaw + Math.PI;
      avatar.visible = true;
      const blown = e.gun === 'dynamite' || e.gun === 'keg';
      avatar.die(direction, blown ? this.#thrown(shown, direction) : null);
      const at = avatar.position.clone();
      const { gore } = this.#effects.effects;
      avatar.sever(e.severed, direction, gore);
      this.#effects.scuff(at, 1.5);
      if (gore.enabled) {
        const chest = at.clone().setY(at.y + shown.eye * 0.75);
        gore.spray(chest, direction, blown ? 3 : e.backstab ? 2 : 1.2);
        gore.pool(at, e.severed.length ? 0.85 : 0.6);
        if (e.severed.length) this.audio.from(at, 3, () => this.audio.gore(e.severed.length > 1));
      }
      this.audio.from(at, 3, () => this.audio.bodyFall());
      victim.silent = 0;
      // A shot in the head leaves no time for it.
      if (!e.headshot) this.audio.from(at, 4, () => this.#complain(victim, 0.8));
      if (own) {
        this.#died = { at: avatar.position, age: 0 };
        useOutlaw.setState({
          nemesis: {
            name: killer?.name ?? '',
            gun: e.gun,
            headshot: e.headshot,
            backstab: e.backstab,
            self: alone,
          },
        });
      }
    }
    if (e.bounty && e.killerId === localId)
      this.#say(`Recompensa recebida: ${e.bounty} ${e.bounty > 1 ? 'pontos' : 'ponto'} a mais`);
    const line = {
      id: ++this.#killId,
      killer: killer?.name ?? '',
      victim: dead?.name ?? '',
      killerTeam: killer?.team ?? 0,
      victimTeam: dead?.team ?? 0,
      alone,
      gun: e.gun,
      headshot: e.headshot,
      pierced: e.pierced,
      backstab: e.backstab,
      bounty: e.bounty,
      mine: e.killerId === localId || e.victimId === localId,
      at: performance.now(),
    };
    useOutlaw.setState(({ kills }) => ({ kills: [...kills.slice(-4), line] }));
  }

  /** Speed that a blast gives to a body, without sending it through a wall. */
  #thrown(from: { x: number; y: number; z: number }, direction: THREE.Vector3): THREE.Vector3 {
    const flat = Math.hypot(direction.x, direction.z) || 1;
    const d: Point = [direction.x / flat, 0, direction.z / flat];
    const room = this.#world.raycast([from.x, from.y + 0.7, from.z], d, 6).distance - 0.5;
    // It is in the air for a little less than a second.
    const speed = Math.max(0, Math.min(5.5, room / 0.85));
    return new THREE.Vector3(d[0] * speed, 5.2, d[2] * speed);
  }

  #blast(e: Extract<OutlawEvent, { type: 'BLAST' }>): void {
    const at = new THREE.Vector3(...e.at);
    this.#effects.blast(at, this.#world.floor(at.x, at.z, 0.1, at.y + 0.2));
    const distance = at.distanceTo(this.#camera.position);
    this.audio.from(at, 16, () => this.audio.explosion(distance));
    this.#shake = Math.min(1.6, this.#shake + 2.4 / (1 + (distance / 6) ** 2));
  }

  /** Sticks move a little behind the server and then straight to where they are: they are never still. */
  #moveSticks(dt: number): void {
    const list = this.playing ? (this.#snapshot?.sticks ?? []) : [];
    for (const [id, model] of this.#sticks) {
      if (list.some((s) => s.id === id)) continue;
      model.removeFromParent();
      this.#sticks.delete(id);
    }
    for (const { id, x, y, z } of list) {
      let model = this.#sticks.get(id);
      if (!model) {
        model = dynamiteModel();
        model.position.set(x, y, z);
        this.#sticks.set(id, model);
        this.#scene.add(model);
      }
      const before = v.copy(model.position);
      model.position.lerp(new THREE.Vector3(x, y, z), ease(22, dt));
      const travelled = before.distanceTo(model.position);
      model.rotation.x += travelled * 2.6;
      model.rotation.z = 0.5 + Math.sin(id) * 0.8;
      this.#sparks(model.localToWorld(new THREE.Vector3().copy(FUSE)), true);
    }
    for (const [id, o] of this.#others) {
      const lit = id === this.session.localId ? null : o.alive && o.avatar.fuse(new THREE.Vector3());
      if (lit) this.#sparks(lit, true);
    }
    const mine = this.#alive && this.playing && this.#hands?.fuse(this.#camera, new THREE.Vector3());
    if (mine) this.#sparks(mine, false);
  }

  #sinceFuse = 0;
  #sparks(at: THREE.Vector3, heard: boolean): void {
    if (Math.random() < 0.6) this.#effects.sparks(at);
    if (this.#time - this.#sinceFuse < 0.09) return;
    this.#sinceFuse = this.#time;
    if (heard) this.audio.from(at, 2.4, () => this.audio.fuse());
    else this.audio.fuse();
  }

  // ---------------------------------------------------------------- local player

  #remember(): void {
    const { x, y, z, eye } = this.#me;
    this.#before = { x, y, z, eye };
  }

  #tick(): void {
    this.#remember();
    const command: Command = {
      seq: ++this.#seq,
      buttons: this.input.take(),
      yaw: round(this.input.yaw),
      pitch: round(this.input.pitch),
    };
    const fall = this.#me.vy;
    const acts = this.#simulate(this.#me, command);
    this.#pending.push(command);
    // A connection that stopped answering must not grow this for ever.
    if (this.#pending.length > 90) this.#pending.shift();
    this.#outbox.push(command);
    // A shot does not wait: it is judged by the picture that was on the screen.
    if (acts & (ACT.shot | ACT.swing | ACT.strike) || this.#outbox.length >= TICKS_PER_MESSAGE) this.#send();
    this.#feel(acts, fall);
  }

  #send(): void {
    this.session.sendInput(this.#outbox.splice(0), this.#shownAt);
  }

  /** Time of the picture of the others that is on the screen. */
  #shownAt = 0;

  /** The own attack, and whether it goes into somebody's back. The server decides it by itself. */
  #stab = { back: false };

  #swing(): void {
    const me = this.#me;
    const blade = heldBlade(me)!;
    const back = [...this.#others].some(
      ([id, { alive, shown }]) =>
        alive &&
        id !== this.session.localId &&
        isBehind(me, bodyOf(shown)) &&
        reachBody(me, blade, bodyOf(shown), this.#world) !== null,
    );
    this.#stab = { back };
    this.#hands?.swing(back);
    this.audio.swing(blade.id);
  }

  /** Answers of the own body, without waiting for the server. */
  #feel(acts: number, fall: number): void {
    if (!acts) return;
    const { audio } = this;
    const me = this.#me;
    if (acts & ACT.shot) {
      const gun = heldGun(me);
      const left = firedLeft(me);
      this.#hands?.fire(left);
      audio.report(gun.id, 0);
      this.#cycle = { gun: gun.id, left: cooldownOf(me) * 0.42 };
      this.#shake = Math.min(1, this.#shake + gun.recoil * 2.2);
      if (this.#hands) {
        const at = this.#hands.muzzle(this.#camera, new THREE.Vector3(), left);
        this.#effects.muzzle(gun.id, at, this.#camera.getWorldDirection(new THREE.Vector3()), this.#camera);
      }
    }
    if (acts & ACT.swing) this.#swing();
    if (acts & ACT.dry) audio.dry();
    if (acts & ACT.reloadStart) audio.leather();
    if (acts & ACT.round) {
      audio.load(heldGun(me).id);
    }
    if (acts & ACT.switched) {
      if (heldBlade(me)) audio.unsheathe();
      else {
        audio.leather();
        audio.click(0.14, 1900, 0.3);
      }
    }
    if (acts & (ACT.healStart | ACT.healed)) audio.bandage();
    if (acts & ACT.tossStart) audio.strikeMatch();
    if (acts & ACT.toss) audio.swish();
    if (acts & ACT.roll) {
      audio.cloth();
      this.#effects.scuff(v.set(me.x, me.y, me.z), 1);
    }
    if (acts & (ACT.jump | ACT.vault)) {
      this.#footstep(me, 0.7, true);
      audio.jump();
    }
    if (acts & ACT.land) {
      const speed = Math.abs(fall);
      this.#footstep(me, 1.4, true);
      this.#dip = Math.min(1, speed / 9);
      this.#hands?.land(speed);
      if (speed > 6) this.#effects.scuff(v.set(me.x, me.y, me.z), 0.7);
    }
  }

  /** Hammer or lever, some time after the shot. */
  #cycle: { gun: GunId; left: number } | null = null;

  #footstep(at: { x: number; y: number; z: number }, weight: number, own: boolean): void {
    const surface = this.#world.surfaceUnder(at.x, at.y, at.z);
    const play = () => this.audio.footstep(surface, weight * (own ? 0.5 : 1));
    if (own) play();
    else this.audio.from(at, 2.6, play);
  }

  // ---------------------------------------------------------------- frame

  frame(dt: number): void {
    this.#time += dt;
    this.session.update(dt);
    const s = this.#snapshot;
    this.input.enabled = this.playing && !this.#menuOpen && this.session.connected;
    if (s && this.playing && this.#alive && this.session.connected) {
      this.#accumulator = Math.min(0.12, this.#accumulator + dt);
      while (this.#accumulator >= OUTLAW_DT) {
        this.#accumulator -= OUTLAW_DT;
        this.#tick();
      }
    }
    this.#offset.multiplyScalar(Math.exp(-14 * dt));
    if (this.#cycle && (this.#cycle.left -= dt) <= 0) {
      this.audio.cycle(this.#cycle.gun);
      this.#cycle = null;
    }
    this.#moveOthers(dt);
    this.#moveCamera(dt);
    this.#moveSticks(dt);
    this.#moveSupply(dt);
    this.#breathe(dt);
    this.#nameFriends();
    const people = [...this.#others.values()].filter((o) => o.alive).map((o) => o.shown);
    this.#town?.followShadows(this.#camera.position.x, this.#camera.position.z);
    this.#town?.animate(dt, this.#world.doors, this.#alive ? [...people, this.#me] : people);
    this.#effects.update(dt);
    this.#listen(dt);
    this.#hud(dt);

    const { renderer } = this.view;
    // The shadows of a whole town cost as much as the town, and nobody sees them a frame late.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = this.#castShadows = !this.#castShadows;
    renderer.render(this.#scene, this.#camera);
    renderer.shadowMap.autoUpdate = true;
    if (this.#hands && this.#alive && this.playing) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(this.#hands.scene, this.#hands.camera);
      renderer.autoClear = true;
    }
  }

  #breath = { left: 0, out: false };
  /** Heard after a run, and faster the more tired. */
  #breathe(dt: number): void {
    const { stamina, winded } = this.#me;
    const tired = 1 - stamina / RULES.stamina.max;
    if (!this.#alive || !this.playing || (tired < 0.45 && !winded)) return;
    if ((this.#breath.left -= dt) > 0) return;
    const out = (this.#breath.out = !this.#breath.out);
    this.#breath.left = (out ? 0.75 : 0.5) - tired * 0.15;
    this.audio.breath(out, 0.3 + tired * 0.7);
  }

  #moveOthers(dt: number): void {
    const s = this.#snapshot;
    if (!s) return;
    if (!this.playing) return this.#lineUp(dt, s);
    const t = (this.#shownAt = this.session.clock.now() - RULES.interpolationMs);
    for (const p of s.players) {
      const o = this.#others.get(p.id)!;
      const own = p.id === this.session.localId;
      if (own) {
        // Only its shadow and its fall concern the one who looks through its eyes.
        o.avatar.visible = !this.#alive && !o.avatar.alive;
        if (o.avatar.visible) o.avatar.update(dt, o.shown);
        continue;
      }
      if (o.samples.length) this.#interpolate(o, t);
      o.avatar.visible =
        (o.samples.length > 0 || !o.avatar.alive) &&
        // Blinks while protected, so nobody wastes a bullet.
        !(p.shielded && Math.sin(this.#time * 26) > 0.35);
      o.avatar.update(dt, o.shown);
      if (!o.alive) continue;
      if (o.shown.pose & POSE.reloading) {
        o.reloadClick += dt;
        if (o.reloadClick > 0.42) {
          o.reloadClick = 0;
          this.audio.from(o.shown, 1.6, () => this.audio.click(0, 2100, 0.4));
        }
      } else o.reloadClick = 0;
    }
  }

  #interpolate(o: Other, t: number): void {
    const { samples, shown } = o;
    while (samples.length > 2 && samples[1]!.t <= t) samples.shift();
    const [a, b = a] = samples as [Sample, Sample?];
    const span = b.t - a.t;
    // A little beyond the last known place when a message is late, but not for long.
    const k = span > 0 ? THREE.MathUtils.clamp((t - a.t) / span, 0, 1.5) : 1;
    const rolling = shown.pose & POSE.rolling;
    for (const key of ['x', 'y', 'z', 'pitch', 'eye'] as const) shown[key] = a[key] + (b[key] - a[key]) * k;
    let turn = b.yaw - a.yaw;
    if (Math.abs(turn) > Math.PI) turn -= Math.sign(turn) * Math.PI * 2;
    shown.yaw = a.yaw + turn * k;
    const now = k < 0.5 ? a : b;
    shown.gun = now.gun;
    shown.pose = now.pose;
    if (!rolling && shown.pose & POSE.rolling) {
      this.audio.from(shown, 2.6, () => this.audio.cloth());
      this.#effects.scuff(v.set(shown.x, shown.y, shown.z), 1);
    }
  }

  /** Names over the heads of the own gang, also through walls. */
  #nameFriends(): void {
    const s = this.#snapshot;
    const me = s?.players.find((p) => p.id === this.session.localId);
    const friends = !s || !me?.team || !this.playing ? [] : s.players.filter((p) => p.team === me.team);
    const crate = this.playing ? s?.supplies[0] : undefined;
    const mark = crate && {
      id: '#supply',
      name: 'Suprimentos',
      team: 0,
      x: crate.x,
      y: crate.y + 1.5,
      z: crate.z,
    };
    this.#tags.show(
      [
        ...(mark ? [mark] : []),
        ...friends
          .filter((p) => p.id !== me!.id && p.alive)
          .map((p) => {
            const { x, y, z, eye } = this.#others.get(p.id)!.shown;
            return { id: p.id, name: p.name, team: p.team, x, y: y + eye + 0.5, z };
          }),
      ],
      this.#camera,
    );
  }

  #order(s: OutlawSnapshot): OutlawPlayer[] {
    const ranked = rankOutlaws(s.players, s.phase === 'ENDED' ? 'match' : 'round');
    // Gangs stay together, the winning one first.
    const first = s.winnerTeam || (s.teamPoints[1]! > s.teamPoints[0]! ? 2 : 1);
    return ranked.toSorted((a, b) => Number(b.team === first) - Number(a.team === first));
  }

  /** Before and after a match everybody poses in the main street, the best in the middle. */
  #lineUp(dt: number, s: OutlawSnapshot): void {
    const { stage } = this.#map;
    const order = this.#order(s);
    order.forEach((p, i) => {
      const o = this.#others.get(p.id)!;
      // The best eight in front, and the rest between their shoulders.
      const [k, back] = i < 8 ? [i, 0] : [i - 8, 1];
      const place = Math.ceil(k / 2) * (k % 2 ? -1 : 1) + back * 0.5;
      const gun = s.phase === 'ENDED' ? p.gun : p.loadout;
      Object.assign(o.shown, {
        x: stage.x + place * 0.95,
        y: 0,
        z: stage.z - Math.abs(place) * 0.35 - back * 1.1,
        yaw: Math.PI + place * 0.07,
        pitch: 0,
        eye: RULES.move.eye,
        gun,
        pose: POSE.grounded,
      });
      o.avatar.visible = true;
      o.avatar.update(dt, o.shown);
    });
  }

  #moveCamera(dt: number): void {
    const { outlaw, cameraShake } = this.#settings;
    const camera = this.#camera;
    this.#shake *= Math.exp(-6 * dt);
    this.#dip *= Math.exp(-8 * dt);
    if (!this.playing) {
      const { stage } = this.#map;
      const sway = Math.sin(this.#time * 0.12);
      camera.position.set(stage.x + sway * 0.8, 1.55, stage.z + 5.6);
      // The table of results takes the left of the screen.
      camera.lookAt(stage.x - (this.#snapshot?.phase === 'ENDED' ? 1.5 : 0), 0.72, stage.z);
      this.#lens(48, dt);
      return;
    }
    if (!this.#alive) {
      if (this.#died) {
        this.#died.age += dt;
        const { at, age } = this.#died;
        const angle = this.input.yaw + age * 0.12;
        const back = Math.min(2.8, 1 + age * 2.2);
        const from: Point = [at.x, at.y + 1, at.z];
        const up = 0.45;
        const d: Point = [Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up)];
        const room = Math.max(0.4, Math.min(back, this.#world.raycast(from, d, back + 0.3).distance - 0.25));
        camera.position.set(from[0] + d[0] * room, from[1] + d[1] * room, from[2] + d[2] * room);
        camera.lookAt(at.x, at.y + 0.35, at.z);
      }
      this.#lens(outlaw.fov, dt);
      return;
    }

    const me = this.#me;
    this.#dress();
    const k = this.#accumulator / OUTLAW_DT;
    const at = (key: 'x' | 'y' | 'z' | 'eye') => this.#before[key] + (me[key] - this.#before[key]) * k;
    const pace = me.grounded && !me.roll ? Math.hypot(me.vx, me.vz) : 0;
    const before = this.#stride;
    this.#stride += pace * STRIDE * dt;
    if (Math.floor(before / Math.PI) !== Math.floor(this.#stride / Math.PI))
      this.#footstep(me, me.crouched ? 0.35 : me.running ? 1 : 0.65, true);
    this.#bobbing += (Math.min(1, pace / RULES.move.walk) - this.#bobbing) * ease(9, dt);
    const bob = this.#bobbing * outlaw.headBob * (1 - me.aim * 0.8);
    const shake = cameraShake ? this.#shake * outlaw.shake : 0;
    const noise = (n: number) => Math.sin(this.#time * (31 + n * 7) + n * 2.1) * shake;

    camera.position.set(at('x'), at('y') + at('eye'), at('z')).add(this.#offset);
    camera.position.y += -Math.abs(Math.sin(this.#stride)) * 0.055 * bob - this.#dip * 0.12;
    camera.rotation.set(Math.min(1.55, this.input.pitch + me.kick), this.input.yaw + me.kickYaw, 0, 'YXZ');
    // The shake moves the head but never turns it: shots go where the middle of the picture points.
    camera.translateX(Math.sin(this.#stride) * 0.022 * bob + noise(1) * 0.016);
    camera.translateY(noise(2) * 0.016);
    // A hint of the tumble. The horizon never turns over.
    if (me.roll > 0) {
      const tumble = Math.sin((1 - me.roll / RULES.roll.time) * Math.PI) * outlaw.headBob;
      const side = me.dirX * Math.cos(me.yaw) - me.dirZ * Math.sin(me.yaw);
      const ahead = -me.dirX * Math.sin(me.yaw) - me.dirZ * Math.cos(me.yaw);
      camera.rotation.z -= side * tumble * 0.16;
      camera.rotation.x -= ahead * tumble * 0.12;
    }
    camera.rotation.z += noise(3) * 0.014 + Math.sin(this.#stride) * 0.003 * bob;

    const sights = 1 + (zoomOf(me) - 1) * me.aim;
    this.#lens(outlaw.fov * sights + me.running * 4, dt);
    // The same movement of the hand covers the same part of the screen with any lens.
    this.input.zoom =
      Math.tan((outlaw.fov * sights * Math.PI) / 360) / Math.tan((outlaw.fov * Math.PI) / 360);
    camera.updateMatrixWorld();
    const light = this.#town?.indoors(me.x, me.y, me.z) ? 0.45 : 1;
    this.#hands?.update(dt, me, { world: this.#world, motion: outlaw, light });
  }

  #lens(fov: number, dt: number): void {
    this.#fov += (fov - this.#fov) * ease(18, dt);
    if (Math.abs(this.#fov - this.#camera.fov) < 0.01) return;
    this.#camera.fov = this.#fov;
    this.#camera.updateProjectionMatrix();
  }

  /** The hands wear what the player chose. */
  #dress(): void {
    const p = this.#snapshot?.players.find((x) => x.id === this.session.localId);
    if (!p) return;
    const look = `${p.character}/${JSON.stringify(p.cosmetics)}`;
    if (look === this.#handsLook) return;
    this.#handsLook = look;
    this.#hands?.dispose();
    this.#hands = new ViewModel(p, heldId(this.#me), this.#town!.palette);
    this.#hands.onFlourish = (cue) => this.audio.flourish(cue, MELEE_IDS[this.#me.blade - 1]!);
    this.#hands.resize(this.#camera.aspect);
  }

  #listen(dt: number): void {
    const camera = this.#camera;
    this.audio.listen(camera.position, camera.getWorldDirection(v));
    if (!this.playing) return;
    this.#nextNature -= dt;
    if (this.#nextNature > 0) return;
    this.#nextNature = 5 + Math.random() * 10;
    // Horses are heard from where they stand.
    const horses = this.#map.props.filter((p) => p.kind === 'horse');
    if (horses.length && Math.random() < 0.3) {
      const [x, y, z] = horses[Math.floor(Math.random() * horses.length)]!.at;
      this.audio.from({ x, y: y + 1.5, z }, 6, () => this.audio.horse());
      return;
    }
    const angle = Math.random() * Math.PI * 2;
    const at = {
      x: camera.position.x + Math.sin(angle) * 14,
      y: 3,
      z: camera.position.z + Math.cos(angle) * 14,
    };
    this.audio.from(at, 5, () => this.audio.wilderness());
  }

  // ---------------------------------------------------------------- interface

  /** Whatever changes every frame goes straight to its element. */
  #hud(dt: number): void {
    const me = this.#me;
    const { crosshair, dot, focus, hitmarker, stamina, action, hurt, direction } = outlawElements;
    const shown = this.#alive && this.playing;
    if (crosshair) {
      const half = this.view.renderer.domElement.clientHeight / 2;
      const spread = spreadOf(me, RULES);
      const gap = Math.min(
        half * 0.5,
        (Math.tan(spread) / Math.tan((this.#camera.fov * Math.PI) / 360)) * half,
      );
      const { dynamic } = this.#settings.outlaw.crosshair;
      crosshair.style.setProperty('--gap', `${(dynamic ? Math.max(3, gap) : 6).toFixed(1)}px`);
      const hidden = !shown || me.running || me.roll > 0 || me.heal > 0 || me.climbing;
      crosshair.style.opacity = hidden ? '0' : String(1 - me.aim);
      // Aiming leaves nothing but a point, and darkens what is far from it.
      if (dot) dot.style.opacity = hidden ? '0' : String(Math.max(0, me.aim * 1.6 - 0.6));
      if (focus) focus.style.opacity = shown ? me.aim.toFixed(2) : '0';
    }
    this.#hitAge += dt;
    if (hitmarker) {
      const k = this.#settings.outlaw.hitFeedback ? Math.max(0, 1 - this.#hitAge / 0.28) : 0;
      hitmarker.style.opacity = String(k);
      hitmarker.style.transform = `rotate(45deg) scale(${1.25 - k * 0.25})`;
    }
    if (stamina) {
      const k = me.stamina / RULES.stamina.max;
      stamina.style.opacity = shown && k < 0.995 ? '1' : '0';
      stamina.style.setProperty('--k', k.toFixed(3));
      stamina.dataset.winded = String(me.winded === 1);
    }
    if (action) {
      const crate = this.#snapshot?.supplies[0];
      const k = me.heal
        ? 1 - me.heal / RULES.bandage.time
        : me.reload
          ? 1 - me.reload / reloadTimeOf(me)
          : crate?.by === this.session.localId
            ? crate.progress
            : -1;
      action.style.opacity = shown && k >= 0 ? '1' : '0';
      action.style.setProperty('--k', Math.max(0, k).toFixed(3));
    }
    this.#hurtAge += dt;
    if (hurt) {
      const low = shown && me.health <= 34 ? 0.35 + Math.sin(this.#time * 4) * 0.08 : 0;
      hurt.style.opacity = String(Math.max(low, 0.85 - this.#hurtAge * 1.6, 0));
    }
    if (direction) {
      const k = this.#settings.outlaw.damageDirection ? Math.max(0, 1 - this.#hurtAge / 1.3) : 0;
      direction.style.opacity = String(shown ? k : 0);
      if (k && this.#hurtFrom) {
        const bearing = Math.atan2(-(this.#hurtFrom.x - me.x), -(this.#hurtFrom.z - me.z));
        direction.style.transform = `rotate(${this.input.yaw - bearing}rad)`;
      }
    }
    this.#sinceUi += dt;
    if (this.#sinceUi > 0.08) this.#publish();
  }

  #publish(): void {
    const s = this.#snapshot;
    if (!s) return;
    this.#sinceUi = 0;
    const me = this.#me;
    const now = this.session.clock.now();
    const gun = heldGun(me);
    const blade = heldBlade(me);
    const crate = s.supplies[0];
    const self = s.players.find((p) => p.id === this.session.localId);
    const active = this.#alive && s.phase === 'PLAYING';
    const target =
      active && !me.roll && !me.heal
        ? findTarget(
            me,
            s.items,
            this.#map.doors,
            this.#world,
            RULES.reach,
            crate && now >= crate.landsAt ? crate : null,
          )
        : null;
    const until = (at: number) =>
      at && this.session.clock.synced ? Math.max(0, Math.ceil((at - now) / 1000)) : 0;
    const ui: OutlawUi = {
      roomCode: this.session.roomCode,
      localId: this.session.localId,
      phase: s.phase,
      settings: s.settings,
      hostId: s.hostId,
      round: s.round,
      winnerId: s.winnerId,
      winnerTeam: s.winnerTeam,
      teamPoints: s.teamPoints,
      teamRounds: s.teamRounds,
      secondsLeft: until(s.phaseEndsAt),
      players: this.#order(s).map((p) => ({
        id: p.id,
        bot: p.bot,
        name: p.name,
        character: p.character,
        team: p.team,
        kills: p.kills,
        deaths: p.deaths,
        roundKills: p.roundKills,
        roundPoints: p.roundPoints,
        bounty: p.bounty,
        roundsWon: p.roundsWon,
        // Precise enough to read, and it does not redraw the interface twice a second.
        pingMs: Math.round(p.pingMs / 5) * 5,
        ready: p.ready,
        connected: p.connected,
        alive: p.alive,
      })),
      alive: this.#alive,
      respawnIn: this.#alive ? 0 : until(this.#respawnAt),
      health: Math.ceil(me.health),
      slot: me.slot,
      carried: [0, 1].map((slot) => {
        const id = gunIn(me, slot);
        return id && { id, twin: isTwin(me, slot), rounds: roundsIn(me, slot) };
      }),
      blade: MELEE_IDS[me.blade - 1]!,
      gun: gun.id,
      loadout: self?.loadout ?? gun.id,
      nextBlade: self?.blade ?? MELEE_IDS[me.blade - 1]!,
      capacity: capacityOf(me),
      rounds: blade ? 0 : roundsIn(me, me.slot),
      reserve: reserveOf(me, gun.ammo),
      bandages: me.bandages,
      dynamite: me.dynamite,
      shielded: self?.shielded ?? false,
      supply: crate
        ? {
            landsIn: until(crate.landsAt),
            // In steps, so that it does not redraw more than it moves.
            progress: Math.round(crate.progress * 20) / 20,
            by: s.players.find((p) => p.id === crate.by)?.name ?? '',
            mine: crate.by === this.session.localId,
            distance: Math.round(Math.hypot(crate.x - me.x, crate.z - me.z) / 5) * 5,
          }
        : null,
      target:
        target &&
        (target.kind === 'door'
          ? { kind: 'door', open: target.open }
          : target.kind === 'supply'
            ? { kind: 'supply' }
            : { kind: target.item.kind, type: target.item.type, amount: target.item.amount }),
    };
    if (s.phase === 'COUNTDOWN' && ui.secondsLeft !== this.#lastTick && ui.secondsLeft > 0) {
      this.#lastTick = ui.secondsLeft;
      this.audio.tick();
    }
    const key = JSON.stringify(ui);
    if (key === this.#uiKey) return;
    this.#uiKey = key;
    useOutlaw.setState({ ui });
  }

  ready(ready: boolean): void {
    this.session.ready(ready);
  }

  character(character: CharacterId): void {
    this.session.character(character);
  }

  changeSettings(settings: OutlawMatchSettings): void {
    this.session.settings(settings);
  }

  team(team: 1 | 2): void {
    this.session.team(team);
  }

  /** Gun for the next life, or for this one while nobody can shoot yet. */
  chooseGun(gun: HeldId): void {
    this.session.gun(gun);
    if (gun in MELEES) this.audio.unsheathe();
    else this.audio.leather();
  }

  addBot(level: BotLevel): void {
    this.session.addBot(level);
  }

  /** Sends a person or a bot away. Only the host can. */
  kick(id: string): void {
    this.session.kick(id);
  }

  dispose(): void {
    this.#disposed = true;
    if (this.view.takeOver === this) this.view.takeOver = null;
    this.session.leave();
    this.input.dispose();
    for (const { avatar } of this.#others.values()) avatar.dispose();
    this.#hands?.dispose();
    this.#tags.dispose();
    this.#effects.dispose();
    this.#town?.dispose();
    // Drops the programs and the lists that the renderer keeps for this scene.
    this.view.renderer.renderLists.dispose();
    this.#scene.clear();
    useOutlaw.setState({ ui: null, kills: [], nemesis: null, note: null, news: null, scores: false });
  }
}
