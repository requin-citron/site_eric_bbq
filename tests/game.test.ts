// Tests unitaires de la simulation (src/scripts/smoker-game/game.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { seedRandom } from './helpers/random';

/** Fait tourner la simulation `hours` heures, avec un éventuel geste à chaque pas. */
function run(s: G.State, hours: number, each?: (s: G.State) => void) {
  for (let t = 0; t < hours - 1e-9; t += 0.02) { G.step(s, 0.02); each?.(s); }
}
/** Un feu entretenu : on remet une bûche dès que le foyer passe sous 40. */
const keepFire = (s: G.State) => { if (s.fuel < 40) { s.logs = 99; G.addLog(s); } };
/** Pas minuscule, pour recalculer la fumée sans faire bouger le reste. */
const tick = (s: G.State) => G.step(s, 0.001);

beforeEach(() => { seedRandom(42); });
afterEach(() => { vi.restoreAllMocks(); });

describe('état initial', () => {
  it('démarre à 8 h avec 150 €, 4 emplacements vides et un frigo garni', () => {
    const s = G.createState();
    expect(G.clockLabel(s)).toBe('08:00');
    expect(G.dayOf(s)).toBe(0);
    expect(G.isPrep(s)).toBe(true);
    expect(s.money).toBe(150);
    expect(s.slots).toEqual([null, null, null, null]);
    expect(G.slotCount(s)).toBe(4);
    expect(s.fridge).toEqual({ saucisses: 3, filet: 0, ribs: 1, poitrine: 1, epaule: 0 });
    expect(s.over).toBe(false);
  });
});

describe('le feu', () => {
  it('une bûche consomme le stock et ajoute 25 de bois', () => {
    const s = G.createState();
    expect(G.addLog(s)).toBe(true);
    expect(s.logs).toBe(7);
    expect(s.fuel).toBe(25);
    expect(s.freshLog).toBe(1);
  });

  it('refuse une bûche sans stock ou foyer plein', () => {
    const s = G.createState();
    s.logs = 0;
    expect(G.addLog(s)).toBe(false);
    expect(s.messages.at(-1)?.tone).toBe('warn');
    s.logs = 5; s.fuel = 95;
    expect(G.addLog(s)).toBe(false);
    expect(s.logs).toBe(5);
  });

  it('a de l’inertie : il ne monte pas en flèche, mais atteint la zone en quelques heures', () => {
    const s = G.createState();
    s.fuel = 60;
    run(s, 1, keepFire);
    expect(s.temp).toBeGreaterThan(55);
    expect(s.temp).toBeLessThan(85);
    run(s, 5, keepFire);
    expect(s.temp).toBeGreaterThanOrEqual(G.ZONE.min);
    expect(s.temp).toBeLessThanOrEqual(G.ZONE.max);
  });

  it('ouvrir le couvercle refroidit, mais modérément', () => {
    const s = G.createState();
    s.fuel = 60; s.temp = 120;
    G.toggleLid(s);
    run(s, 0.25, keepFire);
    expect(s.temp).toBeLessThan(118);
    expect(s.temp).toBeGreaterThan(105);
  });

  it('le bois brûle plus vite clapet ouvert, et moins vite avec le foyer isolé', () => {
    const burn = (vent: number, insul: boolean) => {
      const s = G.createState();
      s.fuel = 80; s.vent = vent; s.upg.insul = insul;
      run(s, 1);
      return 80 - s.fuel;
    };
    expect(burn(0.5, false)).toBeCloseTo(7.5, 1);
    expect(burn(1, false)).toBeGreaterThan(burn(0, false));
    expect(burn(0.5, true)).toBeCloseTo(7.5 * 0.65, 1);
  });

  it('chauffe trop si on ouvre grand le clapet avec un foyer plein', () => {
    const s = G.createState();
    s.fuel = 100; s.vent = 1;
    run(s, 6, (st) => { if (st.fuel < 60) { st.logs = 99; G.addLog(st); } });
    expect(s.temp).toBeGreaterThan(170);
  });
});

