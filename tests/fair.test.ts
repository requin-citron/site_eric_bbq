// Chamboule-tout : règles de chute, précision du lancer, mises et gains.
import { describe, expect, it } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { BALLS, CAN_H, MIN_POWER, PAYOUT, STACK, SWEET, payout, resolveThrow, supportsOf, swayAt, throwError } from '../src/scripts/smoker-game/fair-rules';

const all = () => STACK.map(() => true);
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const never = () => 0.999; // aucun effet domino
const always = () => 0;    // effet domino garanti

describe('pyramide', () => {
  it('6 boîtes en 3-2-1, chaque boîte du haut repose sur deux boîtes', () => {
    expect(STACK).toHaveLength(6);
    expect(STACK.filter((c) => c.row === 0)).toHaveLength(3);
    for (const c of STACK.filter((x) => x.row > 0)) expect(supportsOf(c)).toHaveLength(2);
    expect(BALLS).toBe(3);
  });
});

describe('chute des boîtes', () => {
  /** Hasard scripté : une suite de tirages, puis toujours `rest`. */
  const seq = (vals: number[], rest = 0.999) => { let i = 0; return () => (i < vals.length ? vals[i++] : rest); };

  it('trop mou : la balle n’arrive pas', () => {
    expect(resolveThrow(all(), 0, 0.1, MIN_POWER - 0.01, always)).toEqual({ hit: null, down: [] });
  });

  it('à côté de la pyramide : rien ne tombe', () => {
    expect(resolveThrow(all(), 0.6, 0.1, 0.7, always).down).toEqual([]);
  });

  it('toucher la boîte du sommet ne fait tomber qu’elle', () => {
    const r = resolveThrow(all(), 0, 2 * CAN_H + 0.1, 0.7, seq([0]));
    expect(r.hit).toBe(5);
    expect(r.down).toEqual([5]);
  });

  it('une boîte qui perd ses deux appuis tombe', () => {
    const standing = all(); standing[0] = false;
    const r = resolveThrow(standing, 0, 0.1, 0.7, seq([0]));
    expect(r.hit).toBe(1);
    expect(r.down.sort()).toEqual([1, 3]); // la 3 reposait sur 0 et 1
  });

  it('avec un seul appui en moins, une boîte peut tenir en équilibre', () => {
    expect(resolveThrow(all(), -0.16, 0.1, 0.7, seq([0])).down).toEqual([0]);
  });

  it('les boîtes sont lestées : bien touchée, une boîte peut quand même tenir', () => {
    expect(resolveThrow(all(), 0, 0.1, 0.7, () => 0.999).down).toEqual([]);
  });

  it('un coup de biais peut ricocher sans rien renverser', () => {
    const r = resolveThrow(all(), 0.065, 0.1, 0.7, seq([0.1]));
    expect(r.hit).toBe(1);
    expect(r.down).toEqual([]);
  });

  it('un lancer puissant au centre du bas peut tout faire tomber (effet domino)', () => {
    expect(resolveThrow(all(), 0, 0.1, 1, always).down.sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('les boîtes déjà tombées ne comptent plus', () => {
    const standing = all(); standing[5] = false;
    expect(resolveThrow(standing, 0, 2 * CAN_H + 0.1, 0.7, never).hit).toBeNull();
  });
});

describe('précision', () => {
  const spread = (p: number) => {
    const rnd = seeded(7);
    let sum = 0;
    for (let i = 0; i < 2000; i++) { const e = throwError(p, rnd); sum += Math.hypot(e.dx, e.dy); }
    return sum / 2000;
  };
  it('dans la zone verte, le lancer est bien plus précis', () => {
    const sweet = spread((SWEET.from + SWEET.to) / 2);
    expect(sweet).toBeLessThan(0.045);
    expect(spread(0.4)).toBeGreaterThan(sweet * 3);
    expect(spread(1)).toBeGreaterThan(sweet * 3);
  });
});

describe('mises et gains', () => {
  it('table des gains : 6 → ×2, 5 → moitié de la mise, moins → perdu', () => {
    expect(PAYOUT).toEqual({ 6: 2, 5: 0.5 });
    expect([6, 5, 4, 3, 0].map(payout)).toEqual([2, 0.5, 0, 0, 0]);
  });

  it('équilibrage : le forain gagne en moyenne contre un joueur moyen', () => {
    // Joueur simulé : vise la boîte la plus basse et centrale, timing imprécis (écart-type 0,09)
    const rnd = seeded(11);
    const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
    let ev = 0;
    const N = 4000;
    for (let n = 0; n < N; n++) {
      const st = all();
      for (let b = 0; b < BALLS; b++) {
        const tg = STACK.filter((c) => st[c.i]).sort((a, c) => a.row - c.row || Math.abs(a.x) - Math.abs(c.x))[0];
        if (!tg) break;
        const p = Math.max(0, Math.min(1, (SWEET.from + SWEET.to) / 2 + gauss() * 0.09));
        const e = throwError(p, rnd);
        const sw = swayAt(rnd() * 100);
        for (const i of resolveThrow(st, tg.x + gauss() * 0.025 + sw.x + e.dx, tg.y + CAN_H / 2 + gauss() * 0.025 + sw.y + e.dy, p, rnd).down) st[i] = false;
      }
      ev += payout(st.filter((x) => !x).length);
    }
    expect(ev / N).toBeGreaterThan(0.6);  // pas une arnaque non plus
    expect(ev / N).toBeLessThan(0.9);
  });

  it('la mise est prélevée au départ, le gain versé à la fin', () => {
    const s = G.createState();
    s.money = 500;
    expect(G.fairBet(s, 100)).toBe(true);
    expect(s.money).toBe(400);
    expect(G.fairSettle(s, 100, 6, payout(6))).toBe(200);
    expect(s.money).toBe(600);
    expect(s.fair).toEqual({ played: 1, won: 1, net: 100, cheat: false });
  });

  it('perdu : la mise est perdue ; 5 boîtes : la moitié revient', () => {
    const s = G.createState();
    s.money = 500;
    G.fairBet(s, 100); G.fairSettle(s, 100, 2, 0);
    expect(s.money).toBe(400);
    G.fairBet(s, 50); G.fairSettle(s, 50, 5, payout(5));
    expect(s.money).toBe(375);
    expect(s.fair).toEqual({ played: 2, won: 0, net: -125, cheat: false });
  });

  it('impossible de miser plus que la caisse', () => {
    const s = G.createState();
    s.money = 40;
    expect(G.fairBet(s, 50)).toBe(false);
    expect(s.money).toBe(40);
    expect(s.fair.played).toBe(0);
  });

  it('accessible dès la phase 1 (aucune condition de progression)', () => {
    const s = G.createState();
    expect(G.inPhase2(s)).toBe(false);
    expect(G.fairBet(s, 10)).toBe(true);
  });
});

describe('code secret du chamboule-tout (cochon en peluche)', () => {
  it('le forain verse 20 000 €, une seule fois par partie', async () => {
    const G = await import('../src/scripts/smoker-game/game');
    const s = G.createState();
    const before = s.money;
    expect(G.FAIR_CHEAT.clicks).toBe(10);
    expect(G.fairCheat(s)).toBe(true);
    expect(s.money).toBe(before + 20_000);
    expect(s.fair.cheat).toBe(true);
    expect(G.fairCheat(s)).toBe(false); // pas deux fois
    expect(s.money).toBe(before + 20_000);
    expect(s.fair.net).toBe(0); // ce n'est pas un gain de jeu
  });
});
