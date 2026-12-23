// Low & Slow Tycoon : la scène 3D (three.js).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FeteSquare, makeFigure } from './decor';
import { Dojo } from './dojo';
import { Cloud, type Particle } from './particles';
import { Nuke } from './nuke';
import { Fair } from './fair';
import { PRODUCTS, ZONE, isOpen, isSellable, slotCount, statusOf, type ProductId, type State } from './game';

export type Pick =
  | { action: 'log' }
  | { action: 'lid' }
  | { action: 'meat'; slot: number }
  | { action: 'customer'; id: number }
  | { action: 'none' }
  | { action: 'thief' }
  | { action: 'fair' };

const R = 0.75;       // rayon du fût
const L = 2.6;        // longueur du fût
const CY = 1.25;      // hauteur de l'axe du fût
const ORANGE = 0xff6300;

const SLOT_X = [-0.85, -0.28, 0.28, 0.85];
const SLOT_Z = [0.24, -0.26];
const TABLE = new THREE.Vector3(3.1, 0, 0.7);
const QUEUE = (i: number) => new THREE.Vector3(4.05 + i * 0.3, 0, 0.7 + i * 0.85);
const ARRIVE = new THREE.Vector3(9, 0, 7);
/** Le rabatteur : devant la file des clients, côté joueur. */
const BARKER_POS = new THREE.Vector3(3.4, 0, 2.0);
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

