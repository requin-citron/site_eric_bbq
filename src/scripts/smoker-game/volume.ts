// Volume général du jeu (0–1), réglé dans ⚙ Réglages et gardé dans le navigateur.
// Toutes les sources de son (ambiance, dojo, chamboule-tout, bombe) le suivent.
const KEY = 'low-slow-volume';

let volume = 0.8;
try {
  const raw = localStorage.getItem(KEY);
  if (raw !== null && Number.isFinite(Number(raw))) volume = Math.min(1, Math.max(0, Number(raw)));
} catch { /* stockage indisponible : volume par défaut */ }

const listeners = new Set<(v: number) => void>();

export const getVolume = () => volume;

export function setVolume(v: number) {
  volume = Math.min(1, Math.max(0, v));
  try { localStorage.setItem(KEY, String(volume)); } catch { /* idem */ }
  listeners.forEach((f) => f(volume));
}

/** Prévient quand le volume change (pour les sons qui jouent en continu). */
export function onVolume(f: (v: number) => void) { listeners.add(f); }
