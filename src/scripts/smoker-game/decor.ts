// Low & Slow Tycoon : le décor, une place de village un soir de fête.
// Ciel étoilé, façades aux fenêtres allumées, guirlandes, stands, manège et foule qui flâne.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CENTER = new THREE.Vector3(0, 0, -3);

// Générateur pseudo-aléatoire déterministe : le village est le même à chaque visite.
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

/** Un personnage stylisé (jambes, manteau, tête). */
export function makeFigure(id: number) {
  const g = new THREE.Group();
  const hue = (id * 0.137) % 1;
  const coat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue, 0.3, 0.3 + ((id * 0.07) % 0.15)), roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.07, 0.35, 0.42 + ((id * 0.31) % 1) * 0.3), roughness: 0.8 });
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.8, 10), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.9 }));
  legs.position.y = 0.4;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 12), coat);
  body.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), skin);
  head.position.y = 1.68;
  for (const m of [legs, body, head]) { m.castShadow = true; g.add(m); }
  if (id % 3 === 0) { // un bonnet de temps en temps
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL((hue + 0.5) % 1, 0.5, 0.35) }));
    hat.position.y = 1.72;
    g.add(hat);
  }
  return g;
}

interface Npc { g: THREE.Group; target: THREE.Vector3; wait: number; speed: number; phase: number; home: boolean; active: boolean }

export class FeteSquare {
  readonly group = new THREE.Group();
  private bulbPositions: THREE.Vector3[] = [];
  private bulbColors: THREE.Color[] = [];
  private flagData: { p: THREE.Vector3; dir: THREE.Vector3; c: THREE.Color }[] = [];
  private carousel = new THREE.Group();
  private horses: THREE.Object3D[] = [];
  private carouselSpeed = 0;
  private npcs: Npc[] = [];
  private bulbMat!: THREE.MeshBasicMaterial;
  private windowsMats: THREE.MeshStandardMaterial[] = [];

  constructor(private shadowCasters: boolean) {
    this.sky();
    this.ground();
    this.buildings();
    this.tent(new THREE.Vector3(-9, 0, -12.5), 0.25, 'BUVETTE', '#b3261e', '#efe6d2');
    this.tent(new THREE.Vector3(-3.6, 0, -13.5), 0.05, 'CRÊPES', '#1f4e79', '#efe6d2');
    this.tent(new THREE.Vector3(9.5, 0, -12), -0.3, 'CHAMBOULE-TOUT', '#2f6b3a', '#efe6d2');
    this.buildCarousel(new THREE.Vector3(3.2, 0, -14.5));
    this.trees();
    this.lampposts();
    this.tables();
    this.festoons();
    this.crowd();
    this.mergeStatic();
  }

  /* ---------- Ciel ---------- */

