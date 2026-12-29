import type { CharacterId, Cosmetics } from '@dead-noon/shared-types';
import type { Fabric } from '../assets/fabrics.ts';

export interface Face {
  skin: string;
  hair: string;
  eyes: string;
  brows: string;
  lips: string;
  woman?: boolean;
  /** Width of the lower face, 1 being average. */
  jaw: number;
  chin: number;
  nose: number;
  /** From 0 to 1: wrinkles and hollow cheeks. */
  age: number;
  /** Positive lowers the inner end of the brows, for a threatening look. */
  frown: number;
  /** From 0, wide open, to 1, almost shut. */
  squint: number;
  /** Corners of the mouth, positive up. A difference between sides makes a smirk. */
  smile: number;
  smirk?: number;
  stubble?: number;
  scar?: 'cheek' | 'brow' | 'lip';
  freckles?: boolean;
  makeup?: string;
  facialHair?: 'chevron' | 'horseshoe' | 'handlebar' | 'pencil' | 'goatee' | 'full' | 'circle';
}

export interface HatShape {
  /** Half-width of the brim to the sides and to the front. */
  brim: readonly [number, number];
  /** How much the sides curl up, and the front and the back dip. */
  curl: number;
  dip: readonly [front: number, back: number];
  height: number;
  /** Width of the top of the crown relative to its base. */
  taper: number;
  crease: 'cattleman' | 'pinch' | 'flat' | 'round';
  /** Dents and a frayed edge. */
  worn?: number;
  tilt?: number;
  feather?: string;
  concho?: boolean;
}

export type HairStyle =
  'short' | 'long' | 'slick' | 'shaved' | 'braid' | 'twinBraids' | 'locs' | 'bun' | 'curls';
/** Outer layer. Everything is cut so that the gun side stays free. */
export type Coat = 'duster' | 'frock' | 'leather' | 'jacket' | 'gown' | 'poncho';

export interface Look {
  face: Face;
  hairStyle: HairStyle;
  /** Shows the hair, until another hat is chosen. */
  bareheaded?: boolean;
  hat: string;
  hatBand: string;
  hatShape: HatShape;
  shirt: string;
  shirtFabric: Fabric;
  sleeves: 'long' | 'rolled';
  vest: string | null;
  vestFabric: Fabric;
  scarf: string | null;
  scarfStyle: 'bandana' | 'loose' | 'cravat' | 'tie' | 'cowl';
  pants: string;
  pantsFabric: Fabric;
  boots: string;
  leather: string;
  metal: string;
  gloves: string | null;
  coat: string | null;
  coatStyle: Coat;
  lining: string;
  badge?: boolean;
  bandoliers?: 1 | 2;
  suspenders?: string;
  apron?: string;
  chaps?: string;
  chain?: boolean;
  /** Thickness of torso and limbs. */
  build: number;
  /** Distance between shoulders, 1 being average. */
  shoulders: number;
  /** From 0 to 1, how much dust climbs from the boots. */
  dust: number;
}

export const HATS = {
  cattleman: {
    brim: [0.17, 0.2],
    curl: 0.075,
    dip: [0.03, 0.016],
    height: 0.118,
    taper: 0.78,
    crease: 'cattleman',
  },
  peak: {
    brim: [0.18, 0.195],
    curl: 0.012,
    dip: [0.012, 0.004],
    height: 0.135,
    taper: 0.62,
    crease: 'pinch',
  },
  slouch: {
    brim: [0.175, 0.205],
    curl: 0.028,
    dip: [0.05, 0.03],
    height: 0.108,
    taper: 0.8,
    crease: 'cattleman',
    worn: 1,
  },
  wide: {
    brim: [0.225, 0.235],
    curl: 0.02,
    dip: [0.022, 0.018],
    height: 0.092,
    taper: 0.8,
    crease: 'round',
    worn: 0.6,
  },
  gambler: { brim: [0.165, 0.185], curl: 0.03, dip: [0, -0.012], height: 0.098, taper: 0.92, crease: 'flat' },
  cordoba: {
    brim: [0.2, 0.205],
    curl: 0.004,
    dip: [0, 0],
    height: 0.1,
    taper: 0.97,
    crease: 'flat',
    concho: true,
  },
  trail: {
    brim: [0.172, 0.2],
    curl: 0.05,
    dip: [0.034, 0.024],
    height: 0.122,
    taper: 0.72,
    crease: 'pinch',
    worn: 0.7,
  },
  dress: {
    brim: [0.135, 0.15],
    curl: 0.03,
    dip: [0.006, 0],
    height: 0.088,
    taper: 0.84,
    crease: 'round',
    tilt: 9,
  },
  bowler: { brim: [0.128, 0.148], curl: 0.03, dip: [0, 0], height: 0.098, taper: 0.8, crease: 'round' },
  tophat: { brim: [0.136, 0.156], curl: 0.026, dip: [0, 0], height: 0.215, taper: 1.05, crease: 'flat' },
  sombrero: {
    brim: [0.285, 0.295],
    curl: 0.05,
    dip: [-0.035, -0.035],
    height: 0.165,
    taper: 0.52,
    crease: 'round',
  },
} satisfies Record<string, HatShape>;

