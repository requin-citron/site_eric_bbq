// Le dojo en 3D : la salle, les combattants et la mise en scène (caméra, lumières, effets).
import * as THREE from 'three';
import { reducedMotion } from './motion';
import type { CombatId } from './game';
import type { Judgement, Note, Chart } from './dojo-lessons';
import { Fighter, type Look } from './dojo-rig';
import { BOW, MOVES_3D, NOD, REACTIONS, STANCES, missClip, type Move3D, type Shot } from './dojo-clips';

export const BELTS = [0xf2efe8, 0xf2efe8, 0x1f5fbf, 0x6b2fa0, 0x6b3f1f, 0x111111];
export type Sfx = 'strike' | 'heavy' | 'slam' | 'tap' | 'whoosh' | 'gong';

const SKIN = 0xc99a78;
const LOOKS: Record<CombatId, { player: Look; partner: Look }> = {
  bjj: {
    player: { skin: SKIN, top: 0xf1eee6, bottom: 0xf1eee6, belt: 0xf2efe8, glove: SKIN, hair: 0x2b1d14, gi: true, gloves: false, mongkol: false, shorts: false },
    partner: { skin: 0xb58b6c, top: 0x23458f, bottom: 0x23458f, belt: 0x6b2fa0, glove: 0xb58b6c, hair: 0x8a6a3a, gi: true, gloves: false, mongkol: false, shorts: false },
  },
  muay: {
    player: { skin: SKIN, top: SKIN, bottom: 0xb3261e, belt: 0xd9b23a, glove: 0xb3261e, hair: 0x2b1d14, gi: false, gloves: true, mongkol: true, shorts: true },
    partner: { skin: 0xb58b6c, top: 0xb58b6c, bottom: 0x1f4e9a, belt: 0xd9b23a, glove: 0x1f4e9a, hair: 0x8a6a3a, gi: false, gloves: true, mongkol: false, shorts: true },
  },
  mma: {
    player: { skin: SKIN, top: SKIN, bottom: 0x18181b, belt: 0xff6300, glove: 0x18181b, hair: 0x2b1d14, gi: false, gloves: true, mongkol: false, shorts: true },
    partner: { skin: 0xb58b6c, top: 0xb58b6c, bottom: 0x7a1f1a, belt: 0x7a1f1a, glove: 0x7a1f1a, hair: 0x8a6a3a, gi: false, gloves: true, mongkol: false, shorts: true },
  },
};
/** Le voleur : sweat à capuche, jean, bandana. */
export const THIEF_LOOK: Look = { skin: 0xb98a68, top: 0x23252b, bottom: 0x2e3a52, belt: 0x23252b, glove: 0xb98a68, hair: 0x1a1a1a, gi: false, gloves: false, mongkol: false, shorts: false, hood: true };
/** Les boss de fin de série. */
export const BOSS_LOOKS: Record<number, Look> = {
  8: { skin: 0xc9a07e, top: 0x141414, bottom: 0x141414, belt: 0x141414, glove: 0xc9a07e, hair: 0x2a2a2a, gi: false, gloves: false, mongkol: false, shorts: false, suit: true, tie: 0x8c1d18 },
  9: { skin: 0xd2ab8a, top: 0x8a7a5c, bottom: 0x4a4338, belt: 0x4a4338, glove: 0xd2ab8a, hair: 0x6b5a45, gi: false, gloves: false, mongkol: false, shorts: false, suit: true, tie: 0x2c4f7a },
  10: { skin: 0xd8b494, top: 0x1c2b4a, bottom: 0x1c2b4a, belt: 0x1c2b4a, glove: 0xd8b494, hair: 0x3a3a3a, gi: false, gloves: false, mongkol: false, shorts: false, suit: true, tie: 0x1f5fbf, badge: 'urssaf' },
};
const SENSEI: Look = { skin: 0xd2a684, top: 0x141414, bottom: 0x141414, belt: 0xb3261e, glove: 0xd2a684, hair: 0xdedede, gi: true, gloves: false, mongkol: false, shorts: false };

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