describe('la fumée', () => {
  it('pas de feu, pas de fumée', () => {
    const s = G.createState();
    tick(s);
    expect(s.smokeQ).toBe(-1);
  });

  it('bleue avec un feu réglé', () => {
    const s = G.createState();
    s.fuel = 50; s.vent = 0.5; s.temp = 120;
    tick(s);
    expect(s.smokeQ).toBeGreaterThan(0.6);
  });

  it('blanche avec un foyer bourré, clapet fermé, bûche fraîche', () => {
    const s = G.createState();
    s.fuel = 95; s.vent = 0.05; s.freshLog = 1; s.temp = 120;
    tick(s);
    expect(s.smokeQ).toBeLessThan(0.35);
  });

  it('le chêne sec réduit la fumée blanche d’une bûche', () => {
    const q = (oak: boolean) => {
      const s = G.createState();
      s.fuel = 60; s.vent = 0.4; s.freshLog = 1; s.temp = 120; s.upg.oak = oak;
      tick(s);
      return s.smokeQ;
    };
    expect(q(true)).toBeGreaterThan(q(false));
  });
});

describe('la viande', () => {
  const lidOpen = () => { const s = G.createState(); s.lid = true; return s; };

  it('se pose couvercle ouvert, depuis le frigo', () => {
    const s = lidOpen();
    expect(G.loadMeat(s, 0, 'ribs')).toBe(true);
    expect(s.fridge.ribs).toBe(0);
    expect(s.slots[0]?.product).toBe('ribs');
    expect(s.money).toBe(150); // déjà payée à l'achat
  });

  it('ne se pose pas couvercle fermé, frigo vide ou emplacement pris', () => {
    const closed = G.createState();
    expect(G.loadMeat(closed, 0, 'ribs')).toBe(false);
    const s = lidOpen();
    expect(G.loadMeat(s, 0, 'epaule')).toBe(false); // frigo vide
    G.loadMeat(s, 0, 'ribs');
    expect(G.loadMeat(s, 0, 'saucisses')).toBe(false);
  });

  it('avant 45 % de la barre, trop crue : on ne peut que la jeter (pas de farm de viande ratée)', () => {
    const s = lidOpen();
    G.loadMeat(s, 0, 'ribs');
    const fillAt = (t: number) => G.cookFill({ ...s.slots[0]!, temp: t });
    s.slots[0]!.temp = 89; // pas encore à point, mais bien avancée : vendable, avec une note réduite
    expect(G.isSellable(s.slots[0]!)).toBe(true);
    expect(G.qualityOf(s.slots[0]!)).toBeLessThan(1);
    expect(fillAt(50)).toBeLessThan(G.MIN_SELL_FILL);
    s.slots[0]!.temp = 50;
    expect(G.isSellable(s.slots[0]!)).toBe(false);
    expect(G.pullMeat(s, 0)).toBe(true);
    expect(s.slots[0]).toBeNull();
    expect(s.stock).toHaveLength(0);
    expect(s.messages.at(-1)?.text).toMatch(/pas cuite.*poubelle/);
  });

  it('se sort couvercle ouvert et part au stock avec sa note', () => {
    const s = lidOpen();
    G.loadMeat(s, 0, 'saucisses');
    s.slots[0]!.temp = 74; s.slots[0]!.smoke = 1; s.slots[0]!.smokeW = 1;
    expect(G.pullMeat(s, 0)).toBe(true);
    expect(s.slots[0]).toBeNull();
    expect(s.stock).toHaveLength(1);
    expect(s.stock[0].quality).toBeCloseTo(1, 5);
  });

  it('ne se sort pas couvercle fermé', () => {
    const s = lidOpen();
    G.loadMeat(s, 0, 'saucisses');
    s.lid = false;
    expect(G.pullMeat(s, 0)).toBe(false);
  });

  const meat = (product: G.ProductId, d: number, smoke = 1, burn = 0, over = 0): G.Meat => ({
    uid: 1, product, temp: G.PRODUCTS[product].target + d, smoke, smokeW: 1, burn, over, hours: 5, ready: false, dry: false,
  });

  it.each([
    [-12, 0.25], [-5, 0.65], [-1, 0.9], [0, 1], [10, 1], [25, 1],
  ])('note de cuisson à %i °C de la cible : %f', (d, expected) => {
    expect(G.qualityOf(meat('ribs', d))).toBeCloseTo(expected, 5);
  });

  it.each([
    [0, 1], [0.25, 1], [0.625, 0.75], [0.99, 0.5067],
  ])('surcuisson %f : note %f', (over, expected) => {
    expect(G.qualityOf(meat('ribs', 5, 1, 0, over))).toBeCloseTo(expected, 3);
  });

  it('la fumée compte pour 60 % de la note, la brûlure la fait chuter, carbonisée elle ne vaut rien', () => {
    expect(G.qualityOf(meat('ribs', 2, 0))).toBeCloseTo(0.4, 5);
    expect(G.stars(G.qualityOf(meat('ribs', 2, 0.5)))).toBeLessThan(3); // moitié blanche : une étoile perdue
    expect(G.qualityOf(meat('ribs', 2, 1, 0.2))).toBeCloseTo(0.88, 5);
    expect(G.qualityOf(meat('ribs', 2, 1, 1))).toBe(0);
    expect(G.statusOf(meat('ribs', 2, 1, 1))).toBe('burnt');
  });

  it('sans fumée (cuite couvercle ouvert), elle plafonne à 1 étoile', () => {
    const cook = (lid: boolean) => {
      const s = G.createState();
      s.slots[0] = { ...meat('saucisses', 0), temp: 5, smoke: 0, smokeW: 0, hours: 0 };
      s.lid = lid;
      while (G.statusOf(s.slots[0]!) !== 'ready') { s.temp = 125; s.fuel = 40; s.vent = 0.6; G.step(s, 0.02); }
      return s.slots[0]!;
    };
    const open = cook(true);
    expect(G.tookNoSmoke(open)).toBe(true);
    expect(G.stars(G.qualityOf(open))).toBe(1);
    expect(G.stars(G.qualityOf(cook(false)))).toBe(3);
    // couvercle ouvert la moitié du temps : la moitié de la fumée
    expect(G.qualityOf({ ...meat('ribs', 2), smoke: 0.5, smokeW: 1 })).toBeCloseTo(0.7, 5);
  });

  describe('hors de la zone low & slow', () => {
    /** Heures pour que des ribs soient à point, chambre maintenue à `chamber` °C. */
    const hoursToReady = (chamber: number) => {
      const s = G.createState();
      s.slots[0] = { ...meat('ribs', 0), temp: 5, hours: 0 };
      let h = 0;
      while (G.statusOf(s.slots[0]!) !== 'ready' && G.statusOf(s.slots[0]!) !== 'burnt' && h < 60) {
        s.temp = chamber; s.fuel = 0; // chambre forcée à température fixe
        G.step(s, 0.05); h += 0.05;
      }
      return { h, burn: s.slots[0]!.burn, status: G.statusOf(s.slots[0]!) };
    };

    it('trop froid : la cuisson n’avance presque plus', () => {
      expect(G.cookSpeed(120)).toBe(1);
      expect(G.cookSpeed(G.ZONE.min)).toBe(1);
      expect(G.cookSpeed(95)).toBeLessThan(0.35);
      expect(G.cookSpeed(80)).toBeLessThan(0.06);
      expect(hoursToReady(98).h).toBeGreaterThan(hoursToReady(120).h * 3);
    });

    it('dans la zone : la barre de brûlure ne bouge pas', () => {
      expect(hoursToReady(130).burn).toBe(0);
      expect(hoursToReady(G.ZONE.max).burn).toBe(0);
    });

    it('trop chaud : la viande brûle, et carbonise si on pousse', () => {
      const warm = hoursToReady(150);
      expect(warm.burn).toBeGreaterThan(0.1);
      expect(warm.status).toBe('ready'); // abîmée, mais encore vendable
      const r = hoursToReady(185);
      expect(r.status).toBe('burnt'); // les barres se rejoignent avant même la cuisson
      expect(r.burn).toBeLessThan(1);
    });

    it('le repère « à point » dépend de la viande : zone rouge courte, moins de marge', () => {
      const forgotten = (id: G.ProductId) => {
        const s = G.createState();
        s.slots[0] = { ...meat(id, 2), over: 0 };
        let h = 0;
        while (G.statusOf(s.slots[0]!) !== 'burnt' && h < 20) { s.temp = 125; s.fuel = 0; G.step(s, 0.02); h += 0.02; }
        return h;
      };
      expect(G.PRODUCTS.saucisses.mark).toBeGreaterThan(G.PRODUCTS.epaule.mark);
      expect(forgotten('saucisses')).toBeLessThan(forgotten('epaule') * 0.6);
    });

    it('une pièce oubliée sur la grille passe trop cuite puis carbonisée, sans brûlure', () => {
      const s = G.createState();
      s.slots[0] = meat('ribs', 3); // à point
      const forget = (h: number) => { for (let i = 0; i < h / 0.05; i++) { s.temp = 125; s.fuel = 0; G.step(s, 0.05); } };
      forget(0.5);
      expect(G.statusOf(s.slots[0]!)).toBe('ready');
      forget(1.5);
      expect(G.statusOf(s.slots[0]!)).toBe('dry');
      forget(2);
      expect(G.statusOf(s.slots[0]!)).toBe('burnt');
      expect(s.slots[0]!.burn).toBe(0); // la barre rayée, c'est seulement la chaleur
    });

    it('une pièce carbonisée se jette : elle ne va pas au stock', () => {
      const s = lidOpen();
      s.slots[0] = meat('ribs', 5, 1, 1);
      expect(G.pullMeat(s, 0)).toBe(true);
      expect(s.slots[0]).toBeNull();
      expect(s.stock).toHaveLength(0);
      expect(s.messages.at(-1)?.text).toMatch(/poubelle/);
    });

    it('l’apprenti jette les pièces carbonisées', () => {
      const s = G.createState();
      s.upg.apprenti = true;
      s.slots[0] = meat('ribs', 5, 1, 1);
      G.step(s, 0.5);
      expect(s.slots[0]).toBeNull();
      expect(s.stock).toHaveLength(0);
    });
  });

  it('statuts : cru, cuisson, plateau, à point, trop cuit', () => {
    expect(G.statusOf(meat('ribs', -80))).toBe('raw');
    expect(G.statusOf(meat('ribs', -20))).toBe('cooking');
    expect(G.statusOf({ ...meat('epaule', 0), temp: 68 })).toBe('stall');
    expect(G.statusOf({ ...meat('ribs', 0), temp: 68 })).toBe('cooking'); // pas de plateau pour les ribs
    expect(G.statusOf(meat('ribs', 5))).toBe('ready');
    expect(G.statusOf(meat('ribs', 12))).toBe('ready'); // c'est le temps passé après la cible qui dessèche
    expect(G.statusOf(meat('ribs', 5, 1, 0, 0.6))).toBe('dry');
    expect(G.statusOf(meat('ribs', 5, 1, 0, 1))).toBe('burnt');
    // la brûlure rejoint la barre de cuisson : brûlée, même avant le repère « à point »
    expect(G.statusOf(meat('ribs', -10, 1, 0.3))).toBe('cooking');
    expect(G.statusOf(meat('ribs', -10, 1, 0.5))).toBe('burnt');
    expect(G.statusOf(meat('ribs', 2, 1, 0.4))).toBe('burnt');
  });

  it('l’épaule cale pendant le plateau (stall)', () => {
    const rise = (from: number) => {
      const s = G.createState();
      s.fuel = 100; s.temp = 120; s.vent = 0.45;
      s.slots[0] = { ...meat('epaule', 0), temp: from };
      G.step(s, 0.5);
      return s.slots[0]!.temp - from;
    };
    expect(rise(66)).toBeLessThan(rise(55) * 0.4);
  });

  it('ne prévient PAS quand une pièce est à point ou sèche (sans sonde, il faut aller voir)', () => {
    const s = G.createState();
    s.fuel = 60; s.temp = 140;
    s.slots[0] = { ...meat('saucisses', -0.5), smoke: 1 };
    run(s, 3);
    expect(s.slots[0]!.ready).toBe(true);
    expect(s.slots[0]!.dry).toBe(true);
    expect(s.messages.some((m) => /point|sèch|sech/i.test(m.text))).toBe(false);
  });
});

