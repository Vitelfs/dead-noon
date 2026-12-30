/** Recorded sounds, by Pixel-boy and Sparklin Labs, in the public domain. See public/sounds/CREDITS.txt. */
const FILES = {
  // Which recording belongs to which gun was decided by how bright and how long it is.
  revolver: ['gun-1'],
  heavy: ['gun-2'],
  rifle: ['gun-3'],
  shotgun: ['gun-4'],
  derringer: ['gun-5'],
  explosion: ['explosion-1', 'explosion-2', 'explosion-3'],
  reload: ['reload'],
  dry: ['no-ammo'],
  ammo: ['ammo'],
  body: ['impact-1'],
  scenery: ['impact-2'],
  glass: ['glass-breaking-1', 'glass-breaking-2'],
  pain: ['scream-1', 'scream-2', 'scream-3', 'scream-4', 'scream-5', 'scream-6'],
  whoosh: ['woosh-1', 'woosh-2', 'woosh-3'],
  sand: ['sand-step'],
  crow: ['raven-2'],
  crows: ['raven-1'],
  cattle: ['bulls'],
  desert: ['desert-ambience'],
} as const;
export type SampleId = keyof typeof FILES;

export interface Sample {
  buffer: AudioBuffer;
  /** Brings every recording to the same loudness, so that the volumes of the game mean something. */
  level: number;
  /** Seconds of silence before the sound. */
  start: number;
}

/** Loads them in the background. Whoever asks too early gets null, and synthesises something instead. */
export class Samples {
  #ready = new Map<string, Sample>();

  constructor(ctx: AudioContext) {
    for (const file of new Set(Object.values(FILES).flat())) {
      void fetch(`/sounds/${file}.ogg`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${file}: ${r.status}`))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => this.#ready.set(file, measure(buffer)))
        // Old browsers cannot read this format. The game sounds poorer there, but it sounds.
        .catch((error: unknown) => console.warn('Sound not loaded', error));
    }
  }

  pick(id: SampleId): Sample | null {
    const files = FILES[id];
    return this.#ready.get(files[Math.floor(Math.random() * files.length)]!) ?? null;
  }
}

function measure(buffer: AudioBuffer): Sample {
  let peak = 1e-4;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  for (const data of channels) for (const s of data) peak = Math.max(peak, Math.abs(s));
  const first = Math.min(
    ...channels.map((d) => d.findIndex((s) => Math.abs(s) > peak * 0.06)).filter((i) => i >= 0),
  );
  return { buffer, level: 0.9 / peak, start: Math.max(0, first / buffer.sampleRate - 0.002) };
}
