import type { Surface } from '@dead-noon/shared-types';

/** What things are made of. Every solid of a map has one, and everything a bullet does starts here. */
export interface Material {
  name: string;
  /** Power that a bullet loses in each metre of it, or Infinity when nothing gets through. */
  resistance: number;
}

export const MATERIALS: Record<Surface, Material> = {
  dirt: { name: 'Terra', resistance: Infinity },
  stone: { name: 'Pedra', resistance: Infinity },
  metal: { name: 'Metal', resistance: Infinity },
  wood: { name: 'Madeira', resistance: 1 },
  hay: { name: 'Palha', resistance: 0.45 },
  glass: { name: 'Vidro', resistance: 0.5 },
  cloth: { name: 'Tecido', resistance: 0.3 },
};

export const isPierceable = (surface: Surface) => Number.isFinite(MATERIALS[surface].resistance);
