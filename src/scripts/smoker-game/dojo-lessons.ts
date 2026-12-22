// Les cours du dojo façon jeu de rythme : une « partition » de notes calées sur le tempo.
// Logique pure (sans rendu ni son), testée dans tests/dojo.test.ts.
import type { CombatId } from './game';

/* ---------- Techniques ---------- */

/** Animations disponibles (voir dojo-clips.ts). */
export type Clip =
  | 'jab' | 'cross' | 'middleKick' | 'teep' | 'clinchKnee' | 'elbow' | 'highKick'
  | 'grip' | 'sleeve' | 'footSweep' | 'doubleLeg' | 'hipThrow' | 'rearChoke' | 'armbar'
  | 'sprawl' | 'groundPound' | 'superman';
/** light : rapide (enchaînements) · heavy : il faut de la place · hold : note à maintenir · finisher : la dernière. */
export type Weight = 'light' | 'heavy' | 'hold' | 'finisher';
export interface Move { name: string; clip: Clip; weight: Weight; long?: boolean }

export const MOVES: Record<CombatId, Move[]> = {
  muay: [
    { name: 'Jab', clip: 'jab', weight: 'light' },
    { name: 'Cross', clip: 'cross', weight: 'light' },
    { name: 'Teep', clip: 'teep', weight: 'heavy' },
    { name: 'Middle kick', clip: 'middleKick', weight: 'heavy' },
    { name: 'Coude', clip: 'elbow', weight: 'heavy' },
    { name: 'Clinch et genoux', clip: 'clinchKnee', weight: 'hold' },
    { name: 'High kick', clip: 'highKick', weight: 'finisher' },
  ],
  bjj: [
    { name: 'Saisie du col', clip: 'grip', weight: 'light' },
    { name: 'Contrôle de manche', clip: 'sleeve', weight: 'light' },
    { name: 'Balayage', clip: 'footSweep', weight: 'heavy', long: true },
    { name: 'Double leg', clip: 'doubleLeg', weight: 'heavy', long: true },
    { name: 'Projection de hanche', clip: 'hipThrow', weight: 'heavy', long: true },
    { name: 'Étranglement arrière', clip: 'rearChoke', weight: 'hold' },
    { name: 'Clé de bras', clip: 'armbar', weight: 'finisher' },
  ],
  mma: [
    { name: 'Jab', clip: 'jab', weight: 'light' },
    { name: 'Cross', clip: 'cross', weight: 'light' },
    { name: 'Middle kick', clip: 'middleKick', weight: 'heavy' },
    { name: 'Double leg', clip: 'doubleLeg', weight: 'heavy', long: true },
    { name: 'Sprawl', clip: 'sprawl', weight: 'heavy', long: true },
    { name: 'Ground & pound', clip: 'groundPound', weight: 'hold' },
    { name: 'Superman punch', clip: 'superman', weight: 'finisher' },
  ],
};

/* ---------- Touches ---------- */

export type Key = 'left' | 'up' | 'right' | 'down';
export const KEYS: Key[] = ['left', 'up', 'right', 'down'];
export const KEY_GLYPH: Record<Key, string> = { left: '←', up: '↑', right: '→', down: '↓' };

/**
 * Touche physique → direction. On lit `code` (position de la touche) : WASD en QWERTY,
 * ZQSD en AZERTY et les flèches fonctionnent tous.
 */
export function keyFromCode(code: string): Key | null {
  switch (code) {
    case 'ArrowLeft': case 'KeyA': return 'left';
    case 'ArrowUp': case 'KeyW': return 'up';
    case 'ArrowRight': case 'KeyD': return 'right';
    case 'ArrowDown': case 'KeyS': return 'down';
    default: return null;
  }
}

/* ---------- Partition ---------- */

