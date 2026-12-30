import { GUNS, MELEES, WEAPONS, type WeaponConfig } from '@dead-noon/game-core';
import type {
  ArenaId,
  BotDifficulty,
  BotLevel,
  CharacterId,
  GameMode,
  HeldId,
  KillTool,
  MapSize,
  OutlawMapId,
  OutlawModeId,
} from '@dead-noon/shared-types';
import type { OutlawAction } from '../stores/settings.ts';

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

export const OUTLAW_MAPS: Record<OutlawMapId, { name: string; hint: string }> = {
  dustfall: { name: 'Dustfall', hint: 'A cidade inteira: saloon, banco, igreja e telhados.' },
  boothill: { name: 'Boot Hill', hint: 'Um cemitério à noite, com capela, casarão e cripta.' },
  silvergulch: { name: 'Silver Gulch', hint: 'Mina de prata com galerias estreitas e um moinho alto.' },
  redmesa: { name: 'Red Mesa', hint: 'Estação ao pôr do sol, com um trem para atravessar e escalar.' },
};
export const MAP_SIZE_NAMES: Record<MapSize, string> = { small: 'Pequeno', medium: 'Médio', large: 'Grande' };
export const OUTLAW_MODE_NAMES: Record<OutlawModeId, { name: string; hint: string }> = {
  ffa: { name: 'Deathmatch', hint: 'Todos contra todos.' },
  tdm: { name: 'Team Deathmatch', hint: 'Dois bandos. Quem é do seu não se machuca.' },
};
export const TEAM_NAMES = ['', 'Bando Vermelho', 'Bando Azul'] as const;
export const TEAM_TEXT = ['', 'text-[#ff7a66]', 'text-[#7ebcf5]'] as const;

export const BOT_NAMES: Record<BotLevel, string> = { easy: 'Fácil', medium: 'Médio', hard: 'Difícil' };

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

export const GUN_NAMES = Object.fromEntries(
  [...Object.values(GUNS), ...Object.values(MELEES)].map((g) => [g.id, g.name]),
) as Record<HeldId, string>;
export const TOOL_NAMES: Record<KillTool, string> = {
  ...GUN_NAMES,
  dynamite: 'Dinamite',
  keg: 'Barril de pólvora',
};
export const AMMO_NAMES: Record<string, string> = {
  revolver: 'Munição de revólver',
  rifle: 'Munição de rifle',
  shell: 'Cartuchos',
};

export const OUTLAW_ACTIONS: [OutlawAction, string][] = [
  ['forward', 'Andar para a frente'],
  ['back', 'Andar para trás'],
  ['left', 'Andar para a esquerda'],
  ['right', 'Andar para a direita'],
  ['run', 'Correr'],
  ['jump', 'Pular e escalar'],
  ['crouch', 'Agachar'],
  ['roll', 'Rolar'],
  ['interact', 'Interagir'],
  ['reload', 'Recarregar'],
  ['heal', 'Usar bandagem'],
  ['dynamite', 'Jogar dinamite'],
  ['drop', 'Largar arma'],
  ['slot1', 'Arma longa'],
  ['slot2', 'Arma curta'],
  ['slot3', 'Arma branca'],
  ['inspect', 'Inspecionar arma branca'],
  ['scores', 'Ver placar'],
];

const KEY_NAMES: Record<string, string> = {
  Space: 'Espaço',
  Enter: 'Enter',
  Tab: 'Tab',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift direito',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl direito',
  AltLeft: 'Alt',
};
export const keyName = (code: string) => KEY_NAMES[code] ?? code.replace(/^(Key|Digit|Arrow)/, '');
