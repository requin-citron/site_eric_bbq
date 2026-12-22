// Combattant articulé pour le dojo : modèle détaillé + moteur d'animation (images-clés, courbes, fondus).
import * as THREE from 'three';

/* ---------- Squelette et poses ---------- */

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'lArm', 'lFore', 'lHand', 'rArm', 'rFore', 'rHand', 'lThigh', 'lShin', 'lFoot', 'rThigh', 'rShin', 'rFoot'] as const;
export type Bone = typeof BONES[number];
export type V3 = [number, number, number];
/** Racine : position (x, y, z) et rotation (rx, ry, rz), dans le repère du combattant (il regarde vers +z). */
export interface Root { x: number; y: number; z: number; rx: number; ry: number; rz: number }
export interface Pose { root: Root; b: Record<Bone, V3> }
/** Une pose décrite par différence avec la garde. Les os non cités gardent la garde. */
export interface PoseSpec { root?: Partial<Root>; b?: Partial<Record<Bone, V3 | number>> }

export type Ease = 'io' | 'in' | 'out' | 'snap' | 'lin';
const EASE: Record<Ease, (t: number) => number> = {
  lin: (t) => t,
  io: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  snap: (t) => 1 - (1 - t) ** 5, // frappe : part très vite, se pose en douceur
};
export interface Key { t: number; p: PoseSpec; e?: Ease; ev?: string }
export interface Clip { keys: Key[]; loop?: [number, number]; stay?: boolean; down?: boolean }

const ZERO: V3 = [0, 0, 0];
export const NEUTRAL: Pose = {
  root: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
  b: Object.fromEntries(BONES.map((n) => [n, [...ZERO]])) as unknown as Record<Bone, V3>,
};

export function resolve(base: Pose, spec: PoseSpec): Pose {
  const b = { ...base.b };
  for (const [k, v] of Object.entries(spec.b ?? {})) b[k as Bone] = typeof v === 'number' ? [v, 0, 0] : (v as V3);
  return { root: { ...base.root, ...spec.root }, b };
}
const clonePose = (p: Pose): Pose => ({ root: { ...p.root }, b: Object.fromEntries(BONES.map((n) => [n, [...p.b[n]]])) as unknown as Record<Bone, V3> });
function mix(a: Pose, c: Pose, t: number, out: Pose) {
  for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz'] as const) out.root[k] = a.root[k] + (c.root[k] - a.root[k]) * t;
  for (const n of BONES) for (let i = 0; i < 3; i++) out.b[n][i] = a.b[n][i] + (c.b[n][i] - a.b[n][i]) * t;
}

/* ---------- Apparence ---------- */

export interface Look {
  skin: number; top: number; bottom: number; belt: number; glove: number; hair: number;
  gi: boolean;        // kimono (veste + pantalon)
  gloves: boolean;    // gants de boxe
  mongkol: boolean;   // bandeau de boxe thaï
  shorts: boolean;    // short (torse nu)
  hood?: boolean;     // capuche et masque (voleur)
  suit?: boolean;     // costume (boss) : manches et pantalon longs, cravate
  tie?: number;       // couleur de la cravate
  badge?: 'urssaf';   // écusson parodique dessiné sur la poitrine
}

const mat = (color: number, rough = 0.75) => new THREE.MeshStandardMaterial({ color, roughness: rough });

