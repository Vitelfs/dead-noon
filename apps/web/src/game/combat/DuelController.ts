import {
  aimDirection,
  applyFire,
  aimQualityAt,
  checkFire,
  clampAim,
  DEFAULT_RULES,
  effectiveAim,
  setSteady,
  settleWeapon,
  spreadAt,
  startDraw,
  startReload,
  reloadTime,
  toWorld,
  WEAPONS,
} from '@dead-noon/game-core';
import type {
  BodyPart,
  FighterState,
  GameEvent,
  HitZone,
  MatchPhase,
  RoomSnapshot,
  PlayerSnapshot,
  Slot,
} from '@dead-noon/shared-types';
import * as THREE from 'three';
import { hudElements, type UiMatch, useMatch } from '../../stores/match.ts';
import type { Settings } from '../../stores/settings.ts';
import type { AudioSystem } from '../audio/AudioSystem.ts';
import type { GameView } from '../core/GameView.ts';
import type { InputController, InputHandlers } from '../input/InputController.ts';
import type { DuelSession } from '../networking/DuelSession.ts';
import { FinisherScene } from './FinisherScene.ts';

const RULES = DEFAULT_RULES;
const AIM_INTERVAL = 1 / 30;
/** A click slightly before the gun is ready is kept and fired as soon as it can be. */
const CLICK_BUFFER_MS = 120;
/** Instability below which the crosshair shows the gun as settled. */
const SETTLED = 0.2;
/** Radians per pixel at sensitivity 1 and the standard combat field of view. */
const RADIANS_PER_PIXEL = 0.00062;

const ZONE_TEXT: Record<HitZone, string> = {
  head: 'Na cabeça!',
  torso: 'No peito',
  gunArm: 'Desarmado!',
  offArm: 'Um braço a menos',
  gunLeg: 'Na perna',
  offLeg: 'Na perna',
};
interface Aim {
  yaw: number;
  pitch: number;
}
const LOBBY: readonly MatchPhase[] = ['WAITING_FOR_PLAYERS', 'CHARACTER_SELECTION'];

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const direction = new THREE.Vector3();

/**
 * Presents a session: turns state and events into animation, camera, sound and HUD, and turns
 * input into intents. The local gun is predicted with the shared rules and then reconciled.
 */
