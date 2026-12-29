/** Every tunable number of the Outlaw mode that does not belong to a gun or to the map. */
export const OUTLAW_RULES = {
  maxHealth: 100,
  respawnMs: 4_000,
  /** Protection after a respawn. Attacking gives it up. */
  shieldMs: 2_500,
  countdownMs: 5_000,
  endedMs: 14_000,
  /** Pause with the score between two rounds. */
  roundEndMs: 7_000,

  move: {
    radius: 0.32,
    height: 1.8,
    crouchHeight: 1.2,
    rollHeight: 1.0,
    eye: 1.62,
    crouchEye: 1.05,
    rollEye: 0.72,
    /** Rate at which the eyes follow a change of stance. */
    eyeRate: 13,
    walk: 5.4,
    run: 8.5,
    crouch: 2.9,
    climb: 4,
    /** Multipliers of the walking speed. */
    backwards: 0.88,
    aiming: 0.7,
    healing: 0.55,
    /** How fast the velocity approaches the wanted one, on the ground and in the air. */
    groundRate: 19,
    stopRate: 21,
    airRate: 5,
    gravity: 17,
    jump: 5.6,
    /** Tallest ledge walked over without jumping. */
    step: 0.42,
    /** Tallest obstacle that a jump pulls the player over, such as a window sill. */
    vault: 1.25,
    vaultRise: 6,
    vaultSpeed: 5.4,
  },
  roll: {
    time: 0.42,
    speed: 11,
    endSpeed: 6.4,
    cooldown: 0.85,
    /** After the roll the hands still need a moment before they can shoot. */
    recovery: 0.08,
  },
  stamina: {
    max: 100,
    run: 9,
    roll: 24,
    jump: 4,
    vault: 6,
    regen: 30,
    /** Seconds without effort before it starts to come back. */
    rest: 0.45,
    /** Someone out of breath cannot run again below this. */
    recovered: 25,
  },
  bandage: { heal: 25, max: 2, time: 3 },
  dynamite: {
    /** Everyone starts a round with these, and dying does not bring them back. */
    start: 3,
    /** Seconds with the hands busy, and how many of them pass before the stick leaves the hand. */
    time: 0.7,
    release: 0.32,
    /** Seconds from the throw to the blast. */
    fuse: 2.3,
    speed: 14,
    /** Extra upwards angle of the throw, in radians. */
    lift: 0.16,
    gravity: 14.5,
    bounce: 0.36,
    /** Full damage up to the first distance, none from the second on. */
    range: [1.6, 6.5],
    damage: 135,
  },

  /** Spare rounds that come with the chosen gun. */
  start: { rounds: 60 },
  maxAmmo: { revolver: 240, rifle: 180, shell: 180 },
  /** Rounds in a box, by type. */
  boxes: { revolver: 60, rifle: 40, shell: 40 },

  loot: {
    /** Items on the ground at the same time with `reference` players; fewer players get a share. */
    reference: 8,
    weapon: { max: 12, min: 6, everyMs: [12_000, 24_000] },
    ammo: { max: 6, min: 3, everyMs: [22_000, 36_000] },
    bandage: { max: 3, min: 1, everyMs: [45_000, 60_000] },
    perRegion: 3,
    playerDistance: 9,
    itemDistance: 4,
    retryMs: 3_000,
    maxDropped: 8,
    droppedMs: 35_000,
  },
  reach: 2.3,

  /** Furthest into the past that a shot is judged. */
  maxRewindMs: 250,
  /** Delay with which clients draw the others. */
  interpolationMs: 100,
  /** Commands that can be stored while a connection hiccups. Above this they are lost, not replayed. */
  maxBacklog: 16,
};
export type OutlawRules = typeof OUTLAW_RULES;

export const OUTLAW_TICK_RATE = 60;
export const OUTLAW_DT = 1 / OUTLAW_TICK_RATE;
export const OUTLAW_MAX_PLAYERS = 8;