describe('le stand', () => {
  it('servir rapporte prix × qualité × réputation', () => {
    const s = G.createState();
    s.stock.push({ uid: 1, product: 'ribs', quality: 1, age: 0 });
    s.customers.push({ id: 9, product: 'ribs', patience: 3, max: 3.5 });
    expect(G.canServe(s, s.customers[0])).toBe(true);
    expect(G.serve(s, 9)).toBe(true);
    // 36 × (0,6 + 0,6) × (0,85 + 2,5 × 0,06) = 43,2
    expect(s.money).toBe(150 + 43);
    expect(s.totalEarned).toBe(43);
    expect(s.served).toBe(1);
    expect(s.customers).toHaveLength(0);
    expect(s.rep).toBeGreaterThan(2.5);
  });

  it('la sauce maison ajoute 20 %', () => {
    const s = G.createState();
    s.upg.sauce = true;
    s.stock.push({ uid: 1, product: 'ribs', quality: 1, age: 0 });
    s.customers.push({ id: 9, product: 'ribs', patience: 3, max: 3.5 });
    G.serve(s, 9);
    expect(s.totalEarned).toBe(52);
  });

  it('sert la meilleure pièce du stock', () => {
    const s = G.createState();
    s.stock.push({ uid: 1, product: 'ribs', quality: 0.4, age: 0 }, { uid: 2, product: 'ribs', quality: 0.95, age: 0 });
    s.customers.push({ id: 9, product: 'ribs', patience: 3, max: 3.5 });
    G.serve(s, 9);
    expect(s.stock.map((x) => x.uid)).toEqual([1]);
  });

  it('refuse de servir sans stock', () => {
    const s = G.createState();
    s.customers.push({ id: 9, product: 'ribs', patience: 3, max: 3.5 });
    expect(G.serve(s, 9)).toBe(false);
    expect(s.customers).toHaveLength(1);
  });

  it('un client impatient part et coûte un peu de réputation', () => {
    const s = G.createState();
    s.clock = 12;
    s.customers.push({ id: 9, product: 'ribs', patience: 0.01, max: 3.5 });
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // aucun nouveau client
    G.step(s, 0.02);
    expect(s.customers).toHaveLength(0);
    expect(s.lost).toBe(1);
    expect(s.rep).toBeCloseTo(2.44, 5);
  });

  it('pas de clients quand le stand est fermé', () => {
    const s = G.createState();
    s.clock = 22.5;
    vi.spyOn(Math, 'random').mockReturnValue(0); // arrivée garantie si ouvert
    run(s, 8);
    expect(s.customers).toHaveLength(0);
    expect(G.isOpen(s)).toBe(false);
  });

  it('jour 0 : journée de préparation, aucun client, le stand ouvre le jour 1 à 11 h', () => {
    const s = G.createState();
    vi.spyOn(Math, 'random').mockReturnValue(0); // arrivée garantie si ouvert
    run(s, 15.9); // jusqu'à 23 h 54 du jour 0
    expect(s.customers).toHaveLength(0);
    expect(G.isOpen(s)).toBe(false);
    expect(s.messages.some((m) => /préparation/.test(m.text))).toBe(true);
    run(s, 11.2); // jour 1, 11 h passées
    expect(G.dayOf(s)).toBe(1);
    expect(G.isOpen(s)).toBe(true);
  });

  it('les vieilles sauvegardes (sans jour de préparation) ouvrent normalement', () => {
    const s = G.createState();
    delete s.prepUntil;
    s.clock = 12;
    expect(G.isOpen(s)).toBe(true);
  });

  it('les clients arrivent quand le stand est ouvert', () => {
    const s = G.createState();
    s.prepUntil = 0;
    s.clock = 11;
    run(s, 6);
    expect(s.customers.length + s.lost).toBeGreaterThan(0);
  });

  it('ferme à 22 h, renvoie la file et annonce la recette du jour', () => {
    const s = G.createState();
    s.prepUntil = 0;
    s.clock = 21.99; s.dayEarned = 321;
    s.customers.push({ id: 9, product: 'ribs', patience: 3, max: 3.5 });
    G.step(s, 0.02);
    expect(s.customers).toHaveLength(0);
    expect(s.dayEarned).toBe(0);
    expect(s.messages.some((m) => m.text.includes('+321'))).toBe(true);
  });
});

