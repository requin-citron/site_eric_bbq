// Série de victoires : récompenses automatiques, durcissement, boss, bombe.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { seedRandom } from './helpers/random';

beforeEach(() => { seedRandom(9); });
afterEach(() => { vi.restoreAllMocks(); });

const phase2 = (maxed = true) => {
  const s = G.createState();
  for (const u of G.UPGRADES) s.upg[u.id] = true;
  s.phase2Seen = true; s.money = 1000; s.clock = 12;
  if (maxed) for (const c of G.COMBAT) s.martial[c.id] = { unlocked: true, level: G.MAX_LEVEL };
  return s;
};
/** Fait venir un voleur et le bat (précision 100 %). */
const beat = (s: G.State) => { if (!G.spawnThief(s)) return; G.resolveFight(s, 1); };

describe('série', () => {
  it('chaque victoire allonge la série, une défaite la remet à zéro', () => {
    const s = phase2();
    beat(s); beat(s);
    expect(s.streak).toBe(2);
    G.spawnThief(s); G.resolveFight(s, 0);
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(2);
  });

  it('laisser filer ou attendre trop longtemps casse aussi la série', () => {
    const s = phase2();
    beat(s);
    G.spawnThief(s); G.letThiefGo(s);
    expect(s.streak).toBe(0);
    beat(s);
    G.spawnThief(s);
    for (let t = 0; t < G.THIEF_TIME + 0.05; t += 0.02) G.step(s, 0.02);
    expect(s.streak).toBe(0);
  });

  it('récompenses automatiques à 3, 5 et 7', () => {
    const s = phase2();
    for (let i = 0; i < 3; i++) beat(s);
    expect(s.tourneeUntil).toBeGreaterThan(s.clock);
    beat(s); beat(s);
    expect(s.rabatteur).toBe(true);
    beat(s); // le rabatteur reste tant qu'on gagne
    expect(s.rabatteur).toBe(true);
    expect(s.streak).toBe(6);
    beat(s);
    expect(s.billets).toBe(true);
  });

  it('la tournée générale attire plus de clients', () => {
    const count = (tournee: boolean) => {
      seedRandom(3);
      const s = phase2();
      s.nextThief = 1e9; // pas de voleur pendant la mesure
      if (tournee) s.tourneeUntil = s.clock + 10_000;
      let arrived = 0;
      for (let t = 0; t < 400; t += 0.02) { const n = s.customers.length; G.step(s, 0.02); if (s.customers.length > n) arrived++; s.customers = []; }
      return arrived;
    };
    expect(count(true)).toBeGreaterThan(count(false) * 1.25);
  });

  it('la pluie de billets double les récompenses, et s’arrête avec la série', () => {
    const s = phase2();
    s.billets = true;
    G.spawnThief(s); s.thief!.level = 2;
    expect(G.resolveFight(s, 1).bounty).toBe(280);
    G.spawnThief(s); G.resolveFight(s, 0);
    expect(s.billets).toBe(false);
  });

  it('chaque victoire d’affilée durcit le voleur suivant (+1 niveau)', () => {
    const lvl = (streak: number, r: number) => {
      const s = phase2(); s.streak = streak;
      vi.spyOn(Math, 'random').mockReturnValue(r);
      const l = G.spawnThief(s)!.level; vi.restoreAllMocks(); return l;
    };
    expect([lvl(0, 0), lvl(0, 0.99)]).toEqual([1, 2]);
    expect(lvl(3, 0)).toBe(4);
    expect([lvl(6, 0), lvl(6, 0.99)]).toEqual([7, 8]);
  });

  it('la série relève le seuil plancher et la difficulté de la partition', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 1;
    const easy = G.fightSetup(s);
    s.streak = 5;
    const hard = G.fightSetup(s);
    expect(hard.required).toBeGreaterThanOrEqual(0.6);
    expect(hard.chartLevel).toBeGreaterThanOrEqual(2);
    s.streak = 6;
    expect(G.fightSetup(s).required).toBeGreaterThanOrEqual(0.65);
    expect(hard.required).toBeGreaterThan(easy.required);
    expect(hard.chartLevel).toBeGreaterThan(easy.chartLevel);
  });
});

