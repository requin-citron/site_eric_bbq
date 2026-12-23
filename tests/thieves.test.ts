// Phase 2 : les voleurs et les combats.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { seedRandom } from './helpers/random';

beforeEach(() => { seedRandom(5); });
afterEach(() => { vi.restoreAllMocks(); });

const phase2 = () => {
  const s = G.createState();
  for (const u of G.UPGRADES) s.upg[u.id] = true;
  s.phase2Seen = true;
  s.money = 1000; s.clock = 12;
  return s;
};
const run = (s: G.State, h: number) => { for (let t = 0; t < h - 1e-9; t += 0.02) G.step(s, 0.02); };

describe('arrivée des voleurs', () => {
  it('aucun voleur avant la phase 2', () => {
    const s = G.createState();
    s.money = 1000;
    run(s, 48);
    expect(s.thief).toBeNull();
    expect(s.thievesLost + s.thievesBeaten).toBe(0);
  });

  it('en phase 2, un voleur arrive en 8 à 16 heures de jeu', () => {
    for (let seed = 1; seed <= 20; seed++) {
      seedRandom(seed);
      const s = phase2();
      const start = s.clock;
      while (!s.thief && s.clock < start + 20) G.step(s, 0.02);
      expect(s.thief, `graine ${seed}`).not.toBeNull();
      expect(s.clock - start).toBeGreaterThanOrEqual(8);
      expect(s.clock - start).toBeLessThanOrEqual(16.1);
    }
    const s = phase2();
    while (!s.thief) G.step(s, 0.02);
    expect(s.thief!.level).toBeGreaterThanOrEqual(1);
    expect(s.messages.some((m) => m.text.includes('voleur'))).toBe(true);
  });

  it('pas de montée en niveau passive : sans série, un voleur reste niveau 1–2, même après en avoir battu beaucoup', () => {
    const s = phase2();
    s.thievesBeaten = 40; s.clock = 24 * 30; s.streak = 0;
    for (let i = 0; i < 20; i++) { s.thief = null; expect(G.spawnThief(s)!.level).toBeLessThanOrEqual(2); }
  });
});

describe('vol', () => {
  it('sans réaction, il part avec l’argent de la caisse', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.target = 'cash'; s.thief!.level = 2;
    const loot = G.lootOf(s, s.thief!).cash;
    expect(loot).toBeGreaterThan(0);
    run(s, G.THIEF_TIME + 0.05);
    expect(s.thief).toBeNull();
    expect(s.money).toBeLessThanOrEqual(1000 - loot + 1);
    expect(s.thievesLost).toBe(1);
  });

  it('le butin en argent est plafonné selon le niveau', () => {
    const s = phase2();
    s.money = 50_000;
    G.spawnThief(s); s.thief!.target = 'cash';
    s.thief!.level = 1; expect(G.lootOf(s, s.thief!).cash).toBe(270);
    s.thief!.level = 5; expect(G.lootOf(s, s.thief!).cash).toBe(750);
  });

  it('il emporte les meilleures pièces au chaud', () => {
    const s = phase2();
    s.stock = [{ uid: 1, product: 'ribs', quality: 0.3, age: 0 }, { uid: 2, product: 'epaule', quality: 1, age: 0 }];
    G.spawnThief(s); s.thief!.target = 'stock'; s.thief!.level = 1;
    G.letThiefGo(s);
    expect(s.stock.map((x) => x.uid)).toEqual([1]);
  });

  it('il peut voler une pièce sur la grille', () => {
    const s = phase2();
    s.slots[2] = { uid: 9, product: 'poitrine', temp: 60, smoke: 1, smokeW: 1, burn: 0, hours: 3, ready: false, dry: false };
    G.spawnThief(s); s.thief!.target = 'grill';
    G.letThiefGo(s);
    expect(s.slots.every((m) => !m)).toBe(true);
  });

  it('le laisser filer coûte un peu de réputation et programme le suivant', () => {
    const s = phase2();
    const rep = s.rep;
    G.spawnThief(s);
    G.letThiefGo(s);
    expect(s.rep).toBeLessThan(rep);
    expect(s.nextThief).toBeGreaterThan(s.clock + 7.9);
  });
});

