// Low & Slow Tycoon : sauvegarde dans le localStorage et historique pour remonter le temps.
import { createState, dayOf, clockLabel, type State } from './game';

export const DEFAULT_KEY = 'low-slow-tycoon-save';
const VERSION = 1;
export const SNAP_EVERY = 2;  // une étape d'historique toutes les 2 h de jeu
const MAX_SNAPS = 40;         // ≈ 3 jours et demi de jeu

export interface Snapshot { clock: number; money: number; rep: number; served: number; state: State }
interface SaveFile { v: number; current: State; history: Snapshot[] }

/** Copie profonde sans les messages en attente. */
export const clone = (s: State): State => ({ ...JSON.parse(JSON.stringify(s)), messages: [] });

/** Recolle une sauvegarde sur un état neuf : les champs ajoutés plus tard gardent leur valeur par défaut. */
export function revive(raw: unknown): State | null {
  if (!raw || typeof raw !== 'object' || typeof (raw as State).clock !== 'number') return null;
  const base = createState();
  const o = raw as Partial<State>;
  return {
    ...base, ...o,
    upg: { ...base.upg, ...o.upg },
    fridge: { ...base.fridge, ...o.fridge },
    fair: { ...base.fair, ...o.fair },
    martial: {
      bjj: { ...base.martial.bjj, ...o.martial?.bjj },
      muay: { ...base.martial.muay, ...o.martial?.muay },
      mma: { ...base.martial.mma, ...o.martial?.mma },
    },
    slots: Array.isArray(o.slots) ? o.slots : base.slots,
    stock: Array.isArray(o.stock) ? o.stock : [],
    customers: Array.isArray(o.customers) ? o.customers : [],
    thief: o.thief && typeof o.thief === 'object' ? o.thief : null,
    messages: [],
  };
}

export function load(key = DEFAULT_KEY): { current: State; history: Snapshot[] } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const file = JSON.parse(raw) as SaveFile;
    if (file.v !== VERSION) return null;
    const current = revive(file.current);
    if (!current) return null;
    const history = (file.history ?? []).flatMap((h) => {
      const st = revive(h.state);
      return st ? [{ ...h, state: st }] : [];
    });
    return { current, history };
  } catch {
    return null; // stockage bloqué ou sauvegarde illisible : on repart de zéro
  }
}

export function save(current: State, history: Snapshot[], key = DEFAULT_KEY) {
  try {
    const file: SaveFile = { v: VERSION, current: clone(current), history };
    localStorage.setItem(key, JSON.stringify(file));
  } catch { /* stockage plein ou bloqué : la partie continue sans sauvegarde */ }
}

export function erase(key = DEFAULT_KEY) {
  try { localStorage.removeItem(key); } catch { /* idem */ }
}

export function snapshot(s: State): Snapshot {
  return { clock: s.clock, money: s.money, rep: s.rep, served: s.served, state: clone(s) };
}

export function pushSnapshot(history: Snapshot[], s: State) {
  history.push(snapshot(s));
  if (history.length > MAX_SNAPS) history.splice(0, history.length - MAX_SNAPS);
}

export const snapLabel = (h: Snapshot) => `Jour ${dayOf(h.state)} · ${clockLabel(h.state)}`;
