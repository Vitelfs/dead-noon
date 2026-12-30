import '@fontsource/rye/latin-400.css';
import { outlawMap } from '@dead-noon/game-core';
import type { OutlawMapId, Point } from '@dead-noon/shared-types';
import * as THREE from 'three';
import { Town } from '../src/game/outlaw/Town.ts';

/** Where the photographer stands in each town, and what they look at. */
const VIEWS: Record<OutlawMapId, { from: Point; to: Point }> = {
  dustfall: { from: [5, 9, 33], to: [-1, 2, -6] },
  boothill: { from: [9, 8, 31], to: [-1, 2, -4] },
  silvergulch: { from: [2, 9.5, 33], to: [-2, 3, -4] },
  redmesa: { from: [3.5, 8, 29], to: [-4, 2.4, -8] },
};
const [WIDTH, HEIGHT] = [640, 360];

/** Used only by map-previews.ts. Nothing of this folder is part of the game. */
async function photograph(id: OutlawMapId): Promise<string> {
  await document.fonts.load('74px Rye');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(WIDTH, HEIGHT);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const town = new Town(outlawMap(id));
  town.setShadowQuality('high');
  scene.add(town);
  scene.fog = town.fog;
  const camera = new THREE.PerspectiveCamera(50, WIDTH / HEIGHT, 0.1, 900);
  camera.position.set(...VIEWS[id].from);
  camera.lookAt(...VIEWS[id].to);
  town.animate(0.016, 0, []);
  renderer.render(scene, camera);
  const small = document.createElement('canvas');
  [small.width, small.height] = [WIDTH, HEIGHT];
  small.getContext('2d')!.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
  town.dispose();
  renderer.dispose();
  return small.toDataURL('image/webp', 0.82);
}
Object.assign(window, { photograph });
