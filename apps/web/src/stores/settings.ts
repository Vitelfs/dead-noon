import type { BotDifficulty, CharacterId, WeaponId } from '@dead-noon/shared-types';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Quality = 'low' | 'medium' | 'high';
export type BindableAction = 'draw' | 'reload' | 'taunt' | 'finish';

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
}

export interface Profile {
  name: string;
  character: CharacterId;
  weapon: WeaponId;
  difficulty: BotDifficulty;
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
          },
          profile: { ...current.profile, ...old?.profile },
        };
      },
    },
  ),
);