describe('combat', () => {
  it('à mains nues si on n’est inscrit nulle part, sinon niveau tiré de la puissance de combat', () => {
    const s = phase2();
    expect(G.fighterLevel(s)).toBe(-1);
    expect(G.fightStyle(s)).toBe('muay');
    s.martial.bjj = { unlocked: true, level: 0 };
    expect(G.fighterLevel(s)).toBe(0);
    for (const c of G.COMBAT) s.martial[c.id] = { unlocked: true, level: G.MAX_LEVEL };
    expect(G.fightPower(s)).toBe(G.MAX_FIGHT_POWER);
    expect(G.fighterLevel(s)).toBe(G.MAX_FIGHTER_LEVEL);
    expect(G.MAX_FIGHTER_LEVEL).toBeGreaterThan(5); // tout au max : au-dessus des voleurs ordinaires
  });

  it('le style du combat est la discipline la mieux maîtrisée (le MMA à égalité)', () => {
    const s = phase2();
    s.martial.bjj = { unlocked: true, level: 4 };
    s.martial.muay = { unlocked: true, level: 2 };
    expect(G.fightStyle(s)).toBe('bjj');
    s.martial.mma = { unlocked: true, level: 4 };
    expect(G.fightStyle(s)).toBe('mma');
  });

  it('plus ta puissance de combat est grande, plus le combat est facile (partition et seuil)', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 3;
    s.martial.muay = { unlocked: true, level: 0 };
    const weak = G.fightSetup(s);
    s.martial.muay.level = 5; s.martial.bjj = { unlocked: true, level: 5 };
    const strong = G.fightSetup(s);
    expect(strong.chartLevel).toBeLessThan(weak.chartLevel);
    expect(strong.required).toBeLessThan(weak.required);
    // À mains nues, c'est encore plus dur qu'un débutant inscrit
    for (const c of G.COMBAT) s.martial[c.id] = { unlocked: false, level: 0 };
    expect(G.fightSetup(s).required).toBeGreaterThan(weak.required);
  });

  it('un niveau de MMA vaut plus qu’un niveau dans une autre discipline', () => {
    const base = () => { const s = phase2(); G.spawnThief(s); s.thief!.level = 4; for (const c of G.COMBAT) s.martial[c.id] = { unlocked: true, level: 2 }; return s; };
    const a = base(); a.martial.muay.level = 3;
    const b2 = base(); b2.martial.mma.level = 3;
    expect(G.fightSetup(b2).required).toBeLessThan(G.fightSetup(a).required);
  });

  it('un voleur plus fort donne un combat plus long', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 1;
    const a = G.fightSetup(s).notes;
    s.thief!.level = 5;
    expect(G.fightSetup(s).notes).toBeGreaterThan(a);
  });

  it('victoire : KO, récompense, réputation, voleur suivant programmé', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 2;
    const money = s.money, rep = s.rep;
    const r = G.resolveFight(s, 1);
    expect(r.won).toBe(true);
    expect(r.bounty).toBe(140);
    expect(s.money).toBe(money + 140);
    expect(s.rep).toBeGreaterThan(rep);
    expect(s.thief).toBeNull();
    expect(s.thievesBeaten).toBe(1);
  });

  it('défaite : il s’enfuit avec le butin', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.target = 'cash'; s.thief!.level = 4;
    const r = G.resolveFight(s, 0.2);
    expect(r.won).toBe(false);
    expect(s.money).toBeLessThan(1000);
    expect(s.thievesLost).toBe(1);
    expect(s.thief).toBeNull();
  });

  it('les seuils restent jouables (entre 45 et 85 %)', () => {
    const s = phase2();
    G.spawnThief(s);
    for (let lvl = 1; lvl <= 5; lvl++) for (const L of [-1, 0, 2, 5]) {
      s.thief!.level = lvl;
      for (const c of G.COMBAT) s.martial[c.id] = { unlocked: L >= 0, level: Math.max(0, L) };
      const { required, chartLevel } = G.fightSetup(s);
      expect(required).toBeGreaterThanOrEqual(0.45); expect(required).toBeLessThanOrEqual(0.85);
      expect(chartLevel).toBeGreaterThanOrEqual(0); expect(chartLevel).toBeLessThanOrEqual(4);
    }
  });

  it('une sauvegarde ancienne n’a pas de voleur en cours', async () => {
    const { revive } = await import('../src/scripts/smoker-game/save');
    const old: Record<string, unknown> = { ...G.createState() };
    delete old.thief; delete old.nextThief;
    const s = revive(old)!;
    expect(s.thief).toBeNull();
    expect(s.nextThief).toBe(0);
  });
});
