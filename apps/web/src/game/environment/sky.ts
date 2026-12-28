import * as THREE from 'three';

export interface SkyPalette {
  horizon: string;
  middle: string;
  zenith: string;
  /** Halo around the sun or the moon. */
  glow: string;
  clouds: number;
  stars: number;
}

export function createSky(palette: SkyPalette, sun: readonly [number, number, number]): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(...sun).normalize() },
      uHorizon: { value: new THREE.Color(palette.horizon) },
      uMiddle: { value: new THREE.Color(palette.middle) },
      uZenith: { value: new THREE.Color(palette.zenith) },
      uGlow: { value: new THREE.Color(palette.glow) },
      uClouds: { value: palette.clouds },
      uStars: { value: palette.stars },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDirection;
      uniform float uTime, uClouds, uStars;
      uniform vec3 uGlow, uSun, uHorizon, uMiddle, uZenith;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDirection);
        float h = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uMiddle, smoothstep(0.0, 0.16, h));
        c = mix(c, uZenith, smoothstep(0.1, 0.5, h));
        float s = max(dot(d, uSun), 0.0);
        c += uGlow * (pow(s, 6.0) * 0.22 + pow(s, 60.0) * 0.4);
        c = mix(c, vec3(1.0, 0.95, 0.82) * 1.6, smoothstep(0.9988, 0.9994, s));
        vec2 uv = d.xz / (h + 0.12);
        float cloud = fbm(vec2(uv.x * 0.45, uv.y * 1.5) + uTime * 0.006);
        cloud = smoothstep(0.52, 0.82, cloud) * smoothstep(0.03, 0.2, h) * uClouds;
        vec2 cell = vec2(atan(d.z, d.x) * 60.0, d.y * 90.0);
        float star = step(0.985, hash(floor(cell))) * smoothstep(0.35, 0.05, length(fract(cell) - 0.5));
        c += star * uStars * smoothstep(0.08, 0.4, h);
        vec3 lit = mix(uHorizon, vec3(1.0, 0.95, 0.88), mix(0.6, 0.15, uStars));
        c = mix(c, lit, cloud);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.name = 'sky';
  return sky;
}
