import { DEFAULT_COSMETICS } from '@dead-noon/game-core';
import type { RoomKind, RoomOptions } from '@dead-noon/protocol';
import type { Cosmetics } from '@dead-noon/shared-types';
import { joinOptions, knownAccount } from '../../api.ts';
import type { CharacterLook } from '../characters/Character.ts';
import { useMatch } from '../../stores/match.ts';
import { type Settings, usePreferences } from '../../stores/settings.ts';
import { AudioSystem } from '../audio/AudioSystem.ts';
import { DuelController } from '../combat/DuelController.ts';
import { InputController } from '../input/InputController.ts';
import type { Action, DuelSession } from '../networking/DuelSession.ts';
import { OnlineSession } from '../networking/OnlineSession.ts';
import { TrainingSession } from '../networking/TrainingSession.ts';
import { GameView } from './GameView.ts';
import { type Portrait, Portraits } from './Portraits.ts';

/** Entry point used by the interface. Owns the single scene that lives behind every screen. */
export class GameClient {
  readonly #view: GameView;
  readonly #audio = new AudioSystem();
  readonly #input: InputController;
  readonly #portraits = new Portraits();
  #duel: DuelController | null = null;
  #session: DuelSession | null = null;
  #abort = new AbortController();
  #queue: AbortController | null = null;
  #unsubscribe: () => void;

  constructor(canvas: HTMLCanvasElement) {
    const { settings } = usePreferences.getState();
    this.#view = new GameView(canvas);
    this.#input = new InputController(canvas, settings, {
      draw: () => this.#duel?.input.draw(),
      fire: () => this.#duel?.input.fire(),
      reload: () => this.#duel?.input.reload(),
      taunt: () => this.#duel?.input.taunt(),
      finish: () => this.#duel?.input.finish(),
      skip: () => this.#duel?.input.skip(),
      steady: (active) => this.#duel?.input.steady(active),
      look: (dx, dy) => this.#duel?.input.look(dx, dy),
      menu: () => this.openSettings(!useMatch.getState().settingsOpen),
      lockChange: (pointerLocked) => {
        useMatch.setState({ pointerLocked });
        // Browsers swallow Escape while the pointer is locked; losing the lock is the only sign.
        if (!pointerLocked && this.#input.enabled && document.hasFocus()) this.openSettings(true);
      },
    });
    this.#view.onFrame = (dt) => this.#duel?.update(dt);
    this.#view.onCamera = () => this.#duel?.updateCrosshair();
    const { signal } = this.#abort;
    for (const type of ['pointerdown', 'keydown'] as const) {
      window.addEventListener(type, () => this.#audio.unlock(), { signal });
    }
    this.#configure(settings);
    this.#unsubscribe = usePreferences.subscribe((s, previous) => {
      if (s.settings !== previous.settings) this.#configure(s.settings);
    });
  }

  async start(): Promise<void> {
    // Signs are painted on canvases, which do not wait for web fonts by themselves.
    await document.fonts.load('48px Rye').catch(() => []);
    await this.#view.preload();
    this.#view.start();
    useMatch.setState({ ready: true });
  }

  #configure(settings: Settings): void {
    this.#view.configure(settings);
    this.#audio.configure(settings);
    this.#input.configure(settings);
    this.#duel?.configure(settings);
  }

  openSettings(open: boolean): void {
    useMatch.setState({ settingsOpen: open });
    if (open) this.#input.release();
    // Only offline play can stop the clock.
    if (this.#session?.kind === 'training') this.#session.paused = open;
  }

  // ---------------------------------------------------------------- scenes

  showMenu(customizing = false): void {
    if (this.#duel) return;
    const { character, weapon } = usePreferences.getState().profile;
    this.#view.setCharacter(1, null);
    this.#view.setArena('dustfall');
    this.#view.setCharacter(0, { character, weapon, cosmetics: this.#cosmetics() });
    this.#view.setStage('menu');
    this.#view.turnHero(0, false);
    const { director } = this.#view;
    if (this.#view.character(0)?.animation.state !== 'idle') this.#view.character(0)?.reset('idle');
    director.play(customizing ? director.customize() : director.menu(), 0.9);
    this.#audio.setMusic('theme');
  }

  #cosmetics(): Cosmetics {
    return knownAccount()?.cosmetics ?? DEFAULT_COSMETICS;
  }

  /** Applies a choice to the hero of the customization screen right away. */
  preview(look: CharacterLook): void {
    this.#view.setCharacter(0, { cosmetics: this.#cosmetics(), ...look });
    this.#view.setStage('menu');
  }

  /** Frames the part being chosen and poses the hero for it. */
  focusHero(focus: 'body' | 'head' | 'gun'): void {
    const { director } = this.#view;
    const hero = this.#view.character(0);
    hero?.reset('idle');
    if (focus === 'gun') hero?.takeAim();
    // In profile, so the whole gun shows.
    this.#view.turnHero(focus === 'gun' ? 1.35 : 0, false);
    director.play(director.customize(focus), 0.5);
  }

  celebrate(style: string): void {
    const hero = this.#view.character(0);
    hero?.reset('idle');
    hero?.takeAim();
    hero?.celebrate(style);
  }

  turnHero(radians: number): void {
    this.#view.turnHero(radians);
  }

  portrait(portrait: Portrait): Promise<string> {
    return this.#portraits.get(portrait);
  }

  get session(): DuelSession | null {
    return this.#session;
  }

  startTraining(): void {
    this.#begin(new TrainingSession(usePreferences.getState().profile, this.#cosmetics()));
  }

  async createRoom(kind: RoomKind, room: RoomOptions): Promise<string> {
    const session = await OnlineSession.create(kind, { ...(await joinOptions()), ...room });
    this.#begin(session);
    return session.roomCode;
  }

  /** Returns the room code once an opponent is found, or null when the search is cancelled. */
  async findRanked(): Promise<string | null> {
    this.cancelSearch();
    const queue = (this.#queue = new AbortController());
    const session = await OnlineSession.ranked(await joinOptions(), queue.signal);
    if (!session) return null;
    this.#begin(session);
    return session.roomCode;
  }

  cancelSearch(): void {
    this.#queue?.abort();
    this.#queue = null;
  }

  async joinRoom(code: string, password?: string): Promise<void> {
    if (this.#session?.roomCode === code) return;
    this.#begin(await OnlineSession.join(code, { ...(await joinOptions()), ...(password && { password }) }));
  }

  #begin(session: DuelSession): void {
    this.leave();
    this.#session = session;
    session.onStatus = (connection) => useMatch.setState({ connection });
    if (session instanceof OnlineSession) session.onReward = (reward) => useMatch.setState({ reward });
    this.#duel = new DuelController(
      session,
      this.#view,
      this.#audio,
      this.#input,
      usePreferences.getState().settings,
    );
  }

  send(action: Action): void {
    this.#session?.send(action);
  }

  startCrowd(): void {
    this.#session?.startCrowd?.();
  }

  lockPointer(): void {
    this.#input.lock();
  }

  leave(): void {
    this.#duel?.dispose();
    this.#duel = null;
    this.#session = null;
  }

  dispose(): void {
    this.leave();
    this.#abort.abort();
    this.#unsubscribe();
    this.#input.dispose();
    this.#audio.dispose();
    this.#portraits.dispose();
    this.#view.dispose();
  }
}
