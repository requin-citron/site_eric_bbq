// Le dojo en 3D : une salle à part, deux combattants articulés et un sensei.
import * as THREE from 'three';
import type { CombatId } from './game';
import type { Anim, Reaction } from './dojo-lessons';

/* ---------- Combattant articulé ---------- */

// Une pose = angles des articulations (radians) et position du corps.
// Repère local : le combattant regarde vers +z. Angle x négatif = membre levé vers l'avant.
const JOINTS = ['y', 'z', 'rx', 'ry', 'lShX', 'lShZ', 'lEl', 'rShX', 'rShZ', 'rEl', 'lHipX', 'lHipZ', 'lKnee', 'rHipX', 'rHipZ', 'rKnee'] as const;
type Joint = typeof JOINTS[number];
export type Pose = Partial<Record<Joint, number>>;
type Full = Record<Joint, number>;

const STANCE: Full = {
  y: 0, z: 0, rx: 0.05, ry: 0,
  lShX: -0.55, lShZ: 0.15, lEl: -2.1, rShX: -0.45, rShZ: -0.15, rEl: -2.2,
  lHipX: -0.25, lHipZ: 0.08, lKnee: 0.35, rHipX: 0.2, rHipZ: -0.08, rKnee: 0.3,
};
const RELAXED: Pose = { lShX: 0, lShZ: 0.1, lEl: -0.2, rShX: 0, rShZ: -0.1, rEl: -0.2, lHipX: 0, lKnee: 0, rHipX: 0, rKnee: 0, rx: 0 };

interface Key { pose: Full; d: number }
const full = (p: Pose): Full => ({ ...STANCE, ...p });
const ease = (t: number) => t * t * (3 - 2 * t);

class Fighter {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private j: Record<string, THREE.Group> = {};
  private cur: Full = { ...STANCE };
  private from: Full = { ...STANCE };
  private queue: Key[] = [];
  private t = 0;
  rest: Full = { ...STANCE };
  readonly mats = {
    skin: new THREE.MeshStandardMaterial({ color: 0xc89a7a, roughness: 0.7 }),
    top: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.9 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.9 }),
    thigh: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.9 }),
    shin: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.9 }),
    glove: new THREE.MeshStandardMaterial({ color: 0xc89a7a, roughness: 0.6 }),
    belt: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 1 }),
  };

  constructor() {
    const m = this.mats;
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, y = 0) => {
      const o = new THREE.Mesh(geo, mat); o.position.y = y; o.castShadow = true; return o;
    };
    this.root.add(this.body);
    this.body.position.y = 0.92; // hanches
    const torso = mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 12), m.top, 0.33);
    torso.scale.set(1.15, 1, 0.8);
    const belt = mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.07, 16), m.belt, 0.05);
    belt.scale.set(1.12, 1, 0.82);
    const head = mesh(new THREE.SphereGeometry(0.14, 16, 12), m.skin, 0.83);
    const hair = mesh(new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), m.hair, 0.85);
    this.body.add(torso, belt, head, hair);

    const limb = (name: string, parent: THREE.Object3D, x: number, y: number, len: number, r: number, mat: THREE.Material) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const seg = mesh(new THREE.CapsuleGeometry(r, len - 2 * r, 4, 10), mat, -len / 2);
      g.add(seg);
      parent.add(g);
      this.j[name] = g;
      return g;
    };
    for (const side of ['l', 'r'] as const) {
      const sx = side === 'l' ? 1 : -1;
      const sh = limb(`${side}Sh`, this.body, 0.29 * sx, 0.6, 0.32, 0.065, m.top);
      const el = limb(`${side}El`, sh, 0, -0.32, 0.3, 0.055, m.sleeve);
      el.add(mesh(new THREE.SphereGeometry(0.075, 12, 10), m.glove, -0.32));
      const hip = limb(`${side}Hip`, this.body, 0.11 * sx, -0.02, 0.45, 0.085, m.thigh);
      const knee = limb(`${side}Knee`, hip, 0, -0.45, 0.45, 0.07, m.shin);
      const foot = mesh(new THREE.BoxGeometry(0.1, 0.06, 0.22), m.skin, -0.47);
      foot.position.z = 0.05;
      knee.add(foot);
    }
    this.apply(this.cur);
  }

  /** Enchaîne des poses (durée en secondes), puis revient au repos. */
  play(keys: { p: Pose; d: number }[], back = 0.3) {
    this.from = { ...this.cur };
    this.t = 0;
    this.queue = [...keys.map((k) => ({ pose: { ...this.rest, ...k.p }, d: k.d })), { pose: { ...this.rest }, d: back }];
  }

  get busy() { return this.queue.length > 0; }

  update(dt: number, time: number, phase: number) {
    if (this.queue.length) {
      this.t += dt;
      const k = this.queue[0];
      const a = ease(Math.min(1, this.t / k.d));
      for (const n of JOINTS) this.cur[n] = this.from[n] + (k.pose[n] - this.from[n]) * a;
      if (this.t >= k.d) { this.from = { ...k.pose }; this.queue.shift(); this.t = 0; }
    } else {
      // Respiration et petits pas sur place
      for (const n of JOINTS) this.cur[n] += (this.rest[n] - this.cur[n]) * Math.min(1, dt * 8);
    }
    const bob = this.queue.length ? 0 : Math.sin(time * 4 + phase) * 0.015;
    this.apply(this.cur, bob);
  }

  private apply(p: Full, bob = 0) {
    this.body.position.set(0, 0.92 + p.y + bob, p.z);
    this.body.rotation.set(p.rx, p.ry, 0);
    this.j.lSh.rotation.set(p.lShX, 0, p.lShZ);
    this.j.rSh.rotation.set(p.rShX, 0, p.rShZ);
    this.j.lEl.rotation.x = p.lEl;
    this.j.rEl.rotation.x = p.rEl;
    this.j.lHip.rotation.set(p.lHipX, 0, p.lHipZ);
    this.j.rHip.rotation.set(p.rHipX, 0, p.rHipZ);
    this.j.lKnee.rotation.x = p.lKnee;
    this.j.rKnee.rotation.x = p.rKnee;
  }
}

