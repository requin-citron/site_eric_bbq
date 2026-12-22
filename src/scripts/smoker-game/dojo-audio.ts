// Musique et bruitages du dojo, synthétisés en WebAudio (aucun fichier son).
// L'horloge audio sert aussi d'horloge au jeu de rythme : les notes tombent pile sur le tempo.
import type { Judgement } from './dojo-lessons';
import type { Sfx } from './dojo';

const MUTE_KEY = 'dojo-muted';

export class DojoAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private t0 = 0;
  private bpm = 100;
  private timer = 0;
  private nextStep = 0;
  private step = 0;
  private fallback = 0;
  private running = false;
  muted = false;

  constructor() {
    try { this.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* sans importance */ }
  }

  private ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* idem */ }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.05);
  }

  /** Démarre le morceau. Le temps 0 du jeu est un peu dans le futur pour laisser le son s'installer. */
  start(bpm: number) {
    this.bpm = bpm;
    const ctx = this.ensure();
    this.running = true;
    if (!ctx) { this.fallback = performance.now() + 150; return; }
    void ctx.resume();
    this.t0 = ctx.currentTime + 0.15;
    this.nextStep = this.t0;
    this.step = 0;
    this.music.gain.cancelScheduledValues(ctx.currentTime);
    this.music.gain.setValueAtTime(0.9, ctx.currentTime);
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  /** Temps du morceau, en secondes (négatif avant le départ). */
  time() {
    if (this.ctx && this.running) return this.ctx.currentTime - this.t0;
    return (performance.now() - this.fallback) / 1000;
  }

  stop(fade = 0.8) {
    this.running = false;
    clearInterval(this.timer);
    if (this.ctx) {
      this.music.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 4);
      // Une fois le son éteint, on met la carte son en veille (rien ne tourne hors des cours)
      const ctx = this.ctx;
      setTimeout(() => { if (!this.running) void ctx.suspend(); }, (fade + 2.5) * 1000);
    }
  }

  /* ---------- Morceau : percussions taiko + basse + petite mélodie pentatonique ---------- */

  private schedule() {
    const ctx = this.ctx!;
    const dur = 60 / this.bpm / 4; // une double croche
    while (this.nextStep < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextStep);
      this.nextStep += dur;
      this.step++;
    }
  }

  private playStep(i: number, when: number) {
    const bar = Math.floor(i / 16), s = i % 16;
    const intro = bar === 0;
    // Décompte : un clave sur chaque temps de la première mesure
    if (intro) { if (s % 4 === 0) this.clave(when, s === 12 ? 1 : 0.6); if (s % 2 === 0) this.hat(when, 0.15); return; }
    const roots = [55, 43.65, 65.41, 49]; // la, fa, do, sol (graves)
    const root = roots[(bar - 1) % 4];
    if (s === 0 || s === 8 || s === 10) this.kick(when, s === 0 ? 1 : 0.8);
    if (s === 4 || s === 12) this.snare(when);
    if (s % 2 === 0) this.hat(when, s % 4 === 2 ? 0.32 : 0.18);
    if (s === 14 && bar % 2 === 0) this.tom(when, 120);
    if (s === 15 && bar % 4 === 3) this.tom(when, 90);
    if (s === 0 || s === 6 || s === 8 || s === 14) this.bass(when, root * (s === 14 ? 1.5 : 1), 60 / this.bpm * 0.9);
    // Mélodie : pentatonique mineure, deux mesures sur quatre
    if (bar % 4 >= 2 && s % 4 === 2) {
      const scale = [220, 261.6, 293.7, 329.6, 392, 440];
      const n = scale[(i * 7 + bar * 3) % scale.length];
      this.pluck(when, n, 0.12);
    }
  }

  private env(g: GainNode, when: number, peak: number, decay: number, attack = 0.002) {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  }
  private osc(type: OscillatorType, f: number, when: number, dur: number, out: AudioNode) {
    const o = this.ctx!.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, when);
    o.connect(out); o.start(when); o.stop(when + dur + 0.05);
    return o;
  }
  private noiseSrc(when: number, dur: number, out: AudioNode) {
    const n = this.ctx!.createBufferSource();
    n.buffer = this.noise; n.connect(out); n.start(when, Math.random() * 0.5); n.stop(when + dur + 0.05);
    return n;
  }
  private filt(type: BiquadFilterType, f: number, q = 1, out: AudioNode = this.music) {
    const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b;
  }
  private gain(out: AudioNode) { const g = this.ctx!.createGain(); g.connect(out); return g; }

  private kick(when: number, v: number) {
    const g = this.gain(this.music); this.env(g, when, 0.9 * v, 0.35);
    const o = this.osc('sine', 140, when, 0.4, g); o.frequency.exponentialRampToValueAtTime(45, when + 0.25);
  }
  private snare(when: number) {
    const g = this.gain(this.music); this.env(g, when, 0.35, 0.16);
    this.noiseSrc(when, 0.2, this.filtTo('bandpass', 1800, 0.8, g));
    const g2 = this.gain(this.music); this.env(g2, when, 0.25, 0.1);
    this.osc('triangle', 210, when, 0.12, g2);
  }
  private hat(when: number, v: number) {
    const g = this.gain(this.music); this.env(g, when, v * 0.35, 0.04);
    this.noiseSrc(when, 0.06, this.filtTo('highpass', 7500, 0.7, g));
  }
  private tom(when: number, f: number) {
    const g = this.gain(this.music); this.env(g, when, 0.6, 0.3);
    const o = this.osc('sine', f, when, 0.35, g); o.frequency.exponentialRampToValueAtTime(f * 0.6, when + 0.3);
  }
  private clave(when: number, v: number) {
    const g = this.gain(this.music); this.env(g, when, 0.35 * v, 0.06);
    this.osc('square', 1800, when, 0.08, this.filtTo('bandpass', 2400, 4, g));
  }
  private bass(when: number, f: number, dur: number) {
    const g = this.gain(this.music); this.env(g, when, 0.28, dur, 0.01);
    this.osc('sawtooth', f, when, dur, this.filtTo('lowpass', 420, 2, g));
  }
  private pluck(when: number, f: number, v: number) {
    const g = this.gain(this.music); this.env(g, when, v, 0.35);
    const lp = this.filtTo('lowpass', 2600, 1, g);
    this.osc('square', f, when, 0.4, lp);
    this.osc('triangle', f * 2, when, 0.3, lp);
  }
  private filtTo(type: BiquadFilterType, f: number, q: number, out: AudioNode) { return this.filt(type, f, q, out); }

  /* ---------- Bruitages ---------- */

  /** Son de validation d'une note. */
  judge(j: Judgement) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    if (j === 'miss') return;
    const g = this.gain(this.master); this.env(g, t, j === 'perfect' ? 0.3 : 0.2, 0.07);
    this.osc('sine', j === 'perfect' ? 2093 : j === 'good' ? 1568 : 1175, t, 0.1, g);
    const g2 = this.gain(this.master); this.env(g2, t, 0.18, 0.03);
    this.noiseSrc(t, 0.05, this.filtTo('highpass', 5000, 0.7, g2));
  }

  sfx(k: Sfx) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    switch (k) {
      case 'strike': case 'heavy': {
        const heavy = k === 'heavy';
        const g = this.gain(this.master); this.env(g, t, heavy ? 0.9 : 0.6, heavy ? 0.22 : 0.12);
        const o = this.osc('sine', heavy ? 110 : 150, t, 0.3, g); o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
        const g2 = this.gain(this.master); this.env(g2, t, heavy ? 0.5 : 0.35, heavy ? 0.12 : 0.07);
        this.noiseSrc(t, 0.15, this.filtTo('lowpass', heavy ? 1400 : 2200, 0.8, g2));
        break;
      }
      case 'slam': {
        const g = this.gain(this.master); this.env(g, t, 1, 0.45);
        const o = this.osc('sine', 80, t, 0.5, g); o.frequency.exponentialRampToValueAtTime(32, t + 0.4);
        const g2 = this.gain(this.master); this.env(g2, t, 0.45, 0.3);
        this.noiseSrc(t, 0.35, this.filtTo('lowpass', 700, 0.7, g2));
        break;
      }
      case 'tap': {
        for (const d of [0, 0.09]) {
          const g = this.gain(this.master); this.env(g, t + d, 0.3, 0.05);
          this.noiseSrc(t + d, 0.06, this.filtTo('bandpass', 1200, 1.2, g));
        }
        break;
      }
      case 'whoosh': {
        const g = this.gain(this.master); this.env(g, t, 0.25, 0.22, 0.04);
        const f = this.filtTo('bandpass', 400, 1.5, g);
        f.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
        this.noiseSrc(t, 0.3, f);
        break;
      }
      case 'gong': {
        for (const [r, v] of [[1, 0.35], [2.76, 0.18], [5.4, 0.1], [1.5, 0.12]] as const) {
          const g = this.gain(this.master); this.env(g, t, v, 2.8, 0.005);
          this.osc('sine', 98 * r, t, 3, g);
        }
        break;
      }
    }
  }
}
