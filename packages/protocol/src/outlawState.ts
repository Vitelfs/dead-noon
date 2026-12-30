import { schema, type SchemaType, t } from '@colyseus/schema';
import type { OutlawSnapshot } from '@dead-noon/shared-types';
import { CosmeticsSchema } from './state.ts';

const OutlawPlayerSchema = schema(
  {
    id: t.string(),
    name: t.string(),
    character: t.string(),
    cosmetics: t.ref(CosmeticsSchema),
    ready: t.boolean(),
    connected: t.boolean(),
    pingMs: t.uint16(),
    team: t.uint8(),
    kills: t.uint16(),
    deaths: t.uint16(),
    roundKills: t.uint16(),
    roundPoints: t.uint16(),
    bounty: t.uint8(),
    roundsWon: t.uint8(),
    alive: t.boolean(),
    shielded: t.boolean(),
    x: t.float32(),
    y: t.float32(),
    z: t.float32(),
    yaw: t.float32(),
    pitch: t.float32(),
    eye: t.float32(),
    gun: t.string(),
    loadout: t.string(),
    blade: t.string(),
    bot: t.string(),
    pose: t.uint16(),
  },
  'OutlawPlayer',
);

const LootItemSchema = schema(
  {
    id: t.uint32(),
    kind: t.string(),
    type: t.string(),
    x: t.float32(),
    y: t.float32(),
    z: t.float32(),
    amount: t.uint8(),
    dropped: t.boolean(),
  },
  'LootItem',
);

const StickSchema = schema({ id: t.uint32(), x: t.float32(), y: t.float32(), z: t.float32() }, 'Stick');

const SupplySchema = schema(
  {
    id: t.uint32(),
    x: t.float32(),
    y: t.float32(),
    z: t.float32(),
    landsAt: t.float64(),
    progress: t.float32(),
    by: t.string(),
  },
  'Supply',
);

const SettingsSchema = schema(
  {
    mode: t.string(),
    map: t.string(),
    size: t.string(),
    players: t.uint8(),
    rounds: t.uint8(),
    pointLimit: t.uint16(),
    minutes: t.uint8(),
  },
  'OutlawSettings',
);

/** What everyone in the room sees. Health, ammunition and stamina travel apart, to their owner. */
export const OutlawState = schema(
  {
    phase: t.string(),
    phaseEndsAt: t.float64(),
    settings: t.ref(SettingsSchema),
    hostId: t.string(),
    round: t.uint8(),
    winnerId: t.string(),
    winnerTeam: t.uint8(),
    teamPoints: t.array('uint16'),
    teamRounds: t.array('uint8'),
    time: t.float64(),
    doors: t.uint32(),
    broken: t.array('uint16'),
    players: t.array(OutlawPlayerSchema),
    items: t.array(LootItemSchema),
    sticks: t.array(StickSchema),
    supplies: t.array(SupplySchema),
  },
  'OutlawState',
);
export type OutlawState = SchemaType<typeof OutlawState>;

function copyNumbers(to: { length: number; [i: number]: number; push(n: number): unknown }, from: number[]) {
  for (const [i, n] of from.entries()) {
    if (i >= to.length) to.push(n);
    else if (to[i] !== n) to[i] = n;
  }
}

export function syncOutlaw(state: OutlawState, snapshot: OutlawSnapshot): void {
  const { players, items, sticks, supplies, settings, teamPoints, teamRounds, broken, ...match } = snapshot;
  Object.assign(state, match);
  state.settings ??= new SettingsSchema();
  Object.assign(state.settings, settings);
  copyNumbers(state.teamPoints, teamPoints);
  copyNumbers(state.teamRounds, teamRounds);
  // It only grows, until a new round mends everything.
  if (broken.length < state.broken.length) state.broken.clear();
  copyNumbers(state.broken, broken);
  for (let i = state.sticks.length - 1; i >= 0; i--) {
    if (!sticks.some((x) => x.id === state.sticks[i]!.id)) state.sticks.splice(i, 1);
  }
  for (const stick of sticks) {
    let target = state.sticks.find((x) => x.id === stick.id);
    if (!target) state.sticks.push((target = new StickSchema()));
    Object.assign(target, stick);
  }
  for (let i = state.supplies.length - 1; i >= 0; i--) {
    if (!supplies.some((x) => x.id === state.supplies[i]!.id)) state.supplies.splice(i, 1);
  }
  for (const supply of supplies) {
    let target = state.supplies.find((x) => x.id === supply.id);
    if (!target) state.supplies.push((target = new SupplySchema()));
    Object.assign(target, supply);
  }
  for (let i = state.players.length - 1; i >= 0; i--) {
    if (!players.some((p) => p.id === state.players[i]!.id)) state.players.splice(i, 1);
  }
  for (const { cosmetics, ...fields } of players) {
    let target = state.players.find((x) => x.id === fields.id);
    if (target) {
      Object.assign(target, fields);
      continue;
    }
    target = new OutlawPlayerSchema();
    target.cosmetics = new CosmeticsSchema();
    Object.assign(target.cosmetics, cosmetics);
    Object.assign(target, fields);
    state.players.push(target);
  }
  for (let i = state.items.length - 1; i >= 0; i--) {
    if (!items.some((x) => x.id === state.items[i]!.id)) state.items.splice(i, 1);
  }
  for (const item of items) {
    // Items never change while they lie there.
    if (state.items.some((x) => x.id === item.id)) continue;
    const target = new LootItemSchema();
    Object.assign(target, item);
    state.items.push(target);
  }
}