/* ---------- Techniques (poses-clés) ---------- */

type Keys = { p: Pose; d: number }[];
const ANIMS: Record<Anim, Keys> = {
  jab: [{ p: { rShX: -1.55, rShZ: 0, rEl: -0.1, ry: -0.3, lShX: -0.7 }, d: 0.1 }, { p: { rShX: -1.55, rShZ: 0, rEl: -0.1, ry: -0.3 }, d: 0.08 }],
  cross: [{ p: { lShX: -1.55, lShZ: 0, lEl: -0.1, ry: 0.45, z: 0.12 }, d: 0.13 }, { p: { lShX: -1.55, lShZ: 0, lEl: -0.1, ry: 0.45, z: 0.12 }, d: 0.08 }],
  kick: [{ p: { rHipX: -0.6, rHipZ: -0.9, rKnee: 1.6, ry: -0.4, rx: -0.15 }, d: 0.12 }, { p: { rHipX: -1.1, rHipZ: -1.0, rKnee: 0.15, ry: -0.9, rx: -0.25 }, d: 0.12 }],
  highkick: [{ p: { rHipX: -0.8, rHipZ: -1.0, rKnee: 1.8, ry: -0.4, rx: -0.2 }, d: 0.12 }, { p: { rHipX: -1.7, rHipZ: -1.1, rKnee: 0.1, ry: -1.0, rx: -0.4 }, d: 0.14 }],
  teep: [{ p: { rHipX: -1.0, rKnee: 1.7 }, d: 0.12 }, { p: { rHipX: -1.45, rKnee: 0, rx: -0.2 }, d: 0.1 }],
  knee: [{ p: { lShX: -1.3, rShX: -1.3, lEl: -1.2, rEl: -1.2, z: 0.25 }, d: 0.12 }, { p: { lShX: -1.3, rShX: -1.3, lEl: -1.2, rEl: -1.2, z: 0.3, rHipX: -1.6, rKnee: 2.2, rx: 0.15 }, d: 0.12 }],
  elbow: [{ p: { rShX: -1.2, rShZ: -0.9, rEl: -2.4, ry: -0.6, z: 0.15 }, d: 0.14 }, { p: { rShX: -1.3, rShZ: -0.4, rEl: -2.4, ry: 0.5, z: 0.2 }, d: 0.1 }],
  takedown: [
    { p: { y: -0.35, rx: 0.9, z: 0.3, lShX: -1.2, rShX: -1.2, lEl: -0.5, rEl: -0.5, lHipX: -0.9, lKnee: 1.6 }, d: 0.18 },
    { p: { y: -0.35, rx: 0.9, z: 0.75, lShX: -1.2, rShX: -1.2, lEl: -0.5, rEl: -0.5, lHipX: -0.9, lKnee: 1.6 }, d: 0.15 },
  ],
  sprawl: [{ p: { rx: 0.7, y: -0.25, lHipX: 0.6, rHipX: 0.6, lKnee: 0.1, rKnee: 0.1, z: -0.15, lShX: -1.4, rShX: -1.4, lEl: -0.3, rEl: -0.3 }, d: 0.15 }],
  gnp: [
    { p: { y: -0.45, rx: 0.5, z: 0.55, lKnee: 2.2, rKnee: 2.2, lHipX: -0.6, rHipX: -0.6 }, d: 0.15 },
    { p: { y: -0.45, rx: 0.5, z: 0.55, lKnee: 2.2, rKnee: 2.2, lHipX: -0.6, rHipX: -0.6, rShX: -2.6, rEl: -0.4 }, d: 0.1 },
    { p: { y: -0.45, rx: 0.6, z: 0.55, lKnee: 2.2, rKnee: 2.2, lHipX: -0.6, rHipX: -0.6, rShX: -1.1, rEl: -0.2 }, d: 0.1 },
  ],
  guard: [{ p: { rx: -1.45, y: 0.12, lHipX: -1.4, rHipX: -1.4, lKnee: 1.2, rKnee: 1.2, lShX: -1.4, rShX: -1.4 }, d: 0.25 }, { p: { rx: -1.45, y: 0.12, lHipX: -1.6, rHipX: -1.6, lKnee: 1.4, rKnee: 1.4, lShX: -1.6, rShX: -1.6 }, d: 0.2 }],
  sweep: [{ p: { rx: -1.45, y: 0.12, lHipX: -1.6, rHipX: -1.0, lKnee: 0.8, rKnee: 0.4 }, d: 0.2 }, { p: { rx: -1.45, y: 0.12, ry: 0.8, lHipX: -1.0, rHipX: -1.7 }, d: 0.15 }],
  pass: [{ p: { y: -0.3, rx: 0.6, z: 0.4, ry: 0.7, lShX: -1.2, rShX: -1.2 }, d: 0.2 }, { p: { y: -0.35, rx: 0.7, z: 0.7, ry: 0.2, lShX: -1.3, rShX: -1.3 }, d: 0.15 }],
  armbar: [{ p: { rx: -1.5, y: 0.1, ry: 0.5, z: 0.6, lHipX: -1.5, rHipX: -1.5, lKnee: 0.1, rKnee: 0.1, lShX: -2.6, rShX: -2.6, lEl: -0.2, rEl: -0.2 }, d: 0.3 }],
  choke: [{ p: { z: 1.05, lShX: -1.5, lShZ: -0.9, lEl: -1.8, rShX: -1.5, rShZ: 0.9, rEl: -1.8 }, d: 0.3 }, { p: { z: 1.05, rx: -0.2, lShX: -1.5, lShZ: -1.0, lEl: -2.0, rShX: -1.5, rShZ: 1.0, rEl: -2.0 }, d: 0.2 }],
};
const STUMBLE: Keys = [{ p: { rx: 0.4, z: 0.15, lShX: -0.2, rShX: -0.2 }, d: 0.15 }];
const REACTIONS: Record<Reaction | 'block', Keys> = {
  hit: [{ p: { rx: -0.35, z: -0.3, ry: 0.3 }, d: 0.12 }],
  fall: [{ p: { rx: -0.5, z: -0.3 }, d: 0.12 }, { p: { rx: -1.45, y: 0.12, z: -0.55, lHipX: -0.8, rHipX: -0.8, lShX: -2.5, rShX: -2.5 }, d: 0.25 }, { p: { rx: -1.45, y: 0.12, z: -0.55, lHipX: -0.8, rHipX: -0.8, lShX: -2.5, rShX: -2.5 }, d: 0.5 }],
  tap: [
    { p: { y: -0.45, lKnee: 2.2, rKnee: 2.2, lHipX: -0.6, rHipX: -0.6, rx: 0.3 }, d: 0.2 },
    ...[0.6, 0.2, 0.6, 0.2, 0.6].map((z) => ({ p: { y: -0.45, lKnee: 2.2, rKnee: 2.2, lHipX: -0.6, rHipX: -0.6, rx: 0.3, rShX: -0.5, rShZ: -z, rEl: -0.3 }, d: 0.08 })),
    { p: { y: -0.45, lKnee: 2.2, rKnee: 2.2, lHipX: -0.6, rHipX: -0.6, rx: 0.3 }, d: 0.3 },
  ],
  block: [{ p: { lShX: -1.2, lEl: -2.5, rShX: -1.2, rEl: -2.5, z: -0.05, rx: 0.15 }, d: 0.1 }, { p: { lShX: -1.2, lEl: -2.5, rShX: -1.2, rEl: -2.5, z: -0.05, rx: 0.15 }, d: 0.25 }],
};