describe('achats et arbre de compétences', () => {
  it('bois et viande coûtent leur prix', () => {
    const s = G.createState();
    expect(G.buyLogs(s, 0)).toBe(true);
    expect(s.logs).toBe(8 + G.LOG_PACKS[0].qty);
    expect(s.money).toBe(150 - G.LOG_PACKS[0].cost);
    expect(G.buyMeat(s, 'epaule')).toBe(true);
    expect(s.fridge.epaule).toBe(1);
    expect(s.money).toBe(150 - G.LOG_PACKS[0].cost - G.PRODUCTS.epaule.cost);
  });

  it('refuse un achat sans argent', () => {
    const s = G.createState();
    s.money = 2;
    expect(G.buyMeat(s, 'ribs')).toBe(false);
    expect(G.buyLogs(s, 0)).toBe(false);
    expect(s.money).toBe(2);
  });

  it('chaque branche se débloque dans l’ordre', () => {
    const s = G.createState();
    s.money = 10_000;
    const u = (id: G.UpgradeId) => G.UPGRADES.find((x) => x.id === id)!;
    expect(G.nodeState(s, u('insul'))).toBe('locked');
    expect(G.buyUpgrade(s, 'insul')).toBe(false);
    expect(G.buyUpgrade(s, 'oak')).toBe(true);
    expect(G.nodeState(s, u('oak'))).toBe('owned');
    expect(G.nodeState(s, u('insul'))).toBe('available');
    expect(G.buyUpgrade(s, 'oak')).toBe(false); // déjà acheté
  });

  it('chaque branche a 3 paliers et chaque palier dépend du précédent', () => {
    for (const b of G.BRANCHES) {
      const nodes = G.UPGRADES.filter((u) => u.branch === b.id).sort((x, y) => x.tier - y.tier);
      expect(nodes.map((n) => n.tier)).toEqual([1, 2, 3]);
      expect(nodes[0].requires).toBeUndefined();
      expect(nodes[1].requires).toBe(nodes[0].id);
      expect(nodes[2].requires).toBe(nodes[1].id);
    }
  });

  it('les grilles ajoutent des emplacements', () => {
    const s = G.createState();
    s.money = 10_000;
    G.buyUpgrade(s, 'probe'); G.buyUpgrade(s, 'racks1');
    expect(G.slotCount(s)).toBe(6);
    expect(s.slots).toHaveLength(6);
    G.buyUpgrade(s, 'racks2');
    expect(s.slots).toHaveLength(8);
  });

  it('le commis remet une bûche quand le feu faiblit', () => {
    const s = G.createState();
    s.upg.commis = true; s.fuel = 10; s.temp = 110;
    G.step(s, 0.02);
    expect(s.fuel).toBeGreaterThan(30);
    expect(s.logs).toBe(7);
  });
});