const BASE = {
  shirtFabric: 'shirt',
  sleeves: 'long',
  vestFabric: 'cloth',
  scarfStyle: 'bandana',
  pantsFabric: 'denim',
  metal: '#b9973f',
  gloves: null,
  coat: null,
  coatStyle: 'duster',
  lining: '#4a2a22',
  build: 1,
  shoulders: 1,
  dust: 0.4,
} satisfies Partial<Look>;

export const LOOKS: Record<CharacterId, Look> = {
  // Range rider: red cowl, long gloves, and hair that no hat ever tamed.
  cowboy: {
    ...BASE,
    face: {
      skin: '#b97f56',
      hair: '#33200f',
      eyes: '#4d6a4a',
      brows: '#2c1a0d',
      lips: '#9c5e48',
      jaw: 1.02,
      chin: 1,
      nose: 1,
      age: 0.15,
      frown: 0.25,
      squint: 0.45,
      smile: 0.25,
      smirk: 0.6,
      stubble: 0.55,
    },
    hairStyle: 'short',
    hat: '#8a5c34',
    hatBand: '#3a2114',
    hatShape: HATS.cattleman,
    bareheaded: true,
    shirt: '#e9dcc0',
    vest: '#5f3a22',
    vestFabric: 'worn',
    scarf: '#c0301f',
    scarfStyle: 'cowl',
    pants: '#3f62a0',
    boots: '#6d3d22',
    leather: '#7a4524',
    metal: '#e0a63a',
    gloves: '#5f3420',
  },
  // The law: gold star, clean clothes, chin up.
  sheriff: {
    ...BASE,
    face: {
      skin: '#6b4329',
      hair: '#a39c92',
      eyes: '#3a2212',
      brows: '#5d554d',
      lips: '#7b4636',
      jaw: 1.06,
      chin: 1.05,
      nose: 1.1,
      age: 0.6,
      frown: 0.15,
      squint: 0.3,
      smile: 0.1,
      facialHair: 'horseshoe',
    },
    hairStyle: 'short',
    hat: '#c7b08a',
    hatBand: '#4b2f1c',
    hatShape: HATS.peak,
    shirt: '#e8dfca',
    vest: '#5e2b24',
    vestFabric: 'cloth',
    scarf: '#23201f',
    scarfStyle: 'tie',
    pants: '#4a4038',
    pantsFabric: 'stripes',
    boots: '#2a1c15',
    leather: '#3f2616',
    badge: true,
    chain: true,
    build: 1.07,
    shoulders: 1.04,
    dust: 0.15,
  },
  // Long dark duster with the collar up, and a red bandana.
  outlaw: {
    ...BASE,
    face: {
      skin: '#c08d68',
      hair: '#16110e',
      eyes: '#7f9096',
      brows: '#120d0a',
      lips: '#8d5745',
      jaw: 0.98,
      chin: 1.04,
      nose: 1.08,
      age: 0.35,
      frown: 0.85,
      squint: 0.6,
      smile: -0.35,
      stubble: 0.8,
      scar: 'cheek',
    },
    hairStyle: 'long',
    hat: '#2b2522',
    hatBand: '#6e1f17',
    hatShape: HATS.slouch,
    shirt: '#4a4540',
    vest: '#2a2220',
    vestFabric: 'stripes',
    scarf: '#a3241a',
    scarfStyle: 'loose',
    pants: '#574b41',
    boots: '#1f1713',
    leather: '#33201a',
    metal: '#8f8b84',
    gloves: '#241a15',
    coat: '#5a4c42',
    coatStyle: 'duster',
    lining: '#5a2019',
    build: 1.02,
    shoulders: 1.03,
    dust: 0.75,
  },
  // Poncho thrown over the shoulder, and a hat that hides the eyes.
  drifter: {
    ...BASE,
    face: {
      skin: '#a4693f',
      hair: '#1c130d',
      eyes: '#4b2e17',
      brows: '#17100a',
      lips: '#875040',
      jaw: 0.96,
      chin: 1,
      nose: 1.05,
      age: 0.3,
      frown: 0.45,
      squint: 0.7,
      smile: 0,
      stubble: 0.9,
      facialHair: 'circle',
    },
    hairStyle: 'long',
    hat: '#6d5a42',
    hatBand: '#2e2118',
    hatShape: HATS.wide,
    shirt: '#8e7f66',
    vest: null,
    scarf: null,
    pants: '#5d5140',
    boots: '#4b301e',
    leather: '#543219',
    coat: '#77805a',
    coatStyle: 'poncho',
    lining: '#5b5a40',
    build: 0.98,
    dust: 1,
  },
  // Everything in place: brocade, gloves, cravat and a watch chain.
  gambler: {
    ...BASE,
    face: {
      skin: '#c79771',
      hair: '#120f10',
      eyes: '#2b1a12',
      brows: '#141011',
      lips: '#a4604f',
      jaw: 0.93,
      chin: 0.97,
      nose: 0.92,
      age: 0.12,
      frown: 0.1,
      squint: 0.4,
      smile: 0.3,
      smirk: 0.9,
      facialHair: 'pencil',
    },
    hairStyle: 'slick',
    hat: '#20262c',
    hatBand: '#a02c35',
    hatShape: HATS.gambler,
    shirt: '#efe8dc',
    vest: '#8c2a36',
    vestFabric: 'brocade',
    scarf: '#d8c48a',
    scarfStyle: 'cravat',
    pants: '#4b545b',
    pantsFabric: 'stripes',
    boots: '#17120f',
    leather: '#241914',
    metal: '#e0b64f',
    gloves: '#e4dccb',
    coat: '#3d4f5b',
    coatStyle: 'frock',
    lining: '#7a2630',
    chain: true,
    build: 0.95,
    shoulders: 0.98,
    dust: 0,
  },
  // Old hand in a leather coat, with everything needed for a week on the trail.
  bountyhunter: {
    ...BASE,
    face: {
      skin: '#c99a78',
      hair: '#8b8680',
      eyes: '#5f7a83',
      brows: '#5c5650',
      lips: '#955f4d',
      jaw: 1.05,
      chin: 1.08,
      nose: 1.12,
      age: 1,
      frown: 0.5,
      squint: 0.5,
      smile: -0.15,
      stubble: 0.5,
      scar: 'brow',
      facialHair: 'full',
    },
    hairStyle: 'long',
    hat: '#4a3526',
    hatBand: '#8b7a58',
    hatShape: { ...HATS.trail, feather: '#c9bda2' },
    shirt: '#77726a',
    shirtFabric: 'worn',
    scarfStyle: 'loose',
    vest: '#40352c',
    vestFabric: 'stripes',
    scarf: '#4d4034',
    pants: '#5a4b3c',
    boots: '#33211a',
    leather: '#4b2f1d',
    metal: '#a08a5b',
    gloves: '#3a271b',
    coat: '#6b4426',
    coatStyle: 'leather',
    lining: '#a98f69',
    bandoliers: 1,
    build: 1.05,
    shoulders: 1.05,
    dust: 0.7,
  },
  // Range rider too, with copper braids and quick eyes.
  cowgirl: {
    ...BASE,
    face: {
      skin: '#d09c76',
      hair: '#9a4119',
      eyes: '#3f7a5e',
      brows: '#7a3415',
      lips: '#b65a4a',
      woman: true,
      jaw: 0.88,
      chin: 0.92,
      nose: 0.82,
      age: 0,
      frown: 0.15,
      squint: 0.2,
      smile: 0.35,
      smirk: 0.5,
      freckles: true,
    },
    hairStyle: 'braid',
    hat: '#dcc69c',
    hatBand: '#8c3a26',
    hatShape: HATS.cattleman,
    shirt: '#2f7f7b',
    vest: '#8a5530',
    vestFabric: 'leather',
    scarf: '#e0ad48',
    pants: '#77593a',
    boots: '#8f4526',
    leather: '#56301a',
    chaps: '#b98350',
    gloves: '#7a4a28',
    build: 0.86,
    shoulders: 0.9,
    dust: 0.3,
  },
  // Undertaker: he measures you with his eyes before the duel.
  undertaker: {
    ...BASE,
    face: {
      skin: '#c4ab94',
      hair: '#c9c4bb',
      eyes: '#8a9aa0',
      brows: '#a39d94',
      lips: '#9a7468',
      jaw: 0.86,
      chin: 1.1,
      nose: 1.2,
      age: 0.95,
      frown: -0.25,
      squint: 0.35,
      smile: 0.05,
      facialHair: 'handlebar',
    },
    hairStyle: 'long',
    hat: '#1c1a1e',
    hatBand: '#5a5563',
    hatShape: HATS.tophat,
    shirt: '#dcd8d0',
    vest: '#34313c',
    vestFabric: 'brocade',
    scarf: '#19181b',
    scarfStyle: 'tie',
    pants: '#46444d',
    pantsFabric: 'stripes',
    boots: '#131214',
    leather: '#201b1d',
    metal: '#b9bcc4',
    coat: '#45434f',
    coatStyle: 'frock',
    lining: '#4a3f57',
    chain: true,
    build: 0.9,
    shoulders: 0.97,
    dust: 0.05,
  },
  // Blacksmith: bare forearms, apron and suspenders. The widest of them all.
  blacksmith: {
    ...BASE,
    face: {
      skin: '#4f2f1d',
      hair: '#17100c',
      eyes: '#2a170c',
      brows: '#150e0a',
      lips: '#6f3f33',
      jaw: 1.12,
      chin: 1.06,
      nose: 1.18,
      age: 0.25,
      frown: 0.55,
      squint: 0.25,
      smile: -0.05,
      facialHair: 'full',
    },
    hairStyle: 'shaved',
    hat: '#4b4038',
    hatBand: '#2a1f18',
    hatShape: HATS.bowler,
    shirt: '#a8543a',
    shirtFabric: 'worn',
    sleeves: 'rolled',
    vest: null,
    scarf: null,
    pants: '#4c443b',
    boots: '#2b1c13',
    leather: '#4a2d1b',
    metal: '#97938a',
    suspenders: '#33241a',
    apron: '#6d4a2d',
    gloves: null,
    build: 1.18,
    shoulders: 1.12,
    dust: 0.5,
  },
  // Scout: locs down the back, short jacket, sees everything first.
  scout: {
    ...BASE,
    face: {
      skin: '#5d3822',
      hair: '#17100d',
      eyes: '#3a1f10',
      brows: '#140d0a',
      lips: '#8a4a3f',
      woman: true,
      jaw: 0.92,
      chin: 0.95,
      nose: 1,
      age: 0,
      frown: 0.4,
      squint: 0.3,
      smile: 0,
      smirk: 0.35,
    },
    hairStyle: 'locs',
    hat: '#a9794a',
    hatBand: '#e2cf9c',
    hatShape: { ...HATS.trail, feather: '#7c2f22' },
    shirt: '#c9b48c',
    vest: null,
    scarf: '#d0772f',
    scarfStyle: 'loose',
    pants: '#57583f',
    boots: '#6d3f21',
    leather: '#6a4021',
    gloves: '#50331e',
    coat: '#5b6b52',
    coatStyle: 'jacket',
    lining: '#8a6b42',
    build: 0.87,
    shoulders: 0.92,
    dust: 0.5,
  },
  // Soldadera: two bandoliers crossed over white, braids to the waist.
  soldadera: {
    ...BASE,
    face: {
      skin: '#b57a50',
      hair: '#130e0c',
      eyes: '#2d180d',
      brows: '#120d0b',
      lips: '#a33f36',
      woman: true,
      jaw: 0.94,
      chin: 0.95,
      nose: 0.95,
      age: 0.08,
      frown: 0.6,
      squint: 0.25,
      smile: -0.1,
      makeup: '#8f2f2a',
    },
    hairStyle: 'twinBraids',
    hat: '#c9a566',
    hatBand: '#8f2a20',
    hatShape: HATS.cordoba,
    shirt: '#ece3cf',
    shirtFabric: 'cloth',
    vest: null,
    scarf: '#a82a22',
    scarfStyle: 'loose',
    pants: '#6d3327',
    pantsFabric: 'cloth',
    boots: '#3b2418',
    leather: '#5b3318',
    metal: '#d3a045',
    bandoliers: 2,
    build: 0.89,
    shoulders: 0.92,
    dust: 0.6,
  },
  // Widow: mourning dress coat and pearls. Nobody asks about the husbands.
  widow: {
    ...BASE,
    face: {
      skin: '#7a4c31',
      hair: '#1a1112',
      eyes: '#6b4a22',
      brows: '#160f0f',
      lips: '#7d1f2b',
      woman: true,
      jaw: 0.88,
      chin: 0.95,
      nose: 0.88,
      age: 0.05,
      frown: 0,
      squint: 0.45,
      smile: 0.15,
      smirk: 0.4,
      makeup: '#4a2350',
    },
    hairStyle: 'bun',
    hat: '#241a24',
    hatBand: '#7c2a43',
    hatShape: { ...HATS.dress, feather: '#6c2039' },
    shirt: '#5c425c',
    shirtFabric: 'brocade',
    vest: null,
    scarf: '#d9d2c6',
    scarfStyle: 'cravat',
    pants: '#453443',
    pantsFabric: 'cloth',
    boots: '#171113',
    leather: '#2c1a1e',
    metal: '#d8dade',
    gloves: '#1d1519',
    coat: '#4d374f',
    coatStyle: 'gown',
    lining: '#6e2338',
    build: 0.85,
    shoulders: 0.9,
    dust: 0,
  },
};

