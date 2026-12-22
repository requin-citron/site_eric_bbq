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
  x: number;      // position à l'écran, 0–1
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
  radius: number;    // rayon des cercles, en part du petit côté de l'écran
  windows: { perfect: number; good: number; ok: number }; // tolérances (± s)
  leadIn: number;    // décompte avant la première note (s)
  notes: Note[];
  duration: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const BOUNDS = { x0: 0.14, x1: 0.86, y0: 0.24, y1: 0.72 };

/** Paramètres de difficulté selon le niveau (0 = premier cours, 4 = dernier). */
export function difficulty(level: number) {
  const L = clamp(level, 0, 4);
  return {
    bpm: 92 + 10 * L,
    approach: Math.max(0.55, 1.25 - 0.15 * L),
    radius: Math.max(0.075, 0.11 - 0.008 * L),
    windows: { perfect: 0.055 - 0.004 * L, good: 0.105 - 0.007 * L, ok: 0.155 - 0.01 * L },
    count: 12 + 4 * L,
  };
}

/**
 * Écrit la partition d'un cours. Plus le niveau monte : tempo plus rapide, notes plus serrées,
 * enchaînements (streams), notes à maintenir, cercles plus petits, apparition plus tardive.
 * Et dans un même cours, la densité augmente vers la fin.
 */
export function makeChart(id: CombatId, level: number, rnd: () => number = Math.random): Chart {
  const L = clamp(level, 0, 4);
  const d = difficulty(L);
  const beat = 60 / d.bpm;
  const moves = MOVES[id];
  const of = (w: Weight, longOk = true) => moves.filter((m) => m.weight === w && (longOk || !m.long));
  const pickOf = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

  const notes: Note[] = [];
  let b = 6; // première note au 6e temps (après un décompte d'une mesure)
  let x = 0.5, y = 0.48;
  let angle = rnd() * Math.PI * 2;
  let combo = 0, comboLen = 4 + Math.floor(rnd() * 4);

  const place = (spacing: number) => {
    angle += (rnd() - 0.5) * 1.8;
    x += Math.cos(angle) * spacing;
    y += Math.sin(angle) * spacing * 0.8;
    if (x < BOUNDS.x0 || x > BOUNDS.x1) { angle = Math.PI - angle; x = clamp(x, BOUNDS.x0, BOUNDS.x1); }
    if (y < BOUNDS.y0 || y > BOUNDS.y1) { angle = -angle; y = clamp(y, BOUNDS.y0, BOUNDS.y1); }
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
        place(0.07 + 0.01 * L);
        push(pickOf(of('light')), 'tap', k % 2 ? k2 : k1);
        b += 0.5;
      }
      b += 1; // respiration après le stream
      continue;
    }
    // Note à maintenir
    if (L >= 1 && r > 0.88 - 0.02 * L) {
      const hold = 1 + Math.floor(rnd() * (L >= 3 ? 3 : 2));
      place(0.2);
      push(pickOf(of('hold')), 'hold', pickOf(KEYS), hold);
      b += hold + 1.5;
      continue;
    }
    // Note simple : l'écart dépend du niveau et de l'avancée du cours
    const gaps = L === 0 ? [2, 2, 2, p > 0.5 ? 1 : 2] : L === 1 ? [2, 1, 1, 2] : L === 2 ? [1, 1, 2, p > 0.5 ? 0.5 : 1] : [1, 1, 0.5, p > 0.4 ? 0.5 : 1, 2];
    const gap = pickOf(gaps);
    place(0.13 + 0.06 * Math.min(gap, 2) + 0.012 * L);
    const heavy = gap >= 1 && rnd() < 0.55;
    const pool = heavy ? of('heavy', gap >= 2) : of('light');
    push(pickOf(pool.length ? pool : of('light')), 'tap', pickOf(KEYS));
    b += gap < 2 && notes.at(-1)!.move.long ? 2 : gap;
  }
  // Le finisher, sur un temps fort, après une respiration
  b = Math.ceil(b + 1);
  place(0.15);
  x = clamp(x, 0.3, 0.7); y = clamp(y, 0.35, 0.6);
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
