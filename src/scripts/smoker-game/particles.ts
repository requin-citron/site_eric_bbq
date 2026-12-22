// Nuage de particules en UN seul appel de dessin (au lieu d'un sprite par bouffée de fumée).
// Chaque particule est un carré tourné vers la caméra, dessiné par instanciation GPU.
import * as THREE from 'three';

/** Une particule : même forme qu'un sprite three.js (position, scale, color, opacity, visible). */
export interface Particle {
  position: THREE.Vector3;
  scale: THREE.Vector3;
  color: THREE.Color;
  opacity: number;
  visible: boolean;
  userData: Record<string, number>;
}

const VERT = `
attribute vec3 iOffset; attribute float iSize; attribute vec3 iColor; attribute float iAlpha;
varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
void main() {
  vUv = uv; vColor = iColor; vAlpha = iAlpha;
  vec4 mv = modelViewMatrix * vec4(iOffset, 1.0);
  mv.xy += position.xy * iSize;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D map;
varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
}`;

export class Cloud {
  readonly mesh: THREE.Mesh;
  readonly items: Particle[] = [];
  private geo = new THREE.InstancedBufferGeometry();
  private off: THREE.InstancedBufferAttribute;
  private size: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  private alpha: THREE.InstancedBufferAttribute;

  constructor(count: number, map: THREE.Texture, opts: { blending?: THREE.Blending; color?: THREE.Color } = {}) {
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
    this.off = attr(3); this.size = attr(1); this.col = attr(3); this.alpha = attr(1);
    g.setAttribute('iOffset', this.off); g.setAttribute('iSize', this.size); g.setAttribute('iColor', this.col); g.setAttribute('iAlpha', this.alpha);
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: opts.blending ?? THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    for (let i = 0; i < count; i++) {
      this.items.push({ position: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), color: (opts.color ?? new THREE.Color(1, 1, 1)).clone(), opacity: 0, visible: false, userData: {} });
    }
  }

  /** Recopie les particules visibles dans les tampons GPU. À appeler une fois par image. */
  sync() {
    let n = 0;
    const o = this.off.array as Float32Array, s = this.size.array as Float32Array, c = this.col.array as Float32Array, a = this.alpha.array as Float32Array;
    for (const p of this.items) {
      if (!p.visible || p.opacity <= 0.001) continue;
      o[n * 3] = p.position.x; o[n * 3 + 1] = p.position.y; o[n * 3 + 2] = p.position.z;
      s[n] = p.scale.x;
      c[n * 3] = p.color.r; c[n * 3 + 1] = p.color.g; c[n * 3 + 2] = p.color.b;
      a[n] = p.opacity;
      n++;
    }
    this.geo.instanceCount = n;
    for (const b of [this.off, this.size, this.col, this.alpha]) { b.needsUpdate = true; b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); }
  }
}
