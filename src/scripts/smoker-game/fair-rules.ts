// Chamboule-tout : règles pures (géométrie de la pyramide, chute des boîtes, précision du lancer).
// Testées dans tests/fair.test.ts. Le rendu 3D est dans fair.ts, l'écran dans fair-ui.ts.

/** Dimensions (mètres) : grosses boîtes de fête foraine. */
export const CAN_R = 0.075;
export const CAN_H = 0.2;
export const BALL_R = 0.045;
export const BALLS = 3;

/** Pyramide 3-2-1, x = position horizontale, y = bas de la boîte (0 = plateau). */
export interface CanSpot { i: number; row: number; x: number; y: number }
export const STACK: CanSpot[] = [
  { i: 0, row: 0, x: -0.16, y: 0 }, { i: 1, row: 0, x: 0, y: 0 }, { i: 2, row: 0, x: 0.16, y: 0 },
  { i: 3, row: 1, x: -0.08, y: CAN_H }, { i: 4, row: 1, x: 0.08, y: CAN_H },
  { i: 5, row: 2, x: 0, y: 2 * CAN_H },
];

/** Puissance minimale pour que la balle arrive jusqu'à la pyramide. */
export const MIN_POWER = 0.35;
/** Zone idéale de la jauge de puissance : lancer précis. */
export const SWEET = { from: 0.66, to: 0.78 };
/** Durée d'un aller de la jauge de puissance (s). */
export const GAUGE_PERIOD = 0.8;

/** Le viseur tangue (ambiance fête foraine) : décalage en mètres à l'instant t (s). */
export function swayAt(t: number) {
  return { x: Math.sin(t * 1.3) * 0.045 + Math.sin(t * 2.9) * 0.022, y: Math.cos(t * 1.1) * 0.035 + Math.sin(t * 2.3) * 0.012 };
}

/** Les deux boîtes sur lesquelles repose une boîte (rangée du dessous). */
export function supportsOf(c: CanSpot): CanSpot[] {
  if (c.row === 0) return [];
  return STACK.filter((o) => o.row === c.row - 1 && Math.abs(o.x - c.x) <= CAN_R + 0.02);
}

/**
 * Écart du lancer (mètres) : petit dans la zone idéale, de plus en plus grand en dehors.
 * `rnd` : générateur aléatoire (remplaçable pour les tests).
 */
export function throwError(power: number, rnd: () => number = Math.random): { dx: number; dy: number } {
  const off = power < SWEET.from ? SWEET.from - power : power > SWEET.to ? power - SWEET.to : 0;
  const sigma = 0.028 + 0.5 * off;
  // Gaussienne (Box-Muller)
  const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  return { dx: g() * sigma, dy: g() * sigma };
}

/**
 * Résout un lancer : quelles boîtes tombent ?
 *   - la boîte touchée tombe (si la balle a assez de puissance) ;
 *   - ses voisines de rangée peuvent tomber aussi, d'autant plus que le lancer est puissant ;
 *   - toute boîte qui perd un de ses deux appuis tombe (en cascade).
 * `standing` : boîtes encore debout. Renvoie les indices qui tombent, et celle touchée directement.
 */
export function resolveThrow(standing: boolean[], hitX: number, hitY: number, power: number, rnd: () => number = Math.random): { hit: number | null; down: number[] } {
  if (power < MIN_POWER) return { hit: null, down: [] }; // la balle tombe avant
  // Boîte touchée : la plus proche du point d'impact, s'il est dans sa silhouette (+ rayon de la balle)
  let hit: CanSpot | null = null, best = Infinity;
  for (const c of STACK) {
    if (!standing[c.i]) continue;
    const inX = Math.abs(hitX - c.x) <= CAN_R + BALL_R;
    const inY = hitY >= c.y - BALL_R && hitY <= c.y + CAN_H + BALL_R;
    if (!inX || !inY) continue;
    const d = Math.hypot(hitX - c.x, hitY - (c.y + CAN_H / 2));
    if (d < best) { best = d; hit = c; }
  }
  if (!hit) return { hit: null, down: [] };
  // Coup de biais (sur le bord de la boîte) : une fois sur deux, la balle ricoche sans la renverser
  if (Math.abs(hitX - hit.x) > CAN_R * 0.7 && rnd() < 0.5) return { hit: hit.i, down: [] };
  // Les boîtes sont lestées : même bien touchée, une boîte peut tenir si le lancer manque de force
  if (rnd() > 0.45 + 0.5 * (power - MIN_POWER) / (1 - MIN_POWER)) return { hit: hit.i, down: [] };
  const down = new Set<number>([hit.i]);
  // Effet domino sur les voisines de la même rangée
  for (const c of STACK) {
    if (!standing[c.i] || down.has(c.i) || c.row !== hit.row) continue;
    const gap = Math.abs(c.x - hit.x);
    if (gap > 2 * CAN_R + 0.03) continue;
    const chance = 0.04 + 0.2 * (power - MIN_POWER) / (1 - MIN_POWER) - (gap > 2 * CAN_R + 0.01 ? 0.04 : 0);
    if (rnd() < chance) down.add(c.i);
  }
  // Cascade : une boîte qui perd ses deux appuis tombe ; avec un seul appui en moins, elle peut tenir en équilibre
  const wobbled = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of STACK) {
      if (!standing[c.i] || down.has(c.i) || c.row === 0) continue;
      const lost = supportsOf(c).filter((sp) => !standing[sp.i] || down.has(sp.i)).length;
      if (lost === 2) { down.add(c.i); changed = true; }
      else if (lost === 1 && !wobbled.has(c.i)) {
        wobbled.add(c.i);
        if (rnd() < 0.45) { down.add(c.i); changed = true; }
      }
    }
  }
  return { hit: hit.i, down: [...down] };
}

/* ---------- Gains ---------- */

export const BETS = [10, 50, 100, 250, 500, 1000];
/** Multiplicateur selon le nombre de boîtes tombées (sur 6) : le forain gagne en moyenne, seul un très bon joueur s'en sort. */
export const PAYOUT: Record<number, number> = { 6: 2, 5: 0.5 };
export const payout = (knocked: number) => PAYOUT[knocked] ?? 0;