export type Judgement = 'perfect' | 'good' | 'ok' | 'miss';
export interface Note {
  i: number;
  time: number;   // secondes depuis le début du morceau : instant où il faut frapper
  end: number;    // fin (= time, sauf note à maintenir)
  beat: number;
  key: Key;
  x: number;      // position dans l'aire de jeu, 0–1 (voir PLAYFIELD)
  y: number;
  move: Move;
  kind: 'tap' | 'hold' | 'finisher';
  combo: number;  // numéro affiché dans le cercle (repart à 1 à chaque série)
}
export interface Chart {
  id: CombatId;
  level: number;
  bpm: number;
  beat: number;      // durée d'un temps (s)
  approach: number;  // temps d'apparition avant la frappe (s)
  radius: number;    // rayon des cercles, en part de la hauteur de l'aire de jeu
  windows: { perfect: number; good: number; ok: number }; // tolérances (± s)
  leadIn: number;    // décompte avant la première note (s)
  notes: Note[];
  duration: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/**
 * Aire de jeu façon osu : un rectangle 4:3 (retourné en 3:4 sur un écran en portrait).
 * Les distances sont mesurées en hauteurs d'aire de jeu, donc valables sur tous les écrans.
 */
export const PLAYFIELD = { aspect: 4 / 3, x0: 0.07, x1: 0.93, y0: 0.1, y1: 0.9 };
/** @deprecated nom historique */
export const BOUNDS = PLAYFIELD;
/** Distance entre deux points de l'aire de jeu, en hauteurs d'aire. */
export const pfDist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * PLAYFIELD.aspect, a.y - b.y);
/** Écart minimal entre deux cercles visibles en même temps (en rayons) : jamais de chevauchement. */
export const MIN_GAP_RADII = 2.35;

/** Paramètres de difficulté selon le niveau (0 = premier cours, 4 = dernier). */
export function difficulty(level: number) {
  const L = clamp(level, 0, 4);
  return {
    bpm: Math.round(92 + 6.5 * L),
    approach: Math.max(0.8, 1.25 - 0.11 * L),
    radius: Math.max(0.062, 0.088 - 0.0065 * L),
    windows: { perfect: 0.075 - 0.004 * L, good: 0.135 - 0.006 * L, ok: 0.19 - 0.007 * L },
    count: 12 + 4 * L,
  };
}

/**
 * Écrit la partition d'un cours. Plus le niveau monte : tempo plus rapide, notes plus serrées,
 * enchaînements (streams), notes à maintenir, cercles plus petits, apparition plus tardive.
 * Et dans un même cours, la densité augmente vers la fin.
 */
