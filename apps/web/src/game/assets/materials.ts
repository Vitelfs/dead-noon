import * as THREE from 'three';
import { fabricTexture } from './fabrics.ts';

/** Shared by everything that is vertex-coloured, so the renderer switches material rarely. */
export const paintedMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  metalness: 0,
});

/**
 * Cloth, leather, skin and metal in a single draw call: colour and roughness come from the
 * vertices, and the texture adds the weave, the folds and the wear.
 */
export function dressMaterial(map: THREE.Texture, gain = 1.24): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map });
  // The patterns only darken, so the whole is raised to make up for it.
  material.color.setScalar(gain);
  material.customProgramCacheKey = () => 'dress';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surface;\nvarying vec2 vSurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurface;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;');
  };
  return material;
}

export const characterMaterial = dressMaterial(fabricTexture());

/** Dark line around a character: its own shape, slightly larger and seen from behind. */
export const outlineMaterial = new THREE.MeshBasicMaterial({ color: '#1a0f0b', side: THREE.BackSide });
outlineMaterial.customProgramCacheKey = () => 'outline';
outlineMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 outline;')
    .replace(
      '#include <begin_vertex>',
      // Wider from afar, so the line does not vanish across the street.
      `float away = -(modelViewMatrix * vec4(position, 1.0)).z;
      vec3 transformed = position + outline * clamp(away * 0.0008, 0.0016, 0.009);`,
    );
};
