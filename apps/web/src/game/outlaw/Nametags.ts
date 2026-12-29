import * as THREE from 'three';
import { TEAM_COLORS } from './Avatar.ts';

interface Tag {
  id: string;
  name: string;
  team: number;
  x: number;
  y: number;
  z: number;
}

/** Names that float over people. Each one is painted once and keeps its size on the screen. */
export class Nametags extends THREE.Group {
  #sprites = new Map<string, THREE.Sprite>();

  show(tags: readonly Tag[], camera: THREE.PerspectiveCamera): void {
    for (const [id, sprite] of this.#sprites) sprite.visible = tags.some((t) => t.id === id);
    for (const tag of tags) {
      let sprite = this.#sprites.get(tag.id);
      if (sprite && sprite.name !== `${tag.name}/${tag.team}`) {
        this.#free(tag.id, sprite);
        sprite = undefined;
      }
      if (!sprite) {
        this.#sprites.set(tag.id, (sprite = paint(tag)));
        this.add(sprite);
      }
      sprite.position.set(tag.x, tag.y, tag.z);
      const distance = sprite.position.distanceTo(camera.position);
      const size = 0.055 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(3, distance);
      sprite.scale.set(size * 5, size * 1.25, 1);
    }
  }

  #free(id: string, sprite: THREE.Sprite): void {
    sprite.material.map?.dispose();
    sprite.material.dispose();
    sprite.removeFromParent();
    this.#sprites.delete(id);
  }

  override dispose(): void {
    for (const [id, sprite] of [...this.#sprites]) this.#free(id, sprite);
    this.removeFromParent();
  }
}

function paint({ name, team }: Tag): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const c = canvas.getContext('2d')!;
  c.font = '600 44px "Barlow Condensed", sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 9;
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(27, 18, 13, 0.85)';
  c.strokeText(name, 192, 48, 370);
  c.fillStyle = '#f3e6c8';
  c.fillText(name, 192, 48, 370);
  // A mark that points at whose name it is.
  c.beginPath();
  c.moveTo(174, 64);
  c.lineTo(210, 64);
  c.lineTo(192, 88);
  c.closePath();
  c.stroke();
  c.fillStyle = TEAM_COLORS[team]!;
  c.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, fog: false, toneMapped: false }),
  );
  sprite.name = `${name}/${team}`;
  sprite.renderOrder = 10;
  return sprite;
}
