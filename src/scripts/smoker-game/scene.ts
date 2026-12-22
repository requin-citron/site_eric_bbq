// Low & Slow Tycoon : la scène 3D (three.js).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PRODUCTS, ZONE, hourOf, slotCount, statusOf, type ProductId, type State } from './game';

export type Pick =
  | { action: 'log' }
  | { action: 'lid' }
  | { action: 'meat'; slot: number }
  | { action: 'customer'; id: number };

const R = 0.75;       // rayon du fût
const L = 2.6;        // longueur du fût
const CY = 1.25;      // hauteur de l'axe du fût
const ORANGE = 0xff6300;

const SLOT_X = [-0.85, -0.28, 0.28, 0.85];
const SLOT_Z = [0.24, -0.26];
const TABLE = new THREE.Vector3(3.1, 0, 0.7);
const QUEUE = (i: number) => new THREE.Vector3(4.05 + i * 0.3, 0, 0.7 + i * 0.85);
const ARRIVE = new THREE.Vector3(9, 0, 7);
const LEAVE = new THREE.Vector3(9, 0, -5);

const RAW = new THREE.Color(0xc97a72);
const BARK = new THREE.Color(0x3a1a0c);
const CHAR = new THREE.Color(0x0e0806);

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const tag = <T extends THREE.Object3D>(o: T, pick: Pick, label: string): T => {
  o.traverse((c) => { c.userData.pick = pick; c.userData.label = label; });
  return o;
};

interface Puff { sprite: THREE.Sprite; mat: THREE.SpriteMaterial; vel: THREE.Vector3; life: number; max: number; size: number; alive: boolean }
interface Walker { group: THREE.Group; target: THREE.Vector3; leaving: boolean; bubble: THREE.Sprite; phase: number }

