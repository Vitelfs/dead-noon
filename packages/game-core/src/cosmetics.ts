import { COSMETIC_SLOTS, type CosmeticSlot, type Cosmetics } from '@dead-noon/shared-types';

export interface CosmeticItem {
  id: string;
  name: string;
  /** Reputation at which it unlocks. Nothing is sold and nothing changes the odds of a duel. */
  reputation: number;
}

export const COSMETICS: Record<CosmeticSlot, readonly CosmeticItem[]> = {
  hat: [
    { id: 'default', name: 'O de sempre', reputation: 0 },
    { id: 'bowler', name: 'Chapéu-coco', reputation: 60 },
    { id: 'sombrero', name: 'Sombrero', reputation: 200 },
    { id: 'tophat', name: 'Cartola', reputation: 450 },
  ],
  outfit: [
    { id: 'default', name: 'Original', reputation: 0 },
    { id: 'dust', name: 'Poeira', reputation: 0 },
    { id: 'crimson', name: 'Carmesim', reputation: 120 },
    { id: 'midnight', name: 'Meia-noite', reputation: 300 },
    { id: 'bone', name: 'Osso', reputation: 700 },
  ],
  face: [
    { id: 'default', name: 'Natural', reputation: 0 },
    { id: 'bandana', name: 'Lenço no rosto', reputation: 40 },
    { id: 'beard', name: 'Barba cheia', reputation: 90 },
    { id: 'skull', name: 'Máscara de caveira', reputation: 600 },
  ],
  gun: [
    { id: 'default', name: 'De fábrica', reputation: 0 },
    { id: 'rust', name: 'Enferrujada', reputation: 30 },
    { id: 'gold', name: 'Ouro', reputation: 350 },
    { id: 'obsidian', name: 'Obsidiana', reputation: 800 },
  ],
  victory: [
    { id: 'default', name: 'Giro e chapéu', reputation: 0 },
    { id: 'taunt', name: 'Pode vir', reputation: 0 },
    { id: 'salute', name: 'Tiro para o alto', reputation: 180 },
  ],
  finisher: [
    { id: 'pointblank', name: 'À queima-roupa', reputation: 0 },
    { id: 'butcher', name: 'Açougueiro', reputation: 0 },
    { id: 'overshoulder', name: 'Sem olhar para trás', reputation: 150 },
  ],
  title: [
    { id: 'default', name: 'Forasteiro', reputation: 0 },
    { id: 'gunhand', name: 'Pistola de aluguel', reputation: 80 },
    { id: 'marshal', name: 'Terror do delegado', reputation: 250 },
    { id: 'reaper', name: 'Ceifador do meio-dia', reputation: 500 },
    { id: 'legend', name: 'Lenda de Dustfall', reputation: 1000 },
  ],
};

export const DEFAULT_COSMETICS: Cosmetics = {
  hat: 'default',
  outfit: 'default',
  face: 'default',
  gun: 'default',
  victory: 'default',
  finisher: 'pointblank',
  title: 'default',
};

export const cosmeticName = (slot: CosmeticSlot, id: string) =>
  COSMETICS[slot].find((item) => item.id === id)?.name ?? '';

/** Replaces unknown or still locked items with the default of their slot. */
export function allowedCosmetics(wanted: Partial<Cosmetics>, reputation: number): Cosmetics {
  const result = { ...DEFAULT_COSMETICS };
  for (const slot of COSMETIC_SLOTS) {
    const item = COSMETICS[slot].find((x) => x.id === wanted[slot]);
    if (item && item.reputation <= reputation) result[slot] = item.id;
  }
  return result;
}
