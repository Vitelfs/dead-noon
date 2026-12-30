import type { GunId } from '@dead-noon/shared-types';

/**
 * Shots as they would be measured, not as they are filtered: a pressure pulse that overshoots below
 * zero, the crack of the bullet, burning gas, the ring of the metal and the rumble of the air. Every
 * gun has its own amounts of each. They are rendered once to a buffer, so a shot costs one source.
 */
export interface ShotDesign {
  seconds: number;
  /** Before the shot, e.g. powder catching fire in a pan. */
  fizz?: { seconds: number; level: number };
  /** Pulse of the muzzle: a longer one belongs to a bigger bore. */
  pulse: { level: number; ms: number };
  /** Bright and very short. Rifle bullets are faster than sound, so theirs is the sharpest. */
  crack: { level: number; ms: number };
  /** Noise of the gas, whose brightness falls from one frequency to the other. */
  gas: { level: number; ms: number; from: number; to: number };
  /** A second, slower noise that is felt as size. */
  boom: { level: number; ms: number; cutoff: number };
  /** Falling tone of the air that is pushed. */
  thump: { level: number; ms: number; from: number; to: number };
  /** Metal that keeps singing: [hertz, level, milliseconds]. */
  ring: readonly (readonly [number, number, number])[];
  /** Loose things that follow: pellets, scrap, earth. */
  scatter?: { count: number; level: number; from: number; seconds: number; pitch: number };
  /** Saturation. More is dirtier. */
  drive: number;
}

export const SHOTS: Record<GunId | 'dynamite', ShotDesign> = {
  // Dry and centred: a bark with a clear end.
  revolver: {
    seconds: 0.75,
    pulse: { level: 1.5, ms: 1.3 },
    crack: { level: 0.9, ms: 9 },
    gas: { level: 1, ms: 62, from: 5200, to: 700 },
    boom: { level: 0.5, ms: 120, cutoff: 420 },
    thump: { level: 0.9, ms: 90, from: 185, to: 62 },
    ring: [
      [1870, 0.05, 90],
      [2960, 0.03, 60],
    ],
    drive: 1.7,
  },
  // The same family with twice the chest.
  heavy: {
    seconds: 1.15,
    pulse: { level: 1.8, ms: 2.4 },
    crack: { level: 0.75, ms: 12 },
    gas: { level: 1.7, ms: 120, from: 3300, to: 420 },
    boom: { level: 0.8, ms: 220, cutoff: 300 },
    thump: { level: 0.8, ms: 150, from: 135, to: 38 },
    ring: [
      [1240, 0.05, 150],
      [2050, 0.03, 90],
    ],
    drive: 2.4,
  },
  // A slap: hardly any body, all edge.
  derringer: {
    seconds: 0.4,
    pulse: { level: 1.4, ms: 0.6 },
    crack: { level: 1.2, ms: 7 },
    gas: { level: 0.75, ms: 30, from: 8200, to: 1900 },
    boom: { level: 0.14, ms: 60, cutoff: 700 },
    thump: { level: 0.35, ms: 45, from: 330, to: 140 },
    ring: [[3900, 0.05, 45]],
    drive: 1.4,
  },
  // The whip of the bullet first, the gun right behind it, and a barrel that sings.
  rifle: {
    seconds: 1.3,
    pulse: { level: 1.7, ms: 0.9 },
    crack: { level: 1.8, ms: 16 },
    gas: { level: 0.85, ms: 85, from: 6800, to: 520 },
    boom: { level: 0.55, ms: 330, cutoff: 340 },
    thump: { level: 0.9, ms: 110, from: 210, to: 58 },
    ring: [
      [740, 0.07, 260],
      [1490, 0.06, 210],
      [2230, 0.04, 150],
    ],
    drive: 2,
  },
  // Wide and flat: two barrels of air at once.
  shotgun: {
    seconds: 1.2,
    pulse: { level: 1.9, ms: 3.2 },
    crack: { level: 0.55, ms: 14 },
    gas: { level: 1.25, ms: 170, from: 2700, to: 360 },
    boom: { level: 1.15, ms: 240, cutoff: 380 },
    thump: { level: 1.2, ms: 150, from: 118, to: 44 },
    ring: [[620, 0.05, 120]],
    scatter: { count: 14, level: 0.12, from: 0.05, seconds: 0.2, pitch: 3000 },
    drive: 3,
  },
  // Flint, a breath, and then a cannon full of scrap.
  blunderbuss: {
    seconds: 1.9,
    fizz: { seconds: 0.055, level: 0.4 },
    pulse: { level: 1.7, ms: 4.6 },
    crack: { level: 0.25, ms: 18 },
    gas: { level: 2.4, ms: 260, from: 2000, to: 300 },
    boom: { level: 1.2, ms: 460, cutoff: 260 },
    thump: { level: 0.9, ms: 260, from: 92, to: 27 },
    ring: [
      [388, 0.12, 330],
      [655, 0.07, 250],
    ],
    scatter: { count: 34, level: 0.3, from: 0.06, seconds: 0.55, pitch: 2100 },
    drive: 3.6,
  },
  // The longest barrel of all, with a bullet that is still louder than it.
  sharps: {
    seconds: 1.9,
    pulse: { level: 1.9, ms: 2.6 },
    crack: { level: 1.7, ms: 20 },
    gas: { level: 1.4, ms: 150, from: 4600, to: 340 },
    boom: { level: 1.1, ms: 480, cutoff: 230 },
    thump: { level: 1.1, ms: 210, from: 120, to: 32 },
    ring: [
      [520, 0.08, 420],
      [1040, 0.05, 300],
    ],
    drive: 2.8,
  },
  dynamite: {
    seconds: 3.2,
    pulse: { level: 2.2, ms: 8 },
    crack: { level: 0.9, ms: 22 },
    gas: { level: 1.4, ms: 420, from: 2600, to: 110 },
    boom: { level: 2.2, ms: 1100, cutoff: 130 },
    thump: { level: 2, ms: 620, from: 74, to: 21 },
    ring: [],
    scatter: { count: 90, level: 0.22, from: 0.35, seconds: 2.2, pitch: 1500 },
    drive: 4.2,
  },
};

