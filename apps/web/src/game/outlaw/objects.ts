import type { Prop } from '@dead-noon/game-core';
import type { GeometryBuilder } from '../assets/GeometryBuilder.ts';
import { deadTree, grave } from '../environment/BootHill.ts';
import { furniture, isFurniture } from '../environment/furniture.ts';
import * as props from '../environment/props.ts';
import { oreCart, tent } from '../environment/SilverGulch.ts';
import { tomb } from './scenery.ts';

const COATS = ['#7a4a2a', '#b99a77', '#4d3527', '#8d5b3a'];

/** Draws an object of a map. `i` varies those of the same kind. */
export function drawObject(
  b: GeometryBuilder,
  { kind, at, turn, scale }: Prop,
  i: number,
  rock: [string, string],
): void {
  if (isFurniture(kind)) {
    b.transform.makeRotationY((turn * Math.PI) / 180).setPosition(...at);
    furniture[kind](b, i);
    b.transform.identity();
    return;
  }
  switch (kind) {
    case 'barrel':
      props.barrel(b, at, i * 37, scale);
      break;
    case 'keg':
      props.keg(b, at, i * 37, scale);
      break;
    case 'crate':
      props.crate(b, at, turn, scale);
      break;
    case 'hay':
      props.hay(b, at, turn, scale);
      break;
    case 'hitching':
      props.hitchingPost(b, at, turn);
      break;
    case 'wagon':
      props.wagon(b, at, turn, i % 2 === 0);
      break;
    case 'cactus':
      props.saguaro(b, at, i * 40, scale);
      break;
    case 'rock':
      props.rock(b, [at[0], at[1] + 0.1, at[2]], scale, i * 50, rock);
      break;
    case 'pole':
      props.telegraphPole(b, at);
      break;
    case 'horse':
      props.horse(b, at, turn, COATS[i % COATS.length]!, '#23160f');
      break;
    case 'lantern':
      props.lantern(b, at);
      break;
    case 'grave':
      b.transform.identity();
      grave(b, at[0], at[2], (i % 3) * 4 - 4, i, ((i * 7) % 9) - 4);
      break;
    case 'tomb':
      tomb(b, at, turn);
      break;
    case 'deadtree':
      deadTree(b, at[0], at[2], 7 + i * 6, 1.35);
      break;
    case 'boulder':
      props.rock(b, [at[0], at[1] + 0.3, at[2]], 2.1 * scale, i * 50, rock);
      break;
    case 'cart':
      b.transform.makeRotationY((turn * Math.PI) / 180).setPosition(...at);
      oreCart(b);
      b.transform.identity();
      break;
    case 'tent':
      tent(b, at[0], at[2], turn, i % 2 ? '#d8cbb0' : '#c9b894');
      break;
    case 'well':
      props.well(b, at);
      break;
    default:
      props[kind](b, at, turn);
  }
}