interface Puff { sprite: Particle; mat: Particle; vel: THREE.Vector3; life: number; max: number; size: number; alive: boolean }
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
  /** Horloge du monde : avance au rythme du multiplicateur de temps (×1, ×2, ×4 ; arrêtée en pause). */
  private worldT = 0;
  private puffs: Puff[] = [];
  private puffTimer = 0;
  private woodpile = new THREE.Group();
  private woodCount = -1;
  private bubbleTex = new Map<ProductId, THREE.CanvasTexture>();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private decor: FeteSquare;
  private renderPass: RenderPass;
  /** Le dojo (créé à la première visite). */
  dojo: Dojo | null = null;
  mode: 'square' | 'dojo' | 'brawl' | 'nuke' | 'fair' = 'square';
  /** Le stand de chamboule-tout (créé à la première visite). */
  fair: Fair | null = null;
  private nuke: Nuke | null = null;
  /** Arène de combat installée sur la place, devant le fumoir (créée au premier voleur affronté). */
  brawl: Dojo | null = null;
  private thiefFig: THREE.Group | null = null;
  private thiefLeaving = false;
  private embers: Puff[] = [];
  private staff: { id: 'apprenti' | 'second' | 'serveur'; g: THREE.Group; baseRot: number }[] = [];
  private barker!: { g: THREE.Group; horn: THREE.Group };
  private emberTimer = 0;
  private smokeCloud!: Cloud;
  private emberCloud!: Cloud;
  private down = { x: 0, y: 0, t: 0 };
  /** Clapet d'air réglable directement sur le foyer (manette à faire glisser). */
  private damper!: { lever: THREE.Group; knob: THREE.MeshStandardMaterial; hit: THREE.Mesh; label: THREE.Sprite; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; pivot: THREE.Object3D; shown: number; pct: number };
  private draggingVent = false;
  /** Objets 3D que le tuto peut montrer du doigt. */
  readonly anchors: Record<string, THREE.Object3D> = {};
  private portrait: boolean | null = null;
  private ventHint = true;
  /** Appelé quand le joueur fait glisser la manette du clapet (valeur 0–1). */
  onVent: (v: number) => void = () => {};
  private hovered: THREE.Object3D | null = null;

  constructor(
    private container: HTMLElement,
    private onPick: (p: Pick) => void,
    private onHover: (label: string | null, x: number, y: number) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    this.camera.position.set(2.6, 3.6, 8.4);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0.9, 1.0, 0.6);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 22;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.45;

    // Toujours la nuit : lune froide, lumières chaudes de la fête.
    this.scene.fog = new THREE.Fog(0x161c2c, 24, 80);
    this.hemi = new THREE.HemisphereLight(0x3a4a78, 0x1c150f, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0x9fb2ff, 0.9);
    this.sun.position.set(-5, 12, 7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    this.scene.add(this.sun);

    this.fireLight = new THREE.PointLight(0xff7a1a, 0, 9, 1.6);
    this.fireLight.position.set(-1.85, 0.9, 0.9);
    this.scene.add(this.fireLight);
    this.standLight = new THREE.PointLight(0xffc27a, 5, 9, 1.6);
    this.standLight.position.set(TABLE.x, 2.3, TABLE.z);
    this.scene.add(this.standLight);
    this.bulbs = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffb15e, emissiveIntensity: 3 });

    this.buildWorkLamp();
    this.buildStaff();
    this.buildBarker();
    this.decor = new FeteSquare(true);
    this.scene.add(this.decor.group);
    this.buildGround();
    const { lid, slits, ventDisc, dial } = this.buildSmoker();
    this.lid = lid; this.slits = slits; this.ventDisc = ventDisc; this.dial = dial;
    this.buildStand();
    this.totem = this.buildTotem();
    this.scene.add(this.woodpile);
    this.buildSmokePool();
    this.buildEmbers();

    // Bloom : fait rayonner les ampoules, les fenêtres et la braise.
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (this.mode !== 'square') return;
      if (this.pick(e)?.userData.drag === 'vent') {
        // On prend la main avant la caméra : pas de rotation pendant qu'on règle le clapet
        e.stopImmediatePropagation();
        this.draggingVent = true;
        this.controls.enabled = false;
        try { el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché : sans gravité */ }
        this.dragVent(e);
      }
    }, { capture: true });
    el.addEventListener('pointermove', (e) => { if (this.draggingVent) { e.stopImmediatePropagation(); this.dragVent(e); } }, { capture: true });
    const endDrag = (e: PointerEvent) => {
      if (!this.draggingVent) return;
      e.stopImmediatePropagation();
      this.draggingVent = false;
      this.controls.enabled = this.mode === 'square';
      try { if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch { /* idem */ }
      this.down.t = 0; // ce n'était pas un clic
      if (this.ventHint) { this.ventHint = false; try { localStorage.setItem('vent-hint-done', '1'); } catch { /* sans importance */ } }
    };
    el.addEventListener('pointerup', endDrag, { capture: true });
    el.addEventListener('pointercancel', endDrag, { capture: true });
    el.addEventListener('pointerup', (e) => {
      if (this.mode !== 'square') return;
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6 || performance.now() - this.down.t > 500) return;
      const hit = this.pick(e);
      if (hit?.userData.pick) this.onPick(hit.userData.pick);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.mode !== 'square') return;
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
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    // Sur écran étroit, on recule pour garder le fumoir et le stand dans le cadre.
    this.camera.fov = w / h < 1 ? 58 : 42;
    this.camera.updateProjectionMatrix();
    // Téléphone (écran en hauteur) : manette du clapet plus grosse et fumoir recentré, pour l'attraper au doigt
    const portrait = w / h < 1;
    if (this.damper && portrait !== this.portrait) {
      this.portrait = portrait;
      const d = this.damper;
      d.pivot.scale.setScalar(portrait ? 2.2 : 1);          // cadran et levier bien visibles
      d.hit.scale.setScalar(portrait ? 1.4 : 1);            // zone de prise encore plus large que le pommeau
      d.label.scale.set(0.62 * (portrait ? 1.35 : 1), 0.23 * (portrait ? 1.35 : 1), 1);
      // Cadrage par défaut (PC) ou recentré sur le foyer, un peu plus près (téléphone)
      if (this.mode === 'square') {
        this.controls.target.set(portrait ? -0.4 : 0.9, portrait ? 1.1 : 1.0, portrait ? 0.4 : 0.6);
        this.camera.position.set(portrait ? 1.6 : 2.6, 3.6, portrait ? 7.2 : 8.4);
      }
      this.controls.update();
    }
    this.dojo?.resize(w / h);
    this.brawl?.resize(w / h);
    this.nuke?.resize(w / h);
    this.fair?.resize(w / h);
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
    // Terre battue sous le fumoir (le reste de la place est pavé, voir decor.ts)
    const dirt = new THREE.Mesh(new THREE.CircleGeometry(3.6, 40), new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 1, transparent: true, opacity: 0.85 }));
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.set(-0.8, 0.01, 0.4);
    dirt.receiveShadow = true;
    this.scene.add(dirt);
  }

  private buildSmoker() {
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.45, roughness: 0.5, side: THREE.DoubleSide });
    const inner = new THREE.MeshStandardMaterial({ color: 0x090807, roughness: 0.9, side: THREE.DoubleSide });
    const grateMat = new THREE.MeshStandardMaterial({ color: 0x55504a, metalness: 0.8, roughness: 0.4 });
    const smoker = new THREE.Group();
    smoker.userData.nukeProof = true; // le fumoir survit à tout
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
    this.buildDamper(smoker, fb.position);
    this.anchors.firebox = fb;
    this.anchors.smoker = smoker;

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
    this.anchors.stand = stand;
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
    // Enseigne lisible des deux côtés (clients d'un côté, joueur de l'autre)
    const signMat = new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.12 });
    for (const side of [1, -1]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), signMat);
      board.position.set(-0.1 + side * 0.01, 2.15, 0);
      board.rotation.y = (side * Math.PI) / 2;
      stand.add(board);
    }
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
    // Toute la fumée en un seul appel de dessin
    this.smokeCloud = new Cloud(160, tex);
    this.scene.add(this.smokeCloud.mesh);
    for (const it of this.smokeCloud.items) this.puffs.push({ sprite: it, mat: it, vel: new THREE.Vector3(), life: 0, max: 1, size: 1, alive: false });
  }

  /** L'équipe (branche Automatisation) : tablier blanc et calot orange. Visibles une fois embauchés. */
  private buildStaff() {
    const apron = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.9 });
    const cap = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.6 });
    const spots = [
      // Côté joueur, aux deux bouts du fumoir, tournés vers lui : ils travaillent sans cacher le foyer,
      // la manette du clapet, le couvercle ni le tas de bois.
      { id: 'apprenti' as const, pos: [-3.2, 0, -0.2], rot: Math.PI / 2 - 0.2, label: 'Apprenti pitmaster : sort les pièces à point' },
      { id: 'second' as const, pos: [1.95, 0, 0.3], rot: -Math.PI / 2 + 0.15, label: 'Second de cuisine : remplit la grille' },
      { id: 'serveur' as const, pos: [3.0, 0, -0.35], rot: Math.PI / 2 - 0.35, label: 'Serveur : sert les clients' },
    ];
    spots.forEach((sp, i) => {
      const g = makeFigure(500 + i * 7);
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.05), apron);
      a.position.set(0, 1.0, 0.24);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 14), cap);
      c.position.y = 1.8;
      g.add(a, c);
      g.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
      g.rotation.y = sp.rot;
      g.visible = false;
      g.traverse((o) => { o.userData.label = sp.label; o.userData.pick = { action: 'none' }; });
      g.userData.flingable = true;
      this.scene.add(g);
      this.staff.push({ id: sp.id, g, baseRot: sp.rot });
    });
  }

  /**
   * Le rabatteur (récompense de série) : veste rouge, canotier, mégaphone à la bouche,
   * en tête de la file des clients, tourné vers la foule qui arrive.
   */
  private buildBarker() {
    const g = makeFigure(4321);
    const body = g.children[1] as THREE.Mesh;
    body.material = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.7 });
    // Canotier
    const straw = new THREE.MeshStandardMaterial({ color: 0xe3c27a, roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 20), straw);
    brim.position.y = 1.79;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 18), straw);
    crown.position.y = 1.85;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.035, 18), new THREE.MeshStandardMaterial({ color: 0x1b1b1b }));
    band.position.y = 1.82;
    // Mégaphone : pavillon rouge et blanc, pointé vers l'avant (+z), tenu à la bouche
    const horn = new THREE.Group();
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.05, 0.36, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.5, side: THREE.DoubleSide }));
    bell.rotation.x = Math.PI / 2;
    bell.position.z = 0.18;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 22), new THREE.MeshStandardMaterial({ color: 0xd93a24, roughness: 0.5 }));
    rim.position.z = 0.36;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0x23262b }));
    grip.position.set(0, -0.08, 0.1);
    horn.add(bell, rim, grip);
    horn.position.set(0.02, 1.64, 0.1);
    // Bras levé qui tient le mégaphone
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.7 }));
    arm.position.set(0.17, 1.45, 0.12);
    arm.rotation.set(-1.05, 0, 0.35);
    g.add(brim, crown, band, horn, arm);
    g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; o.userData.label = 'Rabatteur : il fait venir les clients tant que tu ne perds pas face à un voleur'; o.userData.pick = { action: 'none' }; });
    // Devant la file, côté caméra (visible sans tourner la vue, hors du panneau « Série »),
    // tourné vers les gens qui arrivent
    g.position.copy(BARKER_POS);
    g.rotation.y = Math.atan2(ARRIVE.x - BARKER_POS.x, ARRIVE.z - BARKER_POS.z);
    g.visible = false;
    g.userData.flingable = true;
    this.scene.add(g);
    this.barker = { g, horn };
  }

  /** Baladeuse sur un mât à côté du fumoir : on y voit clair pour bosser la nuit. */
  private buildWorkLamp() {
    const g = new THREE.Group();
    g.position.set(-3.2, 0, 2.3);
    const wood = new THREE.MeshStandardMaterial({ color: 0x3b2e22, roughness: 0.9 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 8), wood);
    pole.position.y = 1.7;
    pole.castShadow = true;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6).rotateZ(Math.PI / 2), wood);
    arm.position.set(0.55, 3.3, 0);
    g.add(arm);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
    shade.position.set(1.1, 3.12, 0);
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 1.8) }));
    bulb.position.set(1.1, 3.02, 0);
    g.add(bulb);
    this.scene.add(g);
    const light = new THREE.SpotLight(0xffd29a, 40, 14, 0.9, 0.6, 1.4);
    light.position.set(-2.1, 3.0, 2.3);
    light.target.position.set(-0.6, 1.0, 0.2);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    this.scene.add(light, light.target);
  }

  private buildEmbers() {
    const tex = canvasTexture(32, 32, (c) => {
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,200,120,.8)');
      g.addColorStop(1, 'rgba(255,120,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 32, 32);
    });
    this.emberCloud = new Cloud(50, tex, { blending: THREE.AdditiveBlending, color: new THREE.Color(3, 1.4, 0.4) });
    this.scene.add(this.emberCloud.mesh);
    for (const it of this.emberCloud.items) { it.scale.setScalar(0.06); this.embers.push({ sprite: it, mat: it, vel: new THREE.Vector3(), life: 0, max: 1, size: 0.06, alive: false }); }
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
    g.userData.flingable = true;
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

  quality: 'high' | 'low' = 'high';
  /**
   * Qualité graphique. « low » : résolution 1×, sans halo lumineux (bloom) ni ombres portées.
   * S'applique aussi au dojo (même moteur de rendu).
   */
  setQuality(q: 'high' | 'low') {
    if (q === this.quality) return;
    this.quality = q;
    const high = q === 'high';
    this.renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 1.75) : 1);
    this.bloom.enabled = high;
    this.renderer.shadowMap.enabled = high;
    const recompile = (root: THREE.Object3D) => root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; });
    });
    recompile(this.scene);
    if (this.dojo) recompile(this.dojo.scene);
    this.resize();
  }

  /**
   * La manette du clapet : un cadran en demi-lune posé sur le foyer, de « FERMÉ » (gauche) à « OUVERT »
   * (droite), et un levier à pommeau rouge qu'on fait glisser à la souris ou au doigt.
   */
  private buildDamper(smoker: THREE.Group, fbPos: THREE.Vector3) {
    try { this.ventHint = localStorage.getItem('vent-hint-done') !== '1'; } catch { /* défaut : on montre l'indice */ }
    const R = 0.34;
    const pivot = new THREE.Group();
    pivot.position.set(fbPos.x, fbPos.y + 0.475 + 0.012, fbPos.z + 0.06);
    smoker.add(pivot);
    // Cadran (texture : arc bleu → orange, graduations, textes)
    const dial = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 512;
      const g = c.getContext('2d')!;
      g.translate(256, 256);
      g.fillStyle = '#1b1917'; g.beginPath(); g.arc(0, 0, 250, 0, Math.PI); g.closePath(); g.fill();
      const grad = g.createLinearGradient(-230, 0, 230, 0);
      grad.addColorStop(0, '#4f86c6'); grad.addColorStop(0.5, '#d9b23a'); grad.addColorStop(1, '#ff6300');
      g.strokeStyle = grad; g.lineWidth = 34; g.beginPath(); g.arc(0, 0, 205, 0.04, Math.PI - 0.04); g.stroke();
      g.strokeStyle = '#ece5d8'; g.lineWidth = 4;
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI - (i / 10) * Math.PI;
        const r1 = i % 5 === 0 ? 150 : 168;
        g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * 185, Math.sin(a) * 185); g.stroke();
      }
      g.fillStyle = '#ece5d8'; g.font = '800 34px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center';
      g.save(); g.translate(-150, 40); g.fillText('FERMÉ', 0, 0); g.restore();
      g.save(); g.translate(150, 40); g.fillText('OUVERT', 0, 0); g.restore();
      g.fillStyle = '#a39a8c'; g.font = '700 26px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText('CLAPET', 0, 120);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    })();
    // Demi-disque côté avant (vers la caméra), face vers le haut
    const plate = new THREE.Mesh(new THREE.CircleGeometry(R, 48, Math.PI, Math.PI).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: dial, roughness: 0.6, metalness: 0.2 }));
    plate.receiveShadow = true;
    pivot.add(plate);
    this.anchors.damper = plate;
    // Levier
    const lever = new THREE.Group();
    pivot.add(lever);
    const steel = new THREE.MeshStandardMaterial({ color: 0x9a948c, metalness: 0.8, roughness: 0.35 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(R * 0.92, 0.025, 0.035), steel);
    arm.position.set(R * 0.46, 0.03, 0);
    arm.castShadow = true;
    lever.add(arm);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 16), steel);
    hub.position.y = 0.025;
    lever.add(hub);
    const knob = new THREE.MeshStandardMaterial({ color: 0xc0281e, emissive: 0xff3b1f, emissiveIntensity: 0, roughness: 0.4 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), knob);
    ball.position.set(R * 0.92, 0.06, 0);
    ball.castShadow = true;
    lever.add(ball);
    // Zone de prise invisible, plus large que le pommeau (doigt sur téléphone)
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.copy(ball.position);
    lever.add(hit);
    for (const o of [ball, hit, arm, hub, plate]) { o.userData.drag = 'vent'; o.userData.pick = { action: 'none' }; o.userData.label = 'Clapet d’air : faire glisser la manette'; }
    // Étiquette flottante (valeur pendant le réglage)
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, opacity: 0 }));
    label.scale.set(0.62, 0.23, 1);
    label.position.set(0, 0.42, 0);
    label.renderOrder = 10;
    pivot.add(label);
    this.damper = { lever, knob, hit, label, ctx, tex, pivot, shown: 0, pct: -1 };
  }

  /** Glisser la manette : point visé sur le plan du cadran → angle → ouverture du clapet. */
  private dragVent(e: PointerEvent) {
    const d = this.damper;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    const center = d.pivot.getWorldPosition(new THREE.Vector3());
    const hitP = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -center.y), hitP)) return;
    const lx = hitP.x - center.x, lz = hitP.z - center.z;
    let a = Math.atan2(lz, lx);             // π = gauche (fermé), π/2 = devant, 0 = droite (ouvert)
    if (a < 0) a = lx > 0 ? 0 : Math.PI;     // derrière le cadran : on reste en butée
    this.onVent(Math.min(1, Math.max(0, 1 - a / Math.PI)));
    d.shown = 1.4;
  }

  /** Met à jour la manette (position, indice qui pulse, étiquette). */
  private updateDamper(vent: number, dt: number, t: number) {
    const d = this.damper;
    const a = Math.PI * (1 - vent);
    d.lever.rotation.y += (-a - d.lever.rotation.y) * Math.min(1, dt * (this.draggingVent ? 30 : 10));
    d.knob.emissiveIntensity = this.draggingVent ? 0.9 : this.ventHint ? 0.35 + Math.sin(t * 4) * 0.3 : (this.hovered?.userData.drag === 'vent' ? 0.5 : 0.1);
    d.shown = Math.max(0, d.shown - dt);
    const show = this.draggingVent || d.shown > 0 || this.hovered?.userData.drag === 'vent';
    const mat = d.label.material as THREE.SpriteMaterial;
    mat.opacity += ((show ? 1 : 0) - mat.opacity) * Math.min(1, dt * 8);
    const pct = Math.round(vent * 100);
    if (pct !== d.pct) {
      d.pct = pct;
      const g = d.ctx;
      g.clearRect(0, 0, 256, 96);
      g.fillStyle = 'rgba(19,17,16,.9)'; g.beginPath(); g.roundRect(4, 4, 248, 88, 14); g.fill();
      g.strokeStyle = '#ff6300'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#ece5d8'; g.textAlign = 'center';
      g.font = '700 26px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText('CLAPET D’AIR', 128, 36);
      g.fillStyle = '#ff6300'; g.font = '800 40px "Barlow Condensed", Arial Narrow, sans-serif'; g.fillText(`${pct} %`, 128, 78);
      d.tex.needsUpdate = true;
    }
  }

  /** Rectangle à l'écran (px, relatif à la fenêtre) d'un objet 3D, pour le tuto. */
  screenRect(name: string): { x: number; y: number; w: number; h: number } | null {
    const o = name === 'lid' ? this.lid : name === 'woodpile' ? this.woodpile : this.anchors[name];
    if (!o) return null;
    const box = new THREE.Box3().setFromObject(o);
    if (box.isEmpty()) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(this.camera);
      if (v.z > 1) return null; // derrière la caméra
      const px = r.left + ((v.x + 1) / 2) * r.width, py = r.top + ((1 - v.y) / 2) * r.height;
      x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
    x0 = Math.max(r.left, x0); y0 = Math.max(r.top, y0); x1 = Math.min(r.right, x1); y1 = Math.min(r.bottom, y1);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  /** Téléporte la caméra au dojo, ou ramène sur la place. */
  setMode(mode: 'square' | 'dojo' | 'brawl' | 'fair') {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (mode === 'fair' && !this.fair) {
      this.fair = new Fair();
      if (w && h) this.fair.resize(w / h);
    }
    if (mode === 'dojo' && !this.dojo) {
      this.dojo = new Dojo();
      if (w && h) this.dojo.resize(w / h);
    }
    if (mode === 'brawl' && !this.brawl) {
      // Le combat se joue sur la place, entre le fumoir et le public
      this.brawl = new Dojo({ scene: this.scene, origin: new THREE.Vector3(0.6, 0, 3.4), room: false });
      this.brawl.setOpponent('thief');
      if (w && h) this.brawl.resize(w / h);
    }
    this.mode = mode;
    this.controls.enabled = mode === 'square';
    if (this.brawl) this.brawl.root.visible = mode === 'brawl';
    if (this.thiefFig) this.thiefFig.visible = mode !== 'brawl';
    this.renderPass.scene = mode === 'dojo' ? this.dojo!.scene : mode === 'fair' ? this.fair!.scene : this.scene;
    this.renderPass.camera = mode === 'dojo' ? this.dojo!.camera : mode === 'fair' ? this.fair!.camera : mode === 'brawl' ? this.brawl!.camera : this.camera;
    this.onHover(null, 0, 0);
  }

  /** La bombe : cinématique de fin, puis `onEnd` (écran de fin de partie). */
  launchNuke(onFlash: () => void, onEnd: () => void) {
    if (this.nuke) return;
    this.setMode('square');
    this.nuke = new Nuke(this.scene, new THREE.Vector3(0.6, 0, -1), onFlash, onEnd);
    const { clientWidth: w, clientHeight: h } = this.container;
    if (w && h) this.nuke.resize(w / h);
    this.mode = 'nuke';
    this.controls.enabled = false;
    this.renderPass.camera = this.nuke.camera;
    this.onHover(null, 0, 0);
  }

  /** Le voleur sur la place : capuche sombre, bulle rouge, il file vers sa cible. */
  private updateThief(s: State, dt: number, t: number) {
    const th = s.thief;
    if (th && !this.thiefFig) {
      const g = makeFigure(777);
      g.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.setHex(o.position.y > 1.6 ? 0x1c1d22 : o.position.y > 0.9 ? 0x23252b : 0x2e3a52); });
      const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(256, 96, (c) => {
        c.fillStyle = '#d93a24'; c.beginPath(); c.roundRect(4, 4, 248, 70, 10); c.fill();
        c.beginPath(); c.moveTo(112, 72); c.lineTo(128, 92); c.lineTo(144, 72); c.fill();
        c.fillStyle = '#fff'; c.font = '800 44px "Barlow Condensed", Arial Narrow, sans-serif'; c.textAlign = 'center';
        c.fillText('VOLEUR !', 128, 56);
      }), transparent: true, depthWrite: false }));
      bubble.scale.set(0.8, 0.3, 1);
      bubble.position.y = 2.15;
      g.add(bubble);
      g.position.set(-5.5, 0, 5.5);
      tag(g, { action: 'thief' }, 'Voleur : cliquer pour l’affronter');
      this.scene.add(g);
      this.thiefFig = g;
      this.thiefLeaving = false;
    }
    const g = this.thiefFig;
    if (!g) return;
    if (!th && !this.thiefLeaving) {
      // Arrêté (il a disparu pendant le combat) ou en fuite : il part en courant
      this.thiefLeaving = true;
      g.traverse((o) => { delete o.userData.pick; if (o instanceof THREE.Sprite) o.visible = false; });
    }
    const target = this.thiefLeaving ? new THREE.Vector3(-12, 0, 9) : th!.target === 'grill' ? new THREE.Vector3(-0.4, 0, 1.25) : new THREE.Vector3(2.45, 0, 1.6);
    const d = target.clone().sub(g.position);
    const dist = d.length();
    const speed = this.thiefLeaving ? 4.5 : 2.4;
    if (dist > 0.05) {
      g.position.addScaledVector(d.normalize(), Math.min(dist, speed * dt));
      g.rotation.y = Math.atan2(d.x, d.z);
      g.position.y = Math.abs(Math.sin(t * (this.thiefLeaving ? 14 : 9))) * 0.05;
    } else if (this.thiefLeaving) {
      this.scene.remove(g); this.thiefFig = null; this.thiefLeaving = false;
    } else {
      g.position.y = 0;
      g.rotation.y += Math.sin(t * 3) * 0.02; // il guette
    }
  }

  /** Vide les viandes et les clients affichés (nouvelle partie ou retour en arrière). */
  reset() {
    for (const e of this.meats.values()) this.scene.remove(e.mesh);
    for (const w of this.walkers.values()) this.scene.remove(w.group);
    this.meats.clear();
    this.walkers.clear();
    this.woodCount = -1;
  }

  /* ---------- Mise à jour ---------- */

  /**
   * `timeScale` : multiplicateur de temps du jeu (0 = pause). Les passants, le manège, les clients et le voleur
   * vivent au rythme du jeu ; le feu, la fumée et l'interface restent en temps réel.
   */
  update(s: State, dt: number, t: number, timeScale = 1) {
    // Pendant une cinématique (bagarre, bombe, chamboule-tout) le jeu est en pause, mais la place doit rester vivante
    if (this.mode !== 'square') timeScale = 1;
    const wdt = dt * timeScale;
    this.worldT += wdt;
    const wt = this.worldT;
    if (this.mode === 'dojo' && this.dojo) {
      this.dojo.update(dt);
      this.composer.render();
      return;
    }
    if (this.mode === 'fair' && this.fair) {
      this.fair.update(dt);
      this.composer.render();
      return;
    }
    if (this.mode === 'brawl' && this.brawl) this.brawl.update(dt);
    if (this.mode === 'nuke' && this.nuke) {
      // Pendant la bombe, plus rien ne bouge sur la place : on joue la cinématique et on rend
      this.nuke.update(dt);
      this.composer.render();
      return;
    }
    this.updateThief(s, wdt, wt);
    // La fête : le manège tourne et la foule est là tant que le stand est ouvert.
    this.totem.visible = s.upg.totem;
    this.staff.forEach((m, i) => {
      m.g.visible = s.upg[m.id];
      m.g.rotation.y = m.baseRot + Math.sin(t * 0.7 + i * 2) * 0.35; // ils jettent un œil autour d'eux
    });
    this.decor.update(wdt, wt, isOpen(s));
    // Le rabatteur : il balaie la foule du regard et brandit son mégaphone au rythme de ses annonces
    const bk = this.barker;
    bk.g.visible = !!s.rabatteur;
    if (bk.g.visible) {
      const base = Math.atan2(ARRIVE.x - BARKER_POS.x, ARRIVE.z - BARKER_POS.z);
      bk.g.rotation.y = base + Math.sin(wt * 0.9) * 0.55;
      const shout = Math.max(0, Math.sin(wt * 3.2)) ** 2;
      bk.horn.rotation.x = -0.15 - shout * 0.25; // il lève le pavillon quand il crie
      bk.g.position.y = shout * 0.03;
    }

    // Feu
    const I = s.intensity;
    const flicker = 0.8 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07 + Math.random() * 0.08;
    this.fireLight.intensity = I * 7 * flicker;
    this.slits.emissiveIntensity = (0.2 + I * 2.6) * (s.fuel > 0 ? flicker : 0);
    this.ventDisc.rotation.x = s.vent * Math.PI * 0.6;
    this.updateDamper(s.vent, dt, t);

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

    // Braises : quelques étincelles qui s'échappent du foyer et de la cheminée
    this.emberTimer += dt;
    const emberRate = I * 14;
    while (emberRate > 0 && this.emberTimer > 1 / emberRate) {
      this.emberTimer -= 1 / emberRate;
      const e = this.embers.find((x) => !x.alive);
      if (!e) break;
      const fromStack = Math.random() < 0.6;
      e.alive = true; e.life = 0; e.max = 0.8 + Math.random() * 1.4;
      e.sprite.position.set(fromStack ? L / 2 + 0.12 : -L / 2 - 0.5 + (Math.random() - 0.5) * 0.4, fromStack ? CY + 1.5 : CY + 0.3, fromStack ? 0 : 0.52);
      e.vel.set((Math.random() - 0.3) * 0.5, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 0.5);
      e.sprite.visible = true;
    }
    if (emberRate === 0) this.emberTimer = 0;
    for (const e of this.embers) {
      if (!e.alive) continue;
      e.life += dt;
      if (e.life >= e.max) { e.alive = false; e.sprite.visible = false; continue; }
      e.vel.x += Math.sin(t * 3 + e.max * 10) * dt * 0.8;
      e.sprite.position.addScaledVector(e.vel, dt);
      e.mat.opacity = (1 - e.life / e.max) * (0.6 + Math.random() * 0.4);
    }

    this.smokeCloud.sync();
    this.emberCloud.sync();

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
      tag(entry.mesh, { action: 'meat', slot: i }, `${PRODUCTS[m.product].name} : ${isSellable(m) ? 'sortir de la grille' : 'jeter (pas vendable)'}`);
      const p = PRODUCTS[m.product];
      const cook = Math.min(1, Math.max(0, (m.temp - 5) / (p.target - 5)));
      const smoke = m.smokeW > 0 ? m.smoke / m.smokeW : 0;
      const status = statusOf(m);
      for (const mat of entry.mats) {
        mat.color.copy(RAW).lerp(BARK, Math.min(1, cook * (0.55 + 0.45 * smoke) + Math.min(0.3, m.hours * 0.04)));
        const char = Math.max(m.burn, ((m.over ?? 0) - 0.5) * 2);
        if (char > 0) mat.color.lerp(CHAR, Math.min(1, char));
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
        g.position.addScaledVector(d.normalize(), Math.min(dist, speed * wdt));
        g.rotation.y = Math.atan2(d.x, d.z);
        g.position.y = Math.abs(Math.sin(wt * 9 + w.phase)) * 0.05;
      } else {
        g.position.y = 0;
        g.rotation.y += (-Math.PI / 2 - g.rotation.y) * Math.min(1, wdt * 4); // face au stand
      }
      if (w.leaving && dist < 0.1) {
        this.scene.remove(g);
        this.walkers.delete(id);
      }
    }

    if (this.mode === 'square') this.controls.update();
    this.composer.render();
  }

  private drawDial(temp: number) {
    const c = this.dial.canvas.getContext('2d')!;
    c.fillStyle = '#ece5d8'; c.beginPath(); c.arc(64, 64, 62, 0, Math.PI * 2); c.fill();
    c.lineWidth = 6; c.strokeStyle = '#222'; c.stroke();
    const ang = (v: number) => Math.PI * 0.75 + (Math.min(250, Math.max(0, v)) / 250) * Math.PI * 1.5;
    c.lineWidth = 12; c.strokeStyle = '#ff6300';
    c.beginPath(); c.arc(64, 64, 44, ang(ZONE.min), ang(ZONE.max)); c.stroke();
    c.lineWidth = 10; c.strokeStyle = '#b3261e';
    c.beginPath(); c.arc(64, 64, 44, ang(170), ang(250)); c.stroke();
    c.save(); c.translate(64, 64); c.rotate(ang(temp));
    c.fillStyle = '#111'; c.fillRect(0, -3, 50, 6); c.restore();
    c.fillStyle = '#111'; c.beginPath(); c.arc(64, 64, 7, 0, Math.PI * 2); c.fill();
    c.font = '700 22px "Barlow Condensed", sans-serif'; c.textAlign = 'center';
    c.fillText(`${Math.round(temp)}°`, 64, 104);
    this.dial.tex.needsUpdate = true;
  }
}
