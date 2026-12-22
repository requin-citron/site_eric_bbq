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

  it('les voleurs deviennent plus forts à mesure qu’on en bat', () => {
    const s = phase2();
    s.thievesBeaten = 12;
    expect(G.spawnThief(s).level).toBeGreaterThanOrEqual(5);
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
  it('on peut se battre à mains nues si on n’est inscrit nulle part', () => {
    const s = phase2();
    expect(G.fightOptions(s)).toEqual([{ id: 'muay', label: 'À mains nues', level: 0 }]);
    s.martial.bjj = { unlocked: true, level: 2 };
    expect(G.fightOptions(s).map((o) => o.id)).toEqual(['bjj']);
  });

  it('plus tu es gradé, plus le combat est facile (partition et seuil)', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 3;
    s.martial.muay = { unlocked: true, level: 0 };
    const weak = G.fightSetup(s, 'muay');
    s.martial.muay.level = 5;
    const strong = G.fightSetup(s, 'muay');
    expect(strong.chartLevel).toBeLessThan(weak.chartLevel);
    expect(strong.required).toBeLessThan(weak.required);
    // À mains nues, c'est encore plus dur que débutant inscrit
    s.martial.muay = { unlocked: false, level: 0 };
    expect(G.fightSetup(s, 'muay').required).toBeGreaterThan(weak.required);
  });

  it('le MMA compte un niveau de plus', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 3;
    s.martial.muay = { unlocked: true, level: 2 };
    s.martial.mma = { unlocked: true, level: 2 };
    expect(G.fightSetup(s, 'mma').required).toBeLessThan(G.fightSetup(s, 'muay').required);
  });

  it('un voleur plus fort donne un combat plus long', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 1;
    const a = G.fightSetup(s, 'muay').notes;
    s.thief!.level = 5;
    expect(G.fightSetup(s, 'muay').notes).toBeGreaterThan(a);
  });

  it('victoire : KO, récompense, réputation, voleur suivant programmé', () => {
    const s = phase2();
    G.spawnThief(s); s.thief!.level = 2;
    const money = s.money, rep = s.rep;
    const r = G.resolveFight(s, 'muay', 1);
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
    const r = G.resolveFight(s, 'muay', 0.2);
    expect(r.won).toBe(false);
    expect(s.money).toBeLessThan(1000);
    expect(s.thievesLost).toBe(1);
    expect(s.thief).toBeNull();
  });

  it('les seuils restent jouables (entre 45 et 92 %)', () => {
    const s = phase2();
    G.spawnThief(s);
    for (let lvl = 1; lvl <= 5; lvl++) for (const L of [0, 5]) {
      s.thief!.level = lvl; s.martial.muay = { unlocked: true, level: L };
      const { required, chartLevel } = G.fightSetup(s, 'muay');
      expect(required).toBeGreaterThanOrEqual(0.45); expect(required).toBeLessThanOrEqual(0.92);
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
