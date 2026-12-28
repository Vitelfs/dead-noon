import type { ArenaId, Vec3 } from '@dead-noon/shared-types';

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  /** Position of each slot. Slot 0 faces -Z and slot 1 faces +Z. */
  spawns: readonly [Vec3, Vec3];
  /**
   * Origin of the aiming ray relative to the shooter: right, up and back.
   * It is also the combat camera position, so what the crosshair covers is what gets hit.
   */
  aimOrigin: { right: number; up: number; back: number };
  combatFov: number;
  steadyFov: number;
}

export const DUSTFALL: ArenaConfig = {
  id: 'dustfall',
  name: 'Dustfall',
  spawns: [
    { x: 0, y: 0, z: 6.5 },
    { x: 0, y: 0, z: -6.5 },
  ],
  aimOrigin: { right: 0.62, up: 1.78, back: 1.9 },
  combatFov: 32,
  steadyFov: 27,
};

/** Every arena shares the duel geometry, so aiming skills carry over; only the place changes. */
export const ARENAS: Record<ArenaId, ArenaConfig> = {
  dustfall: DUSTFALL,
  boothill: { ...DUSTFALL, id: 'boothill', name: 'Boot Hill' },
  silvergulch: { ...DUSTFALL, id: 'silvergulch', name: 'Silver Gulch' },
};