describe('automatisation (employés)', () => {
  const ready = (product: G.ProductId): G.Meat => ({ uid: 77, product, temp: G.PRODUCTS[product].target + 3, smoke: 1, smokeW: 1, burn: 0, hours: 5, ready: true, dry: false });
  const auto = () => { const s = G.createState(); s.fuel = 60; s.temp = 120; return s; };

  it('branche de fin de jeu : 3 employés à 1 500 € et plus, dans l’ordre', () => {
    const s = G.createState();
    s.money = 100_000;
    expect(G.buyUpgrade(s, 'second')).toBe(false);
    expect(G.buyUpgrade(s, 'apprenti')).toBe(true);
    expect(G.buyUpgrade(s, 'second')).toBe(true);
    expect(G.buyUpgrade(s, 'serveur')).toBe(true);
    expect(s.money).toBe(100_000 - 1500 - 1800 - 2000);
  });

  it('sans employé, rien ne se fait tout seul', () => {
    const s = auto();
    s.slots[0] = ready('ribs');
    run(s, 0.5);
    expect(s.slots[0]).not.toBeNull();
    expect(s.stock).toHaveLength(0);
  });

  it('l’apprenti sort les pièces à point, même couvercle fermé', () => {
    const s = auto();
    s.upg.apprenti = true;
    s.slots[0] = ready('ribs');
    s.slots[1] = { ...ready('epaule'), temp: 40, ready: false }; // pas cuite : on n'y touche pas
    run(s, 0.2);
    expect(s.lid).toBe(false);
    expect(s.slots[0]).toBeNull();
    expect(s.slots[1]).not.toBeNull();
    expect(s.stock.map((x) => x.product)).toEqual(['ribs']);
    expect(s.stock[0].quality).toBeGreaterThan(0.9);
  });

  it('le second remplit la grille avec le frigo, puis rachète quand il est vide', () => {
    const s = auto();
    s.upg.second = true;
    s.fridge = { saucisses: 1, filet: 0, ribs: 0, poitrine: 0, epaule: 0 };
    const money = s.money;
    run(s, 0.2);
    expect(s.slots.every(Boolean)).toBe(true);
    expect(s.fridge.saucisses).toBe(0);
    expect(s.money).toBeLessThan(money); // il a acheté le reste
  });

  it('le second lance en priorité ce qu’un client attend', () => {
    const s = auto();
    s.customers.push({ id: 5, product: 'filet', patience: 3, max: 3.5 });
    expect(G.nextToCook(s)).toBe('filet');
    s.stock.push({ uid: 1, product: 'filet', quality: 1, age: 0 });
    expect(G.nextToCook(s)).not.toBe('filet');
  });

  it('le second n’achète pas s’il n’y a pas de quoi', () => {
    const s = auto();
    s.upg.second = true; s.money = 5;
    s.fridge = { saucisses: 0, filet: 0, ribs: 0, poitrine: 0, epaule: 0 };
    run(s, 0.2);
    expect(s.slots.every((m) => m === null)).toBe(true);
    expect(s.money).toBe(5);
  });

  it('le serveur sert les clients dès que la pièce est au chaud', () => {
    const s = auto();
    s.upg.serveur = true; s.clock = 12;
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    s.stock.push({ uid: 1, product: 'ribs', quality: 1, age: 0 });
    s.customers.push({ id: 5, product: 'ribs', patience: 3, max: 3.5 }, { id: 6, product: 'epaule', patience: 3, max: 3.5 });
    run(s, 0.2);
    expect(s.served).toBe(1);
    expect(s.customers.map((c) => c.id)).toEqual([6]);
  });

  it('avec toute l’équipe, le stand tourne seul (il suffit d’entretenir le feu)', () => {
    seedRandom(11);
    const s = auto();
    s.upg.apprenti = s.upg.second = s.upg.serveur = true;
    s.clock = 9; s.money = 300; s.prepUntil = 0;
    run(s, 24, keepFire);
    expect(s.served).toBeGreaterThan(5);
    expect(s.totalEarned).toBeGreaterThan(200);
  });
});

describe('pas de fin de partie par victoire', () => {
  it('le jeu continue quel que soit le montant encaissé', () => {
    const s = G.createState();
    s.totalEarned = 1_000_000;
    run(s, 1);
    expect(s.over).toBe(false);
  });
});

describe('faillite', () => {
  it('faillite quand il ne reste plus rien pour relancer', () => {
    const s = G.createState();
    s.money = 1; s.logs = 0; s.fuel = 0;
    s.fridge = { saucisses: 0, filet: 0, ribs: 0, poitrine: 0, epaule: 0 };
    G.step(s, 0.02);
    expect(s.over).toBe(true);
  });

  it('pas de faillite tant qu’il reste de la viande au frigo', () => {
    const s = G.createState();
    s.money = 1; s.logs = 0; s.fuel = 0;
    G.step(s, 0.02);
    expect(s.over).toBe(false);
  });
});