/** Emblème parodique « U.R.S.S.A.F. » (création originale) : écusson rond, impression de dos, panneau. */
function urssafTexture(kind: 'round' | 'back' | 'sign'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = (w: number, px: number) => `${w} ${px}px "Barlow Condensed", Arial Narrow, sans-serif`;
  if (kind === 'round') {
    c.width = c.height = 256;
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#16306b'; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffd23f'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 98, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = font(800, 54); g.fillText('URSSAF', 128, 118);
    g.fillStyle = '#ffd23f'; g.font = font(700, 24); g.fillText('€ À PAYER €', 128, 168);
  } else if (kind === 'back') {
    c.width = 512; c.height = 300;
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 512, 300);
    g.fillStyle = '#16306b'; g.fillRect(12, 12, 488, 276);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = font(800, 120); g.fillText('U.R.S.S.A.F.', 256, 130);
    g.fillStyle = '#ffd23f'; g.font = font(700, 40); g.fillText('RECOUVREMENT', 256, 228);
  } else {
    c.width = 512; c.height = 208;
    g.fillStyle = '#16306b'; g.beginPath(); g.roundRect(6, 6, 500, 196, 26); g.fill();
    g.strokeStyle = '#ffd23f'; g.lineWidth = 10; g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = font(800, 96); g.fillText('U.R.S.S.A.F.', 256, 92);
    g.fillStyle = '#ffd23f'; g.font = font(700, 34); g.fillText('BOSS FINAL · COTISATIONS DUES', 256, 166);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------- Le combattant ---------- */

export class Fighter {
  readonly root = new THREE.Group();
  readonly bones = {} as Record<Bone, THREE.Group>;
  readonly ends = {} as Record<'lHand' | 'rHand' | 'lFoot' | 'rFoot' | 'lKnee' | 'rKnee' | 'rElbow' | 'lElbow' | 'head' | 'chest', THREE.Object3D>;
  stance: Pose = clonePose(NEUTRAL);
  private cur: Pose = clonePose(NEUTRAL);
  private from: Pose = clonePose(NEUTRAL);
  private clip: { c: Clip; poses: Pose[]; t: number; hold: number; blend: number; speed: number } | null = null;
  private blendT = 0;
  private tails: THREE.Object3D[] = [];
  private lastHipsX = 0;
  private tailSwing = 0;
  down = false;
  bounce = 0;          // rebond de garde (boxe thaï)
  onEvent: (ev: string) => void = () => {};
  private parts: Record<string, THREE.Mesh[]> = {};

  readonly mats = {
    skin: mat(0xc99a78, 0.6), top: mat(0xf1eee6, 0.9), bottom: mat(0xf1eee6, 0.9), belt: mat(0xffffff, 0.8),
    glove: mat(0xb3261e, 0.45), hair: mat(0x2b1d14, 1), dark: mat(0x1a1410, 0.8), white: mat(0xf4f1ea, 0.8), red: mat(0xb3261e, 0.6),
  };

  constructor(look: Look) {
    const b = this.bones;
    const g = (name: Bone, parent: THREE.Object3D, x: number, y: number, z = 0) => {
      const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); b[name] = o; return o;
    };
    const part = (tag: string, geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true;
      parent.add(o);
      (this.parts[tag] ??= []).push(o);
      return o;
    };
    const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 14);
    const m = this.mats;

    // Bassin → colonne → poitrine → cou → tête
    const hips = g('hips', this.root, 0, 0.96);
    part('bottom', cap(0.15, 0.12).rotateZ(Math.PI / 2), m.bottom, hips, 0, -0.02, 0, 1, 1.05, 0.85);
    const spine = g('spine', hips, 0, 0.08);
    part('top', cap(0.135, 0.12), m.top, spine, 0, 0.1, 0, 1.15, 1, 0.85);
    const chest = g('chest', spine, 0, 0.2);
    part('top', cap(0.17, 0.16), m.top, chest, 0, 0.14, 0, 1.25, 1, 0.82);
    part('top', new THREE.SphereGeometry(0.09, 12, 10), m.top, chest, 0.16, 0.26, 0, 1, 0.9, 1); // épaules
    part('top', new THREE.SphereGeometry(0.09, 12, 10), m.top, chest, -0.16, 0.26, 0, 1, 0.9, 1);
    const neck = g('neck', chest, 0, 0.34);
    part('skin', cap(0.05, 0.06), m.skin, neck, 0, 0.04, 0);
    const head = g('head', neck, 0, 0.1);
    part('skin', new THREE.SphereGeometry(0.105, 20, 16), m.skin, head, 0, 0.08, 0.005, 0.92, 1.12, 1);
    part('skin', new THREE.SphereGeometry(0.06, 12, 10), m.skin, head, 0, 0.02, 0.04, 1, 0.8, 1);   // mâchoire
    part('skin', new THREE.ConeGeometry(0.018, 0.045, 8).rotateX(Math.PI / 2), m.skin, head, 0, 0.07, 0.11); // nez
    for (const sx of [-1, 1]) {
      part('skin', new THREE.SphereGeometry(0.022, 8, 6), m.skin, head, 0.095 * sx, 0.075, -0.005, 0.6, 1, 1); // oreilles
      part('eye', new THREE.SphereGeometry(0.012, 8, 6), m.dark, head, 0.038 * sx, 0.1, 0.095);
    }
    part('hair', new THREE.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2.1), m.hair, head, 0, 0.1, -0.01, 0.95, 1, 1.02);
    if (look.hood) {
      // Capuche (ouverte devant) et bandana sur le bas du visage
      part('top', new THREE.SphereGeometry(0.135, 18, 14, Math.PI * 0.62, Math.PI * 1.76, 0, Math.PI * 0.62), m.top, head, 0, 0.07, -0.01, 1, 1.12, 1.05);
      part('mask', new THREE.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.3), m.dark, head, 0, 0.065, 0.012, 0.98, 1.1, 1.02);
    }
    if (look.mongkol) {
      part('mongkol', new THREE.TorusGeometry(0.1, 0.014, 8, 24).rotateX(Math.PI / 2), m.red, head, 0, 0.13, 0);
      part('mongkol', new THREE.CylinderGeometry(0.01, 0.02, 0.14, 6).rotateX(-1.1), m.red, head, 0, 0.17, -0.12);
    }
    this.ends.head = head;
    this.ends.chest = chest;
    if (look.suit) {
      // Chemise blanche et cravate
      part('shirt', new THREE.BoxGeometry(0.09, 0.26, 0.01), m.white, chest, 0, 0.17, 0.142).rotation.x = -0.08;
      part('tie', new THREE.BoxGeometry(0.04, 0.24, 0.012), new THREE.MeshStandardMaterial({ color: look.tie ?? 0x8c1d18, roughness: 0.5 }), chest, 0, 0.15, 0.15).rotation.x = -0.08;
    }
    if (look.badge === 'urssaf') {
      // Emblème parodique (dessin original, ce n'est pas le logo de l'organisme), bien visible sous tous les angles :
      // 1. grand écusson sur la poitrine, 2. impression géante dans le dos, 3. panneau flottant au-dessus de la tête.
      const unlit = (tex: THREE.Texture) => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.95, 0.95, 0.95), transparent: true });
      part('badge', new THREE.CircleGeometry(0.1, 32), unlit(urssafTexture('round')), chest, 0.0, 0.2, 0.158).rotation.x = -0.1;
      const back = part('badge', new THREE.PlaneGeometry(0.4, 0.24), unlit(urssafTexture('back')), chest, 0, 0.18, -0.15);
      back.rotation.y = Math.PI; back.rotation.x = 0.08;
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: urssafTexture('sign'), color: new THREE.Color(0.85, 0.85, 0.85), depthTest: false, transparent: true }));
      sign.scale.set(0.62, 0.25, 1);
      sign.position.set(0, 0.48, 0);
      sign.renderOrder = 10;
      head.add(sign);
    }

    // Ceinture et nœud, avec deux pans qui flottent
    part('belt', new THREE.CylinderGeometry(0.155, 0.155, 0.045, 20), m.belt, spine, 0, 0.0, 0, 1.12, 1, 0.9);
    if (look.gi) {
      part('belt', new THREE.BoxGeometry(0.05, 0.04, 0.03), m.belt, spine, 0.02, 0, 0.14);
      for (const sx of [-1, 1]) {
        const tail = new THREE.Group();
        tail.position.set(0.02 + 0.025 * sx, -0.01, 0.145);
        part('belt', new THREE.BoxGeometry(0.035, 0.2, 0.012), m.belt, tail, 0, -0.1, 0);
        spine.add(tail);
        this.tails.push(tail);
      }
      // Revers de la veste et jupe du kimono
      part('lapel', new THREE.BoxGeometry(0.04, 0.34, 0.012), m.top, chest, 0.04, 0.12, 0.135).rotation.z = 0.45;
      part('lapel', new THREE.BoxGeometry(0.04, 0.34, 0.012), m.top, chest, -0.04, 0.12, 0.14).rotation.z = -0.45;
      part('top', new THREE.CylinderGeometry(0.17, 0.2, 0.16, 18, 1, true), m.top, spine, 0, -0.08, 0, 1.12, 1, 0.9).material = m.top;
    }

    // Bras : épaule → coude → poignet
    for (const s of ['l', 'r'] as const) {
      const sx = s === 'l' ? 1 : -1;
      const arm = g(`${s}Arm`, chest, 0.2 * sx, 0.27);
      const sleeves = look.gi || look.hood || look.suit;
      part(sleeves ? 'top' : 'skin', cap(sleeves ? 0.058 : 0.052, 0.17), sleeves ? m.top : m.skin, arm, 0, -0.13, 0);
      const fore = g(`${s}Fore`, arm, 0, -0.28);
      part(sleeves ? 'top' : 'skin', cap(sleeves ? 0.05 : 0.043, 0.16), sleeves ? m.top : m.skin, fore, 0, -0.12, 0);
      const hand = g(`${s}Hand`, fore, 0, -0.26);
      if (look.gloves) part('glove', new THREE.SphereGeometry(0.068, 14, 12), m.glove, hand, 0, -0.04, 0.01, 1, 1.15, 1.1);
      else part('skin', new THREE.BoxGeometry(0.07, 0.09, 0.05), m.skin, hand, 0, -0.04, 0.005);
      this.ends[`${s}Hand`] = hand;
      this.ends[`${s}Elbow`] = fore;
      if (look.mongkol) part('mongkol', new THREE.TorusGeometry(0.058, 0.012, 6, 16).rotateX(Math.PI / 2), m.red, arm, 0, -0.08, 0); // prajied
    }

    // Jambes : hanche → genou → cheville
    for (const s of ['l', 'r'] as const) {
      const sx = s === 'l' ? 1 : -1;
      const thigh = g(`${s}Thigh`, hips, 0.095 * sx, -0.04);
      part(look.shorts ? 'bottom' : look.gi ? 'bottom' : 'bottom', cap(look.gi ? 0.085 : 0.078, 0.26), m.bottom, thigh, 0, -0.2, 0);
      const shin = g(`${s}Shin`, thigh, 0, -0.43);
      const covered = look.gi || look.hood || look.suit; // kimono, jean ou pantalon de costume
      part(covered ? 'bottom' : 'skin', cap(covered ? 0.066 : 0.058, 0.28), covered ? m.bottom : m.skin, shin, 0, -0.2, 0);
      part(look.gi ? 'bottom' : 'skin', new THREE.SphereGeometry(0.06, 10, 8), look.gi ? m.bottom : m.skin, shin, 0, 0, 0); // genou
      const foot = g(`${s}Foot`, shin, 0, -0.42);
      part('skin', new THREE.BoxGeometry(0.085, 0.055, 0.21), m.skin, foot, 0, -0.02, 0.055);
      if (look.mongkol) part('ankle', new THREE.CylinderGeometry(0.052, 0.052, 0.06, 12), m.red, shin, 0, -0.36, 0);
      this.ends[`${s}Foot`] = foot;
      this.ends[`${s}Knee`] = shin;
    }
    this.setLook(look);
  }

  setLook(look: Partial<Look>) {
    const m = this.mats;
    if (look.skin !== undefined) m.skin.color.setHex(look.skin);
    if (look.top !== undefined) m.top.color.setHex(look.top);
    if (look.bottom !== undefined) m.bottom.color.setHex(look.bottom);
    if (look.belt !== undefined) m.belt.color.setHex(look.belt);
    if (look.glove !== undefined) m.glove.color.setHex(look.glove);
    if (look.hair !== undefined) m.hair.color.setHex(look.hair);
  }

  /** Change la garde de base (et y revient en douceur). */
  setStance(p: Pose) { this.stance = clonePose(p); }

  /** Remet le combattant en garde instantanément (utilisé sur un changement de plan). */
  snap() { this.clip = null; this.down = false; this.cur = clonePose(this.stance); this.from = clonePose(this.stance); this.apply(); }

  /**
   * Joue un clip. `hold` (s) : durée pendant laquelle la boucle du clip se répète (notes à maintenir).
   * Le passage depuis la pose actuelle se fait en fondu sur `blend` secondes.
   */
  play(c: Clip, opts: { hold?: number; blend?: number; speed?: number } = {}) {
    this.from = clonePose(this.cur);
    const poses = c.keys.map((k) => resolve(this.stance, k.p));
    this.clip = { c, poses, t: 0, hold: opts.hold ?? 0, blend: opts.blend ?? 0.07, speed: opts.speed ?? 1 };
    this.blendT = 0;
    this.down = false;
  }

  get busy() { return !!this.clip; }
  get clipTime() { return this.clip?.t ?? -1; }

  update(dt: number, time: number) {
    const target = clonePose(this.stance);
    if (this.clip) {
      const cl = this.clip;
      const prevT = cl.t;
      cl.t += dt * cl.speed;
      // Boucle (notes à maintenir)
      if (cl.c.loop && cl.hold > 0) {
        cl.hold -= dt;
        const [a, bEnd] = cl.c.loop;
        if (cl.t > bEnd && cl.hold > 0) cl.t = a + ((cl.t - a) % (bEnd - a));
      }
      // Événements (impact, chute…)
      for (const k of cl.c.keys) {
        if (!k.ev) continue;
        const crossed = cl.t >= k.t && (prevT < k.t || cl.t < prevT);
        if (crossed) this.onEvent(k.ev);
      }
      const keys = cl.c.keys;
      const last = keys[keys.length - 1];
      if (cl.t >= last.t) {
        mix(cl.poses[cl.poses.length - 1], cl.poses[cl.poses.length - 1], 0, target);
        if (cl.c.stay) { this.down = !!cl.c.down; }
        else { this.clip = null; this.from = clonePose(this.cur); this.blendT = 0; }
        if (cl.c.stay) this.cur = clonePose(target);
      } else {
        // Trouver le segment
        let i = 0;
        while (i < keys.length - 1 && keys[i + 1].t <= cl.t) i++;
        const k0 = keys[i], k1 = keys[i + 1];
        const a = EASE[k1.e ?? 'io'](Math.min(1, (cl.t - k0.t) / Math.max(1e-4, k1.t - k0.t)));
        mix(cl.poses[i], cl.poses[i + 1], a, target);
      }
      // Fondu d'entrée depuis la pose précédente
      if (this.clip) {
        this.blendT += dt;
        const w = Math.min(1, this.blendT / this.clip.blend);
        if (w < 1) mix(this.from, target, EASE.io(w), target);
      }
      if (this.clip || cl.c.stay) { this.cur = target; }
    } else {
      // Retour en garde + respiration + rebond
      target.b.chest = [target.b.chest[0] + Math.sin(time * 2.2) * 0.02, target.b.chest[1], target.b.chest[2]];
      target.root.y += Math.sin(time * Math.PI * 2 * 1.1) * 0.018 * this.bounce;
      target.b.lShin = [target.b.lShin[0] + Math.max(0, Math.sin(time * Math.PI * 2 * 1.1)) * 0.06 * this.bounce, 0, 0];
      this.blendT += dt;
      mix(this.from, target, EASE.io(Math.min(1, this.blendT / 0.28)), this.cur);
    }
    this.apply();

    // Pans de ceinture : ils suivent le mouvement du bassin avec un peu de retard
    const hx = this.bones.hips.getWorldPosition(new THREE.Vector3()).x;
    const v = (hx - this.lastHipsX) / Math.max(dt, 1e-3);
    this.lastHipsX = hx;
    this.tailSwing += ((-v * 0.15) - this.tailSwing) * Math.min(1, dt * 6);
    this.tails.forEach((t, i) => { t.rotation.x = -0.15 + Math.abs(this.tailSwing) * 0.6 + Math.sin(time * 3 + i) * 0.04; t.rotation.z = this.tailSwing * (i ? 1 : 0.8); });
  }

  private apply() {
    const p = this.cur;
    const h = this.bones.hips;
    this.root.userData.offset ??= new THREE.Vector3();
    const base = this.root.userData.base as THREE.Vector3 | undefined;
    const baseRy = (this.root.userData.baseRy as number) ?? 0;
    // Position locale → monde (le combattant regarde vers +z dans son repère)
    const fwd = new THREE.Vector3(Math.sin(baseRy), 0, Math.cos(baseRy));
    const side = new THREE.Vector3(Math.cos(baseRy), 0, -Math.sin(baseRy));
    if (base) this.root.position.copy(base).addScaledVector(fwd, p.root.z).addScaledVector(side, p.root.x);
    this.root.rotation.set(0, baseRy + p.root.ry, 0);
    h.position.y = 0.96 + p.root.y;
    // rx/rz du corps entier : on les porte par le bassin (pivot au niveau des pieds simulé par décalage)
    h.rotation.set(p.b.hips[0] + p.root.rx, p.b.hips[1], p.b.hips[2] + p.root.rz);
    for (const n of BONES) if (n !== 'hips') this.bones[n].rotation.set(p.b[n][0], p.b[n][1], p.b[n][2]);
  }

  /** Place le combattant dans le monde : position de base et direction du regard. */
  place(x: number, z: number, ry: number) {
    this.root.userData.base = new THREE.Vector3(x, 0.06, z);
    this.root.userData.baseRy = ry;
    this.apply();
  }

  /** Libère la mémoire graphique (géométries et matériaux). */
  dispose() {
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    Object.values(this.mats).forEach((m) => m.dispose());
  }

  worldOf(end: keyof Fighter['ends']) { return this.ends[end].getWorldPosition(new THREE.Vector3()); }
}
