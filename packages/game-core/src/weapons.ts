import type { WeaponId } from '@dead-noon/shared-types';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  tagline: string;
  /** Applied to torso and limbs; a headshot always deals at least its base damage. */
  damageMultiplier: number;
  drawTime: number;
  fireCooldown: number;
  reloadTime: number;
  magazineCapacity: number;
  /** Dispersion half-angle, in degrees, with a fully settled aim. Lower is better. */
  accuracy: number;
  /** Muzzle climb per shot, in degrees. */
  recoil: number;
  /** Instability added by each shot. */
  recoilInstability: number;
  /** Instability when the gun leaves the holster. */
  initialInstability: number;
  /** Time constant, in milliseconds, of instability and recoil decay. Lower settles sooner. */
  aimRecovery: number;
  modelId: string;
  animationProfile: 'standard' | 'fast' | 'heavy';
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    tagline: 'Equilibrado e honesto. Perdoa quem está aprendendo.',
    damageMultiplier: 1,
    drawTime: 420,
    fireCooldown: 540,
    reloadTime: 1700,
    magazineCapacity: 6,
    accuracy: 0.1,
    recoil: 3.0,
    recoilInstability: 0.6,
    initialInstability: 1.0,
    aimRecovery: 400,
    modelId: 'revolver-classic',
    animationProfile: 'standard',
  },
  quickdraw: {
    id: 'quickdraw',
    name: 'Quickdraw',
    tagline: 'Sai do coldre num piscar de olhos, mas treme na mão.',
    damageMultiplier: 1,
    drawTime: 265,
    fireCooldown: 520,
    reloadTime: 1500,
    magazineCapacity: 5,
    accuracy: 0.14,
    recoil: 3.4,
    recoilInstability: 0.7,
    initialInstability: 1.15,
    aimRecovery: 430,
    modelId: 'revolver-quickdraw',
    animationProfile: 'fast',
  },
  longbarrel: {
    id: 'longbarrel',
    name: 'Long Barrel',
    tagline: 'Pesado para sacar, firme para matar. Exige sangue-frio.',
    damageMultiplier: 1,
    drawTime: 540,
    fireCooldown: 640,
    reloadTime: 2000,
    magazineCapacity: 6,
    accuracy: 0.04,
    recoil: 3.8,
    recoilInstability: 0.7,
    initialInstability: 0.64,
    aimRecovery: 340,
    modelId: 'revolver-longbarrel',
    animationProfile: 'heavy',
  },
  doubleaction: {
    id: 'doubleaction',
    name: 'Double Action',
    tagline: 'Cospe chumbo sem parar. Domar o recuo é problema seu.',
    damageMultiplier: 0.85,
    drawTime: 410,
    fireCooldown: 410,
    reloadTime: 1800,
    magazineCapacity: 6,
    accuracy: 0.13,
    recoil: 4.2,
    recoilInstability: 0.88,
    initialInstability: 0.97,
    aimRecovery: 410,
    modelId: 'revolver-doubleaction',
    animationProfile: 'standard',
  },
  derringer: {
    id: 'derringer',
    name: 'Derringer',
    tagline: 'Some na palma da mão. Dois tiros, e reze.',
    damageMultiplier: 1,
    drawTime: 275,
    fireCooldown: 430,
    reloadTime: 750,
    magazineCapacity: 2,
    accuracy: 0.26,
    recoil: 3.4,
    recoilInstability: 0.65,
    initialInstability: 1.1,
    aimRecovery: 430,
    modelId: 'revolver-derringer',
    animationProfile: 'fast',
  },
  handcannon: {
    id: 'handcannon',
    name: 'Hand Cannon',
    tagline: 'Um acerto no peito resolve. Errar custa caro.',
    damageMultiplier: 1.67,
    drawTime: 790,
    fireCooldown: 1500,
    reloadTime: 2300,
    magazineCapacity: 4,
    accuracy: 0.24,
    recoil: 6.5,
    recoilInstability: 1.1,
    initialInstability: 1.3,
    aimRecovery: 480,
    modelId: 'revolver-handcannon',
    animationProfile: 'heavy',
  },
};
