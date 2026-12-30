import type { FlourishCue } from '../outlaw/flourishes.ts';
import type { GunId, LootKind, MeleeId, Surface } from '@dead-noon/shared-types';
import { renderShot, SHOTS } from './gunSounds.ts';
import { type SampleId, Samples } from './samples.ts';
import type { Settings } from '../../stores/settings.ts';

type Bus = 'music' | 'effects' | 'ambience';
export type MusicTrack = 'theme' | 'tension' | null;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Original theme in D minor. Rows are [beat, midi note, beats]. */
const WHISTLE: [number, number, number][] = [
  [0, 74, 1.5],
  [1.5, 81, 0.5],
  [2, 79, 0.5],
  [2.5, 77, 0.5],
  [3, 76, 1],
  [4, 74, 2.5],
  [7, 72, 0.5],
  [7.5, 74, 0.5],
  [8, 77, 1.5],
  [9.5, 76, 0.5],
  [10, 74, 1],
  [11, 72, 1],
  [12, 69, 3],
  [16, 74, 1.5],
  [17.5, 81, 0.5],
  [18, 82, 1],
  [19, 81, 1],
  [20, 79, 2.5],
  [23, 77, 0.5],
  [23.5, 76, 0.5],
  [24, 77, 1],
  [25, 76, 1],
  [26, 73, 2],
  [28, 74, 3.5],
];
/** One chord per bar: bass then arpeggio. */
const CHORDS = [
  [38, 57, 62, 65],
  [38, 57, 62, 65],
  [34, 58, 62, 65],
  [33, 57, 61, 64],
  [38, 57, 62, 65],
  [43, 58, 62, 67],
  [33, 57, 61, 64],
  [38, 57, 62, 65],
];
const BEAT = 60 / 92;

/**
 * How loud each one is, against the others, and how much of the street answers. The recording gives the
 * voice, at its own speed, and what is synthesised under it gives the size.
 */
const REPORTS: Record<GunId, { gain: number; echo: number; voice: SampleId; speed: number }> = {
  revolver: { gain: 1.25, echo: 0.55, voice: 'revolver', speed: 1 },
  heavy: { gain: 1.6, echo: 0.8, voice: 'heavy', speed: 0.88 },
  derringer: { gain: 0.95, echo: 0.35, voice: 'derringer', speed: 1.08 },
  rifle: { gain: 1.45, echo: 1.05, voice: 'rifle', speed: 1 },
  shotgun: { gain: 1.65, echo: 0.75, voice: 'shotgun', speed: 1 },
  blunderbuss: { gain: 1.85, echo: 0.9, voice: 'shotgun', speed: 0.72 },
  sharps: { gain: 1.85, echo: 1.2, voice: 'rifle', speed: 0.7 },
};
/** Different renders of the same shot, so that a series does not sound like a machine. */
const TAKES = 3;

/**
 * Recordings where there are any, and synthesis for everything else, for what changes with every use,
 * and for the first moments, while the files are still on their way.
 */
export class AudioSystem {
  #ctx: AudioContext | null = null;
  #buses!: Record<Bus, GainNode>;
  #reverb!: ConvolverNode;
  #noise!: AudioBuffer;
  #volumes: Record<Bus, number> = { music: 0.5, effects: 0.8, ambience: 0.6 };
  #track: MusicTrack = null;
  #trackGain: GainNode | null = null;
  #nextBar = 0;
  #bar = 0;
  #plucks = new Map<number, AudioBuffer>();
  #timer = 0;
  #samples: Samples | null = null;
  /** Loose sand in the desert towns, packed earth in the others. */
  ground: 'sand' | 'earth' = 'sand';
  /** Where the sound being made comes from. Null is inside the head of the listener. */
  #where: { x: number; y: number; z: number; reach: number } | null = null;

  /** Browsers only allow sound after a gesture; call this from one. */
  unlock(): void {
    if (this.#ctx) {
      if (this.#ctx.state === 'suspended') void this.#ctx.resume();
      return;
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.#ctx = ctx;
    this.#samples = new Samples(ctx);
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -10;
    master.ratio.value = 5;
    master.connect(ctx.destination);
    const bus = (name: Bus) => {
      const g = ctx.createGain();
      g.gain.value = this.#volumes[name];
      g.connect(master);
      return g;
    };
    this.#buses = { music: bus('music'), effects: bus('effects'), ambience: bus('ambience') };

    this.#noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.#noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Street echo: a few slap-backs off the buildings, then a dusty tail.
    const length = Math.floor(ctx.sampleRate * 1.9);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / length) * 7) * 0.35;
      for (const [time, gain] of [
        [0.09, 0.8],
        [0.17, 0.55],
        [0.31, 0.4],
        [0.52, 0.22],
      ] as const) {
        const at = Math.floor((time + ch * 0.011) * ctx.sampleRate);
        for (let i = 0; i < 500; i++) d[at + i]! += (Math.random() * 2 - 1) * gain * Math.exp(-i / 130);
      }
    }
    this.#reverb = ctx.createConvolver();
    this.#reverb.buffer = impulse;
    this.#reverb.connect(this.#buses.effects);
    const musicSend = ctx.createGain();
    musicSend.gain.value = 0.25;
    this.#buses.music.connect(musicSend).connect(this.#reverb);

