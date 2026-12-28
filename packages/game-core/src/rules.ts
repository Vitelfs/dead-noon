const DEG = Math.PI / 180;

/** Every tunable gameplay number that is not specific to a weapon or an arena. */
export const DEFAULT_RULES = {
  roundsToWin: 3,
  /** Consecutive undecided rounds after which the match ends on the current score. */
  maxConsecutiveDraws: 3,
  maxHealth: 100,
  damage: { head: 100, torso: 60, limb: 35 },

  loadingTimeoutMs: 20_000,
  introMs: 9_500,
  countdownMs: 3_000,
  /** Random silence between "1" and the signal: without it players would time the count, not react. */
  suspenseMinMs: 500,
  suspenseMaxMs: 2_200,
  /** How long before the signal its exact instant is sent to clients. */
  drawRevealLeadMs: 250,
  roundLimitMs: 30_000,
  roundEndMs: 5_200,
  /** Time to choose a weapon when the opponent is a stranger. Then the duel starts anyway. */
  selectionLimitMs: 25_000,
  /** Time the winner of the match has to start a finisher. */
  finisherWindowMs: 5_000,
  /** Reload time multiplier with a single arm. */
  oneArmedReload: 1.6,

  /** Upper bound of one-way latency credited to a player. */
  maxCompensationMs: 100,
  /** Benefit of the doubt for draws that seem to precede the signal by measurement noise. */
  maxJitterToleranceMs: 30,
  /** Actions that miss a gate (ready, cooldown) by less than this snap to the gate. */
  gateToleranceMs: 50,
  /** Lethal shots closer than this are a double kill and the round is replayed. */
  simultaneousWindowMs: 35,
  /** Wait after a lethal shot for an opposing shot still in flight over the network. */
  resolutionDelayMs: 130,

  aim: {
    maxYaw: 24 * DEG,
    minPitch: -16 * DEG,
    maxPitch: 14 * DEG,
    /** How far from the opponent's chest the aim starts, in a random corner that is equal for both. */
    startDistance: 5.2 * DEG,
    maxTurnRate: 1_200 * DEG,
    turnSlack: 4 * DEG,
    /** Visible movement of the gun. Kept small: an unready gun shows as a wide crosshair instead. */
    baseSway: 0.035 * DEG,
    instabilitySway: 0.32 * DEG,
    /** Extra random dispersion at instability 1, on top of the weapon accuracy. */
    instabilitySpread: 1.1 * DEG,
    maxInstability: 1.8,
    steadySwayFactor: 0.4,
    steadyRecovery: 1.9,
    maxBreathMs: 1_300,
    breathRegen: 0.3,
    reloadInstability: 0.7,
    steadyEnabled: true,
  },
  tauntCooldownMs: 2_500,
};
export type Rules = typeof DEFAULT_RULES;
