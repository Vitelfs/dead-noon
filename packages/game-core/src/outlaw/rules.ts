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
    walk: 4.3,
    run: 6.7,
    crouch: 2.2,
    climb: 2.9,
    /** Multipliers of the walking speed. */
    backwards: 0.82,
    aiming: 0.62,
    healing: 0.55,
    /** How fast the velocity approaches the wanted one, on the ground and in the air. */
    groundRate: 13,
    stopRate: 16,
    airRate: 2.4,
    gravity: 14.5,
    jump: 4.9,
    /** Tallest ledge walked over without jumping. */
    step: 0.42,
    /** Tallest obstacle that a jump pulls the player over, such as a window sill. */
    vault: 1.25,
    vaultRise: 4.4,
    vaultSpeed: 4.2,
  },
  roll: {
    time: 0.5,
    speed: 8.6,
    endSpeed: 4.6,
    cooldown: 1.25,
    /** After the roll the hands still need a moment before they can shoot. */
    recovery: 0.18,
  },
  stamina: {
    max: 100,
    run: 15,
    roll: 34,
    jump: 7,
    vault: 12,
    regen: 21,
    /** Seconds without effort before it starts to come back. */
    rest: 0.7,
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

  /** What everyone is born with. No bandages and no special guns. */
  start: { rounds: 12 },
  maxAmmo: { revolver: 30, rifle: 14, shell: 8 },
  /** Rounds in a box, by type. */
  boxes: { revolver: 8, rifle: 5, shell: 3 },

  loot: {
    /** Items on the ground at the same time with `reference` players; fewer players get a share. */
    reference: 8,
    weapon: { max: 3, min: 1, everyMs: [45_000, 75_000] },
    ammo: { max: 6, min: 3, everyMs: [22_000, 36_000] },
    bandage: { max: 3, min: 1, everyMs: [45_000, 60_000] },
    /** Special guns in the whole match, held or on the ground, on top of one for every two players. */
    extraWeapons: 3,
    perRegion: 2,
    playerDistance: 9,
    itemDistance: 6,
    retryMs: 3_000,
    maxDropped: 6,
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