/** `count` : nombre de notes imposé (combats contre les voleurs, plus courts qu'un cours). */
export function makeChart(id: CombatId, level: number, rnd: () => number = Math.random, count?: number): Chart {
  const L = clamp(level, 0, 4);
  const d = { ...difficulty(L), ...(count ? { count: Math.max(3, count) } : {}) };
  const beat = 60 / d.bpm;
  const moves = MOVES[id];
  const of = (w: Weight, longOk = true) => moves.filter((m) => m.weight === w && (longOk || !m.long));
  const pickOf = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

  const notes: Note[] = [];
  let b = 6; // première note au 6e temps (après un décompte d'une mesure)
  let x = 0.5, y = 0.48;
  let angle = rnd() * Math.PI * 2;
  let combo = 0, comboLen = 4 + Math.floor(rnd() * 4);

  const R = d.radius;
  const PF = PLAYFIELD;
  const inside = (cx: number, cy: number) => cx >= PF.x0 && cx <= PF.x1 && cy >= PF.y0 && cy <= PF.y1;
  /**
   * Place la prochaine note à `spacing` (en rayons) de la précédente, en évitant tout chevauchement
   * avec les notes encore à l'écran au moment où elle apparaît.
   */
  const place = (spacing: number) => {
    const time = b * beat;
    const onScreen = notes.filter((n) => n.end + 0.7 > time - d.approach); // +0,7 s : éclat de validation
    const minDist = MIN_GAP_RADII * R;
    let best = { x: 0.5, y: 0.5, a: angle, score: -1 };
    for (let k = 0; k < 40; k++) {
      const a = angle + (rnd() - 0.5) * (k < 10 ? 1.8 : k < 25 ? 3.4 : Math.PI * 2);
      const dist = spacing * R * (k < 25 ? 1 : 1 + (k - 25) * 0.08);
      const cx = x + (Math.cos(a) * dist) / PF.aspect, cy = y + Math.sin(a) * dist;
      if (!inside(cx, cy)) continue;
      const md = onScreen.length ? Math.min(...onScreen.map((n) => pfDist(n, { x: cx, y: cy }))) : 9;
      if (md >= minDist) { best = { x: cx, y: cy, a, score: md }; break; }
      if (md > best.score) best = { x: cx, y: cy, a, score: md };
    }
    // Rien de satisfaisant (très rare) : on balaie l'aire de jeu à la recherche de la place la plus libre
    if (best.score < minDist) {
      for (let gx = 0; gx <= 8; gx++) for (let gy = 0; gy <= 6; gy++) {
        const cx = PF.x0 + ((PF.x1 - PF.x0) * gx) / 8, cy = PF.y0 + ((PF.y1 - PF.y0) * gy) / 6;
        const md = onScreen.length ? Math.min(...onScreen.map((n) => pfDist(n, { x: cx, y: cy }))) : 9;
        if (md > best.score) best = { x: cx, y: cy, a: angle, score: md };
      }
    }
    x = best.x; y = best.y; angle = best.a;
  };
  const push = (move: Move, kind: Note['kind'], key: Key, holdBeats = 0) => {
    if (combo >= comboLen) { combo = 0; comboLen = 4 + Math.floor(rnd() * 4); }
    combo += 1;
    notes.push({ i: notes.length, time: b * beat, end: (b + holdBeats) * beat, beat: b, key, x, y, move, kind, combo });
  };

  while (notes.length < d.count - 1) {
    const p = notes.length / d.count;
    const left = d.count - 1 - notes.length;
    const r = rnd();
    // Enchaînement rapide (stream) : des demi-temps, coups légers, touches qui alternent
    if (L >= 2 && p > 0.3 && left >= 3 && r < 0.16 + 0.06 * L) {
      const n = Math.min(left, 3 + Math.floor(rnd() * (L - 1)));
      const k1 = pickOf(['left', 'up'] as Key[]), k2: Key = k1 === 'left' ? 'right' : 'down';
      for (let k = 0; k < n; k++) {
        place(2.6);
        push(pickOf(of('light')), 'tap', k % 2 ? k2 : k1);
        b += 0.5;
      }
      b += 1; // respiration après le stream
      continue;
    }
    // Note à maintenir
    if (L >= 1 && r > 0.88 - 0.02 * L) {
      const hold = 1 + Math.floor(rnd() * (L >= 3 ? 3 : 2));
      place(3.4);
      push(pickOf(of('hold')), 'hold', pickOf(KEYS), hold);
      b += hold + 1.5;
      continue;
    }
    // Note simple : l'écart dépend du niveau et de l'avancée du cours
    const gaps = L === 0 ? [2, 2, 2, p > 0.5 ? 1 : 2] : L === 1 ? [2, 1, 1, 2] : L === 2 ? [1, 1, 2, p > 0.5 ? 0.5 : 1] : [1, 1, 0.5, p > 0.4 ? 0.5 : 1, 2];
    const gap = pickOf(gaps);
    place(2.9 + 1.3 * Math.min(gap, 2));
    const heavy = gap >= 1 && rnd() < 0.55;
    const pool = heavy ? of('heavy', gap >= 2) : of('light');
    push(pickOf(pool.length ? pool : of('light')), 'tap', pickOf(KEYS));
    b += gap < 2 && notes.at(-1)!.move.long ? 2 : gap;
  }
  // Le finisher, sur un temps fort, après une respiration
  b = Math.ceil(b + 1);
  place(3.2);
  push(of('finisher')[0], 'finisher', pickOf(KEYS));

  const last = notes.at(-1)!;
  return { id, level: L, bpm: d.bpm, beat, approach: d.approach, radius: d.radius, windows: d.windows, leadIn: 4 * beat, notes, duration: last.end + 2 * beat };
}

/* ---------- Jugement ---------- */

export function judge(offset: number, w: Chart['windows']): Judgement {
  const a = Math.abs(offset);
  return a <= w.perfect ? 'perfect' : a <= w.good ? 'good' : a <= w.ok ? 'ok' : 'miss';
}
export const SCORE: Record<Judgement, number> = { perfect: 300, good: 100, ok: 50, miss: 0 };
const WEIGHT: Record<Judgement, number> = { perfect: 1, good: 2 / 3, ok: 1 / 3, miss: 0 };

/** Précision 0–1 (comme osu) : parfait = 100 %, bien = 2/3, ok = 1/3, raté = 0. */
export const accuracy = (js: Judgement[]) => (js.length ? js.reduce((a, j) => a + WEIGHT[j], 0) / js.length : 1);

export function gradeLetter(acc: number, misses: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (acc >= 0.95 && misses === 0) return 'S';
  if (acc >= 0.9) return 'A';
  if (acc >= 0.8) return 'B';
  if (acc >= 0.7) return 'C';
  return 'D';
}
