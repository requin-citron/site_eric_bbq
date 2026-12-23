// Tests de non-régression : l'équilibrage et le déroulé d'une partie de référence.
// Si un de ces tests casse après un changement voulu (prix, inertie…), vérifie le diff puis mets
// à jour les références avec `npm run test:update`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { playBot } from './helpers/bot';
import { seedRandom } from './helpers/random';

afterEach(() => { vi.restoreAllMocks(); });

describe('équilibrage : 2 500 € encaissables en moins d’une heure', () => {
  // Joueur attentif (réagit toutes les 3 s réelles) et joueur plus lent (toutes les 6 s).
  it.each([
    ['attentif', 0.25, 1], ['attentif', 0.25, 2], ['attentif', 0.25, 3],
    ['lent', 0.5, 1], ['lent', 0.5, 2], ['lent', 0.5, 3],
  ])('joueur %s (graine %i)', (_name, react, seed) => {
    seedRandom(seed);
    const r = playBot(react as number);
    expect(r.over).toBe(false);
    expect(r.won).toBe(true);
    expect(r.days).toBeGreaterThan(2);       // pas trivial
    expect(r.minutesAtX1).toBeLessThan(45);  // finissable en moins d'une heure, même en ×1
    expect(r.avgQuality).toBeGreaterThan(0.7);
    expect(r.rep).toBeGreaterThan(3);
  });

  it('un feu bien tenu reste dans la zone grâce à l’inertie', () => {
    seedRandom(7);
    const r = playBot(0.25, 3);
    expect(r.tempMin).toBeGreaterThan(G.ZONE.min - 10);
    expect(r.tempMax).toBeLessThan(G.ZONE.max + 5);
  });

  it('l’automatisation reste du contenu de fin de jeu (pas atteignable avant 2 500 € encaissés)', () => {
    const auto = G.UPGRADES.filter((u) => u.branch === 'auto');
    expect(auto).toHaveLength(3);
    for (const u of auto) expect(u.cost).toBeGreaterThanOrEqual(1500);
    expect(auto.reduce((a, u) => a + u.cost, 0)).toBeGreaterThan(5000);
  });

  it('un joueur qui ne fait rien ne gagne rien', () => {
    seedRandom(1);
    const s = G.createState();
    for (let t = 0; t < 24 * 3; t += 0.02) { G.step(s, 0.02); }
    expect(s.totalEarned).toBe(0);
    expect(s.lost).toBeGreaterThan(0);
  });
});

describe('références figées', () => {
  it('constantes d’équilibrage', () => {
    expect({
      products: G.PRODUCTS, upgrades: G.UPGRADES.map(({ id, cost, requires }) => ({ id, cost, requires })),
      logPacks: G.LOG_PACKS, zone: G.ZONE, start: G.createState(),
    }).toMatchSnapshot();
  });

  it('déroulé d’une journée de référence (actions fixes, hasard fixé)', () => {
    seedRandom(2024);
    const s = G.createState();
    s.prepUntil = 0; // journée de référence = une journée d'ouverture normale (sans le jour 0 de préparation)
    const trace: string[] = [];
    // Script : on allume, on charge à 9 h, on entretient le feu, on sort et on sert.
    G.addLog(s); G.addLog(s);
    for (let i = 0; i < 24 * 50; i++) {
      const before = Math.floor(s.clock);
      G.step(s, 0.02);
      if (s.fuel < 30) G.addLog(s);
      if (Math.abs(s.clock - 9) < 0.01) {
        G.toggleLid(s);
        G.loadMeat(s, 0, 'ribs'); G.loadMeat(s, 1, 'poitrine'); G.loadMeat(s, 2, 'saucisses'); G.loadMeat(s, 3, 'saucisses');
        G.toggleLid(s);
      }
      if (s.slots.some((m) => m && G.statusOf(m) === 'ready')) {
        G.toggleLid(s);
        s.slots.forEach((m, k) => { if (m && G.statusOf(m) === 'ready') G.pullMeat(s, k); });
        G.toggleLid(s);
      }
      for (const c of [...s.customers]) if (G.canServe(s, c)) G.serve(s, c.id);
      if (Math.floor(s.clock) !== before) {
        trace.push(`${G.clockLabel(s)} ${s.temp.toFixed(1)}°C bois=${s.fuel.toFixed(1)} fumée=${s.smokeQ.toFixed(2)} ${Math.round(s.money)}€ clients=${s.customers.length} servis=${s.served} rép=${s.rep.toFixed(2)}`);
      }
      s.messages.length = 0;
    }
    expect(trace).toMatchSnapshot();
  });
});
