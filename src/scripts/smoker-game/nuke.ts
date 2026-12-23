// La bombe atomique au fumé (récompense de 10 victoires d'affilée) : cinématique de fin de partie.
// Sirène, flash, boule de feu, champignon, onde de choc, la place brûle et la foule est soufflée.
// Seul le fumoir reste debout (marqué userData.nukeProof). Parodie, évidemment.
import * as THREE from 'three';
import { reducedMotion } from './motion';
import { Cloud } from './particles';

import { getVolume } from './volume';
const MUTE_KEY = 'dojo-muted';

interface Flung { o: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; at: number; done: boolean }
interface Burnt { m: THREE.MeshStandardMaterial; color: THREE.Color; dist: number }

export class Nuke {
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.1, 400);
  private t = 0;
  private gz: THREE.Vector3;
  private fireball: THREE.Mesh;
  private wave: THREE.Mesh;
  private skyTint: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private light: THREE.PointLight;
  private smoke: Cloud;
  private ash: Cloud;
  private puffs: { i: number; v: THREE.Vector3; life: number; max: number; size: number; kind: 'stem' | 'cap' | 'ash' }[] = [];
  private flung: Flung[] = [];
  private burnt: Burnt[] = [];
  private shake = 0;
  private flashed = false;
  private ended = false;
  private audio: AudioContext | null = null;

  constructor(
    scene: THREE.Scene,
    groundZero: THREE.Vector3,
    private onFlash: () => void,
    private onEnd: () => void,
  ) {
    this.gz = groundZero.clone();
    const dot = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
    })();
    this.smoke = new Cloud(420, dot);
    this.ash = new Cloud(260, dot);
    scene.add(this.smoke.mesh, this.ash.mesh);

    this.fireball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 4, 1.2), transparent: true, depthWrite: false }));
    this.fireball.position.copy(this.gz);
    this.fireball.scale.setScalar(0.01);
    scene.add(this.fireball);
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.4, 1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.wave.rotation.x = -Math.PI / 2;
    this.wave.position.set(this.gz.x, 0.15, this.gz.z);
    this.wave.visible = false;
    scene.add(this.wave);
    this.skyTint = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), new THREE.MeshBasicMaterial({ color: 0xff5a1e, transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false, fog: false }));
    scene.add(this.skyTint);
    this.light = new THREE.PointLight(0xffa050, 0, 120, 1.2);
    this.light.position.set(this.gz.x, 6, this.gz.z);
    scene.add(this.light);

    // Caméra à l'intérieur de la place (les maisons sont à ~27 m du centre)
    this.camera.position.set(this.gz.x + 3, 3, this.gz.z + 15);
    this.camera.lookAt(this.gz.x, 6, this.gz.z);

    // Ce qui va brûler, et ce qui va être soufflé
    const proof = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.nukeProof) return true; return false; };
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || proof(o)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial) || this.burnt.some((b) => b.m === m)) continue;
        o.geometry.computeBoundingSphere();
        const c = o.geometry.boundingSphere!.center.clone().applyMatrix4(o.matrixWorld);
        this.burnt.push({ m, color: m.color.clone(), dist: Math.hypot(c.x - this.gz.x, c.z - this.gz.z) });
      }
    });
    scene.traverse((o) => {
      if (!o.userData.dynamic && !o.userData.flingable) return;
      if (proof(o) || this.flung.some((f) => f.o === o)) return;
      const d = new THREE.Vector3(o.position.x - this.gz.x, 0, o.position.z - this.gz.z);
      const dist = d.length() || 1;
      d.normalize();
      this.flung.push({ o, at: 2 + dist / 16, done: false, v: d.multiplyScalar(14 + Math.random() * 10).setY(8 + Math.random() * 8), spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4) });
    });
    this.sound();
  }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  /* ---------- Son : sirène, puis déflagration ---------- */

  private sound() {
    let muted = false;
    try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* idem */ }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (muted || !AC) return;
    const ctx = new AC();
    this.audio = ctx;
    const t0 = ctx.currentTime + 0.05;
    const out = ctx.createGain(); out.gain.value = 0.5 * getVolume(); out.connect(ctx.destination);
    // Sirène
    const siren = ctx.createOscillator(); siren.type = 'sawtooth';
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t0); sg.gain.exponentialRampToValueAtTime(0.12, t0 + 0.3); sg.gain.setValueAtTime(0.12, t0 + 1.8); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 2);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    siren.frequency.setValueAtTime(420, t0);
    for (let i = 0; i < 4; i++) { siren.frequency.linearRampToValueAtTime(820, t0 + i * 0.5 + 0.25); siren.frequency.linearRampToValueAtTime(420, t0 + i * 0.5 + 0.5); }
    siren.connect(lp).connect(sg).connect(out); siren.start(t0); siren.stop(t0 + 2.1);
    // Déflagration : bruit grave très long + infrabasse
    const len = ctx.sampleRate * 7;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 1.5;
    const boom = ctx.createBufferSource(); boom.buffer = buf;
    const blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.setValueAtTime(1800, t0 + 2); blp.frequency.exponentialRampToValueAtTime(120, t0 + 5);
    const bg = ctx.createGain(); bg.gain.value = 1.4;
    boom.connect(blp).connect(bg).connect(out); boom.start(t0 + 2);
    const sub = ctx.createOscillator(); sub.frequency.setValueAtTime(60, t0 + 2); sub.frequency.exponentialRampToValueAtTime(24, t0 + 6);
    const subg = ctx.createGain(); subg.gain.setValueAtTime(0.0001, t0 + 2); subg.gain.exponentialRampToValueAtTime(0.9, t0 + 2.05); subg.gain.exponentialRampToValueAtTime(0.0001, t0 + 7);
    sub.connect(subg).connect(out); sub.start(t0 + 2); sub.stop(t0 + 7.2);
  }

  /* ---------- Particules ---------- */

  private spawn(kind: 'stem' | 'cap' | 'ash') {
    const cloud = kind === 'ash' ? this.ash : this.smoke;
    const i = cloud.items.findIndex((p) => !p.visible);
    if (i < 0) return;
    const p = cloud.items[i];
    p.visible = true;
    const a = Math.random() * Math.PI * 2;
    if (kind === 'stem') {
      const r = Math.random() * 2.2;
      p.position.set(this.gz.x + Math.cos(a) * r, 0.5 + Math.random() * 2, this.gz.z + Math.sin(a) * r);
      this.puffs.push({ i, kind, v: new THREE.Vector3(Math.cos(a) * 0.3, 6 + Math.random() * 3, Math.sin(a) * 0.3), life: 0, max: 3.5 + Math.random(), size: 2.5 + Math.random() * 2 });
    } else if (kind === 'cap') {
      const r = 2 + Math.random() * 3;
      p.position.set(this.gz.x + Math.cos(a) * r, 14 + Math.random() * 4, this.gz.z + Math.sin(a) * r);
      this.puffs.push({ i, kind, v: new THREE.Vector3(Math.cos(a) * 4, 2.5 + Math.random() * 1.5, Math.sin(a) * 4), life: 0, max: 5 + Math.random() * 2, size: 4 + Math.random() * 3 });
    } else {
      p.position.set(this.gz.x + (Math.random() - 0.5) * 60, 18 + Math.random() * 10, this.gz.z + (Math.random() - 0.5) * 50);
      this.puffs.push({ i, kind, v: new THREE.Vector3((Math.random() - 0.5) * 0.8, -1 - Math.random(), (Math.random() - 0.5) * 0.8), life: 0, max: 8, size: 0.15 + Math.random() * 0.15 });
    }
  }

  /* ---------- Chronologie ---------- */

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    // 0–2 s : sirène, le ciel tremble, la caméra s'élève
    if (t < 2) {
      this.skyTint.material.opacity = (Math.sin(t * 12) * 0.5 + 0.5) * 0.08;
      this.camera.position.y = 3 + t * 1.2;
    }
    // 2 s : flash et boule de feu
    if (t >= 2 && !this.flashed) { this.flashed = true; this.onFlash(); this.wave.visible = true; this.shake = 1.2; }
    if (t >= 2) {
      const k = t - 2;
      // Boule de feu qui gonfle puis monte en devenant la tête du champignon
      const s = Math.min(7, 1 + k * 9);
      this.fireball.scale.set(s, s * 0.85, s);
      this.fireball.position.y = Math.min(17, 2 + k * 4.5);
      const fm = this.fireball.material as THREE.MeshBasicMaterial;
      fm.color.setRGB(8 * Math.max(0.15, 1 - k / 4), 4 * Math.max(0.1, 1 - k / 3.5), 1.2 * Math.max(0.05, 1 - k / 2));
      fm.opacity = Math.max(0, 1 - Math.max(0, k - 3) / 2);
      this.light.intensity = Math.max(0, 900 * (1 - k / 5));
      // Onde de choc au sol
      const R = k * 18;
      this.wave.scale.setScalar(R);
      (this.wave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k / 2.6);
      // La place brûle à mesure que l'onde passe
      for (const b of this.burnt) {
        const hit = Math.min(1, Math.max(0, (R - b.dist) / 6));
        if (hit <= 0) continue;
        b.m.color.copy(b.color).lerp(new THREE.Color(0x120c08), hit * 0.92);
        b.m.emissive.setRGB(1.6, 0.5, 0.1);
        b.m.emissiveIntensity = hit * Math.max(0, 1 - (k - b.dist / 18) / 3) * 0.9;
      }
      // La foule et les petits objets sont soufflés
      for (const f of this.flung) {
        if (f.done || t < f.at) continue;
        f.v.y -= 14 * dt;
        f.o.position.addScaledVector(f.v, dt);
        f.o.rotation.x += f.spin.x * dt; f.o.rotation.y += f.spin.y * dt; f.o.rotation.z += f.spin.z * dt;
        if (f.o.position.y < -2) { f.done = true; f.o.visible = false; }
      }
      // Fumée : la colonne, puis le chapeau du champignon, puis les cendres
      if (k < 3.5) for (let i = 0; i < 6; i++) this.spawn('stem');
      if (k > 0.8 && k < 4.5) for (let i = 0; i < 5; i++) this.spawn('cap');
      if (k > 2) for (let i = 0; i < 3; i++) this.spawn('ash');
      this.skyTint.material.opacity = Math.min(0.55, k * 0.15);
      // La caméra recule lentement pour tout embrasser
      if (this.camera.position.z < this.gz.z + 21) this.camera.position.z += dt * 1.2;
      if (this.camera.position.y < 9) this.camera.position.y += dt * 0.6;
    }
    // Particules
    for (const p of this.puffs) {
      const cloud = p.kind === 'ash' ? this.ash : this.smoke;
      const it = cloud.items[p.i];
      p.life += dt;
      if (p.life >= p.max) { it.visible = false; continue; }
      const f = p.life / p.max;
      p.v.multiplyScalar(Math.exp(-dt * (p.kind === 'ash' ? 0.1 : 0.6)));
      it.position.addScaledVector(p.v, dt);
      const size = p.size * (p.kind === 'ash' ? 1 : 1 + f * 2.2);
      it.scale.setScalar(size);
      const heat = Math.max(0, 1 - this.t / 5.5 - f * 0.5);
      if (p.kind === 'ash') it.color.setRGB(0.25, 0.22, 0.2);
      else it.color.setRGB(0.35 + heat * 3, 0.3 + heat * 1.4, 0.27 + heat * 0.3);
      it.opacity = (p.kind === 'ash' ? 0.8 : 0.75) * Math.min(1, f * 5) * (1 - f);
    }
    this.puffs = this.puffs.filter((p) => p.life < p.max);
    this.smoke.sync();
    this.ash.sync();

    // Secousses
    this.shake = reducedMotion() ? 0 : this.shake * Math.exp(-dt * 1.6);
    const sh = this.shake;
    this.camera.lookAt(this.gz.x + (Math.random() - 0.5) * sh, Math.min(13, 6 + this.t * 1.2) + (Math.random() - 0.5) * sh, this.gz.z);

    if (t > 9 && !this.ended) { this.ended = true; void this.audio?.close(); this.onEnd(); }
  }
}
