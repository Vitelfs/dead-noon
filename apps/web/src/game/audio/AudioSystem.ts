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

/** All sound is synthesised, so there are no audio files to load or license. */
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

  /** Browsers only allow sound after a gesture; call this from one. */
  unlock(): void {
    if (this.#ctx) {
      if (this.#ctx.state === 'suspended') void this.#ctx.resume();
      return;
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.#ctx = ctx;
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
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    return g;
  }

  #out(node: AudioNode, wet = 0, pan = 0): void {
    const panner = this.#ctx!.createStereoPanner();
    panner.pan.value = pan;
    node.connect(panner).connect(this.#buses.effects);
    if (wet > 0) {
      const send = this.#ctx!.createGain();
      send.gain.value = wet;
      panner.connect(send).connect(this.#reverb);
    }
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
  }
}
