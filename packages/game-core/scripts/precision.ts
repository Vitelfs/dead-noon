import type { WeaponId } from '@dead-noon/shared-types';
import {
  anglesTo,
  applyFire,
  castShot,
  createFighter,
  DEFAULT_RULES,
  DUSTFALL,
  effectiveAim,
  settleWeapon,
  spreadAt,
  startDraw,
  WEAPONS,
} from '../src/index.ts';

/**
 * How often a shot goes where the player asked: the pointer stays exactly on the target, without
 * correcting the sway. Measures the gun, not the player.
 */
const SHOTS = 6000;
const TARGETS = { head: 1.67, torso: 1.16 } as const;
const TIMES = [0, 250, 500, 800, 1200];

function hitRate(id: WeaponId, zone: keyof typeof TARGETS, wait: number, second: boolean): number {
  const weapon = WEAPONS[id];
  const goal = anglesTo(DUSTFALL, 0, TARGETS[zone]);
  let hits = 0;
  for (let i = 0; i < SHOTS; i++) {
    const f = createFighter(weapon, DEFAULT_RULES, Math.random() * 1000, goal);
    const start = 1000 + Math.random() * 5000;
    startDraw(f, weapon, start);
    settleWeapon(f, weapon, DEFAULT_RULES, f.readyAt);
    Object.assign(f, goal);
    let at = f.readyAt + wait;
    if (second) {
      applyFire(f, weapon, DEFAULT_RULES, f.readyAt + 800);
      at = f.cooldownUntil + wait;
    }
    const aim = effectiveAim(f, weapon, DEFAULT_RULES, at);
    const spread = spreadAt(f, weapon, DEFAULT_RULES, at) * Math.sqrt(Math.random());
    const angle = Math.random() * Math.PI * 2;
    const hit = castShot(DUSTFALL, aim.yaw + Math.cos(angle) * spread, aim.pitch + Math.sin(angle) * spread);
    if (hit.zone === zone) hits += 1;
  }
  return Math.round((100 * hits) / SHOTS);
}

for (const zone of ['head', 'torso'] as const) {
  for (const second of [false, true]) {
    console.log(
      `\n${zone}, ${second ? 'second shot: ms after the cooldown' : 'first shot: ms after the draw'}`,
    );
    console.log(' '.repeat(14) + TIMES.map((t) => String(t).padStart(6)).join(''));
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      const row = TIMES.map((t) => String(hitRate(id, zone, t, second)).padStart(6)).join('');
      console.log(id.padEnd(14) + row);
    }
  }
}
