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
    /** Most that anyone carries. */
    max: 5,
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

  /** Spare magazines of the revolver that hangs from the belt of who chose a long gun. */
  start: { sidearm: 3 },
  maxAmmo: { revolver: 60, rifle: 40, shell: 24 },
  /** Rounds in a box, by type. */
  boxes: { revolver: 18, rifle: 10, shell: 6 },

  loot: {
    /** Items on the ground at the same time with `reference` players; other numbers get their share. */
    reference: 8,
    /** From here on, more players do not bring more items. */
    most: 12,
    weapon: { max: 12, min: 6, everyMs: [12_000, 24_000] },
    ammo: { max: 6, min: 3, everyMs: [22_000, 36_000] },
    bandage: { max: 3, min: 1, everyMs: [45_000, 60_000] },
    /** None at first, and then one at a time, whatever the number of players. */
    dynamite: { max: 3, min: 3, everyMs: [40_000, 40_000], steady: true },
    perRegion: 3,
    playerDistance: 9,
    itemDistance: 4,
    retryMs: 3_000,
    maxDropped: 8,
    droppedMs: 35_000,
  },
  reach: 2.3,

  /**
   * Extra points for eliminating somebody who has reached so many eliminations without dying. The
   * last one that fits counts.
   */
  wanted: [
    [3, 1],
    [5, 2],
    [8, 3],
    [12, 5],
  ],

  /** The crate that everybody fights for. */
  supply: {
    firstMs: 45_000,
    everyMs: [60_000, 90_000],
    /** Between the announcement and the moment in which it can be opened. */
    warnMs: 10_000,
    staysMs: 75_000,
    /** Seconds with the interaction key held down. */
    openSeconds: 3,
    /** Chance of a rare gun. The rest of the time it is full of everything else. */
    rare: 0.5,
  },

  /** Damage that a wooden door takes. */
  doorHealth: 170,
  /** Seconds until the powder of a broken keg goes off, which makes chains possible to see. */
  kegFuse: 0.14,

  /** Damage of a blast to objects, next to what it does to people. */
  blastToObjects: 2,

  /** Furthest into the past that a shot is judged. */
  maxRewindMs: 350,
  /** Delay with which clients draw the others. */
  interpolationMs: 100,
  /** Commands that can be stored while a connection hiccups. Above this they are lost, not replayed. */
  maxBacklog: 16,
};
export type OutlawRules = typeof OUTLAW_RULES;

export const OUTLAW_TICK_RATE = 60;
export const OUTLAW_DT = 1 / OUTLAW_TICK_RATE;