export class SmokerScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private ray = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private fireLight: THREE.PointLight;
  private standLight: THREE.PointLight;
  private bulbs: THREE.MeshStandardMaterial;
  private lid: THREE.Group;
  private lidAngle = 0;
  private slits: THREE.MeshStandardMaterial;
  private ventDisc: THREE.Mesh;
  private dial: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; last: number };
  private totem: THREE.Group;
  private meats = new Map<number, { mesh: THREE.Group; mats: THREE.MeshStandardMaterial[] }>();
  private walkers = new Map<number, Walker>();
  private puffs: Puff[] = [];
  private puffTimer = 0;
  private woodpile = new THREE.Group();
  private woodCount = -1;
  private bubbleTex = new Map<ProductId, THREE.CanvasTexture>();
  private sky = new THREE.Color();
  private down = { x: 0, y: 0, t: 0 };
  private hovered: THREE.Object3D | null = null;

  constructor(
    private container: HTMLElement,
    private onPick: (p: Pick) => void,
    private onHover: (label: string | null, x: number, y: number) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.set(2.6, 3.6, 8.4);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0.9, 1.0, 0.6);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 14;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.45;

    this.scene.fog = new THREE.Fog(0x0b0d12, 14, 40);
    this.hemi = new THREE.HemisphereLight(0x8a9bb0, 0x2a2018, 0.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1dd, 1);
    this.sun.position.set(6, 10, 4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    this.scene.add(this.sun);

    this.fireLight = new THREE.PointLight(0xff7a1a, 0, 9, 1.6);
    this.fireLight.position.set(-1.85, 0.9, 0.9);
    this.scene.add(this.fireLight);
    this.standLight = new THREE.PointLight(0xffc27a, 0, 8, 1.6);
    this.standLight.position.set(TABLE.x, 2.3, TABLE.z);
    this.scene.add(this.standLight);
    this.bulbs = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffb15e, emissiveIntensity: 0 });

    this.buildGround();
    const { lid, slits, ventDisc, dial } = this.buildSmoker();
    this.lid = lid; this.slits = slits; this.ventDisc = ventDisc; this.dial = dial;
    this.buildStand();
    this.totem = this.buildTotem();
    this.scene.add(this.woodpile);
    this.buildTrees();
    this.buildSmokePool();

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    el.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6 || performance.now() - this.down.t > 500) return;
      const hit = this.pick(e);
      if (hit?.userData.pick) this.onPick(hit.userData.pick);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const hit = this.pick(e);
      this.hovered = hit?.userData.pick ? hit : null;
      el.style.cursor = this.hovered ? 'pointer' : 'grab';
      const r = el.getBoundingClientRect();
      this.onHover(this.hovered ? this.hovered.userData.label : null, e.clientX - r.left, e.clientY - r.top);
    });
    el.addEventListener('pointerleave', () => this.onHover(null, 0, 0));

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Sur écran étroit, on recule pour garder le fumoir et le stand dans le cadre.
    this.camera.fov = w / h < 1 ? 58 : 42;
    this.camera.updateProjectionMatrix();
  }

  private pick(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    const hits = this.ray.intersectObjects(this.scene.children, true);
    return hits.find((h) => h.object.userData.pick && h.object.visible)?.object ?? null;
  }

  /* ---------- Construction ---------- */

  private buildGround() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0x2b2620, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const gravel = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshStandardMaterial({ color: 0x3a342d, roughness: 1 }));
    gravel.rotation.x = -Math.PI / 2;
    gravel.position.set(0.6, 0.005, 0.6);
    gravel.receiveShadow = true;
    this.scene.add(gravel);
  }

  private buildSmoker() {
    const steel = new THREE.MeshStandardMaterial({ color: 0x1c1b1a, metalness: 0.6, roughness: 0.55, side: THREE.DoubleSide });
    const inner = new THREE.MeshStandardMaterial({ color: 0x090807, roughness: 0.9, side: THREE.DoubleSide });
    const grateMat = new THREE.MeshStandardMaterial({ color: 0x55504a, metalness: 0.8, roughness: 0.4 });
    const smoker = new THREE.Group();
    smoker.position.y = CY;
    this.scene.add(smoker);
    const lidLabel = 'Couvercle : ouvrir / fermer';

    // Moitié basse du fût + fonds
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 40, 1, true, Math.PI, Math.PI).rotateZ(Math.PI / 2), steel);
    bottom.castShadow = true;
    smoker.add(tag(bottom, { action: 'lid' }, lidLabel));
    const bottomIn = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.98, R * 0.98, L * 0.995, 40, 1, true, Math.PI, Math.PI).rotateZ(Math.PI / 2), inner);
    smoker.add(bottomIn);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(R, 40, Math.PI, Math.PI).rotateY(Math.PI / 2), steel);
      cap.position.x = (sx * L) / 2;
      smoker.add(cap);
    }

    // Grille
    for (let z = -0.6; z <= 0.61; z += 0.1) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, L * 0.97, 6).rotateZ(Math.PI / 2), grateMat);
      bar.position.set(0, 0.0, z);
      smoker.add(bar);
    }

    // Couvercle (pivote sur la charnière arrière)
    const lid = new THREE.Group();
    lid.position.set(0, 0, -R);
    const lidShell = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 40, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), steel);
    lidShell.position.z = R;
    lidShell.castShadow = true;
    lid.add(lidShell);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(R, 40, 0, Math.PI).rotateY(Math.PI / 2), steel);
      cap.position.set((sx * L) / 2, 0, R);
      lid.add(cap);
    }
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.7 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 10).rotateZ(Math.PI / 2), handleMat);
    const a = 0.45; // angle depuis l'horizontale, côté avant
    handle.position.set(0, Math.sin(a) * (R + 0.14), R + Math.cos(a) * (R + 0.14));
    lid.add(handle);
    for (const hx of [-0.55, 0.55]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), steel);
      arm.position.set(hx, Math.sin(a) * (R + 0.07), R + Math.cos(a) * (R + 0.07));
      arm.rotation.x = Math.PI / 2 - a;
      lid.add(arm);
    }
    // Thermomètre à cadran
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const dialMesh = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), new THREE.MeshBasicMaterial({ map: tex }));
    const da = 1.0;
    dialMesh.position.set(0.75, Math.sin(da) * (R + 0.012), R + Math.cos(da) * (R + 0.012));
    dialMesh.rotation.x = -(Math.PI / 2 - da);
    lid.add(dialMesh);
    smoker.add(tag(lid, { action: 'lid' }, lidLabel));

    // Foyer
    const fb = new THREE.Group();
    fb.position.set(-L / 2 - 0.5, -0.2, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 1.0), steel);
    box.castShadow = true;
    fb.add(box);
    const slitsTex = canvasTexture(128, 128, (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) c.fillRect(18, 22 + i * 18, 92, 8);
    });
    const slits = new THREE.MeshStandardMaterial({ color: 0x141210, emissive: ORANGE, emissiveMap: slitsTex, emissiveIntensity: 0 });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), slits);
    door.position.set(0, -0.05, 0.505);
    fb.add(door);
    const ventDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 6), new THREE.MeshStandardMaterial({ color: 0x8a8178, metalness: 0.7, roughness: 0.4 }));
    ventDisc.rotation.z = Math.PI / 2;
    ventDisc.position.set(-0.52, -0.1, 0);
    fb.add(ventDisc);
    smoker.add(tag(fb, { action: 'log' }, 'Foyer : ajouter une bûche'));

    // Cheminée
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.9, 16), steel);
    stack.position.set(L / 2 + 0.12, 0.55, 0);
    stack.castShadow = true;
    smoker.add(stack);

    // Remorque
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x2a2724, metalness: 0.5, roughness: 0.6 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 1.3), chassisMat);
    chassis.position.set(-0.4, -R - 0.12, 0);
    chassis.castShadow = true;
    smoker.add(chassis);
    const tyre = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    for (const z of [-0.78, 0.78]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 24).rotateX(Math.PI / 2), tyre);
      w.position.set(0.3, 0.36 - CY, z);
      w.castShadow = true;
      smoker.add(w);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.08), chassisMat);
    bar.position.set(-2.8, -R - 0.12, 0);
    smoker.add(bar);
    const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, CY - R - 0.12, 8), chassisMat);
    jack.position.set(-3.3, -(CY + R + 0.12) / 2, 0);
    smoker.add(jack);
    for (const lx of [1.3, -1.9]) for (const lz of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6), chassisMat);
      leg.position.set(lx, -R - 0.32, lz);
      smoker.add(leg);
    }

    return { lid, slits, ventDisc, dial: { canvas, tex, last: -999 } };
  }

  private buildStand() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3f28, roughness: 0.85 });
    const stand = new THREE.Group();
    stand.position.copy(TABLE);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 1.9), wood);
    top.position.y = 0.88;
    top.castShadow = top.receiveShadow = true;
    stand.add(top);
    for (const x of [-0.3, 0.3]) for (const z of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.06), wood);
      leg.position.set(x, 0.44, z);
      stand.add(leg);
    }
    // Planche à découper + papier boucher
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.01, 0.6), new THREE.MeshStandardMaterial({ color: 0xb89a74, roughness: 1 }));
    paper.position.set(0, 0.92, -0.4);
    stand.add(paper);
    // Enseigne
    const sign = canvasTexture(512, 160, (c) => {
      c.fillStyle = '#131110'; c.fillRect(0, 0, 512, 160);
      c.strokeStyle = '#ff6300'; c.lineWidth = 8; c.strokeRect(8, 8, 496, 144);
      c.fillStyle = '#ff6300'; c.font = '800 60px "Barlow Condensed", Arial Narrow, sans-serif'; c.textAlign = 'center';
      c.fillText('BARBECUE D’ÉRIC', 256, 82);
      c.fillStyle = '#ece5d8'; c.font = '600 30px "Barlow Condensed", Arial Narrow, sans-serif';
      c.fillText('LOW & SLOW · FUMÉ AU CHÊNE', 256, 126);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.35 }));
    board.position.set(-0.1, 2.15, 0);
    board.rotation.y = Math.PI / 2;
    stand.add(board);
    for (const z of [-0.95, 0.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.45, 0.06), wood);
      post.position.set(-0.1, 1.22, z);
      post.castShadow = true;
      stand.add(post);
    }
    // Guirlande d'ampoules
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), this.bulbs);
      b.position.set(-0.1 + Math.sin(t * Math.PI) * 0.05, 2.52 - Math.sin(t * Math.PI) * 0.18, -0.95 + t * 1.9);
      stand.add(b);
    }
    this.scene.add(stand);
  }

  private buildTotem() {
    // Totem lumineux (amélioration) : un mât avec une flamme orange.
    const g = new THREE.Group();
    g.position.set(5.2, 0, -1.2);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), new THREE.MeshStandardMaterial({ color: 0x1b1816, roughness: 0.6 }));
    pole.position.y = 1.6;
    pole.castShadow = true;
    g.add(pole);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshStandardMaterial({ color: 0x220d00, emissive: ORANGE, emissiveIntensity: 2.5 }));
    head.position.y = 3.45;
    head.scale.y = 1.5;
    g.add(head);
    const light = new THREE.PointLight(ORANGE, 3, 7, 1.6);
    light.position.y = 3.2;
    g.add(light);
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  private buildTrees() {
    const trunk = new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 1 });
    const leaves = new THREE.MeshStandardMaterial({ color: 0x1d2a20, roughness: 1, flatShading: true });
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 11 + rnd() * 12;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (z > 6 && Math.abs(x) < 9) continue; // garder la vue dégagée côté caméra
      const s = 0.8 + rnd() * 0.9;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 1.4 * s, 6), trunk);
      t.position.set(x, 0.7 * s, z);
      const c = new THREE.Mesh(new THREE.ConeGeometry(1.2 * s, 3.4 * s, 7), leaves);
      c.position.set(x, 2.6 * s, z);
      c.castShadow = true;
      this.scene.add(t, c);
    }
  }

  private buildWoodpile(n: number) {
    this.woodpile.clear();
    const mat = new THREE.MeshStandardMaterial({ color: 0x6b4c33, roughness: 0.9 });
    const end = new THREE.MeshStandardMaterial({ color: 0xa27a52, roughness: 0.9 });
    const shown = Math.min(n, 15);
    let i = 0;
    for (let row = 0; i < shown; row++) {
      const perRow = 5 - row;
      for (let j = 0; j < perRow && i < shown; j++, i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.55, 8).rotateX(Math.PI / 2), [mat, end, end]);
        log.position.set(-2.9 + j * 0.18 + row * 0.09, 0.085 + row * 0.15, 1.5);
        log.castShadow = true;
        this.woodpile.add(log);
      }
    }
    tag(this.woodpile, { action: 'log' }, `Tas de bois (${n}) : remettre une bûche`);
  }

  private buildSmokePool() {
    const tex = canvasTexture(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,255,255,.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    });
    for (let i = 0; i < 160; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.puffs.push({ sprite, mat, vel: new THREE.Vector3(), life: 0, max: 1, size: 1, alive: false });
    }
  }

  private emit(pos: THREE.Vector3, quality: number, big: boolean) {
    const p = this.puffs.find((x) => !x.alive);
    if (!p) return;
    const white = 1 - quality;
    p.alive = true;
    p.life = 0;
    p.max = 2.2 + Math.random() * 1.6 + white * 1.5;
    p.size = (big ? 0.3 : 0.25) + white * (big ? 0.2 : 0.45);
    p.vel.set(0.25 + Math.random() * 0.2, 0.55 + Math.random() * 0.25, (Math.random() - 0.5) * 0.15);
    p.sprite.position.copy(pos);
    // Fumée bleue : fine, gris bleuté. Fumée blanche : épaisse, opaque.
    p.mat.color.setRGB(0.62 + white * 0.33, 0.68 + white * 0.27, 0.78 + white * 0.17);
    p.sprite.userData.alpha = (0.22 + white * 0.5) * (big ? 0.45 : 1);
    p.sprite.visible = true;
  }

  private bubbleFor(id: ProductId) {
    let t = this.bubbleTex.get(id);
    if (!t) {
      t = canvasTexture(256, 96, (c) => {
        c.fillStyle = '#ece5d8';
        c.beginPath(); c.roundRect(4, 4, 248, 70, 10); c.fill();
        c.beginPath(); c.moveTo(112, 72); c.lineTo(128, 92); c.lineTo(144, 72); c.fill();
        c.fillStyle = '#131110'; c.font = '700 44px "Barlow Condensed", Arial Narrow, sans-serif'; c.textAlign = 'center';
        c.fillText(PRODUCTS[id].short.toUpperCase(), 128, 56);
      });
      this.bubbleTex.set(id, t);
    }
    return t;
  }

  private makeWalker(id: number, product: ProductId) {
    const g = new THREE.Group();
    const hue = (id * 0.137) % 1;
    const coat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue, 0.25, 0.32), roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.07, 0.35, 0.45 + ((id * 0.31) % 1) * 0.3), roughness: 0.8 });
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.8, 10), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.9 }));
    legs.position.y = 0.4;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 12), coat);
    body.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), skin);
    head.position.y = 1.68;
    for (const m of [legs, body, head]) { m.castShadow = true; g.add(m); }
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bubbleFor(product), transparent: true, depthWrite: false }));
    bubble.scale.set(0.8, 0.3, 1);
    bubble.position.y = 2.15;
    g.add(bubble);
    g.position.copy(ARRIVE);
    tag(g, { action: 'customer', id }, `Client : veut ${PRODUCTS[product].name.toLowerCase()} (cliquer pour servir)`);
    this.scene.add(g);
    return { group: g, target: ARRIVE.clone(), leaving: false, bubble, phase: Math.random() * 6 };
  }

  private makeMeat(product: ProductId) {
    const g = new THREE.Group();
    const mats: THREE.MeshStandardMaterial[] = [];
    const mat = () => { const m = new THREE.MeshStandardMaterial({ color: RAW.clone(), roughness: 0.75 }); mats.push(m); return m; };
    const add = (geo: THREE.BufferGeometry, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat());
      m.position.set(x, y, z); m.castShadow = true; g.add(m);
    };
    switch (product) {
      case 'saucisses':
        for (const z of [-0.09, 0, 0.09]) add(new THREE.CapsuleGeometry(0.04, 0.3, 4, 10).rotateZ(Math.PI / 2), 0, 0.045, z);
        break;
      case 'filet':
        add(new THREE.CapsuleGeometry(0.065, 0.34, 4, 12).rotateZ(Math.PI / 2), 0, 0.06, 0);
        break;
      case 'ribs': {
        add(new THREE.BoxGeometry(0.44, 0.05, 0.22), 0, 0.03, 0);
        const bone = new THREE.MeshStandardMaterial({ color: 0xd8ccb5, roughness: 0.6 });
        for (let i = 0; i < 5; i++) {
          const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 6).rotateX(Math.PI / 2), bone);
          b.position.set(-0.17 + i * 0.085, 0.05, 0);
          g.add(b);
        }
        break;
      }
      case 'poitrine':
        add(new THREE.BoxGeometry(0.42, 0.1, 0.26), 0, 0.05, 0);
        break;
      case 'epaule': {
        const geo = new THREE.DodecahedronGeometry(0.16, 1);
        geo.scale(1.25, 0.75, 1);
        add(geo, 0, 0.1, 0);
        break;
      }
    }
    return { mesh: g, mats };
  }

  /* ---------- Mise à jour ---------- */

  update(s: State, dt: number, t: number) {
    // Jour / nuit
    const h = hourOf(s);
    const day = Math.max(0, Math.sin(((h - 6) / 15) * Math.PI)) * (h > 6 && h < 21 ? 1 : 0);
    const dusk = Math.max(0, 1 - Math.abs(h - 20.2) / 1.6) + Math.max(0, 1 - Math.abs(h - 6.8) / 1.2);
    this.sky.setRGB(0.04 + day * 0.36, 0.045 + day * 0.4, 0.07 + day * 0.43);
    this.sky.lerp(new THREE.Color(0.55, 0.28, 0.14), Math.min(0.6, dusk * 0.6));
    this.scene.background = this.sky;
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    this.hemi.intensity = 0.25 + day * 1.1;
    this.sun.intensity = 0.15 + day * 1.8;
    const sunA = ((h - 6) / 15) * Math.PI;
    this.sun.position.set(Math.cos(sunA) * 10, 3 + Math.max(0, Math.sin(sunA)) * 9, 4);
    this.sun.color.setHSL(0.08, 0.6 * (1 - day) + 0.1, 0.85);
    const night = 1 - day;
    this.standLight.intensity = night * 4;
    this.bulbs.emissiveIntensity = 0.3 + night * 2.5;
    this.totem.visible = s.upg.totem;

    // Feu
    const I = s.intensity;
    const flicker = 0.8 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07 + Math.random() * 0.08;
    this.fireLight.intensity = I * 7 * flicker;
    this.slits.emissiveIntensity = (0.2 + I * 2.6) * (s.fuel > 0 ? flicker : 0);
    this.ventDisc.rotation.x = s.vent * Math.PI * 0.6;

    // Couvercle
    const targetAngle = s.lid ? -1.75 : 0;
    this.lidAngle += (targetAngle - this.lidAngle) * Math.min(1, dt * 5);
    this.lid.rotation.x = this.lidAngle;

    // Cadran du thermomètre
    const shown = Math.round(s.temp);
    if (shown !== this.dial.last) { this.dial.last = shown; this.drawDial(s.temp); }

    // Fumée
    this.puffTimer += dt;
    const rate = s.smokeQ < 0 ? 0 : 6 + I * 26 + (1 - s.smokeQ) * 18;
    while (rate > 0 && this.puffTimer > 1 / rate) {
      this.puffTimer -= 1 / rate;
      this.emit(new THREE.Vector3(L / 2 + 0.12 + (Math.random() - 0.5) * 0.08, CY + 1.55, (Math.random() - 0.5) * 0.08), Math.max(0, s.smokeQ), false);
      if (this.lidAngle < -0.4 && Math.random() < 0.3) {
        this.emit(new THREE.Vector3((Math.random() - 0.5) * 2.2, CY + 0.25, (Math.random() - 0.3) * 0.6), Math.max(0, s.smokeQ) * 0.6, true);
      }
    }
    if (rate === 0) this.puffTimer = 0;
    for (const p of this.puffs) {
      if (!p.alive) continue;
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) { p.alive = false; p.sprite.visible = false; continue; }
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.x += dt * 0.15;
      const size = p.size * (1 + k * 3.2);
      p.sprite.scale.set(size, size, 1);
      p.mat.opacity = p.sprite.userData.alpha * Math.min(1, k * 6) * (1 - k);
    }

    // Viandes sur la grille
    const live = new Set<number>();
    s.slots.forEach((m, i) => {
      if (!m || i >= slotCount(s)) return;
      live.add(m.uid);
      let entry = this.meats.get(m.uid);
      if (!entry) {
        entry = this.makeMeat(m.product);
        entry.mesh.position.set(SLOT_X[i % 4], CY + 0.01, SLOT_Z[Math.floor(i / 4)] ?? 0);
        this.scene.add(entry.mesh);
        this.meats.set(m.uid, entry);
      }
      tag(entry.mesh, { action: 'meat', slot: i }, `${PRODUCTS[m.product].name} : sortir de la grille`);
      const p = PRODUCTS[m.product];
      const cook = Math.min(1, Math.max(0, (m.temp - 5) / (p.target - 5)));
      const smoke = m.smokeW > 0 ? m.smoke / m.smokeW : 0;
      const status = statusOf(m);
      for (const mat of entry.mats) {
        mat.color.copy(RAW).lerp(BARK, Math.min(1, cook * (0.55 + 0.45 * smoke) + Math.min(0.3, m.hours * 0.04)));
        if (m.burn > 0) mat.color.lerp(CHAR, m.burn);
        mat.emissive.setHex(status === 'ready' ? ORANGE : 0x000000);
        mat.emissiveIntensity = status === 'ready' ? 0.15 + Math.sin(t * 5) * 0.1 : 0;
      }
    });
    for (const [uid, e] of this.meats) {
      if (live.has(uid)) continue;
      this.scene.remove(e.mesh);
      e.mesh.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      e.mats.forEach((m) => m.dispose());
      this.meats.delete(uid);
    }

    // Tas de bois
    if (s.logs !== this.woodCount) { this.woodCount = s.logs; this.buildWoodpile(s.logs); }

    // Clients
    const present = new Set<number>();
    s.customers.forEach((c, i) => {
      present.add(c.id);
      let w = this.walkers.get(c.id);
      if (!w) { w = this.makeWalker(c.id, c.product); this.walkers.set(c.id, w); }
      w.target.copy(QUEUE(i));
      const urgent = c.patience / c.max < 0.3;
      (w.bubble.material as THREE.SpriteMaterial).opacity = urgent ? 0.55 + Math.sin(t * 8) * 0.45 : 1;
    });
    for (const [id, w] of this.walkers) {
      if (!present.has(id) && !w.leaving) {
        w.leaving = true;
        w.target.copy(LEAVE);
        w.bubble.visible = false;
        w.group.traverse((o) => { delete o.userData.pick; });
      }
      const g = w.group;
      const d = w.target.clone().sub(g.position);
      const dist = d.length();
      const speed = w.leaving ? 2.2 : 1.8;
      if (dist > 0.03) {
        g.position.addScaledVector(d.normalize(), Math.min(dist, speed * dt));
        g.rotation.y = Math.atan2(d.x, d.z);
        g.position.y = Math.abs(Math.sin(t * 9 + w.phase)) * 0.05;
      } else {
        g.position.y = 0;
        g.rotation.y += (-Math.PI / 2 - g.rotation.y) * Math.min(1, dt * 4); // face au stand
      }
      if (w.leaving && dist < 0.1) {
        this.scene.remove(g);
        this.walkers.delete(id);
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private drawDial(temp: number) {
    const c = this.dial.canvas.getContext('2d')!;
    c.fillStyle = '#ece5d8'; c.beginPath(); c.arc(64, 64, 62, 0, Math.PI * 2); c.fill();
    c.lineWidth = 6; c.strokeStyle = '#222'; c.stroke();
    const ang = (v: number) => Math.PI * 0.75 + (Math.min(250, Math.max(0, v)) / 250) * Math.PI * 1.5;
    c.lineWidth = 12; c.strokeStyle = '#ff6300';
    c.beginPath(); c.arc(64, 64, 44, ang(ZONE.min), ang(ZONE.max)); c.stroke();
    c.lineWidth = 10; c.strokeStyle = '#b3261e';
    c.beginPath(); c.arc(64, 64, 44, ang(160), ang(250)); c.stroke();
    c.save(); c.translate(64, 64); c.rotate(ang(temp));
    c.fillStyle = '#111'; c.fillRect(0, -3, 50, 6); c.restore();
    c.fillStyle = '#111'; c.beginPath(); c.arc(64, 64, 7, 0, Math.PI * 2); c.fill();
    c.font = '700 22px "Barlow Condensed", sans-serif'; c.textAlign = 'center';
    c.fillText(`${Math.round(temp)}°`, 64, 104);
    this.dial.tex.needsUpdate = true;
  }
}
