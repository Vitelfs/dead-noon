import * as THREE from 'three';
import { Gore } from './Gore.ts';

const MAX_PARTICLES = 900;

export interface BurstOptions {
  count: number;
  color: THREE.ColorRepresentation;
  /** Shines by itself instead of taking the light of the place. */
  glow?: boolean;
  speed: number;
  spread: number;
  size: number;
  grow: number;
  life: number;
  gravity: number;
  opacity: number;
  drag?: number;
}

const particleShader = {
  vertexShader: /* glsl */ `
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    varying float vAlpha;
    varying vec3 vColor;
    uniform float uScale;
    void main() {
      vAlpha = aAlpha;
      vColor = aColor;
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * p;
      gl_PointSize = aSize * uScale * projectionMatrix[1][1] / -p.z;
    }`,
  fragmentShader: /* glsl */ `
    varying float vAlpha;
    varying vec3 vColor;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float a = vAlpha * smoothstep(1.0, 0.25, d);
      if (a < 0.005) discard;
      gl_FragColor = vec4(vColor, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** Every transient effect. Buffers are allocated once and particles are recycled from a pool. */
export class Effects extends THREE.Group {
  /** Particles are not lit by the scene, so each place says how it tints them. */
  readonly light = new THREE.Color('#ffffff');
  readonly gore = new Gore((at, direction, options) => this.burst(at, direction, options));
  #points: THREE.Points;
  #position = new Float32Array(MAX_PARTICLES * 3);
  #velocity = new Float32Array(MAX_PARTICLES * 3);
  #color = new Float32Array(MAX_PARTICLES * 3);
  #size = new Float32Array(MAX_PARTICLES);
  #alpha = new Float32Array(MAX_PARTICLES);
  #age = new Float32Array(MAX_PARTICLES).fill(1);
  #life = new Float32Array(MAX_PARTICLES).fill(1);
  #opacity = new Float32Array(MAX_PARTICLES);
  #grow = new Float32Array(MAX_PARTICLES);
  #gravity = new Float32Array(MAX_PARTICLES);
  #drag = new Float32Array(MAX_PARTICLES);
  #cursor = 0;
  #dust: THREE.Points;
  #flash: THREE.Mesh;
  #flashLight = new THREE.PointLight('#ffb35c', 0, 14, 2);
  #flashAge = 1;
  #tracer: THREE.Mesh;
  #tracerAge = 1;
  #time = 0;
  #tmp = new THREE.Color();

  constructor() {
    super();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.#position, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.#color, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.#size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.#alpha, 1));
    this.#points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...particleShader,
        uniforms: { uScale: { value: 500 } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.#points.frustumCulled = false;
    this.#dust = this.#createDust();

    const flash = new THREE.CircleGeometry(1, 16);
    const p = flash.getAttribute('position');
    for (let i = 1; i < p.count; i++) {
      const k = i % 2 ? 1 : 0.32;
      p.setXY(i, p.getX(i) * k, p.getY(i) * k);
    }
    const glow = (color: string) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
    this.#flash = new THREE.Mesh(flash, glow('#ffc974'));
    this.#flash.visible = false;
    const tracer = new THREE.CylinderGeometry(0.007, 0.012, 1, 5, 1, true);
    tracer.rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.#tracer = new THREE.Mesh(tracer, glow('#ffdf9e'));
    this.#tracer.visible = false;
    this.#tracer.frustumCulled = false;
    this.add(this.#points, this.#dust, this.#flash, this.#flashLight, this.#tracer, this.gore);
  }

  /** Motes drifting across the street, animated entirely by the vertex shader. */
  #createDust(): THREE.Points {
    const count = 420;
    const position = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      position[i * 3] = (Math.random() - 0.5) * 26;
      position[i * 3 + 1] = Math.random() ** 1.6 * 5;
      position[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    const points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uScale: { value: 500 } },
        vertexShader: /* glsl */ `
          uniform float uTime, uScale;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            float id = position.x * 7.0 + position.z * 3.0;
            p.x = mod(p.x - uTime * (0.35 + fract(id) * 0.5) + 13.0, 26.0) - 13.0;
            p.y += sin(uTime * 0.6 + id) * 0.25;
            p.z += sin(uTime * 0.3 + id * 1.7) * 0.6;
            vec4 v = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * v;
            // Never a large blob in front of the lens.
            vAlpha = smoothstep(1.0, 4.0, -v.z) * (0.18 + 0.25 * fract(id * 1.3));
            gl_PointSize = min(9.0, 0.022 * uScale * projectionMatrix[1][1] / -v.z) + 1.0;
          }`,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(1.0, 0.86, 0.62, vAlpha * smoothstep(1.0, 0.2, d));
            #include <colorspace_fragment>
          }`,
      }),
    );
    points.frustumCulled = false;
    return points;
  }

  setViewport(height: number): void {
    for (const p of [this.#points, this.#dust]) {
      (p.material as THREE.ShaderMaterial).uniforms.uScale!.value = height / 2;
    }
  }

  burst(at: THREE.Vector3, direction: THREE.Vector3, o: BurstOptions): void {
    this.#tmp.set(o.color);
    if (!o.glow) this.#tmp.multiply(this.light);
    for (let n = 0; n < o.count; n++) {
      const i = this.#cursor;
      this.#cursor = (i + 1) % MAX_PARTICLES;
      const v = o.speed * (0.35 + Math.random() * 0.65);
      for (let k = 0; k < 3; k++) {
        this.#position[i * 3 + k] = at.getComponent(k) + (Math.random() - 0.5) * o.size * 0.5;
        this.#velocity[i * 3 + k] = (direction.getComponent(k) + (Math.random() - 0.5) * 2 * o.spread) * v;
      }
      const shade = 0.85 + Math.random() * 0.3;
      this.#color[i * 3] = this.#tmp.r * shade;
      this.#color[i * 3 + 1] = this.#tmp.g * shade;
      this.#color[i * 3 + 2] = this.#tmp.b * shade;
      this.#size[i] = o.size * (0.6 + Math.random() * 0.8);
      this.#grow[i] = o.grow;
      this.#life[i] = o.life * (0.6 + Math.random() * 0.6);
      this.#age[i] = 0;
      this.#gravity[i] = o.gravity;
      this.#opacity[i] = o.opacity;
      this.#drag[i] = o.drag ?? 2;
    }
  }

  muzzleFlash(at: THREE.Vector3, direction: THREE.Vector3, camera: THREE.Camera): void {
    this.#flash.position.copy(at).addScaledVector(direction, 0.06);
    this.#flash.quaternion.copy(camera.quaternion);
    this.#flash.rotateZ(Math.random() * 6.3);
    this.#flashAge = 0;
    this.#flashLight.position.copy(at);
    this.burst(at, direction, {
      count: 14,
      color: '#8a7d6d',
      speed: 3,
      spread: 0.34,
      size: 0.11,
      grow: 0.55,
      life: 1.2,
      gravity: -0.25,
      opacity: 0.2,
      drag: 3.2,
    });
    this.burst(at, direction, {
      count: 7,
      color: '#ffb950',
      glow: true,
      speed: 9,
      spread: 0.2,
      size: 0.028,
      grow: 0,
      life: 0.16,
      gravity: 4,
      opacity: 1,
    });
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3): void {
    this.#tracer.position.copy(from);
    this.#tracer.lookAt(to);
    this.#tracer.scale.set(1, 1, from.distanceTo(to));
    this.#tracerAge = 0;
  }

  impactDust(at: THREE.Vector3): void {
    this.burst(at, new THREE.Vector3(0, 1, 0), {
      count: 20,
      color: '#d8ae7c',
      speed: 2.2,
      spread: 0.7,
      size: 0.16,
      grow: 0.8,
      life: 0.9,
      gravity: 1.6,
      opacity: 0.6,
      drag: 3,
    });
  }

  /** Blood out of the wound and dust off the clothes. */
  impactBody(at: THREE.Vector3, direction: THREE.Vector3): void {
    this.gore.spray(at, direction, 1);
    this.burst(at, direction, {
      count: 10,
      color: '#d9bd92',
      speed: 1.4,
      spread: 0.7,
      size: 0.13,
      grow: 0.5,
      life: 0.7,
      gravity: 0.2,
      opacity: 0.5,
      drag: 3,
    });
  }

  fallDust(at: THREE.Vector3): void {
    this.burst(at, new THREE.Vector3(0, 0.3, 0), {
      count: 34,
      color: '#d9b283',
      speed: 1.8,
      spread: 1,
      size: 0.3,
      grow: 0.9,
      life: 1.6,
      gravity: 0.1,
      opacity: 0.42,
      drag: 2.4,
    });
  }

  update(dt: number): void {
    this.#time += dt;
    this.gore.update(dt);
    (this.#dust.material as THREE.ShaderMaterial).uniforms.uTime!.value = this.#time;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.#age[i]! >= this.#life[i]!) {
        this.#alpha[i] = 0;
        continue;
      }
      this.#age[i]! += dt;
      const k = Math.min(1, this.#age[i]! / this.#life[i]!);
      const damping = Math.exp(-this.#drag[i]! * dt);
      for (let c = 0; c < 3; c++) {
        const j = i * 3 + c;
        this.#velocity[j]! *= damping;
        this.#position[j]! += this.#velocity[j]! * dt;
      }
      this.#velocity[i * 3 + 1]! -= this.#gravity[i]! * dt;
      if (this.#position[i * 3 + 1]! < 0.02) this.#position[i * 3 + 1] = 0.02;
      this.#size[i]! += this.#grow[i]! * dt * (1 - k);
      this.#alpha[i] = this.#opacity[i]! * (1 - k) ** 1.4;
    }
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) {
      this.#points.geometry.getAttribute(name).needsUpdate = true;
    }

    this.#flashAge += dt;
    const flash = Math.max(0, 1 - this.#flashAge / 0.07);
    this.#flash.visible = flash > 0;
    this.#flash.scale.setScalar(0.1 + flash * 0.17);
    (this.#flash.material as THREE.MeshBasicMaterial).opacity = flash;
    this.#flashLight.intensity = flash * 26;
    this.#tracerAge += dt;
    const tracer = Math.max(0, 1 - this.#tracerAge / 0.11);
    this.#tracer.visible = tracer > 0;
    (this.#tracer.material as THREE.MeshBasicMaterial).opacity = tracer * 0.75;
  }

  override dispose(): void {
    this.gore.dispose();
    this.gore.removeFromParent();
    this.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        (o.geometry as THREE.BufferGeometry).dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.#flashLight.dispose();
    this.removeFromParent();
  }
}