/** Colours each outfit replaces. Layers are only recoloured: whoever has none stays without. */
const OUTFITS: Record<
  string,
  Partial<Record<'shirt' | 'vest' | 'pants' | 'scarf' | 'coat' | 'leather', string>>
> = {
  dust: {
    shirt: '#cdbb98',
    vest: '#8b6c49',
    pants: '#7d6749',
    scarf: '#b08a55',
    coat: '#a08660',
    leather: '#5a3d25',
  },
  crimson: {
    shirt: '#2a2020',
    vest: '#8d1d18',
    pants: '#2b2323',
    scarf: '#c8402c',
    coat: '#6e1613',
    leather: '#241512',
  },
  midnight: {
    shirt: '#8fa3b8',
    vest: '#1d2c4a',
    pants: '#1b2438',
    scarf: '#d0b060',
    coat: '#1c2b47',
    leather: '#1a1a22',
  },
  bone: {
    shirt: '#f1e9d6',
    vest: '#d8cbae',
    pants: '#c9bb9c',
    scarf: '#1d1a18',
    coat: '#e6dcc4',
    leather: '#8b6a42',
  },
};

export type Appearance = { character: CharacterId } & Pick<Cosmetics, 'hat' | 'outfit' | 'face'>;
export const appearanceKey = (a: Appearance) => [a.character, a.hat, a.outfit, a.face].join('/');

export function lookOf(a: Appearance): Look {
  const base = LOOKS[a.character];
  const outfit = OUTFITS[a.outfit] ?? {};
  const recolored = (key: 'vest' | 'scarf' | 'coat') => base[key] && (outfit[key] ?? base[key]);
  const hat = a.hat === 'default' ? null : HATS[a.hat as keyof typeof HATS];
  return {
    ...base,
    ...outfit,
    vest: recolored('vest'),
    scarf: recolored('scarf'),
    coat: recolored('coat'),
    ...(base.apron && outfit.leather && { apron: outfit.leather }),
    ...(base.chaps && outfit.leather && { chaps: outfit.leather }),
    face: a.face === 'beard' ? { ...base.face, facialHair: 'full' } : base.face,
    hatShape: hat ?? base.hatShape,
    bareheaded: base.bareheaded && !hat,
  };
}
