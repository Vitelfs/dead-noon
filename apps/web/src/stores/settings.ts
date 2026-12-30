import type { BotDifficulty, CharacterId, WeaponId } from '@dead-noon/shared-types';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Quality = 'low' | 'medium' | 'high';
export type BindableAction = 'draw' | 'reload' | 'taunt' | 'finish';

export const OUTLAW_KEYS = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  run: 'ShiftLeft',
  jump: 'Space',
  crouch: 'ControlLeft',
  roll: 'KeyQ',
  interact: 'KeyE',
  reload: 'KeyR',
  heal: 'KeyF',
  dynamite: 'KeyG',
  drop: 'KeyX',
  slot1: 'Digit1',
  slot2: 'Digit2',
  slot3: 'Digit3',
  inspect: 'KeyT',
  scores: 'Tab',
};
export type OutlawAction = keyof typeof OUTLAW_KEYS;

export const CROSSHAIR_SHAPES = ['cross', 'tee', 'circle', 'brackets', 'dot'] as const;
export const CROSSHAIR_COLORS = ['#f3e6c8', '#ffffff', '#5cff7a', '#4de3ff', '#ffd23f', '#ff5db1'] as const;
export interface Crosshair {
  shape: (typeof CROSSHAIR_SHAPES)[number];
  color: string;
  /** Multiplies the drawing. */
  size: number;
  /** In pixels. */
  thickness: number;
  /** From 0 to 1. */
  opacity: number;
  outline: boolean;
  /** A dot in the middle, besides the shape. */
  dot: boolean;
  /** Opens as much as the shots scatter. Otherwise the gap never changes. */
  dynamic: boolean;
}

export interface OutlawSettings {
  keys: Record<OutlawAction, string>;
  /** Vertical field of view, in degrees. */
  fov: number;
  aimToggle: boolean;
  crouchToggle: boolean;
  /** From 0 to 1. */
  weaponMotion: number;
  headBob: number;
  shake: number;
  hitFeedback: boolean;
  damageDirection: boolean;
  /** Fill the screen when a match starts. */
  fullscreen: boolean;
  crosshair: Crosshair;
}

export interface Settings {
  sensitivity: number;
  /** Multiplies the sensitivity while the aim is held steady. */
  steadySensitivity: number;
  /** Ignore the pointer acceleration of the operating system. */
  rawInput: boolean;
  invertY: boolean;
  /** Hold the right button to steady the aim, or press once to toggle. */
  steadyToggle: boolean;
  keys: Record<BindableAction, string>;
  quality: Quality;
  cameraShake: boolean;
  gore: boolean;
  cinematicMotion: boolean;
  music: number;
  effects: number;
  ambience: number;
  outlaw: OutlawSettings;
}

export interface Profile {
  name: string;
  character: CharacterId;
  weapon: WeaponId;
  difficulty: BotDifficulty;
}

/** An action that is new here gives its key up when the player already uses it for something else. */
function mergeKeys(
  current: OutlawSettings['keys'],
  saved: Partial<OutlawSettings['keys']> | undefined,
): OutlawSettings['keys'] {
  const keys = { ...current, ...saved };
  // The third weapon came later than the rest.
  if (saved && !saved.slot3 && Object.values(saved).includes(keys.slot3))
    keys.slot3 = ['Digit4', 'KeyV', 'KeyB'].find((k) => !Object.values(saved).includes(k)) ?? current.slot3;
  if (saved && !saved.inspect && Object.values(saved).includes(keys.inspect))
    keys.inspect = ['KeyV', 'KeyB', 'KeyN'].find((k) => !Object.values(keys).includes(k)) ?? current.inspect;
  if (!saved || saved.dynamite) return keys;
  // Before there was dynamite, G dropped the gun. Whoever never changed that gets the new defaults.
  if (saved.drop === current.dynamite) keys.drop = current.drop;
  const spare = ['KeyG', 'KeyX', 'KeyZ', 'KeyV', 'KeyB', 'KeyT'];
  const used = Object.values(saved).filter((k) => k !== saved.drop || keys.drop !== current.drop);
  keys.dynamite = spare.find((k) => !used.includes(k) && k !== keys.drop) ?? current.dynamite;
  return keys;
}

interface PreferencesStore {
  settings: Settings;
  profile: Profile;
  setSettings: (patch: Partial<Settings>) => void;
  setProfile: (patch: Partial<Profile>) => void;
}

const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const usePreferences = create<PreferencesStore>()(
  persist(
    (set) => ({
      settings: {
        sensitivity: 1,
        steadySensitivity: 0.65,
        rawInput: true,
        invertY: false,
        steadyToggle: false,
        keys: { draw: 'Space', reload: 'KeyR', taunt: 'KeyT', finish: 'KeyF' },
        quality: 'medium',
        cameraShake: !prefersReducedMotion,
        gore: true,
        cinematicMotion: !prefersReducedMotion,
        music: 0.5,
        effects: 0.8,
        ambience: 0.6,
        outlaw: {
          keys: OUTLAW_KEYS,
          fov: 62,
          aimToggle: false,
          crouchToggle: false,
          weaponMotion: 1,
          headBob: prefersReducedMotion ? 0 : 0.6,
          shake: prefersReducedMotion ? 0 : 0.7,
          hitFeedback: true,
          damageDirection: true,
          fullscreen: true,
          crosshair: {
            shape: 'cross',
            color: CROSSHAIR_COLORS[0],
            size: 1,
            thickness: 2,
            opacity: 1,
            outline: true,
            dot: true,
            dynamic: true,
          },
        },
      },
      profile: {
        name: `Forasteiro ${Math.floor(100 + Math.random() * 900)}`,
        character: 'cowboy',
        weapon: 'classic',
        difficulty: 'novice',
      },
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
    }),
    {
      name: 'dead-noon',
      // Preferences saved by an older version lack the newer fields.
      merge: (saved, current) => {
        const old = saved as Partial<PreferencesStore> | undefined;
        return {
          ...current,
          settings: {
            ...current.settings,
            ...old?.settings,
            keys: { ...current.settings.keys, ...old?.settings?.keys },
            outlaw: {
              ...current.settings.outlaw,
              ...old?.settings?.outlaw,
              crosshair: { ...current.settings.outlaw.crosshair, ...old?.settings?.outlaw?.crosshair },
              keys: mergeKeys(current.settings.outlaw.keys, old?.settings?.outlaw?.keys),
            },
          },
          profile: { ...current.profile, ...old?.profile },
        };
      },
    },
  ),
);