    this.#startWind();
    this.#startDesert();
    this.#timer = window.setInterval(() => this.#schedule(), 200);
    const track = this.#track;
    this.#track = null;
    this.setMusic(track);
  }

  configure(settings: Settings): void {
    this.#volumes = { music: settings.music, effects: settings.effects, ambience: settings.ambience };
    if (!this.#ctx) return;
    for (const name of Object.keys(this.#volumes) as Bus[]) {
      this.#buses[name].gain.setTargetAtTime(this.#volumes[name], this.#ctx.currentTime, 0.05);
    }
  }

  // ---------------------------------------------------------------- building blocks

  #envelope(peak: number, attack: number, decay: number, at: number): GainNode {
    const g = this.#ctx!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    return g;
  }

  #out(node: AudioNode, wet = 0, pan = 0): void {
    const panner = this.#where ? this.#placed(this.#where) : this.#ctx!.createStereoPanner();
    if (panner instanceof StereoPannerNode) panner.pan.value = pan;
    node.connect(panner).connect(this.#buses.effects);
    if (wet > 0) {
      const send = this.#ctx!.createGain();
      send.gain.value = wet;
      panner.connect(send).connect(this.#reverb);
    }
  }

  #placed({ x, y, z, reach }: { x: number; y: number; z: number; reach: number }): PannerNode {
    return new PannerNode(this.#ctx!, {
      // Cheap panning: many shots may sound at once.
      panningModel: 'equalpower',
      distanceModel: 'inverse',
      refDistance: reach,
      rolloffFactor: 1.4,
      positionX: x,
      positionY: y,
      positionZ: z,
    });
  }

  /** Everything played by the function comes from a point of the world. */
  from(at: { x: number; y: number; z: number }, reach: number, play: () => void): void {
    this.#where = { x: at.x, y: at.y, z: at.z, reach };
    play();
    this.#where = null;
  }

  /** Ears of the player: a position and the direction of the view. */
  listen(at: { x: number; y: number; z: number }, forward: { x: number; y: number; z: number }): void {
    const listener = this.#ctx?.listener;
    // Firefox lacks the parameters and keeps the older methods.
    if (!listener) return;
    if (!listener.positionX) {
      listener.setPosition(at.x, at.y, at.z);
      listener.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
      return;
    }
    listener.positionX.value = at.x;
    listener.positionY.value = at.y;
    listener.positionZ.value = at.z;
    listener.forwardX.value = forward.x;
    listener.forwardY.value = forward.y;
    listener.forwardZ.value = forward.z;
  }

  /** Plays a recording, and tells whether there was one. */
  #play(
    id: SampleId,
    o: {
      gain?: number;
      speed?: number;
      wet?: number;
      at?: number;
      vary?: number;
      air?: number;
      seconds?: number;
    } = {},
  ): boolean {
    const ctx = this.#ctx;
    const sample = this.#samples?.pick(id);
    if (!ctx || !sample) return false;
    const { gain = 1, speed = 1, wet = 0, vary = 0.06, air, seconds } = o;
    const at = o.at ?? ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = speed * (1 + (Math.random() - 0.5) * 2 * vary);
    const g = ctx.createGain();
    g.gain.value = gain * sample.level;
    if (air) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.3;
      filter.frequency.value = air;
      source.connect(filter).connect(g);
    } else source.connect(g);
    this.#out(g, wet);
    source.start(at, sample.start);
    if (seconds) {
      g.gain.setValueAtTime(gain * sample.level, at + seconds * 0.6);
      g.gain.linearRampToValueAtTime(0, at + seconds);
      source.stop(at + seconds);
    }
    return true;
  }

  #hiss(o: {
    at?: number;
    peak: number;
    attack?: number;
    decay: number;
    type?: BiquadFilterType;
    from: number;
    to?: number;
    q?: number;
    wet?: number;
    pan?: number;
  }) {
    const ctx = this.#ctx;
    if (!ctx) return;
    const at = o.at ?? ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.#noise;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'bandpass';
    filter.Q.value = o.q ?? 1;
    filter.frequency.setValueAtTime(o.from, at);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, at + (o.attack ?? 0.002) + o.decay);
    const g = this.#envelope(o.peak, o.attack ?? 0.002, o.decay, at);
    source.connect(filter).connect(g);
    this.#out(g, o.wet, o.pan);
    source.start(at, Math.random());
    source.stop(at + (o.attack ?? 0.002) + o.decay + 0.05);
  }

  #tone(o: {
    at?: number;
    peak: number;
    attack?: number;
    decay: number;
    from: number;
    to?: number;
    type?: OscillatorType;
    wet?: number;
    pan?: number;
  }) {
    const ctx = this.#ctx;
    if (!ctx) return;
    const at = o.at ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.attack ?? 0.002) + o.decay);
    const g = this.#envelope(o.peak, o.attack ?? 0.002, o.decay, at);
    osc.connect(g);
    this.#out(g, o.wet, o.pan);
    osc.start(at);
    osc.stop(at + (o.attack ?? 0.002) + o.decay + 0.05);
  }

  // ---------------------------------------------------------------- effects

  gunshot(own: boolean, heavy = false): void {
    const k = own ? 1 : 0.75;
    if (this.#play(heavy ? 'heavy' : 'revolver', { gain: 1.1 * k, wet: 0.9, speed: heavy ? 0.9 : 1 })) {
      this.#tone({ peak: 0.9 * k, decay: 0.17, from: heavy ? 135 : 165, to: 42, wet: 0.3 });
      return;
    }
    const pan = own ? 0.12 : -0.05;
    this.#hiss({ peak: 1.5 * k, decay: 0.05, type: 'highpass', from: 1800, wet: 0.5, pan });
    this.#hiss({
      peak: 1.7 * k,
      decay: heavy ? 0.34 : 0.24,
      type: 'lowpass',
      from: heavy ? 2600 : 3800,
      to: 240,
      wet: 1.1,
      pan,
    });
    this.#tone({ peak: 1.2 * k, decay: 0.17, from: heavy ? 135 : 165, to: 42, wet: 0.3, pan });
  }

  #shots = new Map<string, AudioBuffer>();
  #take = 0;
  #shot(id: keyof typeof SHOTS): AudioBuffer {
    const ctx = this.#ctx!;
    const key = `${id}${this.#take++ % TAKES}`;
    let buffer = this.#shots.get(key);
    if (!buffer) {
      const data = renderShot(SHOTS[id], ctx.sampleRate, Math.random);
      buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buffer.getChannelData(0).set(data);
      this.#shots.set(key, buffer);
    }
    return buffer;
  }

  /** Renders every shot ahead of time, a few milliseconds each, so that none delays a frame. */
  prepareShots(): void {
    const queue = (Object.keys(SHOTS) as (keyof typeof SHOTS)[]).flatMap((id) => Array(TAKES).fill(id));
    const next = () => {
      if (!this.#ctx || this.#shots.size >= queue.length) return;
      this.#take = this.#shots.size % TAKES;
      this.#shot(queue[this.#shots.size] as keyof typeof SHOTS);
      setTimeout(next, 30);
    };
    next();
  }

  #playShot(id: keyof typeof SHOTS, gain: number, echo: number, distance: number): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    const source = ctx.createBufferSource();
    source.buffer = this.#shot(id);
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    // Air takes the edge first: far shots are only a knock and its echo.
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.Q.value = 0.3;
    air.frequency.value = 700 + 19_000 * Math.exp(-distance / 24);
    const g = ctx.createGain();
    g.gain.value = gain;
    source.connect(air).connect(g);
    this.#out(g, echo * (0.55 + distance / 55));
    source.start(ctx.currentTime + distance / 343);
  }

  /** Report of a gun of the Outlaw mode. */
  report(gun: GunId, distance: number): void {
    const { gain, echo, voice, speed } = REPORTS[gun];
    const at = this.#in(distance / 343);
    const air = 700 + 19_000 * Math.exp(-distance / 24);
    const recorded = this.#play(voice, { gain: gain * 0.62, speed, wet: echo * 0.5, at, air, vary: 0.03 });
    this.#playShot(gun, gain * (recorded ? 0.5 : 1), echo, distance);
  }

  /** What the hands do after a shot: a hammer, a lever or a pair of locks. */
  cycle(gun: GunId): void {
    if (gun === 'rifle' || gun === 'sharps') {
      this.#rattle(0, 1300, 0.34);
      this.#rattle(0.08, 900, 0.3);
      this.#rattle(0.27, 1700, 0.42);
      this.#tone({ at: this.#in(0.3), peak: 0.05, decay: 0.16, from: 3900, type: 'triangle' });
    } else if (gun === 'shotgun') this.click(0.04, 1500, 0.2);
    else if (gun === 'blunderbuss') this.#rattle(0.05, 700, 0.22);
    else if (gun === 'heavy') {
      this.click(0, 1300, 0.34);
      this.click(0.07, 1750, 0.3);
    } else {
      this.click(0, 2100, 0.24);
      this.click(0.045, 2700, 0.2);
    }
  }

  /** One round, or a whole load, going into its place. */
  load(gun: GunId): void {
    const speed = { shotgun: 0.86, blunderbuss: 0.7, sharps: 0.78, heavy: 0.92 }[gun as string] ?? 1.05;
    if (this.#play('reload', { gain: 0.42, speed, vary: 0.04 })) {
      if (gun === 'blunderbuss')
        this.#tone({ at: this.#in(0.35), peak: 0.4, decay: 0.09, from: 210, to: 120 });
      return;
    }
    if (gun === 'shotgun') {
      this.#tone({ peak: 0.3, decay: 0.07, from: 320, to: 190 });
      this.#tone({ at: this.#in(0.11), peak: 0.3, decay: 0.07, from: 350, to: 200 });
      this.#rattle(0.24, 1000, 0.5);
    } else if (gun === 'blunderbuss') {
      this.#hiss({ peak: 0.22, attack: 0.05, decay: 0.24, from: 1900, to: 900, q: 1.5 });
      this.#tone({ at: this.#in(0.3), peak: 0.4, decay: 0.09, from: 210, to: 120 });
    } else if (gun === 'rifle') {
      this.click(0, 1500, 0.3);
      this.#rattle(0.07, 1150, 0.26);
    } else {
      this.click(0, 2200, 0.35);
      this.click(0.06, 1500, 0.3);
    }
  }

  #in = (seconds: number) => (this.#ctx?.currentTime ?? 0) + seconds;
  /** Two pieces of metal sliding into place. */
  #rattle(delay: number, pitch: number, peak: number): void {
    const at = this.#in(delay);
    this.#hiss({ at, peak, attack: 0.006, decay: 0.05, from: pitch * 1.6, to: pitch * 0.8, q: 2.4 });
    this.#tone({ at: at + 0.012, peak: peak * 0.4, decay: 0.04, from: pitch * 0.42, type: 'square' });
    this.#hiss({ at: at + 0.035, peak: peak * 0.8, decay: 0.022, from: pitch * 2.4, q: 5 });
  }

  explosion(distance: number): void {
    const at = this.#in(distance / 343);
    const air = 900 + 19_000 * Math.exp(-distance / 40);
    const recorded = this.#play('explosion', { gain: 1.7, wet: 0.8, at, air, speed: 0.92 });
    this.#playShot('dynamite', recorded ? 1.7 : 2.6, 1.2, distance);
  }

  /** A match on the fuse. */
  strikeMatch(): void {
    this.#hiss({ peak: 0.35, attack: 0.02, decay: 0.22, from: 3200, to: 6400, q: 0.8 });
  }

  /** A moment of a burning fuse. Called again and again while it lasts. */
  fuse(): void {
    this.#hiss({ peak: 0.2 + Math.random() * 0.14, attack: 0.02, decay: 0.12, from: 5200, q: 1.1 });
  }

  /** Something thrown through the air. */
  swish(): void {
    if (this.#play('whoosh', { gain: 0.35, speed: 0.75 })) return;
    this.#hiss({ peak: 0.3, attack: 0.07, decay: 0.12, from: 700, to: 2100, q: 1.2 });
  }

  /** A blade through the air: the bigger, the lower. */
  swing(blade: MeleeId): void {
    const [gain, speed] = (
      {
        switchblade: [0.32, 1.35],
        butterfly: [0.34, 1.28],
        knife: [0.4, 1.1],
        machete: [0.55, 0.82],
        axe: [0.65, 0.62],
      } as const
    )[blade];
    if (!this.#play('whoosh', { gain, speed }))
      this.#hiss({ peak: gain, attack: 0.05, decay: 0.12, from: 900 * speed, to: 2600 * speed, q: 1.3 });
  }

  /** A blade that somebody plays with, only for their own ears. */
  flourish(cue: FlourishCue, blade: MeleeId): void {
    const heavy = blade === 'axe' || blade === 'machete';
    if (cue === 'show') {
      this.leather();
      if (blade !== 'axe')
        this.#tone({ peak: 0.025, decay: 0.35, from: heavy ? 2900 : 4300, type: 'triangle' });
    } else if (cue === 'spin') {
      const speed = (heavy ? 0.7 : 1.3) * (0.94 + Math.random() * 0.12);
      if (!this.#play('whoosh', { gain: 0.2, speed }))
        this.#hiss({ peak: 0.2, attack: 0.05, decay: 0.12, from: 900, to: 2200, q: 1.3 });
    } else if (cue === 'catch') {
      this.leather();
      this.#tone({ peak: heavy ? 0.3 : 0.16, decay: 0.05, from: heavy ? 170 : 260, to: 110 });
      // It rings for a moment in the hand.
      for (const [k, peak] of [
        [1, 0.035],
        [1.5, 0.022],
        [2.76, 0.012],
      ] as const)
        this.#tone({ peak, decay: 0.55, from: (heavy ? 1480 : 2350) * k, type: 'triangle', wet: 0.4 });
    } else if (cue === 'clack') {
      // Two handles that meet, one right after the other, and a short ring. Never the same twice.
      const k = 0.95 + Math.random() * 0.1;
      this.click(0, 3300 * k, 0.4);
      this.click(0.028, 2300 * k, 0.28);
      this.#tone({ peak: 0.05, decay: 0.16, from: 3150 * k, type: 'triangle' });
      this.#tone({ peak: 0.028, decay: 0.24, from: 5080 * k, type: 'triangle', wet: 0.3 });
    } else this.click(0, cue === 'open' ? 3100 : 1900, cue === 'open' ? 0.45 : 0.3);
  }

  /** Steel leaving its sheath. */
  unsheathe(): void {
    this.#hiss({ peak: 0.16, attack: 0.09, decay: 0.1, from: 2600, to: 7200, q: 3 });
    this.#tone({ at: this.#in(0.13), peak: 0.05, decay: 0.4, from: 4300, to: 4200, type: 'triangle' });
  }

  /** A blade that finds somebody. */
  cut(deep: boolean): void {
    this.impact(true);
    this.#hiss({
      peak: 0.6,
      attack: 0.01,
      decay: deep ? 0.22 : 0.1,
      type: 'lowpass',
      from: 2600,
      to: 320,
      q: 3,
    });
    // And the way out.
    if (deep)
      this.#hiss({
        at: this.#in(0.42),
        peak: 0.4,
        attack: 0.06,
        decay: 0.14,
        type: 'lowpass',
        from: 500,
        to: 1900,
        q: 3,
      });
  }

  /** A blade against the scenery. */
  chop(surface: Surface): void {
    this.strike(surface, false);
    if (surface === 'metal' || surface === 'stone')
      this.#tone({ peak: 0.2, decay: 0.3, from: 3100, to: 2900, type: 'triangle', wet: 0.3 });
  }

  /** One step or a landing, on what is under the foot. */
  footstep(surface: Surface, weight: number): void {
    const peak = 0.42 * weight;
    if (surface === 'wood') {
      this.#tone({ peak: peak * 0.9, decay: 0.07, from: 150 + Math.random() * 40, to: 80 });
      this.#hiss({ peak: peak * 0.6, decay: 0.05, from: 900, to: 400, q: 1.5 });
      if (Math.random() < 0.06) this.creak(0.12);
    } else if (surface === 'stone' || surface === 'metal') {
      this.#hiss({ peak: peak * 0.8, decay: 0.045, from: 2100, to: 1100, q: 1.2 });
    } else if (
      surface === 'dirt' &&
      this.#play('sand', {
        gain: 0.62 * weight * (this.ground === 'sand' ? 1 : 0.4),
        speed: this.ground === 'sand' ? 1 : 0.8,
        vary: 0.12,
      })
    ) {
      // Packed earth answers with a knock, and sand hardly does.
      const knock = this.ground === 'sand' ? 0.3 : 1;
      this.#tone({ peak: peak * knock, decay: 0.06, from: 105 + Math.random() * 25, to: 55 });
    } else {
      this.#hiss({
        peak,
        attack: 0.012,
        decay: 0.09,
        from: surface === 'hay' ? 2600 : 1000,
        to: 380,
        q: 0.5,
      });
    }
    if (Math.random() < 0.4) this.#tone({ peak: 0.012 * weight, decay: 0.1, from: 5400 });
  }

  /** Bullet meeting the scenery. Off something hard it goes on singing somewhere else. */
  strike(surface: Surface, ricochet = true): void {
    if (ricochet && (surface === 'metal' || (surface === 'stone' && Math.random() < 0.6))) this.#ricochet();
    if (surface === 'glass') return this.glass(0.5);
    if (surface === 'metal') {
      this.#tone({
        peak: 0.35,
        decay: 0.35,
        from: 2600 + Math.random() * 900,
        to: 1700,
        type: 'triangle',
        wet: 0.4,
      });
    } else if (surface === 'stone') {
      this.#hiss({ peak: 0.5, decay: 0.07, from: 3200, to: 1400, q: 2, wet: 0.3 });
      if (Math.random() < 0.4) this.#tone({ peak: 0.14, decay: 0.3, from: 3400, to: 1500, wet: 0.4 });
    } else if (surface === 'wood') {
      this.#tone({ peak: 0.5, decay: 0.06, from: 260, to: 120 });
      this.#hiss({ peak: 0.45, decay: 0.06, from: 1500, to: 600, q: 1.4 });
    } else if (!this.#play('scenery', { gain: 0.45, wet: 0.2 })) this.impact(false);
  }

  #ricochet(): void {
    const from = 2300 + Math.random() * 1700;
    const decay = 0.32 + Math.random() * 0.3;
    this.#tone({ peak: 0.13, attack: 0.012, decay, from, to: from * 0.38, type: 'sawtooth', wet: 0.7 });
    this.#hiss({ peak: 0.3, attack: 0.012, decay, from: from * 1.2, to: from * 0.45, q: 9, wet: 0.6 });
  }

  /** A pane, or what a bullet leaves of it. */
  glass(gain = 1): void {
    if (this.#play('glass', { gain: 0.8 * gain, wet: 0.25 })) return;
    for (let i = 0; i < 9; i++)
      this.#tone({
        at: this.#in(i * 0.03 + Math.random() * 0.03),
        peak: 0.12 * gain,
        decay: 0.12,
        from: 2600 + Math.random() * 4200,
        type: 'triangle',
      });
    this.#hiss({ peak: 0.5 * gain, decay: 0.16, type: 'highpass', from: 3600 });
  }

  /** Boards that give way all at once. */
  shatter(): void {
    this.#tone({ peak: 0.7, decay: 0.12, from: 190, to: 70 });
    this.#hiss({ peak: 0.8, decay: 0.22, from: 1700, to: 380, q: 0.8, wet: 0.2 });
    for (let i = 0; i < 4; i++)
      this.click(0.06 + i * 0.055 + Math.random() * 0.03, 500 + Math.random() * 500, 0.35);
  }

  /** A hand on the latch, and hinges that start to turn. */
  door(open: boolean): void {
    this.click(0, 1300, 0.3);
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime + 0.08;
    // Two hinges that never agree, sliding in pitch as the leaf gains speed.
    const base = 230 + Math.random() * 120;
    for (const [k, detune] of [
      [0, 1],
      [0.05, 1.34],
    ] as const)
      for (let i = 0; i < 9; i++)
        this.#tone({
          at: at + k + i * (0.026 + i * 0.0035),
          peak: 0.09 * (1 - i / 11),
          decay: 0.03,
          from: base * detune * (open ? 1 + i * 0.07 : 1.6 - i * 0.06),
          type: 'sawtooth',
        });
    this.#hiss({ at, peak: 0.1, attack: 0.12, decay: 0.2, from: 500, to: 900, q: 0.7 });
  }

  /** A leaf reaching the wall, or its frame. */
  knock(open: boolean, strength: number): void {
    const k = 0.25 + 0.75 * strength;
    this.#tone({ peak: 0.75 * k, decay: 0.12, from: open ? 150 : 115, to: 55, wet: 0.2 });
    this.#hiss({ peak: 0.5 * k, decay: 0.05, from: 1100, to: 500, q: 1.3 });
    if (!open) this.click(0.02, 1700, 0.3 * k);
  }

  /** Old wood complaining. */
  creak(peak: number): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime;
    const base = 190 + Math.random() * 160;
    for (let i = 0; i < 7; i++) {
      this.#tone({
        at: at + i * (0.032 + Math.random() * 0.014),
        peak: peak * (0.3 + Math.random() * 0.4),
        decay: 0.035,
        from: base * (1 + i * 0.05),
        type: 'sawtooth',
      });
    }
  }

  pickup(kind: LootKind): void {
    if (kind === 'weapon' || kind === 'dynamite') this.leather();
    else if (kind === 'ammo' && this.#play('ammo', { gain: 0.7 })) return;
    else if (kind === 'ammo') for (let i = 0; i < 5; i++) this.click(i * 0.045, 2900 + (i % 3) * 500, 0.2);
    else this.bandage();
  }

  /** Cloth being torn and wound. */
  bandage(): void {
    this.#hiss({ peak: 0.3, attack: 0.05, decay: 0.2, from: 2400, to: 4200, q: 0.7 });
  }

  /** Confirms a hit to who fired. */
  confirm(killed: boolean, head: boolean): void {
    this.#tone({ peak: 0.28, decay: 0.05, from: head ? 1500 : 1050, type: 'triangle' });
    if (killed)
      this.#tone({
        at: (this.#ctx?.currentTime ?? 0) + 0.07,
        peak: 0.34,
        decay: 0.2,
        from: 620,
        to: 580,
        type: 'triangle',
      });
  }

  /** Whoever is hit complains. `deep` is a lower voice. */
  pain(speed: number, gain = 0.5): void {
    this.#play('pain', { gain, speed, vary: 0.05 });
  }

  /** The trigger of a gun with nothing in it. */
  dry(): void {
    if (!this.#play('dry', { gain: 0.5 })) this.click(0, 1100, 0.4);
  }

  /** Out of breath: one time in or out. */
  breath(out: boolean, level: number): void {
    this.#hiss({
      peak: 0.17 * level,
      attack: out ? 0.08 : 0.2,
      decay: out ? 0.42 : 0.2,
      from: out ? 1100 : 1700,
      to: out ? 520 : 2300,
      q: 0.9,
    });
  }

  /** Feet leaving the ground: cloth and a push. */
  jump(): void {
    this.cloth();
    this.breath(true, 0.7);
  }

  /** The town is told that something is on its way. */
  announce(): void {
    if (!this.#ctx) return;
    for (const [d, n] of [
      [0, 74],
      [0.16, 74],
      [0.32, 81],
    ] as const)
      for (const k of [1, 2.01, 2.98])
        this.#tone({
          at: this.#in(d),
          peak: 0.16 / k,
          attack: 0.02,
          decay: d === 0.32 ? 0.7 : 0.13,
          from: midi(n) * k,
          type: 'triangle',
          wet: 0.6,
        });
  }

  /** Somebody has a price on their head now: two low strings. */
  wanted(): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime;
    this.#pluck(38, at, 0.6, this.#buses.effects);
    this.#pluck(39, at + 0.2, 0.5, this.#buses.effects);
    this.#pluck(38, at + 0.42, 0.6, this.#buses.effects);
  }

  /** A lid that gives in. `turn` is one more pull at it. */
  pry(): void {
    this.creak(0.22);
    this.#tone({ peak: 0.25, decay: 0.05, from: 240, to: 130 });
  }

  /** Buttons of the menus. */
  button(): void {
    this.#tone({ peak: 0.16, decay: 0.045, from: 290, to: 170, type: 'triangle' });
    this.#hiss({ peak: 0.09, decay: 0.02, from: 2400, q: 3 });
  }

  hurt(): void {
    this.#tone({ peak: 0.8, decay: 0.14, from: 120, to: 52 });
    this.#hiss({ peak: 0.4, decay: 0.08, type: 'lowpass', from: 900, to: 250 });
  }

  /** A horse that is bored, or not: a snort, and sometimes the whole of it. */
  horse(): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime;
    if (Math.random() < 0.45) {
      for (let i = 0; i < 11; i++)
        this.#hiss({
          at: at + i * 0.036,
          peak: 0.2 * (1 - i / 13),
          attack: 0.006,
          decay: 0.026,
          type: 'lowpass',
          from: 850,
          to: 420,
          q: 2,
        });
      return;
    }
    // The neigh is one falling note that trembles more and more.
    const steps = 26;
    for (let i = 0; i < steps; i++) {
      const k = i / steps;
      const pitch = (1250 - 760 * k) * (1 + (i % 2 ? 0.09 : -0.07) * (0.4 + k));
      const peak = 0.1 * Math.sin(Math.min(1, k * 5) * (Math.PI / 2)) * (1 - k * 0.75);
      this.#tone({
        at: at + i * 0.043,
        peak,
        attack: 0.012,
        decay: 0.05,
        from: pitch,
        to: pitch * 0.93,
        type: 'sawtooth',
        wet: 0.5,
      });
      this.#tone({
        at: at + i * 0.043,
        peak: peak * 0.6,
        attack: 0.012,
        decay: 0.05,
        from: pitch * 1.5,
        type: 'triangle',
      });
    }
  }

  /** A crow, cattle far away, a cicada, a bird or a loose board somewhere in the town. */
  wilderness(): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime;
    const kind = Math.random();
    if (kind < 0.3 && this.#play('crow', { gain: 0.3, wet: 0.5 })) return;
    if (kind < 0.4 && this.#play('crows', { gain: 0.26, wet: 0.4, vary: 0.02 })) return;
    if (kind < 0.5 && this.#play('cattle', { gain: 0.2, wet: 0.9, speed: 0.8, air: 1500 })) return;
    if (kind < 0.62) this.creak(0.14);
    else if (kind < 0.8) {
      for (let i = 0; i < 16; i++)
        this.#hiss({ at: at + i * 0.055, peak: 0.035, attack: 0.01, decay: 0.03, from: 5600, q: 14 });
    } else {
      for (const [d, f] of [
        [0, 1900],
        [0.24, 1500],
      ] as const)
        this.#tone({ at: at + d, peak: 0.05, attack: 0.03, decay: 0.2, from: f, to: f * 0.72, wet: 1 });
    }
  }

  leather(): void {
    this.#hiss({ peak: 0.32, attack: 0.03, decay: 0.12, from: 900, to: 2600, q: 0.8 });
    this.click(0.16, 2100);
    this.click(0.21, 2900);
  }

  click(delay = 0, pitch = 2400, peak = 0.3): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime + delay;
    this.#hiss({ at, peak, decay: 0.025, from: pitch, q: 5 });
    this.#tone({ at, peak: peak * 0.25, decay: 0.03, from: pitch * 0.7, type: 'square' });
  }

  reload(durationMs: number): void {
    const d = durationMs / 1000;
    this.click(d * 0.14, 1500);
    for (let i = 0; i < 6; i++) this.click(d * (0.26 + i * 0.075), 2700 + (i % 2) * 400, 0.18);
    for (let i = 0; i < 7; i++) this.click(d * 0.78 + i * 0.028, 3600, 0.09);
    this.click(d * 0.92, 1700, 0.35);
  }

  impact(onBody: boolean): void {
    if (onBody) {
      if (this.#play('body', { gain: 0.9 })) return;
      this.#tone({ peak: 0.7, decay: 0.12, from: 150, to: 60 });
      this.#hiss({ peak: 0.5, decay: 0.09, type: 'lowpass', from: 1100, to: 300 });
    } else {
      this.#hiss({ peak: 0.4, decay: 0.12, from: 1500, to: 500, wet: 0.3 });
    }
  }

  /** Something wet coming apart. */
  gore(big = false): void {
    const k = big ? 1 : 0.65;
    this.#hiss({ peak: 1.1 * k, decay: big ? 0.3 : 0.18, type: 'lowpass', from: 1700, to: 180, q: 3 });
    this.#tone({ peak: 0.9 * k, decay: big ? 0.22 : 0.14, from: 120, to: 38 });
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime;
    // Drops hitting the ground afterwards.
    for (let i = 0; i < (big ? 9 : 4); i++) {
      const pitch = 500 + Math.random() * 900;
      this.#hiss({
        at: at + 0.25 + Math.random() * 0.7,
        peak: 0.16,
        decay: 0.04,
        from: pitch,
        to: pitch * 0.5,
        q: 5,
      });
    }
  }

  /** A revolver landing on hard dirt. */
  clank(): void {
    this.click(0, 1900, 0.4);
    this.click(0.09, 2600, 0.22);
    this.#hiss({ peak: 0.3, decay: 0.12, type: 'lowpass', from: 800, to: 250 });
    this.#tone({ peak: 0.12, decay: 0.25, from: 2300, to: 2100, type: 'triangle', wet: 0.3 });
  }

  step(): void {
    this.#hiss({ peak: 0.28, attack: 0.008, decay: 0.09, type: 'lowpass', from: 620, to: 260 });
    this.spur();
  }

  whiz(): void {
    this.#hiss({ peak: 0.6, attack: 0.02, decay: 0.16, from: 5200, to: 900, q: 7, pan: Math.random() - 0.5 });
  }

  bodyFall(): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime + 0.05;
    this.#tone({ at, peak: 0.7, decay: 0.16, from: 95, to: 45 });
    this.#hiss({ at, peak: 0.45, decay: 0.3, type: 'lowpass', from: 900, to: 200, wet: 0.2 });
  }

  cloth(): void {
    this.#hiss({ peak: 0.06, attack: 0.06, decay: 0.16, from: 1400, q: 0.6 });
  }

  spur(): void {
    this.#hiss({ peak: 0.16, decay: 0.07, type: 'lowpass', from: 520 });
    for (const [d, f] of [
      [0.03, 5200],
      [0.07, 6100],
    ] as const) {
      this.#tone({ at: (this.#ctx?.currentTime ?? 0) + d, peak: 0.022, decay: 0.12, from: f });
    }
  }

  heartbeat(level: number): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime;
    this.#tone({ at, peak: 0.5 * level, decay: 0.12, from: 62, to: 40 });
    this.#tone({ at: at + 0.19, peak: 0.36 * level, decay: 0.12, from: 56, to: 38 });
  }

  /** Church bell. `delay` places it on the audio clock ahead of time, independent of frames. */
  bell(delay: number, strength = 1): void {
    if (!this.#ctx) return;
    const at = this.#ctx.currentTime + Math.max(0, delay);
    for (const [ratio, gain, decay] of [
      [0.5, 0.35, 2.6],
      [1, 0.5, 2],
      [1.19, 0.28, 1.4],
      [1.5, 0.2, 1.1],
      [2, 0.3, 0.9],
      [2.74, 0.16, 0.5],
      [4.1, 0.1, 0.25],
    ] as const) {
      this.#tone({ at, peak: gain * strength, attack: 0.001, decay, from: 415 * ratio, wet: 0.35 });
    }
    this.#hiss({ at, peak: 0.5 * strength, decay: 0.03, type: 'highpass', from: 2500 });
  }

  tick(): void {
    this.#tone({ peak: 0.32, decay: 0.1, from: 880, to: 700, type: 'triangle', wet: 0.4 });
    this.#hiss({ peak: 0.25, decay: 0.03, from: 2200, q: 3 });
  }

  victory(): void {
    this.#sting([62, 69, 74, 77, 81], 0.13, 0.42);
  }

  defeat(): void {
    this.#sting([62, 60, 58, 57, 50], 0.24, 0.36);
  }

  #sting(notes: number[], gap: number, gain: number): void {
    if (!this.#ctx) return;
    const t = this.#ctx.currentTime + 0.05;
    notes.forEach((n, i) => {
      this.#pluck(n, t + i * gap, gain, this.#buses.music);
      this.#pluck(n - 12, t + i * gap + 0.012, gain * 0.7, this.#buses.music);
    });
  }

  // ---------------------------------------------------------------- ambience and music

  #startWind(): void {
    const ctx = this.#ctx!;
    for (const [frequency, q, gain, rate] of [
      [260, 0.7, 0.32, 0.07],
      [640, 5, 0.1, 0.13],
    ] as const) {
      const source = ctx.createBufferSource();
      source.buffer = this.#noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const depth = ctx.createGain();
      depth.gain.value = gain * 0.65;
      const sweep = ctx.createGain();
      sweep.gain.value = frequency * 0.45;
      lfo.connect(depth).connect(g.gain);
      lfo.connect(sweep).connect(filter.frequency);
      source.connect(filter).connect(g).connect(this.#buses.ambience);
      source.start(0, frequency / 400);
      lfo.start();
    }
  }

  /** The recorded desert goes over the wind as soon as it has arrived. */
  #startDesert(tries = 0): void {
    const ctx = this.#ctx;
    if (!ctx || tries > 60) return;
    const sample = this.#samples?.pick('desert');
    if (!sample) return void setTimeout(() => this.#startDesert(tries + 1), 500);
    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    source.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.4 * sample.level, ctx.currentTime + 4);
    source.connect(g).connect(this.#buses.ambience);
    source.start();
  }

  setMusic(track: MusicTrack): void {
    if (track === this.#track) return;
    this.#track = track;
    const ctx = this.#ctx;
    if (!ctx) return;
    this.#trackGain?.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
    this.#trackGain = ctx.createGain();
    this.#trackGain.gain.value = track === 'theme' ? 0.8 : 0.9;
    this.#trackGain.connect(this.#buses.music);
    this.#nextBar = ctx.currentTime + 0.3;
    this.#bar = 0;
  }

  #schedule(): void {
    const ctx = this.#ctx;
    if (!ctx || !this.#track || !this.#trackGain) return;
    // A background tab throttles timers; skip what was missed instead of playing it all at once.
    if (this.#nextBar < ctx.currentTime - 0.1) this.#nextBar = ctx.currentTime + 0.1;
    while (this.#nextBar < ctx.currentTime + 0.6) {
      if (this.#track === 'theme') this.#themeBar(this.#bar, this.#nextBar);
      else this.#tensionBar(this.#bar, this.#nextBar);
      this.#nextBar += BEAT * 4;
      this.#bar += 1;
    }
  }

  #themeBar(bar: number, at: number): void {
    const out = this.#trackGain!;
    const chord = CHORDS[bar % CHORDS.length]!;
    this.#pluck(chord[0]!, at, 0.55, out);
    this.#pluck(chord[0]! + 7, at + BEAT * 2, 0.35, out);
    [1, 2, 3, 2, 3, 2, 1].forEach((n, i) => this.#pluck(chord[n]!, at + (i + 1) * BEAT * 0.5, 0.2, out));
    // Galloping muted hits
    for (const b of [0, 0.75, 1, 2, 2.75, 3]) this.#shaker(at + b * BEAT, b % 1 ? 0.03 : 0.06, out);
    // The melody rests for one pass of the chords out of three.
    if (Math.floor(bar / 8) % 3 === 0) return;
    const start = (bar % 8) * 4;
    for (const [beat, note, length] of WHISTLE) {
      if (beat >= start && beat < start + 4)
        this.#whistle(note, at + (beat - start) * BEAT, length * BEAT, out);
    }
  }

  #tensionBar(bar: number, at: number): void {
    const out = this.#trackGain!;
    const ctx = this.#ctx!;
    for (const [note, detune] of [
      [38, -5],
      [38, 6],
      [45, 0],
      ...(bar % 4 > 1 ? ([[46, 3]] as const) : []),
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = midi(note);
      osc.detune.value = detune;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.09, at + BEAT * 2);
      g.gain.linearRampToValueAtTime(0.0001, at + BEAT * 4.4);
      osc.connect(filter).connect(g).connect(out);
      osc.start(at);
      osc.stop(at + BEAT * 4.5);
    }
    this.#pluck(bar % 2 ? 57 : 50, at + BEAT * 0.5, 0.26, out);
    this.#pluck(bar % 2 ? 58 : 62, at + BEAT * 2.5, 0.18, out);
  }

  /** Karplus-Strong string, rendered once per note. */
  #pluck(note: number, at: number, gain: number, out: AudioNode): void {
    const ctx = this.#ctx!;
    let buffer = this.#plucks.get(note);
    if (!buffer) {
      const rate = ctx.sampleRate;
      const period = Math.round(rate / midi(note));
      buffer = ctx.createBuffer(1, Math.floor(rate * 1.8), rate);
      const d = buffer.getChannelData(0);
      for (let i = 0; i < period; i++) d[i] = Math.random() * 2 - 1;
      // Softens the attack so it sounds like nylon and thumb rather than a wire.
      for (let i = 1; i < period; i++) d[i] = d[i]! * 0.45 + d[i - 1]! * 0.55;
      for (let i = period; i < d.length; i++) {
        d[i] = (d[i - period]! * 0.5 + (d[i - period + 1] ?? 0) * 0.5) * 0.996;
      }
      this.#plucks.set(note, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = gain;
    source.connect(g).connect(out);
    source.start(at);
  }

  #shaker(at: number, gain: number, out: AudioNode): void {
    const ctx = this.#ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.#noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5000;
    const g = this.#envelope(gain, 0.004, 0.06, at);
    source.connect(filter).connect(g).connect(out);
    source.start(at, Math.random());
    source.stop(at + 0.1);
  }

  #whistle(note: number, at: number, length: number, out: AudioNode): void {
    const ctx = this.#ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(midi(note) * 0.965, at);
    osc.frequency.exponentialRampToValueAtTime(midi(note), at + 0.07);
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 5.4;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(midi(note) * 0.011, at + Math.min(0.5, length));
    vibrato.connect(depth).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.13, at + 0.06);
    g.gain.setValueAtTime(0.13, at + Math.max(0.07, length * 0.8));
    g.gain.linearRampToValueAtTime(0.0001, at + length + 0.06);
    osc.connect(g).connect(out);
    osc.start(at);
    vibrato.start(at);
    osc.stop(at + length + 0.1);
    vibrato.stop(at + length + 0.1);
  }

  dispose(): void {
    clearInterval(this.#timer);
    void this.#ctx?.close();
    this.#ctx = null;
    this.#shots.clear();
  }
}