export class DuelController {
  readonly input: Pick<
    InputHandlers,
    'draw' | 'fire' | 'reload' | 'taunt' | 'finish' | 'skip' | 'steady' | 'look'
  >;
  #phase: MatchPhase | null = null;
  #round = 0;
  #snapshot: RoomSnapshot | null = null;
  #me: FighterState | null = null;
  #lastAction = 0;
  #aim = { yaw: 0, pitch: 0, fov: 32 };
  #sinceAim = 0;
  #sentAim = { yaw: 0, pitch: 0 };
  #signalled = false;
  #bellSet = false;
  #count: number | null = null;
  #pendingShot = 0;
  #sinceBeat = 0;
  #hurt = 0;
  #flash = 0;
  /** Smoothed aim of whoever is not controlled here, by slot. */
  #seenAim: [Aim, Aim] = [
    { yaw: 0, pitch: 0 },
    { yaw: 0, pitch: 0 },
  ];
  #scene: FinisherScene | null = null;
  /** The body already fell in a finisher, so the round end must not drop it again. */
  #executed = false;
  #sinceRoundEnd = 0;
  #roundEndCue = 0;
  #uiKey = '';
  #feedbackId = 0;
  #settings: Settings;
  #disposed = false;

  constructor(
    private readonly session: DuelSession,
    private readonly view: GameView,
    private readonly audio: AudioSystem,
    private readonly controls: InputController,
    settings: Settings,
  ) {
    this.#settings = settings;
    this.input = {
      draw: () => this.#draw(),
      fire: () => this.#fire(),
      reload: () => this.#reload(),
      taunt: () => session.send({ type: 'TAUNT_REQUEST' }),
      finish: () => {
        if (this.#canFinish()) session.send({ type: 'FINISH_REQUEST' });
      },
      skip: () => {
        if (this.#phase === 'INTRO') session.send({ type: 'SKIP_INTRO' });
      },
      steady: (active) => this.#steady(active),
      look: (dx, dy) => this.#look(dx, dy),
    };
    session.onEvent = (event) => this.#onEvent(event);
  }

  configure(settings: Settings): void {
    this.#settings = settings;
  }

  // ---------------------------------------------------------------- frame

  update(dt: number): void {
    const { session } = this;
    session.update(dt);
    const snapshot = session.snapshot();
    if (!snapshot || this.#disposed) return;
    this.#snapshot = snapshot;
    const me = this.#local();
    if (snapshot.phase !== this.#phase || snapshot.round !== this.#round) this.#enter(snapshot);
    this.#syncScene(snapshot);
    if (me) this.#reconcile(me);

    const now = session.now();
    this.#updateCountdown(snapshot, now, dt);
    if (this.#fighting()) this.#updateCombat(me, now, dt);
    if (snapshot.phase === 'EXECUTION') this.#updateScene(snapshot, now);
    if (snapshot.phase === 'ROUND_END') this.#updateRoundEnd(dt);
    this.#updateOverlays(dt);
    this.#publish(snapshot, me);
  }

  #local(): PlayerSnapshot | undefined {
    return this.#snapshot?.players.find((p) => p.id === this.session.localId);
  }

  #opponent(): PlayerSnapshot | undefined {
    return this.#snapshot?.players.find((p) => p.id !== this.session.localId);
  }

  #character(id: string) {
    const p = this.#snapshot?.players.find((x) => x.id === id);
    return p ? this.view.character(p.slot) : null;
  }

  /** From the signal, seen on the local clock, until the round is decided. */
  #fighting(): boolean {
    return this.#signalled && ['COUNTDOWN', 'DRAW', 'COMBAT'].includes(this.#phase ?? '');
  }

  #syncScene(snapshot: RoomSnapshot): void {
    // The host may change it at any moment of the lobby.
    this.view.setArena(snapshot.arena);
    for (const slot of [0, 1] as const) {
      const p = snapshot.players.find((x) => x.slot === slot);
      // The loser of an abandoned match stays on stage until the players leave the results.
      if (!p && snapshot.phase === 'MATCH_END') continue;
      this.view.setCharacter(slot, p ?? null);
    }
  }

  #enter(snapshot: RoomSnapshot): void {
    const { view, audio, controls } = this;
    const previous = this.#phase;
    const newRound = snapshot.round !== this.#round;
    this.#phase = snapshot.phase;
    this.#round = snapshot.round;
    const me = this.#local();
    this.#syncScene(snapshot);
    const inDuel = me !== undefined && !LOBBY.includes(snapshot.phase) && snapshot.phase !== 'MATCH_END';
    controls.enabled = inDuel;

    if (snapshot.phase !== 'EXECUTION') this.#scene = null;
    switch (snapshot.phase) {
      case 'WAITING_FOR_PLAYERS':
      case 'CHARACTER_SELECTION':
        controls.release();
        view.setStage('lobby');
        if (!previous || !LOBBY.includes(previous)) {
          view.timeScale = 1;
          view.effects.gore.wash();
          this.#each((c) => c.reset('idle'));
          view.director.play(view.director.lobby());
          audio.setMusic('theme');
        }
        break;
      case 'LOADING':
        view.setStage('duel');
        view.effects.gore.wash();
        this.#each((c) => c.reset('stance'));
        useMatch.setState({ reward: null });
        view.director.play(view.director.side());
        this.session.send({ type: 'LOADED' });
        break;
      case 'INTRO':
        view.setStage('duel');
        this.#each((c) => c.reset('stance'));
        view.director.play(view.director.intro());
        audio.setMusic('tension');
        audio.spur();
        break;
      case 'COUNTDOWN':
        view.setStage('duel');
        view.timeScale = 1;
        this.#signalled = false;
        this.#bellSet = false;
        this.#count = null;
        this.#pendingShot = 0;
        this.#me = null;
        this.#executed = false;
        view.effects.gore.clearDebris();
        for (const aim of this.#seenAim) Object.assign(aim, { yaw: 0, pitch: 0 });
        if (me) this.#aim = { yaw: me.fighter.yaw, pitch: me.fighter.pitch, fov: view.arena.combatFov };
        this.#each((c) => c.reset('stance'));
        view.director.play(
          me ? view.director.countdown(me.slot) : view.director.side(5),
          newRound && previous === 'INTRO' ? 0.8 : 0,
        );
        audio.setMusic('tension');
        audio.cloth();
        break;
      case 'DRAW':
      case 'COMBAT':
        // Usually already signalled by the local clock; this covers a late or reloaded client.
        if (!this.#signalled) this.#signal();
        break;
      case 'FINISHER':
        this.#beginFinisher(snapshot);
        break;
      case 'EXECUTION':
        this.#beginScene(snapshot);
        break;
      case 'ROUND_END':
        this.#beginRoundEnd(snapshot);
        break;
      case 'MATCH_END': {
        controls.release();
        view.timeScale = 1;
        const winner = snapshot.players.find((p) => p.id === snapshot.matchWinnerId);
        view.setStage('duel');
        view.director.play(winner ? view.director.results(winner.slot) : view.director.side());
        if (winner) {
          const c = view.character(winner.slot);
          if (!['victory', 'salute', 'taunt'].includes(c?.animation.state ?? '')) this.#celebrate(winner);
          if (!me || winner.id === me.id) audio.victory();
          else audio.defeat();
        }
        audio.setMusic('theme');
        break;
      }
    }
  }

  #each(fn: (c: NonNullable<ReturnType<GameView['character']>>, slot: Slot) => void): void {
    for (const slot of [0, 1] as const) {
      const c = this.view.character(slot);
      if (c) fn(c, slot);
    }
  }

  #updateCountdown(snapshot: RoomSnapshot, now: number, dt: number): void {
    if (snapshot.phase !== 'COUNTDOWN' || !snapshot.phaseEndsAt) {
      this.#count = null;
      return;
    }
    const left = snapshot.phaseEndsAt - now;
    const count = left > 0 ? Math.min(3, Math.ceil(left / 1000)) : 0;
    if (count !== this.#count) {
      this.#count = count;
      if (count > 0) this.audio.tick();
      else this.#each((c) => c.animation.play('anticipation', { fade: 0.35 }));
    }
    this.#sinceBeat += dt;
    if (this.#sinceBeat > (count === 0 ? 0.62 : 0.95)) {
      this.#sinceBeat = 0;
      this.audio.heartbeat(count === 0 ? 1 : 0.6);
    }
    if (snapshot.drawAt && !this.#bellSet) {
      // Placed on the audio clock in advance: the sound does not wait for a frame.
      this.#bellSet = true;
      this.audio.bell((snapshot.drawAt - now) / 1000);
    }
    if (snapshot.drawAt && now >= snapshot.drawAt && !this.#signalled) this.#signal();
  }

  #signal(): void {
    this.#signalled = true;
    this.#count = null;
    this.#flash = 1;
    this.audio.setMusic(null);
    if (!this.#bellSet) this.audio.bell(0);
    this.#bellSet = true;
    const me = this.#local();
    const { director } = this.view;
    director.play(me ? director.combat(me.slot, this.#aim) : director.spectate(), 0.3);
  }

  // ---------------------------------------------------------------- local gun

  #reconcile(me: PlayerSnapshot): void {
    // Until the authority has processed the latest action, the prediction is newer than the state.
    if (this.#me && me.lastSeq < this.#lastAction) return;
    this.#me = { ...me.fighter };
  }

  #weapon() {
    return WEAPONS[this.#local()!.weapon];
  }

  #draw(): void {
    const { session } = this;
    if (!this.#local() || (this.#phase !== 'COUNTDOWN' && !this.#fighting())) return;
    // Sent even before the signal: only the authority decides what is a false start.
    const seq = session.send({ type: 'DRAW_REQUEST' });
    if (!seq || !this.#signalled || !this.#me) return;
    this.#lastAction = seq;
    if (startDraw(this.#me, this.#weapon(), session.now())) {
      this.#character(session.localId)?.draw(this.#weapon().drawTime);
      this.audio.leather();
    }
  }

  #look(dx: number, dy: number): void {
    if (!this.#fighting()) return;
    const { sensitivity, steadySensitivity, invertY } = this.#settings;
    const pace = sensitivity * (this.#me?.steady ? steadySensitivity : 1);
    const scale = RADIANS_PER_PIXEL * pace * (this.#aim.fov / this.view.arena.combatFov);
    const next = clampAim(
      RULES,
      this.#aim.yaw + dx * scale,
      this.#aim.pitch - dy * scale * (invertY ? -1 : 1),
    );
    this.#aim.yaw = next.yaw;
    this.#aim.pitch = next.pitch;
  }

  #steady(active: boolean): void {
    if (!this.#fighting() || !this.#me) return;
    const now = this.session.now();
    if (!setSteady(this.#me, this.#weapon(), RULES, active, now)) return;
    this.#lastAction = this.session.send({ type: 'STEADY', active }) || this.#lastAction;
  }

  #reload(): void {
    if (!this.#fighting() || !this.#me) return;
    if (!startReload(this.#me, this.#weapon(), RULES, this.session.now())) return;
    this.#lastAction = this.session.send({ type: 'RELOAD_REQUEST' }) || this.#lastAction;
    this.controls.clearSteady();
    const duration = reloadTime(this.#me, this.#weapon(), RULES);
    this.#character(this.session.localId)?.reload(duration);
    this.audio.reload(duration);
  }

  #fire(): void {
    const { session } = this;
    const f = this.#me;
    if (!this.#fighting() || !f || (this.#local()?.fighter.health ?? 0) <= 0) return;
    const now = session.now();
    const weapon = this.#weapon();
    const check = checkFire(f, weapon, RULES, now, now);
    if (!check.ok) {
      const gate = Math.max(f.readyAt, f.cooldownUntil);
      if (check.reason === 'empty') {
        this.audio.click();
        this.#feedback('Sem munição', 'info');
      } else if (
        !['HOLSTERED', 'DISARMED'].includes(f.weaponState) &&
        gate > now &&
        gate - now < CLICK_BUFFER_MS
      ) {
        this.#pendingShot = gate;
      }
      return;
    }
    this.#pendingShot = 0;
    f.yaw = this.#aim.yaw;
    f.pitch = this.#aim.pitch;
    const seq = session.send({ type: 'FIRE_REQUEST', yaw: this.#aim.yaw, pitch: this.#aim.pitch });
    if (!seq) return;
    this.#lastAction = seq;
    applyFire(f, weapon, RULES, check.at);
    this.#shotEffects(session.localId, true);
  }

  #updateCombat(me: PlayerSnapshot | undefined, now: number, dt: number): void {
    if (me) this.#updateOwnGun(me, now, dt);
    for (const p of this.#snapshot!.players) {
      const c = this.view.character(p.slot);
      if (!c) continue;
      if (p.id !== me?.id) {
        const target = effectiveAim(p.fighter, WEAPONS[p.weapon], RULES, now);
        const k = 1 - Math.exp(-14 * dt);
        const aim = this.#seenAim[p.slot];
        aim.yaw += (target.yaw - aim.yaw) * k;
        aim.pitch += (target.pitch - aim.pitch) * k;
        c.aimAt(aim.yaw, aim.pitch);
      }
      // After a reconnection the events are gone, but the state still tells what happened.
      const { lostGunArm, lostOffArm, weaponState } = p.fighter;
      if (lostGunArm && !c.hasLost('gunArm')) this.#sever(p, 'gunArm', direction.set(0, 0, 0));
      if (lostOffArm && !c.hasLost('offArm')) this.#sever(p, 'offArm', direction.set(0, 0, 0));
      const waiting = /^(stance|anticipation|idle|hat|neck)/.test(c.animation.state ?? '');
      const state = p.id === me?.id ? this.#me!.weaponState : weaponState;
      if (waiting && state === 'READY') c.animation.play('aim');
    }
  }

  #updateOwnGun(me: PlayerSnapshot, now: number, dt: number): void {
    const f = this.#me!;
    const weapon = this.#weapon();
    settleWeapon(f, weapon, RULES, now);
    if (this.#pendingShot && now >= this.#pendingShot) {
      this.#pendingShot = 0;
      this.#fire();
    }
    f.yaw = this.#aim.yaw;
    f.pitch = this.#aim.pitch;
    this.#sinceAim += dt;
    const moved = this.#aim.yaw !== this.#sentAim.yaw || this.#aim.pitch !== this.#sentAim.pitch;
    if (moved && this.#sinceAim >= AIM_INTERVAL) {
      this.#sinceAim = 0;
      this.#sentAim = { yaw: this.#aim.yaw, pitch: this.#aim.pitch };
      this.session.send({ type: 'AIM_UPDATE', ...this.#sentAim });
    }

    const quality = aimQualityAt(f, weapon, RULES, now);
    if (f.steady && !quality.steady) this.controls.clearSteady();
    const { combatFov, steadyFov } = this.view.arena;
    this.#aim.fov += ((quality.steady ? steadyFov : combatFov) - this.#aim.fov) * (1 - Math.exp(-9 * dt));
    const mine = effectiveAim(f, weapon, RULES, now);
    this.view.character(me.slot)?.aimAt(mine.yaw, mine.pitch);
  }

  /** Follows the final camera of the frame, so the crosshair marks where the ray really goes. */
  updateCrosshair(): void {
    const { crosshair, breath, reload } = hudElements;
    const f = this.#me;
    const me = this.#local();
    if (!crosshair) return;
    const visible =
      this.#fighting() &&
      f &&
      me &&
      !['HOLSTERED', 'DISARMED'].includes(f.weaponState) &&
      me.fighter.health > 0;
    crosshair.style.opacity = visible ? '1' : '0';
    if (breath) breath.style.opacity = visible && f.steady ? '1' : '0';
    if (reload) reload.style.opacity = visible && f.weaponState === 'RELOADING' ? '1' : '0';
    if (!visible) return;
    const now = this.session.now();
    const weapon = this.#weapon();
    const { camera } = this.view;
    const aim = effectiveAim(f, weapon, RULES, now);
    const { right, up, back } = this.view.arena.aimOrigin;
    const d = aimDirection(aim.yaw, aim.pitch);
    const p = toWorld(this.view.arena, me.slot, {
      x: right + d.x * 10,
      y: up + d.y * 10,
      z: -back + d.z * 10,
    });
    to.set(p.x, p.y, p.z).project(camera);
    const parent = crosshair.parentElement!;
    const x = (to.x * 0.5 + 0.5) * parent.clientWidth;
    const y = (-to.y * 0.5 + 0.5) * parent.clientHeight;
    const focal = parent.clientHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const gap = Math.max(4, Math.tan(spreadAt(f, weapon, RULES, now)) * focal);
    crosshair.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    crosshair.style.setProperty('--gap', `${gap.toFixed(1)}px`);
    crosshair.dataset.state = f.weaponState;
    const q = aimQualityAt(f, weapon, RULES, now);
    crosshair.dataset.settled = String(q.instability < SETTLED);
    if (breath) {
      breath.style.setProperty('--level', (q.breath / RULES.aim.maxBreathMs).toFixed(3));
    }
    if (reload && f.weaponState === 'RELOADING') {
      reload.style.setProperty(
        '--level',
        (1 - (f.reloadEndsAt - now) / reloadTime(f, weapon, RULES)).toFixed(3),
      );
    }
  }

  // ---------------------------------------------------------------- events

  #onEvent(event: GameEvent): void {
    if (this.#disposed) return;
    const { localId } = this.session;
    switch (event.type) {
      case 'DRAW': {
        if (event.playerId === localId) break;
        const p = this.#player(event.playerId);
        if (!p) break;
        const elapsed = Math.max(0, this.session.now() - event.at);
        this.view.character(p.slot)?.draw(WEAPONS[p.weapon].drawTime, elapsed);
        break;
      }
      case 'SHOT':
        this.#onShot(event);
        break;
      case 'RELOAD':
        if (event.playerId !== localId) {
          const p = this.#player(event.playerId);
          if (p) this.view.character(p.slot)?.reload(reloadTime(p.fighter, WEAPONS[p.weapon], RULES));
          this.audio.click(0.1, 1600, 0.14);
        }
        break;
      case 'TAUNT': {
        const c = this.#character(event.playerId);
        if (c && /^(stance|idle|anticipation|hat|neck)/.test(c.animation.state ?? '')) c.taunt();
        break;
      }
      case 'ACTION_REJECTED':
        // The next state replaces the prediction, since the authority has now seen the action.
        break;
      default:
        break;
    }
  }

  #player(id: string): PlayerSnapshot | undefined {
    return this.#snapshot?.players.find((x) => x.id === id);
  }

  #sever(target: PlayerSnapshot, part: BodyPart, away: THREE.Vector3): void {
    const c = this.view.character(target.slot);
    if (!c || c.hasLost(part)) return;
    c.sever(part, away, this.view.effects.gore, () => this.audio.clank());
    if (this.view.effects.gore.enabled) this.audio.gore(part === 'head');
    if (part === 'gunArm') c.hit();
  }

  #celebrate(p: PlayerSnapshot): void {
    const c = this.view.character(p.slot);
    if (!c) return;
    c.onSaluteShot = () => this.#shotEffects(p.id, false, true);
    c.celebrate(p.cosmetics.victory);
  }

  #shotEffects(playerId: string, own: boolean, posed = false): void {
    const c = this.#character(playerId);
    const p = this.#player(playerId);
    if (!c || !p) return;
    if (!posed) c.fire();
    c.updateMatrixWorld(true);
    c.gun.muzzle.getWorldPosition(from);
    c.gun.muzzle.getWorldDirection(direction);
    this.view.effects.muzzleFlash(from, direction, this.view.camera);
    this.audio.gunshot(own, ['longbarrel', 'handcannon'].includes(p.weapon));
    if (own) this.view.director.shake(0.7);
  }

  #onShot(event: Extract<GameEvent, { type: 'SHOT' }>): void {
    const own = event.playerId === this.session.localId;
    if (!own) this.#shotEffects(event.playerId, false);
    const shooter = this.#character(event.playerId);
    if (!shooter) return;
    const { effects, director } = this.view;
    shooter.gun.muzzle.getWorldPosition(from);
    to.set(event.end.x, event.end.y, event.end.z);
    effects.tracer(from, to);
    direction.subVectors(from, to).normalize();
    if (!event.hit) {
      if (event.end.y < 0.05) effects.impactDust(to);
      this.audio.impact(false);
      if (!own) this.audio.whiz();
      return;
    }
    const target = this.#player(event.hit.targetId);
    const struck = this.#character(event.hit.targetId);
    const away = direction.clone().negate();
    this.audio.impact(true);
    if (target && event.hit.severed) this.#sever(target, event.hit.severed, away);
    else struck?.wound(to, away, effects.gore);
    effects.impactBody(to, away);
    if (event.hit.health > 0) struck?.hit();
    if (own) {
      this.#feedback(ZONE_TEXT[event.hit.zone], 'hit');
      this.audio.click(0.03, 3200, 0.35);
    } else if (event.hit.targetId === this.session.localId) {
      this.#hurt = 1;
      director.shake(1);
      if (event.hit.severed === 'gunArm') this.#feedback('Você perdeu a arma!', 'info');
    }
  }

  #feedback(text: string, tone: 'hit' | 'info'): void {
    useMatch.setState({ feedback: { id: ++this.#feedbackId, text, tone } });
  }

  // ---------------------------------------------------------------- finishers

  /** The rule itself is checked by the authority; this only avoids pointless requests. */
  #canFinish(): boolean {
    const s = this.#snapshot;
    const me = this.#local();
    if (!s || !me) return false;
    if (s.phase === 'FINISHER') return s.roundWinnerId === me.id;
    return s.phase === 'COMBAT' && this.#opponent()?.fighter.lostGunArm === true && !me.fighter.lostGunArm;
  }

  #beginFinisher(snapshot: RoomSnapshot): void {
    const { view, audio } = this;
    const loser = snapshot.players.find((p) => p.id !== snapshot.roundWinnerId);
    this.#signalled = false;
    this.controls.clearSteady();
    if (!loser) return;
    view.character(loser.slot)?.kneel();
    view.director.play(
      view.director.staged(loser.slot, [1.5, 1.5, 3.4], [1.1, 1.3, 2.8], [-0.1, 1, 0], 38, 5),
    );
    audio.setMusic('tension');
    audio.bodyFall();
  }

  #beginScene(snapshot: RoomSnapshot): void {
    this.#signalled = false;
    this.#executed = true;
    this.controls.clearSteady();
    const winner = snapshot.players.find((p) => p.id === snapshot.roundWinnerId);
    const loser = snapshot.players.find((p) => p.id !== snapshot.roundWinnerId);
    const executioner = winner && this.view.character(winner.slot);
    const victim = loser && this.view.character(loser.slot);
    if (!snapshot.finisher || !executioner || !victim) return;
    this.audio.setMusic(null);
    this.#scene = new FinisherScene(snapshot.finisher, this.view, this.audio, {
      executioner,
      victim,
      slot: loser.slot,
      shoot: (part, still) => {
        executioner.fire(still);
        this.#shotEffects(winner.id, true, true);
        executioner.gun.muzzle.getWorldPosition(from);
        victim.bone(part === 'head' ? 'head' : 'chest').getWorldPosition(to);
        direction.subVectors(to, from).normalize();
        this.view.effects.tracer(from, to);
        this.audio.impact(true);
        const away = direction.clone();
        if (victim.hasLost(part)) victim.wound(to, away, this.view.effects.gore);
        else this.#sever(loser, part, away);
        this.view.effects.impactBody(to, away);
      },
    });
  }

  #updateScene(snapshot: RoomSnapshot, now: number): void {
    this.#scene?.update(now - snapshot.phaseStartedAt);
  }

  // ---------------------------------------------------------------- end of round

  #beginRoundEnd(snapshot: RoomSnapshot): void {
    const { view, audio } = this;
    this.#sinceRoundEnd = 0;
    this.#roundEndCue = 0;
    this.#signalled = false;
    this.controls.clearSteady();
    audio.setMusic(null);
    const { roundReason: reason, roundWinnerId } = snapshot;
    const winner = snapshot.players.find((p) => p.id === roundWinnerId);
    const loser = winner && snapshot.players.find((p) => p.id !== roundWinnerId);
    if (reason === 'KILL' && loser && this.#executed) {
      // The scene already ended with the body on the ground: go on from its last frame.
      this.#roundEndCue = 3;
      view.timeScale = 1;
    } else if (reason === 'KILL' && loser) {
      const c = view.character(loser.slot);
      c?.die(Math.random() < 0.6 ? 'defeatBack' : 'defeatKnees');
      view.timeScale = view.director.cinematicMotion ? 0.4 : 1;
      view.director.play(view.director.fall(loser.slot));
    } else if (reason === 'SIMULTANEOUS') {
      view.timeScale = view.director.cinematicMotion ? 0.5 : 1;
      this.#each((c, slot) => c.die(slot === 0 ? 'defeatBack' : 'defeatKnees'));
      view.director.play(view.director.side(3));
    } else if (reason === 'FALSE_START' && loser) {
      audio.click(0, 900);
      const c = view.character(loser.slot);
      c?.draw(900);
      view.director.play(view.director.hero(loser.slot));
    } else {
      view.director.play(view.director.side(3));
    }
  }

  #updateRoundEnd(dt: number): void {
    const { view, audio } = this;
    const snapshot = this.#snapshot!;
    this.#sinceRoundEnd += dt;
    const t = this.#sinceRoundEnd;
    if (this.#roundEndCue === 0 && t > 0.7) {
      this.#roundEndCue = 1;
      view.timeScale = 1;
    }
    if (this.#roundEndCue === 1 && t > 1.15) {
      this.#roundEndCue = 2;
      if (['KILL', 'SIMULTANEOUS'].includes(snapshot.roundReason)) {
        audio.bodyFall();
        for (const p of snapshot.players) {
          if (p.id === snapshot.roundWinnerId) continue;
          view.character(p.slot)?.bone('hips').getWorldPosition(from);
          from.y = 0.1;
          view.effects.fallDust(from);
          view.effects.gore.pool(from, 0.55 + Math.random() * 0.25);
        }
      }
    }
    if (this.#roundEndCue === 2 && t > 2.1) {
      this.#roundEndCue = 3;
      const winner = snapshot.players.find((p) => p.id === snapshot.roundWinnerId);
      if (winner) {
        this.#celebrate(winner);
        view.director.play(view.director.hero(winner.slot));
        audio.spur();
      }
    }
  }

  #updateOverlays(dt: number): void {
    this.#hurt *= Math.exp(-2.6 * dt);
    this.#flash *= Math.exp(-7 * dt);
    const { hurt, flash } = hudElements;
    if (hurt) hurt.style.opacity = this.#hurt.toFixed(3);
    if (flash) flash.style.opacity = (this.#flash * 0.35).toFixed(3);
  }

  /** Hands React a new object only when something it shows has changed. */
  #publish(s: RoomSnapshot, me: PlayerSnapshot | undefined): void {
    const match: UiMatch = {
      phase: s.phase,
      mode: s.mode,
      arena: s.arena,
      roundsToWin: s.roundsToWin,
      finisher: s.finisher,
      spectating: !me,
      crowd: s.crowd ?? [],
      crowdStarted: s.crowdStarted ?? false,
      secondsLeft:
        s.phaseEndsAt && ['CHARACTER_SELECTION', 'FINISHER'].includes(s.phase)
          ? Math.max(0, Math.ceil((s.phaseEndsAt - this.session.now()) / 1000))
          : null,
      round: s.round,
      roundWinnerId: s.roundWinnerId,
      roundReason: s.roundReason,
      matchWinnerId: s.matchWinnerId,
      localId: this.session.localId,
      kind: this.session.kind,
      roomCode: this.session.roomCode,
      count: this.#count,
      signalled: this.#signalled,
      ammo: this.#me?.ammo ?? me?.fighter.ammo ?? 0,
      weaponState: this.#me?.weaponState ?? 'HOLSTERED',
      players: s.players.map((p) => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        character: p.character,
        weapon: p.weapon,
        isBot: p.isBot,
        ready: p.ready,
        loaded: p.loaded,
        connected: p.connected,
        wantsRematch: p.wantsRematch,
        roundsWon: p.roundsWon,
        pingMs: p.pingMs,
        cosmetics: p.cosmetics,
        health: p.fighter.health,
        disarmed: p.fighter.lostGunArm,
        stats: p.stats,
      })),
    };
    const key = JSON.stringify(match);
    if (key === this.#uiKey) return;
    this.#uiKey = key;
    useMatch.setState({ match });
  }

  dispose(): void {
    this.#disposed = true;
    this.controls.enabled = false;
    this.controls.release();
    this.view.timeScale = 1;
    this.view.effects.gore.wash();
    this.session.leave();
    useMatch.setState({ match: null, reward: null, feedback: null, connection: 'connected' });
  }
}