  private sky() {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(120, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color(0x03040a) }, bottom: { value: new THREE.Color(0x1b2236) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0); }',
      }),
    );
    this.group.add(dome);

    const n = 900;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.12 + rnd() * 0.88;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 110, y * 110, Math.sin(a) * r * 110], i * 3);
    }
    const stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }),
    );
    this.group.add(stars);

    const glow = canvasTex(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 10, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,250,235,1)');
      g.addColorStop(0.28, 'rgba(255,248,225,1)');
      g.addColorStop(0.32, 'rgba(200,210,255,.25)');
      g.addColorStop(1, 'rgba(120,140,220,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, fog: false, depthWrite: false, color: new THREE.Color(2, 2, 2) }));
    moon.position.set(-40, 48, -80);
    moon.scale.setScalar(16);
    this.group.add(moon);
  }

  /* ---------- Sol : pavés de la place, herbe autour ---------- */

  private ground() {
    const pavers = canvasTex(256, 256, (c) => {
      c.fillStyle = '#2c2a28'; c.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const l = 30 + rnd() * 16;
        c.fillStyle = `hsl(30, 6%, ${l}%)`;
        const off = y % 2 ? 16 : 0;
        c.beginPath(); c.roundRect(((x * 32 + off) % 256) + 2, y * 32 + 2, 28, 28, 5); c.fill();
      }
    }, [14, 14]);
    const square = new THREE.Mesh(new THREE.CircleGeometry(24, 64), new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.92, color: 0x9a948c }));
    square.rotation.x = -Math.PI / 2;
    square.position.copy(CENTER);
    square.receiveShadow = true;
    this.group.add(square);
    const grass = new THREE.Mesh(new THREE.CircleGeometry(110, 48), new THREE.MeshStandardMaterial({ color: 0x141a12, roughness: 1 }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.01;
    this.group.add(grass);
    // Bordure de trottoir
    const kerb = new THREE.Mesh(new THREE.TorusGeometry(24, 0.12, 6, 96), new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 0.9 }));
    kerb.rotation.x = -Math.PI / 2;
    kerb.position.set(CENTER.x, 0.02, CENTER.z);
    this.group.add(kerb);
  }

  /* ---------- Façades autour de la place ---------- */

  private facade(w: number, h: number, floors: number, wall: string, shutter: string) {
    const W = 256, H = Math.round((256 * h) / w);
    const cols = Math.max(2, Math.round(w / 2));
    const lit: [number, number, number, number][] = [];
    const map = canvasTex(W, H, (c) => {
      c.fillStyle = wall; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; c.fillRect(rnd() * W, rnd() * H, 3, 2); }
      const fh = H / (floors + 0.4);
      for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) {
        const ww = (W / cols) * 0.36, wh = fh * 0.5;
        const x = (W / cols) * (k + 0.5) - ww / 2;
        const y = H - fh * (f + 1) + fh * 0.18;
        if (f === 0 && k === Math.floor(cols / 2)) { // porte
          c.fillStyle = '#2a1a10'; c.fillRect(x, H - fh * 0.72, ww, fh * 0.72); continue;
        }
        c.fillStyle = shutter; c.fillRect(x - ww * 0.45, y, ww * 0.4, wh); c.fillRect(x + ww * 1.05, y, ww * 0.4, wh);
        c.fillStyle = '#0d0f14'; c.fillRect(x, y, ww, wh);
        if (rnd() < 0.45) lit.push([x, y, ww, wh]);
      }
    });
    const emissive = canvasTex(W, H, (c) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
      for (const [x, y, ww, wh] of lit) {
        const g = c.createLinearGradient(x, y, x, y + wh);
        g.addColorStop(0, '#ffcf8a'); g.addColorStop(1, '#ff9d45');
        c.fillStyle = g; c.fillRect(x, y, ww, wh);
        c.fillStyle = '#000'; c.fillRect(x + ww / 2 - 1, y, 2, wh); c.fillRect(x, y + wh / 2 - 1, ww, 2);
      }
    });
    const mat = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: emissive, emissiveIntensity: 1.6, roughness: 0.95 });
    this.windowsMats.push(mat);
    return mat;
  }

  private buildings() {
    const walls = ['#8d8576', '#a39b88', '#7d7466', '#9a8f7a', '#6f6a62', '#b0a58f'];
    const shutters = ['#2f5d7c', '#6b2b25', '#3c5a3a', '#7a6a3a', '#4d4d55'];
    const roof = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.8, flatShading: true });
    const side = new THREE.MeshStandardMaterial({ color: 0x5c564d, roughness: 1 });
    const R = 27;
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.05;
      const w = 6 + rnd() * 2.5;
      const floors = 2 + Math.floor(rnd() * 2);
      const h = floors * 2.9 + 0.8;
      const d = 6;
      const pos = new THREE.Vector3(CENTER.x + Math.cos(a) * R, 0, CENTER.z + Math.sin(a) * R);
      const b = new THREE.Group();
      b.position.copy(pos);
      b.lookAt(CENTER.x, 0, CENTER.z);
      const front = this.facade(w, h, floors, pick(walls), pick(shutters));
      // Volume (matériau commun, fusionné ensuite) + façade tournée vers la place
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), side);
      box.position.y = h / 2;
      b.add(box);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), front);
      face.position.set(0, h / 2, d / 2 + 0.01);
      b.add(face);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.62, d * 0.62, w + 0.3, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), roof);
      r.scale.set(1, 0.55, 1);
      r.position.y = h + d * 0.62 * 0.275;
      b.add(r);
      this.group.add(b);
    }
    // La mairie et son clocher, face au stand
    const hall = new THREE.Group();
    hall.position.set(CENTER.x - 4, 0, CENTER.z - R + 1);
    hall.lookAt(CENTER.x, 0, CENTER.z);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 15, 3.2), side);
    tower.position.set(0, 7.5, 2.6);
    hall.add(tower);
    const towerFace = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 15), this.facade(3.2, 15, 4, '#a49a85', '#3a3a3a'));
    towerFace.position.set(0, 7.5, 4.21);
    hall.add(towerFace);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.5, 4), roof);
    spire.position.set(0, 17.2, 2.6);
    spire.rotation.y = Math.PI / 4;
    hall.add(spire);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => {
      c.fillStyle = '#f4ead2'; c.beginPath(); c.arc(64, 64, 62, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#222'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 22); c.moveTo(64, 64); c.lineTo(94, 70); c.stroke();
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; c.fillStyle = '#222'; c.fillRect(64 + Math.cos(a) * 52 - 3, 64 + Math.sin(a) * 52 - 3, 6, 6); }
    }), color: new THREE.Color(1.6, 1.5, 1.3) }));
    clock.position.set(0, 12.5, 4.22);
    hall.add(clock);
    this.group.add(hall);
  }

  /* ---------- Stands de la fête ---------- */

  private tent(pos: THREE.Vector3, rotY: number, label: string, colA: string, colB: string) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = rotY;
    const stripes = canvasTex(256, 64, (c) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? colB : colA; c.fillRect(i * 32, 0, 32, 64); }
    });
    const canvasMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9, side: THREE.DoubleSide });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 4, 1, true), canvasMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.1;
    g.add(roof);
    // Lambrequin festonné tout autour
    const valance = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.35, 4, 1, true), canvasMat);
    valance.rotation.y = Math.PI / 4;
    valance.position.y = 2.25;
    g.add(valance);
    const pole = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.6 });
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), pole);
      p.position.set(x, 1.2, z);
      g.add(p);
    }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.4), canvasMat);
    back.position.set(0, 1.2, -1.3);
    g.add(back);
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.85 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1, 0.5), wood);
    counter.position.set(0, 0.5, 1.05);
    counter.castShadow = this.shadowCasters;
    g.add(counter);
    // Intérieur éclairé (sans vraie lumière : un panneau lumineux suffit)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.5) }));
    glow.position.set(0, 1.6, -1.25);
    g.add(glow);
    const sign = canvasTex(512, 96, (c) => {
      c.fillStyle = '#131110'; c.fillRect(0, 0, 512, 96);
      c.fillStyle = '#ffe2b8'; c.font = '800 58px "Barlow Condensed", Arial Narrow, sans-serif'; c.textAlign = 'center';
      c.fillText(label, 256, 70);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.42), new THREE.MeshBasicMaterial({ map: sign, color: new THREE.Color(1.3, 1.3, 1.3) }));
    board.position.set(0, 2.25, 1.9);
    g.add(board);
    this.group.add(g);
    if (label === 'CHAMBOULE-TOUT') {
      // Cliquable (et donc exclu de la fusion des objets fixes)
      g.userData.dynamic = true;
      g.traverse((o) => { o.userData.pick = { action: 'fair' }; o.userData.label = 'Chamboule-tout : tenter sa chance'; });
    }
    // Ampoules le long du lambrequin
    g.updateMatrixWorld(true);
    for (let i = 0; i <= 10; i++) {
      const p = new THREE.Vector3(-1.84 + (i / 10) * 3.68, 2.0, 1.87).applyMatrix4(g.matrixWorld);
      this.bulb(p, i % 2 ? 0xffd27a : 0xfff1d0);
    }
  }

  /* ---------- Le manège ---------- */

  private buildCarousel(pos: THREE.Vector3) {
    const c = this.carousel;
    c.userData.dynamic = true;
    c.position.copy(pos);
    const stripes = canvasTex(512, 64, (ctx) => {
      for (let i = 0; i < 16; i++) { ctx.fillStyle = i % 2 ? '#f1e4c8' : '#a8231b'; ctx.fillRect(i * 32, 0, 32, 64); }
    });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.8, roughness: 0.35 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 0.45, 40), new THREE.MeshStandardMaterial({ color: 0x5e2a20, roughness: 0.7 }));
    base.position.y = 0.22;
    c.add(base);
    const rot = new THREE.Group(); // partie qui tourne
    c.add(rot);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.08, 40), new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.8 }));
    deck.position.y = 0.48;
    rot.add(deck);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.8, 16, 1, true), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: 0.8 }));
    roof.position.y = 4.1;
    rot.add(roof);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.45, 16, 1, true), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: 0.8 }));
    rim.position.y = 3.0;
    rot.add(rim);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 3.4, 16), new THREE.MeshStandardMaterial({ color: 0xf1e4c8, emissive: 0xffc070, emissiveIntensity: 0.4 }));
    mast.position.y = 2.2;
    rot.add(mast);
    const topper = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), gold);
    topper.position.y = 5.1;
    rot.add(topper);
    const colors = [0xf1e4c8, 0x3b3b3b, 0xa8231b, 0xd9b76a];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = 2.35;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 6), gold);
      bar.position.set(Math.cos(a) * r, 1.75, Math.sin(a) * r);
      rot.add(bar);
      // Cheval stylisé (corps, encolure, tête) qui monte et descend
      const horse = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: colors[i % 4], roughness: 0.5 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.55, 4, 8).rotateZ(Math.PI / 2), m);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.42, 8), m);
      neck.position.set(0.32, 0.2, 0); neck.rotation.z = -0.6;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.14), m);
      head.position.set(0.48, 0.38, 0); head.rotation.z = -0.4;
      horse.add(body, neck, head);
      horse.position.set(Math.cos(a) * r, 1.3, Math.sin(a) * r);
      horse.rotation.y = -a; // tête dans le sens de la rotation
      horse.userData.phase = i * 0.8;
      rot.add(horse);
      this.horses.push(horse);
    }
    c.userData.rot = rot;
    const light = new THREE.PointLight(0xffb870, 6, 12, 1.6);
    light.position.y = 2.6;
    c.add(light);
    this.group.add(c);
    // Couronne d'ampoules (fixe, sous le bord du toit)
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      this.bulb(new THREE.Vector3(pos.x + Math.cos(a) * 3.62, 2.75, pos.z + Math.sin(a) * 3.62), i % 2 ? 0xffd27a : 0xfff6e0);
    }
  }

  /* ---------- Arbres, lampadaires, tables ---------- */

  private trees() {
    const trunk = new THREE.MeshStandardMaterial({ color: 0x5a5144, roughness: 1 });
    const leaves = new THREE.MeshStandardMaterial({ color: 0x1f2b1c, roughness: 1, flatShading: true });
    // Des platanes, comme sur toutes les places du coin
    for (const [x, z, s] of [[-14, -7, 1.1], [14.5, -6, 1], [-15, 5, 1.2], [15, 7, 0.95], [-6, -19, 1.1], [12, -18, 1.05], [-19, -2, 1]]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.32 * s, 3.4 * s, 8), trunk);
      t.position.set(x, 1.7 * s, z);
      t.castShadow = this.shadowCasters;
      this.group.add(t);
      for (let k = 0; k < 4; k++) {
        const c = new THREE.Mesh(new THREE.IcosahedronGeometry((1.5 + rnd() * 0.6) * s, 1), leaves);
        c.position.set(x + (rnd() - 0.5) * 1.8 * s, (4.2 + rnd() * 1.2) * s, z + (rnd() - 0.5) * 1.8 * s);
        c.castShadow = this.shadowCasters;
        this.group.add(c);
      }
    }
  }

  private lampposts() {
    const iron = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.6, roughness: 0.5 });
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 1.4) });
    const spots: [number, number, boolean][] = [[-6.5, -3.2, true], [7.5, -3.5, true], [-7, 6, false], [8.5, 7.5, false], [-12, -10, false], [13, -10, false]];
    for (const [x, z, real] of spots) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 3.6, 8), iron);
      post.position.y = 1.8;
      post.castShadow = this.shadowCasters;
      g.add(post);
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.5, 6), iron);
      cage.position.y = 3.85;
      g.add(cage);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.11, 0.38, 6), lampMat);
      lamp.position.y = 3.85;
      g.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.25, 6), iron);
      cap.position.y = 4.22;
      g.add(cap);
      if (real) {
        const l = new THREE.PointLight(0xffc98a, 7, 11, 1.7);
        l.position.y = 3.7;
        g.add(l);
      }
      this.group.add(g);
    }
  }

  private tables() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.9 });
    const straw = new THREE.MeshStandardMaterial({ color: 0x9c8350, roughness: 1 });
    const table = (x: number, z: number, r: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = r;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.7), wood);
      top.position.y = 0.76;
      g.add(top);
      for (const bz of [-0.62, 0.62]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.28), wood);
        bench.position.set(0, 0.45, bz);
        g.add(bench);
      }
      for (const lx of [-0.9, 0.9]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.76, 1.5), wood);
        leg.position.set(lx, 0.38, 0);
        g.add(leg);
      }
      // Une bougie dans un photophore
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.7) }));
      candle.position.y = 0.85;
      g.add(candle);
      g.traverse((o) => { o.castShadow = this.shadowCasters; });
      this.group.add(g);
    };
    table(10.5, 0.5, 0.2); table(11, 3.5, -0.1); table(-9.5, 2.2, 0.15); table(-10, 5.2, -0.2);
    for (const [x, z] of [[-6.5, 2.6], [-7.3, 3.2], [-6.9, 2.9]]) {
      const bale = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.55), straw);
      bale.position.set(x, 0.23 + (x === -6.9 ? 0.45 : 0), z);
      bale.rotation.y = rnd() * 0.4;
      bale.castShadow = this.shadowCasters;
      this.group.add(bale);
    }
  }

  /* ---------- Guirlandes guinguette et fanions ---------- */

  private bulb(p: THREE.Vector3, hex: number) {
    this.bulbPositions.push(p.clone());
    this.bulbColors.push(new THREE.Color(hex));
  }

  private festoons() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b2e22, roughness: 0.9 });
    const H = 5.2;
    const pole = (x: number, z: number) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, H, 8), poleMat);
      p.position.set(x, H / 2, z);
      p.castShadow = this.shadowCasters;
      this.group.add(p);
      return new THREE.Vector3(x, H - 0.1, z);
    };
    const front = [-13, -7, -1.5, 5, 11.5].map((x) => pole(x, -3.6));
    const back = [-13, -7, -1.5, 5, 11.5].map((x) => pole(x, -10.5));
    const sideL = pole(-12.5, 8), sideR = pole(13, 9);
    const wire = new THREE.LineBasicMaterial({ color: 0x0c0c0c });
    const wireSegs: THREE.Vector3[] = [];
    const flagColors = [0xa8231b, 0xf1e4c8, 0x1f4e79, 0xd9b76a, 0x2f6b3a];
    const span = (a: THREE.Vector3, b: THREE.Vector3, sag: number, flags: boolean) => {
      const pts: THREE.Vector3[] = [];
      const n = Math.max(8, Math.round(a.distanceTo(b) / 0.6));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        pts.push(p);
      }
      for (let i = 0; i < pts.length - 1; i++) wireSegs.push(pts[i], pts[i + 1]);
      pts.forEach((p, i) => {
        if (i === 0 || i === n) return;
        if (flags) {
          const dir = pts[Math.min(n, i + 1)].clone().sub(pts[i - 1]).normalize();
          this.flagData.push({ p: p.clone(), dir, c: new THREE.Color(flagColors[i % flagColors.length]) });
        } else {
          this.bulb(p.clone().add(new THREE.Vector3(0, -0.12, 0)), i % 5 === 0 ? 0xffb35c : 0xfff0cf);
        }
      });
    };
    // Zigzag entre les deux rangées de mâts, plus les liaisons
    for (let i = 0; i < front.length; i++) {
      span(front[i], back[i], 0.6, false);
      if (i < front.length - 1) {
        span(front[i], front[i + 1], 0.7, false);
        span(back[i], back[i + 1], 0.7, false);
        span(front[i], back[i + 1], 0.9, true);
      }
    }
    span(front[0], sideL, 0.8, false);
    span(front[4], sideR, 0.8, false);

    this.group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wireSegs), wire));

    // Ampoules : une seule InstancedMesh, couleurs > 1 pour que le bloom les fasse rayonner
    const geo = new THREE.SphereGeometry(0.06, 8, 6);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.2, 3.2) });
    const bulbs = new THREE.InstancedMesh(geo, this.bulbMat, this.bulbPositions.length);
    const m = new THREE.Matrix4();
    this.bulbPositions.forEach((p, i) => { m.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(i, m); bulbs.setColorAt(i, this.bulbColors[i]); });
    this.group.add(bulbs);

    // Fanions : triangles orientés le long du fil
    const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.17, 0, 0), new THREE.Vector3(0.17, 0, 0), new THREE.Vector3(0, -0.4, 0)]);
    tri.computeVertexNormals();
    const flags = new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: new THREE.Color(0.55, 0.55, 0.55) }), this.flagData.length);
    const q = new THREE.Quaternion();
    const x = new THREE.Vector3(1, 0, 0);
    this.flagData.forEach((f, i) => {
      q.setFromUnitVectors(x, new THREE.Vector3(f.dir.x, 0, f.dir.z).normalize());
      m.compose(f.p, q, new THREE.Vector3(1, 1, 1));
      flags.setMatrixAt(i, m);
      flags.setColorAt(i, f.c);
    });
    this.group.add(flags);
  }

  /* ---------- La foule qui flâne ---------- */

  private randomSpot() {
    // Bande libre derrière le fumoir, entre les mâts et les stands
    return new THREE.Vector3(-12 + rnd() * 23, 0, -9.6 + rnd() * 5.4);
  }

  private crowd() {
    for (let i = 0; i < 22; i++) {
      const g = makeFigure(100 + i);
      g.userData.dynamic = true;
      g.scale.setScalar(0.92 + rnd() * 0.16);
      g.position.copy(this.randomSpot());
      this.group.add(g);
      this.npcs.push({ g, target: this.randomSpot(), wait: rnd() * 4, speed: 0.7 + rnd() * 0.6, phase: rnd() * 6, home: false, active: true });
    }
  }

  /**
   * Performance : tout ce qui ne bouge pas (maisons, arbres, stands, tables, mâts…) est fusionné
   * en un seul objet par matériau. Des centaines d'appels de dessin deviennent quelques dizaines.
   */
  private mergeStatic() {
    this.group.updateMatrixWorld(true);
    const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean; meshes: THREE.Mesh[] }>();
    const isDynamic = (o: THREE.Object3D | null): boolean => { for (let p = o; p; p = p.parent) if (p.userData.dynamic) return true; return false; };
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material) || isDynamic(o)) return;
      const g = o.geometry;
      if (!g.index || !g.attributes.normal || !g.attributes.uv) return;
      let b = buckets.get(o.material);
      if (!b) { b = { geos: [], cast: false, receive: false, meshes: [] }; buckets.set(o.material, b); }
      b.geos.push(g.clone().applyMatrix4(o.matrixWorld));
      b.cast ||= o.castShadow; b.receive ||= o.receiveShadow;
      b.meshes.push(o);
    });
    for (const [material, b] of buckets) {
      if (b.meshes.length < 2) continue;
      const merged = mergeGeometries(b.geos, false);
      if (!merged) continue;
      for (const m of b.meshes) { m.parent?.remove(m); m.geometry.dispose(); }
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
      this.group.add(mesh);
    }
  }

  /** open : le stand est ouvert (la fête bat son plein) ou fermé (la place se vide, le manège s'arrête). */
  update(dt: number, t: number, open: boolean) {
    // Manège
    const targetSpeed = open ? 0.35 : 0;
    this.carouselSpeed += (targetSpeed - this.carouselSpeed) * Math.min(1, dt * 0.6);
    (this.carousel.userData.rot as THREE.Group).rotation.y += this.carouselSpeed * dt;
    for (const h of this.horses) h.position.y = 1.3 + Math.sin(t * 2.2 + h.userData.phase) * 0.22 * (this.carouselSpeed / 0.35);

    // Ampoules qui respirent un peu
    const pulse = 3 + Math.sin(t * 1.3) * 0.15;
    this.bulbMat.color.setScalar(pulse);

    // Foule : la plupart rentrent chez eux quand la fête est finie
    this.npcs.forEach((n, i) => {
      const shouldBeHome = !open && i >= 5;
      if (shouldBeHome && !n.home) { n.home = true; n.target.set(n.g.position.x < 0 ? -22 : 22, 0, -6 + rnd() * 4); n.wait = 0; }
      if (!shouldBeHome && n.home) { n.home = false; n.g.visible = true; n.g.position.set(n.g.position.x < 0 ? -22 : 22, 0, -7); n.target = this.randomSpot(); }
      if (!n.g.visible) return;
      if (n.wait > 0) { n.wait -= dt; n.g.position.y = 0; return; }
      const d = n.target.clone().sub(n.g.position);
      d.y = 0;
      const dist = d.length();
      if (dist < 0.05) {
        if (n.home) { n.g.visible = false; return; }
        n.wait = 1.5 + rnd() * 6;
        n.target = this.randomSpot();
        return;
      }
      n.g.position.addScaledVector(d.normalize(), Math.min(dist, n.speed * dt));
      n.g.position.y = Math.abs(Math.sin(t * 8 * n.speed + n.phase)) * 0.04;
      const want = Math.atan2(d.x, d.z);
      let diff = want - n.g.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      n.g.rotation.y += diff * Math.min(1, dt * 6);
    });
  }
}
