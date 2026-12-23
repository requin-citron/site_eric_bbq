// Chamboule-tout : le stand en 3D (pyramide de boîtes, balle, petite physique de chute).
import * as THREE from 'three';
import { BALL_R, CAN_H, CAN_R, STACK, resolveThrow } from './fair-rules';
import { makeFigure } from './decor';

import { getVolume } from './volume';
const MUTE_KEY = 'dojo-muted';
/** Plateau sur lequel repose la pyramide. */
const PLATE = { y: 1.0, z: -3.2, halfW: 0.55, halfD: 0.3 };

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

interface Can { mesh: THREE.Mesh; standing: boolean; flying: boolean; v: THREE.Vector3; w: THREE.Vector3 }

/** Hauteur de la pancarte « CHAMBOULE-TOUT » : téléphone (portrait) et PC (paysage). */
const SIGN_Y = { portrait: 2.75, landscape: 2.2 };

export class Fair {
  private board!: THREE.Mesh;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.05, 60);
  private cans: Can[] = [];
  private ball: THREE.Mesh;
  private flight: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; power: number; target: { x: number; y: number }; short: boolean; done: (r: { hit: number | null; down: number[] }) => void } | null = null;
  private ballFall: THREE.Vector3 | null = null;
  private bulbs: THREE.MeshBasicMaterial;
  private clock = 0;
  private audio: AudioContext | null = null;
  /** Code secret : le cochon à cliquer, ses morceaux après l'explosion, et le forain qui paie. */
  private secretPig!: THREE.Group;
  private pigHit!: THREE.Mesh;
  private debris: { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; life: number }[] = [];
  private boomLight = new THREE.PointLight(0xffc0d0, 0, 6, 1.5);
  private forain: { g: THREE.Group; cash: THREE.Group; t: number; paid: boolean; onPay: () => void } | null = null;

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(0x120806);
    s.fog = new THREE.Fog(0x120806, 6, 14);
    s.add(new THREE.HemisphereLight(0xffe0c0, 0x2a140c, 0.8));
    const key = new THREE.SpotLight(0xfff0d8, 40, 12, 0.6, 0.5, 1.3);
    key.position.set(0.4, 3.4, -1.2);
    key.target.position.set(0, PLATE.y, PLATE.z);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    s.add(key, key.target);
    const fill = new THREE.PointLight(0xffb070, 6, 8, 1.5);
    fill.position.set(0, 2.2, -0.5);
    s.add(fill);

    // Sol, rideau, auvent rayé
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c) => {
      for (let i = 0; i < 8; i++) { c.fillStyle = `hsl(25, 35%, ${18 + (i % 3) * 3}%)`; c.fillRect(0, i * 32, 256, 31); }
    }, [4, 4]), roughness: 0.7 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    const velvet = canvasTex(256, 256, (c) => {
      for (let x = 0; x < 256; x++) { const v = 0.55 + 0.45 * Math.abs(Math.sin(x / 10)); c.fillStyle = `rgb(${Math.round(120 * v)}, ${Math.round(16 * v)}, ${Math.round(22 * v)})`; c.fillRect(x, 0, 1, 256); }
    }, [3, 1]);
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), new THREE.MeshStandardMaterial({ map: velvet, roughness: 0.9 }));
    curtain.position.set(0, 1.8, -4.3);
    s.add(curtain);
    const stripes = canvasTex(256, 64, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f1e4c8' : '#2f6b3a'; c.fillRect(i * 32, 0, 32, 64); } }, [3, 1]);
    for (const [x, ry] of [[-2.3, Math.PI / 2], [2.3, -Math.PI / 2]] as const) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.6), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9 }));
      wall.position.set(x, 1.8, -1.8);
      wall.rotation.y = ry;
      s.add(wall);
    }
    const valance = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.6), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9, side: THREE.DoubleSide }));
    valance.position.set(0, 3.1, -0.2);
    s.add(valance);

    // Enseigne
    const sign = canvasTex(512, 128, (c) => {
      c.fillStyle = '#131110'; c.fillRect(0, 0, 512, 128);
      c.strokeStyle = '#ff6300'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 116);
      c.fillStyle = '#ffd23f'; c.textAlign = 'center'; c.font = '800 66px "Barlow Condensed", Arial Narrow, sans-serif';
      c.fillText('CHAMBOULE-TOUT', 256, 76);
      c.fillStyle = '#f1e4c8'; c.font = '600 24px "Barlow Condensed", Arial Narrow, sans-serif'; c.fillText('3 BALLES · 6 BOÎTES · TOUT PAR TERRE : ×2', 256, 108);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.35 }));
    board.position.set(0, SIGN_Y.portrait, -4.25);
    s.add(board);
    this.board = board;

    // Guirlande
    this.bulbs = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.4) });
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), this.bulbs);
      b.position.set(-2 + t * 4, 3.0 - Math.sin(t * Math.PI) * 0.25, -1.2);
      s.add(b);
    }

    // Plateau de la pyramide (rayé rouge et blanc) sur son pied
    const plateTex = canvasTex(128, 32, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f1e4c8' : '#b3261e'; c.fillRect(i * 16, 0, 16, 32); } });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(PLATE.halfW * 2, 0.06, PLATE.halfD * 2), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.6 }));
    plate.position.set(0, PLATE.y - 0.03, PLATE.z);
    plate.receiveShadow = true; plate.castShadow = true;
    s.add(plate);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, PLATE.y - 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x3a2516, roughness: 0.6 }));
    leg.position.set(0, (PLATE.y - 0.06) / 2, PLATE.z);
    s.add(leg);

    // Étagères à lots : des cochons en peluche
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
    const pink = new THREE.MeshStandardMaterial({ color: 0xf2a0b0, roughness: 0.9 });
    const snout = new THREE.MeshStandardMaterial({ color: 0xe07f95, roughness: 0.9 });
    for (const side of [-1, 1]) for (const y of [1.3, 1.9]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.35), shelfMat);
      shelf.position.set(side * 1.45, y, -3.9);
      s.add(shelf);
      for (let k = 0; k < 3; k++) {
        const pig = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), pink);
        body.scale.set(1.15, 0.95, 1);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), pink);
        head.position.set(0, 0.08, 0.09);
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).rotateX(Math.PI / 2), snout);
        nose.position.set(0, 0.07, 0.165);
        for (const e of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 6), snout); ear.position.set(e * 0.045, 0.15, 0.07); pig.add(ear); }
        pig.add(body, head, nose);
        pig.position.set(side * 1.45 + (k - 1) * 0.27, y + 0.12, -3.85);
        pig.rotation.y = -side * 0.3;
        s.add(pig);
        if (side === 1 && y === 1.9 && k === 0) {
          // Le cochon secret : zone de clic invisible un peu plus grande que lui (doigt sur téléphone)
          this.secretPig = pig;
          this.pigHit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
          this.pigHit.position.y = 0.04;
          pig.add(this.pigHit);
        }
      }
    }

    // Comptoir au premier plan
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.7 }));
    counter.position.set(0, 0.95, -0.15);
    s.add(counter);

    // Boîtes
    const metal = new THREE.MeshStandardMaterial({ color: 0xc8c8cc, metalness: 0.8, roughness: 0.35 });
    const labels = ['#b3261e', '#1f5fbf', '#2f6b3a', '#ff6300', '#6b2fa0', '#d9b23a'].map((col, k) => canvasTex(256, 128, (c) => {
      c.fillStyle = col; c.fillRect(0, 0, 256, 128);
      c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(0, 14, 256, 6); c.fillRect(0, 108, 256, 6);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 44px "Barlow Condensed", Arial Narrow, sans-serif';
      c.fillText(['COCHON', 'FUMÉ', 'RIBS', 'BBQ', 'LOW&SLOW', 'ÉRIC'][k], 128, 78);
    }));
    STACK.forEach((spot, k) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(CAN_R, CAN_R, CAN_H, 28), [new THREE.MeshStandardMaterial({ map: labels[k], metalness: 0.35, roughness: 0.45 }), metal, metal]);
      m.castShadow = true; m.receiveShadow = true;
      s.add(m);
      this.cans.push({ mesh: m, standing: true, flying: false, v: new THREE.Vector3(), w: new THREE.Vector3() });
      void spot;
    });
    this.reset();

    // Balle (tissu rouge et blanc)
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 14), new THREE.MeshStandardMaterial({ map: canvasTex(64, 32, (c) => { c.fillStyle = '#f1e4c8'; c.fillRect(0, 0, 64, 32); c.fillStyle = '#b3261e'; c.fillRect(0, 12, 64, 8); }), roughness: 0.9 }));
    this.ball.visible = false;
    this.ball.castShadow = true;
    s.add(this.ball);

    this.boomLight.position.set(1.2, 2.1, -3.5);
    s.add(this.boomLight);

    this.camera.position.set(0, 1.42, 0.55);
    this.camera.lookAt(0, 1.2, PLATE.z);
  }

  /** Remet la pyramide en place. */
  reset() {
    STACK.forEach((spot, k) => {
      const c = this.cans[k];
      c.standing = true; c.flying = false;
      c.v.set(0, 0, 0); c.w.set(0, 0, 0);
      c.mesh.position.set(spot.x, PLATE.y + spot.y + CAN_H / 2, PLATE.z);
      c.mesh.rotation.set(0, (k * 1.7) % 6.28, 0);
    });
  }

  get standing() { return this.cans.map((c) => c.standing); }
  get busy() { return !!this.flight || this.cans.some((c) => c.flying); }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 62 : 42;
    // Sur PC (paysage), la pancarte descend pour sortir de sous les bandeaux de l'interface ; téléphone inchangé
    this.board.position.y = aspect < 1 ? SIGN_Y.portrait : SIGN_Y.landscape;
    this.camera.updateProjectionMatrix();
  }

  /** Point visé (repère de la pyramide : x horizontal, y hauteur au-dessus du plateau) → écran (0–1). */
  project(x: number, y: number) {
    const v = new THREE.Vector3(x, PLATE.y + y, PLATE.z).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }
  /** Écran (0–1) → point visé sur le plan de la pyramide. */
  unproject(sx: number, sy: number) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(sx * 2 - 1, 1 - sy * 2), this.camera);
    const t = (PLATE.z - ray.ray.origin.z) / ray.ray.direction.z;
    const p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
    return { x: p.x, y: p.y - PLATE.y };
  }

  /* ---------- Code secret : le cochon qui explose et le forain qui paie ---------- */

  /** Le clic (coordonnées écran 0–1) touche-t-il le cochon secret ? */
  hitSecretPig(sx: number, sy: number): boolean {
    if (!this.secretPig.visible) return false;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(sx * 2 - 1, 1 - sy * 2), this.camera);
    return ray.intersectObject(this.pigHit, false).length > 0;
  }
  /** Cochon déjà explosé pendant cette partie : il n'est plus sur l'étagère. */
  setSecretUsed(used: boolean) {
    this.secretPig.visible = !used;
  }
  /** Boum : le cochon part en morceaux de peluche, puis le forain arrive et paie (onPay, quand il tend les billets). */
  explodePig(onPay: () => void) {
    const p = this.secretPig.getWorldPosition(new THREE.Vector3());
    this.secretPig.visible = false;
    const fluff = [0xf2a0b0, 0xe07f95, 0xffd0da, 0xffffff].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    for (let i = 0; i < 46; i++) {
      const r = 0.015 + Math.random() * 0.035;
      const m = new THREE.Mesh(i % 3 ? new THREE.SphereGeometry(r, 6, 5) : new THREE.BoxGeometry(r * 1.6, r * 1.6, r * 1.6), fluff[i % fluff.length]);
      m.position.copy(p);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, up = 1.2 + Math.random() * 2.4, out = 0.8 + Math.random() * 2.2;
      this.debris.push({ m, v: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out * 0.6 + 1.2), w: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9), life: 3 + Math.random() * 1.5 });
    }
    this.boomLight.position.copy(p);
    this.boomLight.intensity = 30;
    this.sfx('boom');
    setTimeout(() => this.forainEnters(onPay), 900);
  }
  private forainEnters(onPay: () => void) {
    const g = makeFigure(4242);
    // Tenue de forain : gilet rayé rouge et chapeau melon
    g.traverse((o) => { if (o instanceof THREE.Mesh && o.position.y > 0.9 && o.position.y < 1.5) o.material = new THREE.MeshStandardMaterial({ map: canvasTex(64, 64, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f1e4c8' : '#b3261e'; c.fillRect(0, i * 8, 64, 8); } }), roughness: 0.8 }); });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.6 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20), hatMat); brim.position.y = 1.78;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), hatMat); crown.position.y = 1.78;
    const mous = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), hatMat); mous.position.set(0, 1.63, 0.145);
    g.add(brim, crown, mous);
    // La liasse de billets dans la main
    const cash = new THREE.Group();
    const note = new THREE.MeshStandardMaterial({ map: canvasTex(64, 32, (c) => { c.fillStyle = '#5f8f4e'; c.fillRect(0, 0, 64, 32); c.fillStyle = '#cfe3b4'; c.fillRect(4, 4, 56, 24); c.fillStyle = '#3c5c30'; c.font = '800 18px sans-serif'; c.textAlign = 'center'; c.fillText('€', 32, 23); }), roughness: 0.7 });
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.1), note); b.position.y = i * 0.013; b.rotation.y = (Math.random() - 0.5) * 0.15; cash.add(b); }
    cash.position.set(0.28, 1.05, 0.18);
    g.add(cash);
    // Il se tient sous le projecteur de la pyramide : on assombrit ses matériaux pour qu'il ne soit pas surexposé
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = (o.material as THREE.MeshStandardMaterial).clone();
      m.color.multiplyScalar(0.38);
      o.material = m;
    });
    g.position.set(2.9, 0, -2.7);
    g.rotation.y = -Math.PI / 2;
    this.scene.add(g);
    this.forain = { g, cash, t: 0, paid: false, onPay };
  }
  private updateSecret(dt: number) {
    // Morceaux de peluche
    this.boomLight.intensity *= Math.exp(-dt * 6);
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.v.y -= 6 * dt;
      d.v.multiplyScalar(Math.exp(-dt * 0.8)); // la peluche freine dans l'air
      d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt;
      if (d.m.position.y < 0.02) { d.m.position.y = 0.02; d.v.set(d.v.x * 0.4, Math.abs(d.v.y) * 0.2, d.v.z * 0.4); }
      if (d.life <= 0) { this.scene.remove(d.m); d.m.geometry.dispose(); this.debris.splice(i, 1); }
    }
    // Le forain : il arrive, tend la liasse, parle, puis repart
    const f = this.forain;
    if (!f) return;
    f.t += dt;
    // Il vient se poser à côté de la pyramide, bien dans le champ (aussi sur téléphone)
    const spot = new THREE.Vector3(0.5, 0, -2.5);
    const exit = new THREE.Vector3(2.9, 0, -2.7);
    const g = f.g;
    const target = f.t < 5.2 ? spot : exit;
    const d = target.clone().sub(g.position);
    const dist = d.length();
    if (dist > 0.03) {
      g.position.addScaledVector(d.normalize(), Math.min(dist, 1.6 * dt));
      g.rotation.y = Math.atan2(d.x, d.z);
      g.position.y = Math.abs(Math.sin(f.t * 9)) * 0.04;
    } else if (f.t < 5.2) {
      // Face au joueur, il tend les billets
      g.rotation.y += (Math.atan2(-g.position.x, 0.55 - g.position.z) - g.rotation.y) * Math.min(1, dt * 6);
      g.position.y = 0;
      f.cash.position.z += (0.38 - f.cash.position.z) * Math.min(1, dt * 4);
      f.cash.position.y += (1.25 - f.cash.position.y) * Math.min(1, dt * 4); // il lève la liasse
      if (!f.paid && f.t > 1.6) { f.paid = true; this.sfx('win'); f.onPay(); }
    }
    if (f.t > 5.2) f.cash.visible = false; // empochée par le joueur
    if (f.t > 5.2 && dist < 0.1) { this.scene.remove(g); this.forain = null; }
  }

  /** Lance une balle vers (x, y) avec une puissance 0–1. `done` reçoit les boîtes tombées. */
  throw(x: number, y: number, power: number, done: (r: { hit: number | null; down: number[] }) => void) {
    const short = power < 0.35;
    const to = new THREE.Vector3(x, PLATE.y + y, PLATE.z + (short ? 1.4 : 0));
    if (short) to.y = PLATE.y - 0.3;
    this.flight = { from: new THREE.Vector3(0.28, 1.15, 0.2), to, t: 0, dur: 0.5 - power * 0.18, power, target: { x, y }, short, done };
    this.ball.visible = true;
    this.ballFall = null;
    this.sfx('whoosh');
  }

  update(dt: number) {
    this.clock += dt;
    this.bulbs.color.setScalar(2.8 + Math.sin(this.clock * 3) * 0.2);
    this.updateSecret(dt);
    // Vol de la balle : arc parabolique
    const f = this.flight;
    if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      const p = f.from.clone().lerp(f.to, k);
      p.y += Math.sin(k * Math.PI) * (0.35 - f.power * 0.15);
      this.ball.position.copy(p);
      this.ball.rotation.x -= dt * 20;
      if (k >= 1) {
        this.flight = null;
        const r = f.short ? { hit: null, down: [] } : resolveThrow(this.standing, f.target.x, f.target.y, f.power);
        for (const i of r.down) this.knock(i, f.target.x, f.power, i === r.hit);
        if (r.down.length) this.sfx('clang', r.down.length);
        // La balle rebondit ou continue sa course derrière
        this.ballFall = new THREE.Vector3(r.hit === null ? 0 : (Math.random() - 0.5), r.hit === null ? 0 : 1.2, r.hit === null ? -2.5 : 1.2);
        f.done(r);
      }
    } else if (this.ballFall && this.ball.visible) {
      this.ballFall.y -= 9.8 * dt;
      this.ball.position.addScaledVector(this.ballFall, dt);
      if (this.ball.position.y < -0.2 || this.ball.position.z < -4.2) this.ball.visible = false;
    }
    // Chute des boîtes
    for (const c of this.cans) {
      if (!c.flying) continue;
      c.v.y -= 9.8 * dt;
      const pos = c.mesh.position;
      pos.addScaledVector(c.v, dt);
      c.mesh.rotation.x += c.w.x * dt; c.mesh.rotation.y += c.w.y * dt; c.mesh.rotation.z += c.w.z * dt;
      const onPlate = Math.abs(pos.x) < PLATE.halfW && Math.abs(pos.z - PLATE.z) < PLATE.halfD;
      const ground = onPlate ? PLATE.y + CAN_R : CAN_R;
      if (pos.y < ground) {
        pos.y = ground;
        if (Math.abs(c.v.y) > 0.6) this.sfx('clang', 1, 0.35);
        c.v.y = -c.v.y * 0.35; c.v.x *= 0.7; c.v.z *= 0.7; c.w.multiplyScalar(0.6);
        // Couchée et presque immobile : elle roule un peu puis s'arrête
        if (Math.abs(c.v.y) < 0.4 && c.v.length() < 0.4) { c.flying = false; c.mesh.rotation.x = Math.PI / 2; }
      }
      if (pos.z < -4.15) { pos.z = -4.15; c.v.z = Math.abs(c.v.z) * 0.3; } // le rideau
      if (Math.abs(pos.x) > 2.1) { pos.x = Math.sign(pos.x) * 2.1; c.v.x *= -0.3; }
    }
  }

  private knock(i: number, hitX: number, power: number, direct: boolean) {
    const c = this.cans[i];
    c.standing = false; c.flying = true;
    const side = Math.sign(c.mesh.position.x - hitX) || (Math.random() - 0.5);
    const force = (direct ? 1 : 0.6) * (0.6 + power);
    c.v.set(side * (0.3 + Math.random() * 0.8) * force, (0.8 + Math.random() * 1.2) * force, -(1.2 + Math.random() * 1.6) * force);
    c.w.set(-(4 + Math.random() * 6), (Math.random() - 0.5) * 6, side * (2 + Math.random() * 5));
  }

  /* ---------- Bruitages ---------- */

  sfx(kind: 'whoosh' | 'clang' | 'win' | 'lose' | 'boom', count = 1, vol = 1) {
    try { if (localStorage.getItem(MUTE_KEY) === '1') return; } catch { /* défaut : son activé */ }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.audio ??= new AC());
    void ctx.resume();
    const t = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 0.45 * vol * getVolume(); out.connect(ctx.destination);
    const tone = (f: number, at: number, dur: number, v: number, type: OscillatorType = 'sine') => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.05);
    };
    if (kind === 'clang') {
      // Tôle : partiels inharmoniques, un « clong » par boîte
      for (let n = 0; n < Math.min(count, 6); n++) {
        const at = t + n * 0.06;
        const base = 520 + Math.random() * 260;
        for (const [r, v] of [[1, 0.25], [2.32, 0.15], [3.71, 0.1], [5.13, 0.06]] as const) tone(base * r, at, 0.35, v);
      }
    } else if (kind === 'whoosh') {
      const len = ctx.sampleRate * 0.3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.25);
      const g = ctx.createGain(); g.gain.value = 0.35;
      src.connect(bp).connect(g).connect(out); src.start(t);
    } else if (kind === 'boom') {
      // Explosion : bruit grave qui s'éteint + « pouf » de peluche
      const len = ctx.sampleRate * 1.2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1);
      const g = ctx.createGain(); g.gain.value = 1.1;
      src.connect(lp).connect(g).connect(out); src.start(t);
      tone(60, t, 0.8, 0.5);
      tone(1200, t + 0.05, 0.25, 0.12, 'triangle');
    } else if (kind === 'win') {
      [523, 659, 784, 1047].forEach((f, k) => tone(f, t + k * 0.11, 0.35, 0.2, 'triangle'));
    } else {
      [392, 370, 349, 262].forEach((f, k) => tone(f, t + k * 0.18, 0.4, 0.15, 'sawtooth'));
    }
  }
}
