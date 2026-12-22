// Les cours du dojo : quelles techniques, quelles touches, combien de temps pour réagir.
// Logique pure (sans rendu), testée dans tests/dojo.test.ts.
import type { CombatId } from './game';

/** Animations disponibles pour le combattant 3D (voir dojo.ts). */
export type Anim =
  | 'jab' | 'cross' | 'kick' | 'highkick' | 'teep' | 'knee' | 'elbow'
  | 'takedown' | 'sprawl' | 'gnp' | 'guard' | 'sweep' | 'pass' | 'armbar' | 'choke';
export type Reaction = 'hit' | 'fall' | 'tap';
export interface Move { name: string; anim: Anim; reaction: Reaction }

export const MOVES: Record<CombatId, Move[]> = {
  bjj: [
    { name: 'Garde fermée', anim: 'guard', reaction: 'hit' },
    { name: 'Balayage', anim: 'sweep', reaction: 'fall' },
    { name: 'Passage de garde', anim: 'pass', reaction: 'fall' },
    { name: 'Clé de bras', anim: 'armbar', reaction: 'tap' },
    { name: 'Étranglement arrière', anim: 'choke', reaction: 'tap' },
    { name: 'Double leg', anim: 'takedown', reaction: 'fall' },
  ],
  muay: [
    { name: 'Jab', anim: 'jab', reaction: 'hit' },
    { name: 'Cross', anim: 'cross', reaction: 'hit' },
    { name: 'Middle kick', anim: 'kick', reaction: 'hit' },
    { name: 'Teep', anim: 'teep', reaction: 'hit' },
    { name: 'Coup de genou', anim: 'knee', reaction: 'hit' },
    { name: 'Coup de coude', anim: 'elbow', reaction: 'fall' },
  ],
  mma: [
    { name: 'Jab', anim: 'jab', reaction: 'hit' },
    { name: 'High kick', anim: 'highkick', reaction: 'fall' },
    { name: 'Double leg', anim: 'takedown', reaction: 'fall' },
    { name: 'Sprawl', anim: 'sprawl', reaction: 'hit' },
    { name: 'Ground & pound', anim: 'gnp', reaction: 'fall' },
    { name: 'Étranglement arrière', anim: 'choke', reaction: 'tap' },
  ],
};

export type Key = 'left' | 'up' | 'right' | 'down';
export const KEYS: Key[] = ['left', 'up', 'right', 'down'];
export const KEY_GLYPH: Record<Key, string> = { left: '←', up: '↑', right: '→', down: '↓' };

export interface Prompt { move: Move; key: Key; window: number }

/** Nombre de techniques d'un cours : plus long à chaque niveau. */
export const lessonLength = (level: number) => 6 + level;
/** Temps pour appuyer (secondes) : plus court à chaque niveau. */
export const reactionWindow = (level: number) => Math.max(0.9, 1.6 - 0.12 * level);

export function makeLesson(id: CombatId, level: number, rnd: () => number = Math.random): Prompt[] {
  const moves = MOVES[id];
  return Array.from({ length: lessonLength(level) }, () => ({
    move: moves[Math.floor(rnd() * moves.length)],
    key: KEYS[Math.floor(rnd() * KEYS.length)],
    window: reactionWindow(level),
  }));
}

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

/** Parfait si on appuie dans la première moitié du temps imparti. */
export const grade = (elapsed: number, window: number): 'perfect' | 'good' | 'miss' =>
  elapsed > window ? 'miss' : elapsed <= window * 0.5 ? 'perfect' : 'good';