interface Particle { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; size: number; grav: number; alive: boolean }
interface Ring { m: THREE.Mesh; life: number; max: number; size: number; alive: boolean; flat: boolean }
type ShotName = Shot | 'intro' | 'close' | 'outro';

export interface ArenaOptions {
  /** Scène où jouer (par défaut : une salle de dojo à part). */
  scene?: THREE.Scene;
  /** Centre du combat dans cette scène. */
  origin?: THREE.Vector3;
  /** Construire la salle du dojo (murs, tatamis, lumières, sensei). */
  room?: boolean;
}

/**
 * Le dojo, et plus généralement une « arène » de combat : deux combattants, une caméra de cinéma,
 * des effets. Sans salle (`room: false`), elle s'installe dans une scène existante (la place des fêtes).
 */
export class Dojo {
  readonly scene: THREE.Scene;
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 140);
  /** Tout ce qui appartient au combat (combattants, effets, éclairage), pour pouvoir le masquer d'un coup. */
  readonly root = new THREE.Group();
  private o: THREE.Vector3;
  private room: boolean;
  private opponent: 'partner' | 'thief' = 'partner';
  private opponentLook: Look | null = null;
  player: Fighter;
  partner: Fighter;
  private sensei: Fighter | null = null;
  /** Effets sonores (branchés par l'interface). */
  onSfx: (k: Sfx) => void = () => {};
  /** Flash blanc plein écran (finisher). */
  onFlash: () => void = () => {};

  private hemi: THREE.HemisphereLight | null = null;
  private key: THREE.DirectionalLight | null = null;
  private rim: THREE.DirectionalLight;
  private spot: THREE.SpotLight;
  private lanterns: THREE.PointLight[] = [];
  private lessonOn = false;

  private shot: ShotName = 'wide';
  private camPos = new THREE.Vector3(0.6, 2.2, 6.5);
  private camLook = new THREE.Vector3(0, 1, 0);
  private camFov = 42;
  private focus = new THREE.Vector3();
  private shake = 0;
  private closeUntil = 0;
  private clock = 0;
  private shotCount = 0;

  private hitStop = 0;
  private slowmo = 0;

  private sparks: Particle[] = [];
  private dust: Particle[] = [];
  private rings: Ring[] = [];

  private active: { note: Note; m: Move3D; judged: Judgement | null; hitSeen: boolean; reacted: boolean } | null = null;

  constructor(opts: ArenaOptions = {}) {
    this.room = opts.room ?? true;
    this.o = opts.origin?.clone() ?? new THREE.Vector3();
    this.scene = opts.scene ?? new THREE.Scene();
    const s = this.scene;
    s.add(this.root);
    const o = this.o;
    if (this.room) {
      s.background = new THREE.Color(0x0d0907);
      s.fog = new THREE.Fog(0x0d0907, 10, 26);
      this.hemi = new THREE.HemisphereLight(0xffe2c0, 0x2a1a10, 0.85);
      s.add(this.hemi);
      this.key = new THREE.DirectionalLight(0xfff0dc, 1.5);
      this.key.position.set(3, 8, 5);
      this.key.castShadow = true;
      this.key.shadow.mapSize.set(2048, 2048);
      this.key.shadow.bias = -0.0005;
      Object.assign(this.key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
      s.add(this.key);
    }
    this.rim = new THREE.DirectionalLight(0x8fb4ff, 0);
    this.rim.position.set(o.x - 2, 3, o.z - 6);
    this.rim.target.position.copy(o);
    this.spot = new THREE.SpotLight(0xffd9a8, 0, 14, 0.55, 0.5, 1.2);
    this.spot.position.set(o.x, 7, o.z + 1);
    this.spot.target.position.copy(o);
    this.spot.castShadow = this.room;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.root.add(this.rim, this.rim.target, this.spot, this.spot.target);

    if (this.room) this.buildRoom();
    this.player = new Fighter(LOOKS.muay.player);
    this.partner = new Fighter(LOOKS.muay.partner);
    this.root.add(this.player.root, this.partner.root);
    if (this.room) {
      this.sensei = new Fighter(SENSEI);
      this.sensei.place(-3.4, -2.6, 0.55);
      this.sensei.setStance(STANCES.relax);
      this.sensei.snap();
      this.root.add(this.sensei.root);
    }
    this.buildFx();
    this.setDiscipline('muay', 0);
  }

  /** Adversaire : le partenaire d'entraînement, ou un voleur. */
  setOpponent(kind: 'partner' | 'thief', look: Look | null = null) { this.opponent = kind; this.opponentLook = look; }

  /* ---------- La salle ---------- */

  private buildRoom() {
    const s = this.scene;
    const planks = canvasTex(512, 512, (c) => {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = `hsl(26, 38%, ${19 + (i % 4) * 2.5}%)`; c.fillRect(0, i * 32, 512, 31);
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect((i * 173) % 512, i * 32, 2, 32);
        for (let g = 0; g < 30; g++) { c.fillStyle = `rgba(255,220,180,${Math.random() * 0.03})`; c.fillRect(Math.random() * 512, i * 32 + Math.random() * 30, 40 + Math.random() * 80, 1); }
      }
    }, [5, 5]);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.45, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    const tatamiTex = (hex: string) => canvasTex(128, 128, (c) => {
      c.fillStyle = hex; c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 128; i += 4) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(0, i, 128, 2); }
      c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 3; c.strokeRect(1, 1, 126, 126);
    });
    const green = new THREE.MeshStandardMaterial({ map: tatamiTex('#3e6a38'), roughness: 0.85 });
    const blue = new THREE.MeshStandardMaterial({ map: tatamiTex('#2b4c78'), roughness: 0.85 });
    for (let x = -5; x < 5; x++) for (let z = -4; z < 4; z++) {
      const edge = x === -5 || x === 4 || z === -4 || z === 3;
      const t = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1), edge ? green : blue);
      t.position.set(x + 0.5, 0.03, z + 0.5);
      t.receiveShadow = true;
      s.add(t);
    }
    const wood = new THREE.MeshStandardMaterial({ color: 0x33200f, roughness: 0.7 });
    const shoji = canvasTex(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 20, 128, 128, 180);
      g.addColorStop(0, '#fbeed2'); g.addColorStop(1, '#e8cf9f');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = '#2e1c0e'; c.lineWidth = 7;
      for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 256); c.stroke(); }
      for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(0, i * 42.6); c.lineTo(256, i * 42.6); c.stroke(); }
    });
    const shojiMat = new THREE.MeshStandardMaterial({ map: shoji, emissive: 0xffd49a, emissiveMap: shoji, emissiveIntensity: 0.65 });
    const wall = (w: number, x: number, z: number, ry: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = ry;
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 4.6, 0.25), wood);
      back.position.y = 2.3;
      back.receiveShadow = true;
      g.add(back);
      const n = Math.floor(w / 2.3);
      for (let i = 0; i < n; i++) {
        const px = -w / 2 + (w - n * 2.3) / 2 + 1.15 + i * 2.3;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.5), shojiMat);
        p.position.set(px, 1.75, 0.13);
        g.add(p);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.2), wood);
        post.position.set(px + 1.15, 2.3, 0.2);
        g.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.32), wood);
      beam.position.set(0, 3.35, 0.2);
      g.add(beam);
      s.add(g);
    };
    wall(15, 0, -5.2, 0); wall(11, -7.4, 0, Math.PI / 2); wall(11, 7.4, 0, -Math.PI / 2);
    const banner = canvasTex(512, 256, (c) => {
      c.fillStyle = '#141414'; c.fillRect(0, 0, 512, 256);
      c.strokeStyle = '#ff6300'; c.lineWidth = 10; c.strokeRect(12, 12, 488, 232);
      c.fillStyle = '#f4e7c8'; c.textAlign = 'center';
      c.font = '800 130px "Barlow Condensed", Arial Narrow, sans-serif'; c.fillText('DOJO', 256, 145);
      c.fillStyle = '#ff6300'; c.font = '800 40px "Barlow Condensed", Arial Narrow, sans-serif';
      c.fillText('DU COCHON FUMÉ', 256, 210);
    });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), new THREE.MeshStandardMaterial({ map: banner, emissive: 0xffffff, emissiveMap: banner, emissiveIntensity: 0.3 }));
    ban.position.set(0, 2.35, -4.84);
    s.add(ban);
    const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 6, 18), new THREE.MeshStandardMaterial({ color: 0x8c1d18, roughness: 0.5 }));
    bag.position.set(5.2, 1.75, -3.2);
    bag.castShadow = true;
    s.add(bag);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.9, roughness: 0.3 }));
    chain.position.set(5.2, 3.0, -3.2);
    s.add(chain);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.4), wood);
    shelf.position.set(-4.2, 2.9, -4.95);
    s.add(shelf);
    for (let i = 0; i < 3; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.3 }));
      cup.position.set(-4.6 + i * 0.4, 3.0, -4.9);
      s.add(cup);
    }
    const lantern = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.4, 0.6) });
    for (const [x, z] of [[-4, -2.2], [4, -2.2], [-4, 2.8], [4, 2.8]]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), lantern);
      l.scale.y = 1.35;
      l.position.set(x, 3.4, z);
      s.add(l);
      const pl = new THREE.PointLight(0xffb36b, 4, 8, 1.6);
      pl.position.set(x, 3.15, z);
      s.add(pl);
      this.lanterns.push(pl);
    }
  }

  /* ---------- Effets ---------- */

  private buildFx() {
    const dot = canvasTex(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    });
    for (let i = 0; i < 90; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(3, 2, 1) }));
      s.visible = false; this.root.add(s);
      this.sparks.push({ s, v: new THREE.Vector3(), life: 0, max: 1, size: 0.05, grav: -7, alive: false });
    }
    for (let i = 0; i < 40; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, depthWrite: false, transparent: true, color: 0xb59a7a, opacity: 0 }));
      s.visible = false; this.root.add(s);
      this.dust.push({ s, v: new THREE.Vector3(), life: 0, max: 1, size: 0.3, grav: 0.2, alive: false });
    }
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false; this.root.add(m);
      this.rings.push({ m, life: 0, max: 0.3, size: 1, alive: false, flat: false });
    }
  }

  private burst(at: THREE.Vector3, power: number) {
    const n = Math.round(10 + power * 18);
    for (let i = 0; i < n; i++) {
      const p = this.sparks.find((x) => !x.alive);
      if (!p) break;
      p.alive = true; p.life = 0; p.max = 0.18 + Math.random() * 0.25; p.size = 0.025 + Math.random() * 0.04 * (0.6 + power);
      p.s.position.copy(at);
      p.v.set(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).normalize().multiplyScalar(1.5 + Math.random() * 3 * (0.6 + power));
      p.s.visible = true;
    }
    this.ring(at, 0.35 + power * 0.45, false);
  }

  private ring(at: THREE.Vector3, size: number, flat: boolean) {
    const r = this.rings.find((x) => !x.alive);
    if (!r) return;
    r.alive = true; r.life = 0; r.max = flat ? 0.55 : 0.28; r.size = size; r.flat = flat;
    r.m.position.copy(at);
    const mat = r.m.material as THREE.MeshBasicMaterial;
    if (flat) { r.m.position.y = 0.08; r.m.rotation.set(-Math.PI / 2, 0, 0); mat.color.setRGB(0.9, 0.75, 0.55); }
    else mat.color.setRGB(2.5, 1.6, 0.8);
    r.m.visible = true;
  }

  private dustAt(at: THREE.Vector3) {
    for (let i = 0; i < 16; i++) {
      const p = this.dust.find((x) => !x.alive);
      if (!p) break;
      const a = Math.random() * Math.PI * 2;
      p.alive = true; p.life = 0; p.max = 0.7 + Math.random() * 0.5; p.size = 0.25 + Math.random() * 0.35;
      p.s.position.set(at.x + Math.cos(a) * 0.3, 0.12, at.z + Math.sin(a) * 0.3);
      p.v.set(Math.cos(a) * (0.8 + Math.random()), 0.25 + Math.random() * 0.4, Math.sin(a) * (0.8 + Math.random()));
      p.s.visible = true;
    }
    this.ring(new THREE.Vector3(at.x, 0, at.z), 1.4, true);
  }

  /* ---------- Tenues ---------- */

  setDiscipline(id: CombatId, level: number) {
    const L = LOOKS[id];
    // Les tenues changent la forme (kimono ↔ short, gants) : on recrée les deux combattants
    const make = (look: Look, x: number, ry: number) => { const f = new Fighter(look); f.place(this.o.x + x, this.o.z + 0.2, ry); return f; };
    this.root.remove(this.player.root, this.partner.root);
    this.player.dispose(); this.partner.dispose();
    this.player = make({ ...L.player, belt: id === 'bjj' ? BELTS[level] : L.player.belt }, -0.85, Math.PI / 2);
    this.partner = make(this.opponent === 'thief' ? this.opponentLook ?? THIEF_LOOK : L.partner, 0.85, -Math.PI / 2);
    this.root.add(this.player.root, this.partner.root);
    this.player.onEvent = (ev) => this.onPlayerEvent(ev);
    this.partner.onEvent = (ev) => this.onPartnerEvent(ev);
    this.player.setStance(STANCES[id]);
    this.partner.setStance(STANCES[id]);
    this.player.bounce = this.partner.bounce = id === 'muay' ? 1 : id === 'mma' ? 0.6 : 0.2;
    this.player.snap(); this.partner.snap();
  }

  /* ---------- Le cours ---------- */

  /** Lumière tamisée, salut des deux combattants, plan d'ouverture. */
  beginLesson(chart: Chart) {
    this.lessonOn = true;
    this.active = null;
    this.player.snap(); this.partner.snap();
    const speed = 2.0 / Math.max(1.2, chart.leadIn + chart.beat);
    this.player.play(BOW, { speed, blend: 0.01 });
    this.partner.play(BOW, { speed, blend: 0.01 });
    this.setShot('intro', true);
  }

  /** Lance une technique, un peu avant la note (anticipation). */
  startMove(note: Note, hold: number) {
    const m = MOVES_3D[note.move.clip];
    const wasDown = this.player.down || this.partner.down;
    const reset = wasDown || !!m.cut;
    if (wasDown) { this.player.snap(); this.partner.snap(); }
    this.player.play(m.player, { hold, blend: reset ? 0.01 : 0.07 });
    if (m.pre) this.partner.play(REACTIONS[m.pre], { hold, blend: reset ? 0.01 : 0.08 });
    this.active = { note, m, judged: null, hitSeen: false, reacted: false };
    this.shotCount++;
    const shot = m.shots[this.shotCount % m.shots.length];
    const cut = reset || note.kind === 'finisher' || (this.shotCount % 3 === 0 && shot !== this.shot);
    if (Date.now() > this.closeUntil || cut) this.setShot(shot, cut);
  }

  /** Le joueur vient d'être jugé sur cette note. */
  resolve(note: Note, j: Judgement) {
    const a = this.active;
    if (!a || a.note !== note) return;
    a.judged = j;
    if (j === 'miss') {
      this.player.play(missClip(a.m), { blend: 0.05 });
      if (!a.reacted) { a.reacted = true; this.partner.play(REACTIONS[a.m.miss], { blend: 0.05 }); }
      this.onSfx('whoosh');
      return;
    }
    if (a.hitSeen) this.impact(a);
  }

  private onPlayerEvent(ev: string) {
    if (ev !== 'hit' || !this.active) return;
    const a = this.active;
    const first = !a.hitSeen;
    a.hitSeen = true;
    if (a.judged && a.judged !== 'miss') this.impact(a, !first);
  }

  private onPartnerEvent(ev: string) {
    if (ev === 'land') {
      this.dustAt(this.partner.worldOf('chest'));
      this.shake = Math.max(this.shake, 0.22);
      this.onSfx('slam');
    } else if (ev === 'tap') this.onSfx('tap');
  }

  private impact(a: NonNullable<Dojo['active']>, repeat = false) {
    const m = a.m;
    const at = this.player.worldOf(m.effector);
    if (!a.reacted) {
      a.reacted = true;
      const remaining = Math.max(0, a.note.end - a.note.time);
      if (!m.pre || m.hit !== m.pre) this.partner.play(REACTIONS[m.hit], { hold: remaining, blend: 0.03 });
    }
    const perfect = a.judged === 'perfect';
    if (m.fx === 'sub') {
      if (!repeat) this.onSfx('tap');
    } else {
      this.burst(at, (m.fx === 'heavy' ? 1 : 0.5) * (perfect ? 1.2 : 0.8));
      this.shake = Math.max(this.shake, m.fx === 'heavy' ? 0.16 : 0.08);
      this.onSfx(m.fx === 'strike' ? 'strike' : 'heavy');
      if (!repeat) this.hitStop = perfect ? 0.075 : 0.04;
    }
    if (perfect && m.fx === 'heavy' && !repeat && a.note.kind !== 'finisher' && Math.random() < 0.5) {
      this.focus.copy(at);
      this.setShot('close', false);
      this.closeUntil = Date.now() + 500;
    }
    if (a.note.kind === 'finisher' && !repeat) {
      this.slowmo = 1.1;
      this.hitStop = 0.12;
      this.focus.copy(at);
      this.setShot('close', true);
      this.closeUntil = Date.now() + 1400;
      this.onFlash();
      this.onSfx('gong');
    }
  }

  /** Fin du cours : salut, la lumière revient, le sensei acquiesce si c'est réussi. */
  endLesson(passed: boolean, bow = true) {
    this.lessonOn = false;
    this.active = null;
    this.slowmo = 0;
    setTimeout(() => {
      if (bow) {
        this.player.snap(); this.partner.snap();
        this.player.play(BOW, { blend: 0.01 });
        this.partner.play(BOW, { blend: 0.01 });
      }
      this.setShot('outro', true);
      if (passed && this.sensei) setTimeout(() => this.sensei?.play(NOD), 600);
    }, 900);
  }

  /* ---------- Caméra ---------- */

  private setShot(s: ShotName, cut: boolean) {
    this.shot = s;
    if (cut) {
      const t = this.target(s);
      this.camPos.copy(t.pos); this.camLook.copy(t.look); this.camFov = t.fov;
    }
  }

  private target(s: ShotName) {
    const pl = this.player.bones.hips.getWorldPosition(new THREE.Vector3());
    const pa = this.partner.bones.hips.getWorldPosition(new THREE.Vector3());
    const mid = pl.clone().add(pa).multiplyScalar(0.5);
    // Au sol, le cadre descend avec les corps
    const dy = Math.min(0, Math.max(-0.6, (pl.y + pa.y) / 2 - 0.95));
    mid.y = 1.0;
    const t = this.clock;
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const r = this.shotFor(s, mid, pl, t, v);
    if (s !== 'intro' && s !== 'outro' && s !== 'close') { r.pos.y = Math.max(0.25, r.pos.y + dy); r.look.y += dy; }
    return r;
  }

  private shotFor(s: ShotName, mid: THREE.Vector3, pl: THREE.Vector3, t: number, v: (x: number, y: number, z: number) => THREE.Vector3) {
    switch (s) {
      case 'side': return { pos: v(mid.x, 1.45, mid.z + 3.7), look: v(mid.x, 1.05, mid.z), fov: 38 };
      case 'wide': return { pos: v(mid.x + 0.8, 2.3, mid.z + 6.2), look: v(mid.x, 1.0, mid.z), fov: 42 };
      case 'ots': return { pos: v(mid.x - 2.4, 1.75, mid.z + 1.0), look: v(mid.x + 0.6, 1.2, mid.z), fov: 44 };
      case 'rev': return { pos: v(mid.x + 2.4, 1.7, mid.z + 1.1), look: v(mid.x - 0.6, 1.2, mid.z), fov: 44 };
      case 'low': return { pos: v(mid.x + 0.35, 0.32, mid.z + 2.5), look: v(mid.x, 1.35, mid.z), fov: 54 };
      case 'hero': return { pos: v(pl.x - 1.3, 0.55, pl.z + 2.0), look: v(pl.x + 0.3, 1.35, pl.z), fov: 48 };
      case 'top': return { pos: v(mid.x + 0.4, 4.4, mid.z + 1.8), look: v(mid.x + 0.2, 0.2, mid.z), fov: 44 };
      case 'orbit': { const a = t * 0.35; return { pos: v(mid.x + Math.sin(a) * 3.6, 1.5, mid.z + Math.cos(a) * 3.6), look: v(mid.x, 0.9, mid.z), fov: 40 }; }
      case 'close': return { pos: this.focus.clone().add(v(0.45, 0.18, 1.35)), look: this.focus.clone(), fov: 32 };
      case 'intro': { const a = 0.9 - t * 0.18; const o = this.o; return { pos: v(o.x + Math.sin(a) * 5.2, 1.8 + Math.sin(t * 0.5) * 0.2, o.z + Math.cos(a) * 5.2), look: v(o.x, 1.1, o.z), fov: 40 }; }
      case 'outro': return { pos: v(this.o.x + 0.3, 1.9, this.o.z + 5.6), look: v(this.o.x, 1.0, this.o.z), fov: 40 };
      default: return { pos: v(this.o.x + 0.6, 2.2, this.o.z + 6.5), look: v(this.o.x, 1.0, this.o.z), fov: 42 };
    }
  }

  /**
   * Portrait d'un combattant (gros plan buste) rendu hors écran, pour l'écran « VS » des boss.
   * Renvoie une image (data URL).
   */
  portrait(renderer: THREE.WebGLRenderer, who: 'player' | 'partner', w = 360, h = 440): string {
    const f = who === 'player' ? this.player : this.partner;
    const other = who === 'player' ? this.partner : this.player;
    f.update(0, this.clock); // pose à jour
    // L'adversaire et les panneaux flottants sortent du cadre le temps de la photo
    other.root.visible = false;
    const sprites: THREE.Object3D[] = [];
    f.root.traverse((o) => { if (o instanceof THREE.Sprite && o.visible) { o.visible = false; sprites.push(o); } });
    const chest = f.worldOf('chest');
    const ry = f.root.rotation.y;
    const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const side = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
    const cam = new THREE.PerspectiveCamera(32, w / h, 0.05, 60);
    cam.position.copy(chest).addScaledVector(fwd, 1.9).addScaledVector(side, who === 'player' ? -0.45 : 0.45).add(new THREE.Vector3(0, 0.1, 0));
    cam.lookAt(chest.x, chest.y + 0.1, chest.z);
    // Éclairage de studio le temps de la photo
    const key = new THREE.PointLight(0xfff0dc, 7, 6, 1.5);
    key.position.copy(cam.position).add(new THREE.Vector3(0, 0.6, 0));
    const rim = new THREE.PointLight(who === 'player' ? 0xff7a1a : 0x6fa0ff, 9, 5, 1.5);
    rim.position.copy(chest).addScaledVector(fwd, -1).add(new THREE.Vector3(0, 0.8, 0));
    this.scene.add(key, rim);
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(this.scene, cam);
    const px = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    renderer.setRenderTarget(prev);
    this.scene.remove(key, rim);
    rt.dispose();
    other.root.visible = true;
    for (const o of sprites) o.visible = true;
    // Les pixels arrivent la tête en bas : on retourne l'image
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /* ---------- Boucle ---------- */

  update(dt: number) {
    this.clock += dt;
    // Arrêt sur image et ralenti (la musique, elle, continue)
    let scale = 1;
    if (this.hitStop > 0) { this.hitStop -= dt; scale = 0.03; }
    else if (this.slowmo > 0) { this.slowmo -= dt; scale = 0.22 + 0.78 * Math.max(0, 1 - this.slowmo / 1.1) ** 3; }
    const adt = dt * scale;
    this.player.update(adt, this.clock);
    this.partner.update(adt, this.clock);
    this.sensei?.update(dt, this.clock);

    // Pénombre et contre-jour pendant le cours
    const on = this.lessonOn;
    const k = damp(3, dt);
    if (this.hemi) this.hemi.intensity += ((on ? 0.35 : 0.85) - this.hemi.intensity) * k;
    if (this.key) this.key.intensity += ((on ? 0.9 : 1.5) - this.key.intensity) * k;
    this.rim.intensity += ((on ? 1.6 : 0) - this.rim.intensity) * k;
    this.spot.intensity += ((on ? (this.room ? 60 : 45) : 0) - this.spot.intensity) * k;
    this.lanterns.forEach((l, i) => { l.intensity = (on ? 2.2 : 4) + Math.sin(this.clock * 2 + i) * 0.3; });

    // Caméra : travelling amorti, caméra à l'épaule, secousses
    if (this.shot === 'close' && Date.now() > this.closeUntil && this.active) this.setShot(this.active.m.shots[0], false);
    const tgt = this.target(this.shot);
    const ck = damp(this.shot === 'close' ? 7 : 3.2, dt);
    this.camPos.lerp(tgt.pos, ck);
    this.camLook.lerp(tgt.look, damp(5, dt));
    this.camFov += (tgt.fov - this.camFov) * ck;
    this.shake = reducedMotion() ? 0 : this.shake * Math.exp(-dt * 7);
    const c = this.clock, hand = 0.015;
    this.camera.position.set(
      this.camPos.x + Math.sin(c * 1.3) * hand + (Math.random() - 0.5) * this.shake,
      this.camPos.y + Math.sin(c * 1.7 + 1) * hand + (Math.random() - 0.5) * this.shake,
      this.camPos.z + (Math.random() - 0.5) * this.shake * 0.5,
    );
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - this.camFov) > 0.01) { this.camera.fov = this.camFov; this.camera.updateProjectionMatrix(); }

    // Particules et ondes de choc
    for (const p of this.sparks) {
      if (!p.alive) continue;
      p.life += adt;
      if (p.life >= p.max) { p.alive = false; p.s.visible = false; continue; }
      p.v.y += p.grav * adt;
      p.s.position.addScaledVector(p.v, adt);
      const f = 1 - p.life / p.max;
      p.s.scale.setScalar(p.size * (0.4 + f));
      (p.s.material as THREE.SpriteMaterial).opacity = f;
    }
    for (const p of this.dust) {
      if (!p.alive) continue;
      p.life += adt;
      if (p.life >= p.max) { p.alive = false; p.s.visible = false; continue; }
      p.v.multiplyScalar(Math.exp(-adt * 3));
      p.s.position.addScaledVector(p.v, adt);
      const f = p.life / p.max;
      p.s.scale.setScalar(p.size * (0.5 + f * 1.5));
      (p.s.material as THREE.SpriteMaterial).opacity = 0.45 * (1 - f);
    }
    for (const r of this.rings) {
      if (!r.alive) continue;
      r.life += adt;
      if (r.life >= r.max) { r.alive = false; r.m.visible = false; continue; }
      const f = r.life / r.max;
      r.m.scale.setScalar(r.size * (0.15 + f * (r.flat ? 1 : 0.9)));
      (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - f) * (r.flat ? 0.5 : 0.9);
      if (!r.flat) r.m.lookAt(this.camera.position);
    }
  }
}