/* ---------- La salle ---------- */

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const OUTFITS: Record<CombatId, { top: number; sleeve: number; thigh: number; shin: number; glove: number; bare: boolean }> = {
  bjj: { top: 0xf2efe8, sleeve: 0xf2efe8, thigh: 0xf2efe8, shin: 0xf2efe8, glove: 0xc89a7a, bare: false },
  muay: { top: 0xc89a7a, sleeve: 0xc89a7a, thigh: 0xb3261e, shin: 0xc89a7a, glove: 0xb3261e, bare: true },
  mma: { top: 0xc89a7a, sleeve: 0xc89a7a, thigh: 0x18181b, shin: 0xc89a7a, glove: 0x18181b, bare: true },
};
export const BELTS = [0xf2efe8, 0xf2efe8, 0x1f5fbf, 0x6b2fa0, 0x6b3f1f, 0x111111];

export class Dojo {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private player = new Fighter();
  private partner = new Fighter();
  private sensei = new Fighter();
  private lanterns: THREE.PointLight[] = [];

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(0x120d0a);
    s.fog = new THREE.Fog(0x120d0a, 12, 30);
    s.add(new THREE.HemisphereLight(0xffe2c0, 0x2a1a10, 0.9));
    const key = new THREE.DirectionalLight(0xfff0dc, 1.6);
    key.position.set(3, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
    s.add(key);

    // Parquet
    const planks = canvasTex(256, 256, (c) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = `hsl(28, 35%, ${22 + (i % 3) * 3}%)`; c.fillRect(0, i * 32, 256, 31); }
      c.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 8; i++) c.fillRect((i * 97) % 256, i * 32, 2, 32);
    }, [6, 6]);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    // Tatamis
    const tatami = [new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: 0x2c4f7a, roughness: 0.85 })];
    for (let x = -4; x < 4; x++) for (let z = -3; z < 3; z++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.98), tatami[Math.abs(x + z) % 2 === 0 && (x === -4 || x === 3 || z === -3 || z === 2) ? 0 : 1]);
      t.position.set(x + 0.5, 0.03, z + 0.5);
      t.receiveShadow = true;
      s.add(t);
    }
    // Murs en bois sombre avec shojis lumineux
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2516, roughness: 0.8 });
    const shoji = canvasTex(256, 256, (c) => {
      c.fillStyle = '#f4e7c8'; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = '#3a2516'; c.lineWidth = 6;
      for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 256); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(256, i * 64); c.stroke(); }
    });
    const shojiMat = new THREE.MeshStandardMaterial({ map: shoji, emissive: 0xffd9a0, emissiveMap: shoji, emissiveIntensity: 0.55 });
    const wall = (w: number, x: number, z: number, ry: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = ry;
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 4.2, 0.2), wood);
      back.position.y = 2.1;
      g.add(back);
      for (let i = 0; i < Math.floor(w / 2.2); i++) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), shojiMat);
        p.position.set(-w / 2 + 1.3 + i * 2.2, 1.8, 0.11);
        g.add(p);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, 0.3), wood);
      beam.position.set(0, 3.3, 0.15);
      g.add(beam);
      s.add(g);
    };
    wall(14, 0, -5, 0); wall(10, -7, 0, Math.PI / 2); wall(10, 7, 0, -Math.PI / 2);
    // Banderole du dojo
    const banner = canvasTex(512, 256, (c) => {
      c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, 512, 256);
      c.strokeStyle = '#ff6300'; c.lineWidth = 10; c.strokeRect(10, 10, 492, 236);
      c.fillStyle = '#f4e7c8'; c.textAlign = 'center';
      c.font = '800 130px "Barlow Condensed", Arial Narrow, sans-serif'; c.fillText('DOJO', 256, 145);
      c.fillStyle = '#ff6300'; c.font = '800 40px "Barlow Condensed", Arial Narrow, sans-serif';
      c.fillText('DOJO DU COCHON FUMÉ', 256, 210);
    });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshStandardMaterial({ map: banner, emissive: 0xffffff, emissiveMap: banner, emissiveIntensity: 0.25 }));
    ban.position.set(0, 2.45, -4.85);
    s.add(ban);
    // Sac de frappe
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.3, 16), new THREE.MeshStandardMaterial({ color: 0x8c1d18, roughness: 0.6 }));
    bag.position.set(5, 1.8, -3);
    bag.castShadow = true;
    s.add(bag);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.8 }));
    chain.position.set(5, 3.15, -3);
    s.add(chain);
    // Lanternes en papier
    const lantern = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.6) });
    for (const [x, z] of [[-4, -2], [4, -2], [0, 2.5]]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), lantern);
      l.scale.y = 1.3;
      l.position.set(x, 3.4, z);
      s.add(l);
      const pl = new THREE.PointLight(0xffb36b, 5, 8, 1.6);
      pl.position.set(x, 3.2, z);
      s.add(pl);
      this.lanterns.push(pl);
    }

    // Les combattants
    this.player.root.position.set(-0.9, 0.06, 0.3);
    this.player.root.rotation.y = Math.PI / 2;
    this.partner.root.position.set(0.9, 0.06, 0.3);
    this.partner.root.rotation.y = -Math.PI / 2;
    for (const [k, v] of Object.entries({ top: 0x2c4f9a, sleeve: 0x2c4f9a, thigh: 0x2c4f9a, shin: 0x2c4f9a })) this.partner.mats[k as 'top'].color.setHex(v);
    this.partner.mats.hair.color.setHex(0x8a6a3a);
    this.partner.mats.belt.color.setHex(0x6b2fa0);
    this.sensei.root.position.set(-3.2, 0.06, -2.6);
    this.sensei.root.rotation.y = 0.5;
    this.sensei.rest = { ...full({}), ...RELAXED } as Full;
    for (const k of ['top', 'sleeve', 'thigh', 'shin'] as const) this.sensei.mats[k].color.setHex(0x111111);
    this.sensei.mats.belt.color.setHex(0xb3261e);
    this.sensei.mats.hair.color.setHex(0xdddddd);
    s.add(this.player.root, this.partner.root, this.sensei.root);

    this.camera.position.set(0.2, 2.1, 5.2);
    this.camera.lookAt(0, 1.0, 0);
  }

  /** Tenue du joueur selon la discipline, ceinture selon le niveau. */
  setDiscipline(id: CombatId, level: number) {
    const o = OUTFITS[id];
    const m = this.player.mats;
    m.top.color.setHex(o.top); m.sleeve.color.setHex(o.sleeve); m.thigh.color.setHex(o.thigh); m.shin.color.setHex(o.shin); m.glove.color.setHex(o.glove);
    m.belt.color.setHex(id === 'bjj' ? BELTS[level] : o.bare ? o.thigh : 0xffffff);
    const pm = this.partner.mats;
    const p = id === 'bjj' ? 0x2c4f9a : 0x2c4f9a;
    pm.top.color.setHex(o.bare ? 0xb58b6c : p); pm.sleeve.color.setHex(o.bare ? 0xb58b6c : p);
    pm.glove.color.setHex(o.bare ? 0x1f4e79 : 0xb58b6c);
  }

  /** Joue une technique : réussie, le partenaire encaisse ; ratée, il bloque et le joueur trébuche. */
  playMove(anim: Anim, reaction: Reaction, success: boolean) {
    this.player.play(success ? ANIMS[anim] : [...ANIMS[anim].slice(0, 1), ...STUMBLE]);
    const delay = { p: {}, d: 0.1 };
    this.partner.play(success ? [delay, ...REACTIONS[reaction]] : [delay, ...REACTIONS.block], success && reaction !== 'hit' ? 0.45 : 0.3);
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 62 : 45;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, t: number) {
    this.player.update(dt, t, 0);
    this.partner.update(dt, t, 1.3);
    this.sensei.update(dt, t, 2.1);
    this.lanterns.forEach((l, i) => { l.intensity = 5 + Math.sin(t * 2 + i) * 0.4; });
    // Caméra qui respire un peu
    this.camera.position.x = 0.2 + Math.sin(t * 0.3) * 0.4;
    this.camera.lookAt(0, 1.0, 0);
  }
}
