// Musique et bruitages du dojo, synthétisés en WebAudio (aucun fichier son).
// L'horloge audio sert aussi d'horloge au jeu de rythme : les notes tombent pile sur le tempo.
//
// La musique : une épopée en la mineur (la – fa – do – sol), qui monte en puissance mesure après mesure :
//   mesure 0      décompte : taikos sur chaque temps + montée de souffle jusqu'au premier temps
//   dès 1         taikos de guerre (rythme pointé), shaker, ostinato de cordes en croches
//   dès 2         basse
//   dès 3         chœur (« aah ») qui tient les accords
//   dès 5         cuivres en accents syncopés
//   dès 7         mélodie héroïque
//   toutes les 4  cymbale au début de la phrase, roulement de toms à la fin
import type { Judgement } from './dojo-lessons';
import type { Sfx } from './dojo';

import { getVolume, onVolume } from './volume';
const MUTE_KEY = 'dojo-muted';

/** Accords (fondamentale, tierce, quinte) : la mineur, fa, do, sol. */
const CHORDS = [
  [110, 130.81, 164.81],
  [87.31, 110, 130.81],
  [130.81, 164.81, 196],
  [98, 123.47, 146.83],
];
/** Mélodie héroïque (en multiples de la fondamentale de l'accord), une note par temps fort. */
const THEME = [
  [2, 2.4, 3, 2.67], [3, 2.67, 2.4, 2], [2, 2.4, 3, 4], [3, 2.67, 2.5, 2],
];

