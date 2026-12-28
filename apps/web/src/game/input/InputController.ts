import type { Settings } from '../../stores/settings.ts';

export interface InputHandlers {
  draw(): void;
  fire(): void;
  reload(): void;
  taunt(): void;
  finish(): void;
  skip(): void;
  steady(active: boolean): void;
  look(dx: number, dy: number): void;
  menu(): void;
  lockChange(locked: boolean): void;
}

/** Translates mouse and keyboard into game actions. It knows nothing about rules. */
export class InputController {
  enabled = false;
  #abort = new AbortController();
  #settings: Settings;
  #steady = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    settings: Settings,
    private readonly handlers: InputHandlers,
  ) {
    this.#settings = settings;
    const options = { signal: this.#abort.signal };
    window.addEventListener('keydown', (e) => this.#key(e), options);
    canvas.addEventListener('mousedown', (e) => this.#down(e), options);
    window.addEventListener('mouseup', (e) => this.#up(e), options);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options);
    document.addEventListener(
      'mousemove',
      (e) => {
        if (this.enabled) this.handlers.look(e.movementX, e.movementY);
      },
      options,
    );
    document.addEventListener('pointerlockchange', () => handlers.lockChange(this.locked), options);
    window.addEventListener('blur', () => this.#setSteady(false), options);
  }

  configure(settings: Settings): void {
    this.#settings = settings;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  lock(): void {
    if (this.locked) return;
    // Raw movement skips the acceleration of the system: the same travel always turns the same angle.
    if (this.#settings.rawInput) void this.#request({ unadjustedMovement: true });
    else void this.#request();
  }

  async #request(options?: { unadjustedMovement: boolean }): Promise<void> {
    try {
      await this.canvas.requestPointerLock(options);
    } catch (e) {
      // Not every system offers raw movement. Any other refusal means there was no recent gesture,
      // and the player is then asked to click.
      if (options && e instanceof DOMException && e.name === 'NotSupportedError') await this.#request();
    }
  }

  release(): void {
    if (this.locked) document.exitPointerLock();
    this.#setSteady(false);
  }

  #key(e: KeyboardEvent): void {
    if (e.repeat || (e.target instanceof HTMLElement && e.target.closest('input, [role=dialog]'))) return;
    if (e.code === 'Escape') return this.handlers.menu();
    if (!this.enabled) return;
    const { keys } = this.#settings;
    if (e.code === keys.draw) {
      e.preventDefault();
      this.handlers.draw();
    } else if (e.code === keys.reload) this.handlers.reload();
    else if (e.code === keys.taunt) this.handlers.taunt();
    else if (e.code === keys.finish) this.handlers.finish();
    else if (e.code === 'Enter') this.handlers.skip();
  }

  #down(e: MouseEvent): void {
    if (!this.enabled) return;
    if (!this.locked) this.lock();
    if (e.button === 0) this.handlers.fire();
    if (e.button === 2) this.#setSteady(this.#settings.steadyToggle ? !this.#steady : true);
  }

  #up(e: MouseEvent): void {
    if (e.button === 2 && !this.#settings.steadyToggle) this.#setSteady(false);
  }

  #setSteady(active: boolean): void {
    if (active === this.#steady) return;
    this.#steady = active;
    this.handlers.steady(active);
  }

  /** The game ended the hold by itself, e.g. because breath ran out. */
  clearSteady(): void {
    this.#steady = false;
  }

  dispose(): void {
    this.release();
    this.#abort.abort();
  }
}
