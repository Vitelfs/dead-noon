import { WEAPONS, type WeaponConfig } from '@dead-noon/game-core';
import type { ArenaId, BotDifficulty, CharacterId, GameMode } from '@dead-noon/shared-types';

export const CHARACTER_NAMES: Record<CharacterId, string> = {
  cowboy: 'Vaqueiro',
  cowgirl: 'Vaqueira',
  sheriff: 'Xerife',
  scout: 'Batedora',
  outlaw: 'Fora da lei',
  soldadera: 'Soldadera',
  drifter: 'Andarilho',
  widow: 'Viúva',
  gambler: 'Apostador',
  blacksmith: 'Ferreiro',
  bountyhunter: 'Caçador',
  undertaker: 'Coveiro',
};

export const ARENA_NAMES: Record<ArenaId, string> = {
  dustfall: 'Dustfall',
  boothill: 'Boot Hill',
  silvergulch: 'Silver Gulch',
};

export const MODE_NAMES: Record<GameMode, string> = {
  private: 'Duelo',
  ranked: 'Ranqueada',
  wanted: 'Procurado',
  tournament: 'Torneio',
  training: 'Treinamento',
};

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const DIFFICULTIES: Record<BotDifficulty, { name: string; hint: string }> = {
  novice: { name: 'Iniciante', hint: 'Hesita e treme' },
  gunslinger: { name: 'Pistoleiro', hint: 'Sabe esperar' },
  legendary: { name: 'Lendário', hint: 'Não erra duas vezes' },
};

const all = Object.values(WEAPONS);
/** Position of a value among all weapons, from 0.2 (worst) to 1 (best). */
function rank(w: WeaponConfig, value: (w: WeaponConfig) => number): number {
  const values = all.map(value);
  const [min, max] = [Math.min(...values), Math.max(...values)];
  return max === min ? 1 : 0.2 + (0.8 * (value(w) - min)) / (max - min);
}

export function weaponTraits(w: WeaponConfig): [label: string, level: number][] {
  return [
    ['Saque', rank(w, (x) => -x.drawTime)],
    ['Firmeza', rank(w, (x) => -x.initialInstability - x.accuracy)],
    ['Cadência', rank(w, (x) => -x.fireCooldown)],
    ['Controle do recuo', rank(w, (x) => -x.recoil * x.recoilInstability)],
  ];
}

const KEY_NAMES: Record<string, string> = { Space: 'Espaço', Enter: 'Enter', Tab: 'Tab' };
export const keyName = (code: string) => KEY_NAMES[code] ?? code.replace(/^(Key|Digit|Arrow)/, '');