describe('boss et bombe', () => {
  it('les 8e, 9e et 10e adversaires sont des boss, l’U.R.S.S.A.F. en dernier', () => {
    const s = phase2();
    s.streak = 7;
    const b1 = G.spawnThief(s)!;
    expect(b1.boss).toBe(8);
    G.resolveFight(s, 1);
    expect(G.spawnThief(s)!.boss).toBe(9);
    G.resolveFight(s, 1);
    const last = G.spawnThief(s)!;
    expect(last.boss).toBe(10);
    expect(last.name).toContain('U.R.S.S.A.F.');
  });

  it('les boss suivent la puissance de combat : de 88–93 % à puissance 0, jusqu’à 72–77 % au maximum', () => {
    const weak = phase2(false);            // aucune discipline
    const strong = phase2(true);           // tout au niveau 5
    const expected: Record<number, [number, number, number]> = { 8: [3, 0.88, 0.72], 9: [3, 0.9, 0.74], 10: [4, 0.93, 0.77] };
    for (const b of [8, 9, 10]) {
      for (const s of [weak, strong]) { s.streak = b - 1; s.thief = null; G.spawnThief(s); }
      const fw = G.fightSetup(weak), fs = G.fightSetup(strong);
      expect(fw.chartLevel).toBe(expected[b][0]);
      expect(fw.required).toBeCloseTo(expected[b][1], 5);
      expect(fs.required).toBeCloseTo(expected[b][2], 5);
      expect(fs.notes).toBeGreaterThanOrEqual(28);
    }
  });

  it('à puissance maximale, chaque boss est plus exigeant et plus long que le meilleur voleur', () => {
    const s = phase2(true);
    s.streak = 6; s.thief = null; G.spawnThief(s);
    s.thief!.level = 8; // le pire voleur ordinaire possible (série de 6, tirage haut)
    const hl = G.fightSetup(s);
    for (const b of [8, 9, 10]) {
      s.streak = b - 1; s.thief = null; G.spawnThief(s);
      const f = G.fightSetup(s);
      expect(f.required).toBeGreaterThan(hl.required);
      expect(f.notes).toBeGreaterThan(hl.notes);
    }
  });

  it('l’U.R.S.S.A.F. reste le boss le plus dur', () => {
    const s = phase2();
    const req = (b: number) => { s.streak = b - 1; s.thief = null; G.spawnThief(s); return G.fightSetup(s).required; };
    expect(req(10)).toBeGreaterThan(req(9));
    expect(req(9)).toBeGreaterThan(req(8));
  });

  it('un boss battu de justesse ne suffit pas (59 % contre l’U.R.S.S.A.F., puissance max)', () => {
    const s = phase2();
    s.streak = 9;
    G.spawnThief(s);
    expect(G.resolveFight(s, 0.59).won).toBe(false);
    expect(s.streak).toBe(0);
    expect(s.nukeReady).toBe(false);
  });

  describe('le rabatteur (série de 5)', () => {
    it('le stand ne ferme plus et les clients arrivent sans arrêt, même la nuit', () => {
      const s = phase2();
      s.prepUntil = 0; s.clock = 24 * 3 + 2; // 2 h du matin
      expect(G.isOpen(s)).toBe(false);
      s.rabatteur = true;
      expect(G.isOpen(s)).toBe(true);
      s.nextThief = s.clock + 100;
      for (let i = 0; i < 100; i++) G.step(s, 0.02); // 2 h de jeu
      expect(s.customers.length).toBeGreaterThan(0);
    });

    it('patience infinie : personne ne part, même après des heures', () => {
      const s = phase2();
      s.prepUntil = 0; s.clock = 24 * 3 + 12; s.rabatteur = true; s.nextThief = s.clock + 100;
      s.customers.push({ id: 9, product: 'ribs', patience: 0.05, max: 3.5 });
      for (let i = 0; i < 400; i++) G.step(s, 0.02); // 8 h
      expect(s.lost).toBe(0);
      expect(s.customers.some((c) => c.id === 9)).toBe(true);
    });

    it('il s’en va dès qu’on perd face à un voleur', () => {
      const s = phase2();
      s.rabatteur = true; s.streak = 5;
      G.spawnThief(s);
      G.resolveFight(s, 0);
      expect(s.rabatteur).toBe(false);
      expect(s.streak).toBe(0);
    });
  });

  it('10 victoires d’affilée : la bombe est prête ; la lancer termine la partie', () => {
    const s = phase2();
    s.streak = 9;
    G.spawnThief(s);
    G.resolveFight(s, 0.95);
    expect(s.streak).toBe(10);
    expect(s.nukeReady).toBe(true);
    expect(G.launchNuke(s)).toBe(true);
    expect(s.nuked).toBe(true);
    expect(s.nukeReady).toBe(false);
    // Plus rien ne bouge après la bombe
    const clock = s.clock;
    G.step(s, 1);
    expect(s.clock).toBe(clock);
  });

  it('pas de bombe sans série de 10', () => {
    const s = phase2();
    expect(G.launchNuke(s)).toBe(false);
    expect(s.nuked).toBe(false);
  });

  it('une sauvegarde ancienne démarre sans série', async () => {
    const { revive } = await import('../src/scripts/smoker-game/save');
    const old: Record<string, unknown> = { ...G.createState() };
    for (const k of ['streak', 'bestStreak', 'nukeReady', 'nuked', 'rabatteur', 'billets', 'tourneeUntil']) delete old[k];
    const s = revive(old)!;
    expect([s.streak, s.bestStreak, s.nukeReady, s.nuked]).toEqual([0, 0, false, false]);
  });
});

describe('Story Insta du Roi du Barbecue (appeler un voleur)', () => {
  it('coûte 5 000 €, seulement en phase 2', () => {
    const s1 = G.createState();
    s1.money = 50_000;
    expect(G.buyInsta(s1)).toBe(false); // phase 1
    const s = phase2();
    s.money = 4_999;
    expect(G.buyInsta(s)).toBe(false);
    s.money = 7_000;
    expect(G.buyInsta(s)).toBe(true);
    expect(s.money).toBe(2_000);
    expect(G.buyInsta(s)).toBe(false); // déjà achetée
  });

  it('sans la compétence, impossible d’appeler un voleur', () => {
    const s = phase2();
    expect(G.canCallThief(s)).toBe(false);
    expect(G.callThief(s)).toBeNull();
    expect(s.thief).toBeNull();
  });

  it('avec la compétence, un voleur arrive tout de suite (un seul à la fois)', () => {
    const s = phase2();
    s.insta = true;
    const t = G.callThief(s);
    expect(t).not.toBeNull();
    expect(s.thief).toBe(t);
    expect(G.canCallThief(s)).toBe(false);
    expect(G.callThief(s)).toBeNull();
  });

  it('permet d’enchaîner la série jusqu’à la bombe sans attendre', () => {
    const s = phase2();
    s.insta = true;
    for (let i = 0; i < 10; i++) {
      G.callThief(s);
      if (s.thief) G.resolveFight(s, 1); // victoire nette (le garde du corps peut aussi s'en charger)
    }
    expect(s.streak).toBe(10);
    expect(s.nukeReady).toBe(true);
  });
});