export class DojoAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private verb!: GainNode;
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
    onVolume(() => { if (this.ctx) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05); });
  }

  /** Niveau du bus principal : coupé, ou 0,6 × volume général. */
  private level() { return this.muted ? 0 : 0.6 * getVolume(); }

  private ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.level();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    // Réverbération (grande salle) : réponse impulsionnelle générée, ~2,8 s
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    this.verb = ctx.createGain();
    this.verb.gain.value = 0.32;
    this.verb.connect(conv).connect(this.music);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  /** Prépare la carte son (à appeler sur un geste du joueur) pour jouer des bruitages hors morceau. */
  warm() { const ctx = this.ensure(); if (ctx) void ctx.resume(); }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* idem */ }
    if (this.ctx) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05);
  }

  /**
   * Démarre le morceau. Le temps 0 du jeu est un peu dans le futur pour laisser le son s'installer.
   * `withSong = false` : l'horloge tourne (elle cale les notes) mais sans la musique générée
   * (combats sur la place : c'est la musique de bagarre de l'ambiance qui joue).
   */
  start(bpm: number, withSong = true) {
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
    if (!withSong) return;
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
      setTimeout(() => { if (!this.running) void ctx.suspend(); }, (fade + 3) * 1000);
    }
  }

  /* ---------- Le morceau ---------- */

  private schedule() {
    const ctx = this.ctx!;
    const dur = 60 / this.bpm / 4; // une double croche
    while (this.nextStep < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextStep, dur);
      this.nextStep += dur;
      this.step++;
    }
  }

  private playStep(i: number, when: number, sixteenth: number) {
    const bar = Math.floor(i / 16), s = i % 16;
    const beat = sixteenth * 4;

    // Mesure 0 : décompte (un taiko par temps) et souffle qui monte vers le premier temps
    if (bar === 0) {
      if (s % 4 === 0) this.taiko(when, 0.5 + s / 24);
      if (s === 0) this.riser(when, beat * 4);
      return;
    }
    const chord = CHORDS[(bar - 1) % 4];
    const root = chord[0];
    const phraseStart = (bar - 1) % 4 === 0;
    const phraseEnd = (bar - 1) % 4 === 3;

    // Percussions : taikos de guerre sur un rythme pointé, frappes sèches sur 2 et 4
    if ([0, 3, 6, 8, 11, 14].includes(s)) this.taiko(when, s === 0 ? 1 : s === 8 ? 0.85 : 0.6);
    if (s === 4 || s === 12) this.snare(when);
    this.shaker(when, s % 4 === 2 ? 0.22 : 0.1);
    if (s === 0 && phraseStart) this.crash(when);
    if (phraseEnd && s >= 12) this.tom(when, 200 - (s - 12) * 28, 0.55 + (s - 12) * 0.1); // roulement qui descend

    // Ostinato de cordes en croches : fondamentale, quinte, octave…
    if (s % 2 === 0) {
      const pat = [1, 1, 1.5, 1, 2, 1, 1.5, 1.335];
      this.string(when, root * 2 * pat[s / 2], sixteenth * 1.8, 0.07 + Math.min(0.03, bar * 0.004));
    }
    // Basse
    if (bar >= 2 && (s === 0 || s === 8)) this.bass(when, root / 2, beat * 2);
    // Chœur
    if (bar >= 3 && s === 0) this.choir(when, chord, beat * 4);
    // Cuivres en accents syncopés
    if (bar >= 5 && (s === 0 || s === 10)) this.brass(when, chord, s === 0 ? beat * 0.9 : beat * 0.5);
    // Mélodie héroïque
    if (bar >= 7 && s % 4 === 0) {
      const m = THEME[(bar - 1) % 4][s / 4];
      this.lead(when, root * m, beat * 0.95);
    }
  }

  /* ---------- Instruments ---------- */

  private env(g: GainNode, when: number, peak: number, decay: number, attack = 0.002) {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  }
  private osc(type: OscillatorType, f: number, when: number, dur: number, out: AudioNode, detune = 0) {
    const o = this.ctx!.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, when); o.detune.value = detune;
    o.connect(out); o.start(when); o.stop(when + dur + 0.1);
    return o;
  }
  private noiseSrc(when: number, dur: number, out: AudioNode) {
    const n = this.ctx!.createBufferSource();
    n.buffer = this.noise; n.loop = dur > 0.9; n.connect(out); n.start(when, Math.random() * 0.5); n.stop(when + dur + 0.05);
    return n;
  }
  private filt(type: BiquadFilterType, f: number, q: number, out: AudioNode) {
    const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b;
  }
  /** Sortie sèche + envoi vers la réverbération. */
  private bus(send: number) {
    const g = this.ctx!.createGain();
    g.connect(this.music);
    if (send > 0) { const s = this.ctx!.createGain(); s.gain.value = send; g.connect(s).connect(this.verb); }
    return g;
  }
  private gainTo(out: AudioNode) { const g = this.ctx!.createGain(); g.connect(out); return g; }

  /** Gros tambour japonais : corps grave + attaque de peau. */
  private taiko(when: number, v: number) {
    const out = this.bus(0.35);
    const g = this.gainTo(out); this.env(g, when, 1.0 * v, 0.55);
    const o = this.osc('sine', 92, when, 0.6, g); o.frequency.exponentialRampToValueAtTime(48, when + 0.35);
    const g2 = this.gainTo(out); this.env(g2, when, 0.5 * v, 0.09);
    this.noiseSrc(when, 0.12, this.filt('lowpass', 900, 0.7, g2));
  }
  private snare(when: number) {
    const out = this.bus(0.45);
    const g = this.gainTo(out); this.env(g, when, 0.32, 0.18);
    this.noiseSrc(when, 0.22, this.filt('bandpass', 1500, 0.7, g));
    const g2 = this.gainTo(out); this.env(g2, when, 0.22, 0.08);
    this.osc('triangle', 190, when, 0.1, g2);
  }
  private shaker(when: number, v: number) {
    const g = this.gainTo(this.bus(0.1)); this.env(g, when, v * 0.3, 0.05, 0.006);
    this.noiseSrc(when, 0.07, this.filt('highpass', 6500, 0.7, g));
  }
  private tom(when: number, f: number, v: number) {
    const g = this.gainTo(this.bus(0.35)); this.env(g, when, 0.7 * v, 0.32);
    const o = this.osc('sine', f, when, 0.35, g); o.frequency.exponentialRampToValueAtTime(f * 0.55, when + 0.3);
  }
  private crash(when: number) {
    const g = this.gainTo(this.bus(0.4)); this.env(g, when, 0.16, 1.8, 0.004);
    this.noiseSrc(when, 2, this.filt('highpass', 4500, 0.5, g));
  }
  /** Souffle qui monte (avant le premier temps). */
  private riser(when: number, dur: number) {
    const g = this.gainTo(this.bus(0.5));
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.18, when + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.05);
    const f = this.filt('bandpass', 300, 1.2, g);
    f.frequency.setValueAtTime(300, when);
    f.frequency.exponentialRampToValueAtTime(5000, when + dur);
    this.noiseSrc(when, dur + 0.1, f);
  }
  /** Cordes pincées/attaquées (ostinato). */
  private string(when: number, f: number, dur: number, v: number) {
    const g = this.gainTo(this.bus(0.25)); this.env(g, when, v, dur, 0.006);
    const lp = this.filt('lowpass', 2200, 1.5, g);
    lp.frequency.setValueAtTime(3200, when); lp.frequency.exponentialRampToValueAtTime(900, when + dur);
    this.osc('sawtooth', f, when, dur, lp, -6);
    this.osc('sawtooth', f, when, dur, lp, 6);
  }
  private bass(when: number, f: number, dur: number) {
    const g = this.gainTo(this.bus(0.1)); this.env(g, when, 0.3, dur, 0.02);
    const lp = this.filt('lowpass', 320, 1.5, g);
    this.osc('sawtooth', f, when, dur, lp);
    this.osc('sine', f / 2, when, dur, g);
  }
  /** Chœur « aah » : scies désaccordées, attaque lente, filtre en voyelle. */
  private choir(when: number, chord: number[], dur: number) {
    const out = this.bus(0.7);
    const g = this.gainTo(out);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.06, when + dur * 0.3);
    g.gain.setValueAtTime(0.06, when + dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur * 1.1);
    const f1 = this.filt('bandpass', 750, 3, g), f2 = this.filt('bandpass', 1200, 4, g);
    for (const n of chord) for (const det of [-9, 0, 9]) {
      this.osc('sawtooth', n * 2, when, dur * 1.1, f1, det);
      this.osc('sawtooth', n * 2, when, dur * 1.1, f2, det + 3);
    }
  }
  /** Cuivres : accord en scies, filtre qui s'ouvre d'un coup puis se referme. */
  private brass(when: number, chord: number[], dur: number) {
    const g = this.gainTo(this.bus(0.45)); this.env(g, when, 0.11, dur, 0.02);
    const lp = this.filt('lowpass', 600, 2, g);
    lp.frequency.setValueAtTime(500, when);
    lp.frequency.exponentialRampToValueAtTime(3200, when + 0.06);
    lp.frequency.exponentialRampToValueAtTime(900, when + dur);
    for (const n of chord) { this.osc('sawtooth', n * 2, when, dur, lp, -7); this.osc('sawtooth', n * 2, when, dur, lp, 7); }
  }
  /** Mélodie héroïque, avec vibrato. */
  private lead(when: number, f: number, dur: number) {
    const ctx = this.ctx!;
    const g = this.gainTo(this.bus(0.55)); this.env(g, when, 0.075, dur, 0.03);
    const lp = this.filt('lowpass', 2600, 1, g);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.5;
    const depth = ctx.createGain(); depth.gain.value = f * 0.008;
    vib.connect(depth);
    for (const [type, det] of [['sawtooth', -5], ['square', 5]] as const) {
      const o = this.osc(type, f, when, dur, lp, det);
      depth.connect(o.frequency);
    }
    vib.start(when); vib.stop(when + dur + 0.1);
  }

  /* ---------- Bruitages ---------- */

  /** Son de validation d'une note. */
  judge(j: Judgement) {
    const ctx = this.ctx; if (!ctx || j === 'miss') return;
    const t = ctx.currentTime;
    const g = this.gainTo(this.master); this.env(g, t, j === 'perfect' ? 0.3 : 0.2, 0.07);
    this.osc('sine', j === 'perfect' ? 2093 : j === 'good' ? 1568 : 1175, t, 0.1, g);
    const g2 = this.gainTo(this.master); this.env(g2, t, 0.18, 0.03);
    this.noiseSrc(t, 0.05, this.filt('highpass', 5000, 0.7, g2));
  }

  sfx(k: Sfx) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    switch (k) {
      case 'strike': case 'heavy': {
        const heavy = k === 'heavy';
        const g = this.gainTo(this.master); this.env(g, t, heavy ? 0.9 : 0.6, heavy ? 0.22 : 0.12);
        const o = this.osc('sine', heavy ? 110 : 150, t, 0.3, g); o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
        const g2 = this.gainTo(this.master); this.env(g2, t, heavy ? 0.5 : 0.35, heavy ? 0.12 : 0.07);
        this.noiseSrc(t, 0.15, this.filt('lowpass', heavy ? 1400 : 2200, 0.8, g2));
        break;
      }
      case 'slam': {
        const g = this.gainTo(this.master); this.env(g, t, 1, 0.45);
        const o = this.osc('sine', 80, t, 0.5, g); o.frequency.exponentialRampToValueAtTime(32, t + 0.4);
        const g2 = this.gainTo(this.master); this.env(g2, t, 0.45, 0.3);
        this.noiseSrc(t, 0.35, this.filt('lowpass', 700, 0.7, g2));
        break;
      }
      case 'tap': {
        for (const d of [0, 0.09]) {
          const g = this.gainTo(this.master); this.env(g, t + d, 0.3, 0.05);
          this.noiseSrc(t + d, 0.06, this.filt('bandpass', 1200, 1.2, g));
        }
        break;
      }
      case 'whoosh': {
        const g = this.gainTo(this.master); this.env(g, t, 0.25, 0.22, 0.04);
        const f = this.filt('bandpass', 400, 1.5, g);
        f.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
        this.noiseSrc(t, 0.3, f);
        break;
      }
      case 'gong': {
        const out = this.bus(0.6);
        for (const [r, v] of [[1, 0.35], [2.76, 0.18], [5.4, 0.1], [1.5, 0.12]] as const) {
          const g = this.gainTo(out); this.env(g, t, v, 2.8, 0.005);
          this.osc('sine', 98 * r, t, 3, g);
        }
        break;
      }
    }
  }
}
