import { BUTTON } from '@dead-noon/game-core';
import type { OutlawAction, OutlawSettings, Settings } from '../../stores/settings.ts';

const HELD: Partial<Record<OutlawAction, number>> = {
  forward: BUTTON.forward,
  back: BUTTON.back,
  left: BUTTON.left,
  right: BUTTON.right,
  run: BUTTON.run,
  jump: BUTTON.jump,
  crouch: BUTTON.crouch,
  roll: BUTTON.roll,
  interact: BUTTON.interact,
  reload: BUTTON.reload,
  heal: BUTTON.heal,
  drop: BUTTON.drop,
  dynamite: BUTTON.dynamite,
  slot1: BUTTON.slot1,
  slot2: BUTTON.slot2,
  slot3: BUTTON.slot3,
};
const RADIANS_PER_PIXEL = 0.0022;

/** Keyboard and mouse of the first-person mode, as the bits of a command. */
export class FpsInput {
  yaw = 0;
  pitch = 0;
  /** Multiplies the sensitivity, for zoomed sights. */
  zoom = 1;
  onScores: (open: boolean) => void = () => {};
  onInspect: () => void = () => {};
  /** Asked when the wheel turns, because only the game knows what is in the hands. */
  nextSlot: (step: 1 | -1) => number = () => 0;
  /** Number keys while there is a list on the screen. Returns whether it took the key. */
  pick: (n: number) => boolean = () => false;
  #held = 0;
  /** Presses shorter than a tick still count in the next one. */
  #tapped = 0;
  #enabled = false;
  #settings: Settings;
  #abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    settings: Settings,
    private readonly lock: () => void,
  ) {
    this.#settings = settings;
    const options = { signal: this.#abort.signal };
    window.addEventListener('keydown', (e) => this.#key(e, true), options);
    window.addEventListener('keyup', (e) => this.#key(e, false), options);
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.#enabled) return;
        // The click that captures the mouse is not a shot.
        if (!this.locked) return this.lock();
        if (e.button === 0) this.#press(BUTTON.fire, true);
        if (e.button === 2) this.#toggleable(BUTTON.aim, true, this.#outlaw.aimToggle);
      },
      options,
    );
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 0) this.#press(BUTTON.fire, false);
        if (e.button === 2) this.#toggleable(BUTTON.aim, false, this.#outlaw.aimToggle);
      },
      options,
    );
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.locked && Math.abs(e.deltaY) > 1) this.#tapped |= this.nextSlot(e.deltaY > 0 ? 1 : -1);
      },
      { ...options, passive: true },
    );
    document.addEventListener('mousemove', (e) => this.#look(e), options);
    window.addEventListener('blur', () => this.release(), options);
    // Ctrl is a key of the game, and Ctrl+W would close the page without asking.
    window.addEventListener(
      'beforeunload',
      (e) => {
        if (this.#enabled) e.preventDefault();
      },
      options,
    );
  }

  get #outlaw(): OutlawSettings {
    return this.#settings.outlaw;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  set enabled(on: boolean) {
    if (on === this.#enabled) return;
    this.#enabled = on;
    this.release();
  }

  configure(settings: Settings): void {
    this.#settings = settings;
  }

  /** Lets go of everything, e.g. when the window loses the focus. */
  release(): void {
    this.#held = this.#tapped = 0;
  }

  /** Forgets what was pressed while nobody was asking, so that it does not happen in the next life. */
  forget(): void {
    this.#tapped = 0;
  }

  /** Buttons of the next tick. */
  take(): number {
    const buttons = this.#held | this.#tapped;
    this.#tapped = 0;
    return this.#enabled ? buttons : 0;
  }

  #press(bit: number, down: boolean): void {
    if (down) {
      this.#held |= bit;
      this.#tapped |= bit;
    } else this.#held &= ~bit;
  }

  #toggleable(bit: number, down: boolean, toggle: boolean): void {
    if (!toggle) this.#press(bit, down);
    else if (down) this.#held ^= bit;
  }

  #key(e: KeyboardEvent, down: boolean): void {
    if (e.target instanceof HTMLElement && e.target.closest('input, [role=dialog]')) return;
    if (!this.#enabled) return;
    // Crouched, any key is a shortcut of the browser: save, find, bookmark, reload…
    if (e.ctrlKey || e.metaKey || e.altKey) e.preventDefault();
    // The row of numbers goes on with the key after the zero.
    const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
    const listed = e.code === 'Minus' ? 11 : digit ? Number(digit) || 10 : 0;
    if (down && !e.repeat && listed && this.pick(listed)) return e.preventDefault();
    const { keys, crouchToggle } = this.#outlaw;
    const action = (Object.keys(keys) as OutlawAction[]).find((a) => keys[a] === e.code);
    // C also crouches, for browsers where Ctrl plus another key does something else.
    const known = action ?? (e.code === 'KeyC' ? 'crouch' : null);
    if (!known) return;
    e.preventDefault();
    if (known === 'scores') return this.onScores(down);
    if (e.repeat) return;
    if (known === 'inspect') {
      if (down) this.onInspect();
      return;
    }
    const bit = HELD[known]!;
    if (known === 'crouch') this.#toggleable(bit, down, crouchToggle);
    else this.#press(bit, down);
  }

  #look(e: MouseEvent): void {
    if (!this.#enabled || !this.locked) return;
    const k = RADIANS_PER_PIXEL * this.#settings.sensitivity * this.zoom;
    this.yaw -= e.movementX * k;
    if (Math.abs(this.yaw) > Math.PI) this.yaw -= Math.sign(this.yaw) * Math.PI * 2;
    const down = this.#settings.invertY ? -e.movementY : e.movementY;
    this.pitch = Math.min(1.5, Math.max(-1.5, this.pitch - down * k));
  }

  dispose(): void {
    this.#abort.abort();
  }
}