/** Loudness that every render is brought to, so that size is a matter of colour and length. */
const PEAK = 0.95;

export function renderShot(d: ShotDesign, rate: number, random: () => number): Float32Array {
  const out = new Float32Array(Math.ceil(d.seconds * rate));
  const start = Math.round((d.fizz?.seconds ?? 0) * rate);
  if (d.fizz) {
    let last = 0;
    for (let i = 0; i < start; i++) {
      const n = random() * 2 - 1;
      out[i] = (n - last) * 0.5 * d.fizz.level * (0.3 + (0.7 * i) / start) * (random() < 0.3 ? 1 : 0.3);
      last = n;
    }
  }
  const decay = (ms: number) => Math.exp(-1000 / (ms * rate));
  // Amplitudes that die by themselves, updated once per sample.
  let [crack, gas, boom, thump] = [d.crack.level, d.gas.level, d.boom.level, d.thump.level];
  const [dCrack, dGas, dBoom, dThump] = [
    decay(d.crack.ms),
    decay(d.gas.ms),
    decay(d.boom.ms),
    decay(d.thump.ms),
  ];
  let [low1, low2, deep1, deep2, previous, phase] = [0, 0, 0, 0, 0, 0];
  const deep = 1 - Math.exp((-2 * Math.PI * d.boom.cutoff) / rate);
  const tau = (d.pulse.ms / 1000) * rate;
  for (let i = start; i < out.length; i++) {
    const t = i - start;
    const ms = (t / rate) * 1000;
    const white = random() * 2 - 1;
    // Friedlander wave: the push, and then the air that comes back.
    const push = t < tau * 9 ? d.pulse.level * (1 - t / tau) * Math.exp(-t / tau) : 0;
    const bright = (white - previous) * 1.1 * crack;
    previous = white;
    const cutoff = d.gas.to + (d.gas.from - d.gas.to) * Math.exp((-ms / d.gas.ms) * 1.6);
    const k = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
    low1 += (white - low1) * k;
    low2 += (low1 - low2) * k;
    deep1 += (white - deep1) * deep;
    deep2 += (deep1 - deep2) * deep;
    const pitch = d.thump.to + (d.thump.from - d.thump.to) * Math.exp((-ms / d.thump.ms) * 2.2);
    phase += (2 * Math.PI * pitch) / rate;
    // Noise through a low filter loses level, and gets it back here.
    let s =
      push +
      bright +
      low2 * gas * 2.6 +
      deep2 * boom * (0.36 / Math.sqrt(deep)) +
      Math.sin(phase) * thump * 0.55;
    for (const [hertz, level, length] of d.ring)
      s += Math.sin((2 * Math.PI * hertz * t) / rate) * level * Math.exp(-ms / length);
    // The first instant is a ramp, or it would be a click of the speaker and not of the gun.
    out[i]! += Math.tanh(s * d.drive * Math.min(1, t / (rate * 0.0004)));
    crack *= dCrack;
    gas *= dGas;
    boom *= dBoom;
    thump *= dThump;
  }
  if (d.scatter) {
    const { count, level, from, seconds, pitch } = d.scatter;
    for (let n = 0; n < count; n++) {
      const at = start + Math.floor((from + random() ** 1.6 * seconds) * rate);
      const hertz = pitch * (0.5 + random());
      const loud = level * (0.3 + random() * 0.7);
      const length = Math.floor((0.008 + random() * 0.02) * rate);
      for (let i = 0; i < length && at + i < out.length; i++)
        out[at + i]! +=
          (Math.sin((2 * Math.PI * hertz * i) / rate) * 0.5 + (random() - 0.5)) *
          loud *
          Math.exp((-5 * i) / length);
    }
  }
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const fade = Math.floor(rate * 0.05);
  for (let i = 0; i < out.length; i++) out[i]! *= (PEAK / peak) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}
