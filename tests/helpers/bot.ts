// Un joueur automatique, pour vérifier l'équilibrage du jeu.
import * as G from '../../src/scripts/smoker-game/game';

/** Repère d'équilibrage : une partie « normale » doit permettre d'encaisser ça en moins d'une heure. */
export const TARGET = 2500;

export interface BotResult { days: number; earned: number; served: number; lost: number; rep: number; avgQuality: number; minutesAtX1: number; over: boolean; won: boolean; tempMin: number; tempMax: number }

/**
 * @param reactEvery délai de réaction du joueur, en heures de jeu (0,25 h = 3 s réelles en ×1).
 */
export function playBot(reactEvery: number, maxDays = 30): BotResult {
  const s = G.createState();
  const dh = 0.02;
  const order: G.ProductId[] = ['ribs', 'poitrine', 'saucisses', 'epaule', 'filet'];
  const qualities: number[] = [];
  let next = 0, tempMin = Infinity, tempMax = -Infinity;
  while (!s.over && s.totalEarned < TARGET && s.clock < 24 * maxDays) {
    G.step(s, dh);
    s.messages.length = 0;
    if (s.clock > 11) { tempMin = Math.min(tempMin, s.temp); tempMax = Math.max(tempMax, s.temp); }
    if (s.clock < next) continue;
    next = s.clock + reactEvery;
    if (s.lid) G.toggleLid(s);
    if ((s.temp < 112 && s.fuel < 60) || s.fuel < 25) G.addLog(s);
    G.setVent(s, s.temp > 135 ? 0.3 : s.temp < 110 ? 0.65 : 0.5);
    if (s.logs < 4) G.buyLogs(s, s.money > 60 ? 1 : 0);
    const done = (m: G.Meat | null) => !!m && ['ready', 'dry', 'burnt'].includes(G.statusOf(m));
    const free = s.slots.findIndex((m, i) => !m && i < G.slotCount(s));
    if (s.slots.some(done) || (free >= 0 && s.temp > 100)) {
      G.toggleLid(s);
      s.slots.forEach((m, i) => { if (done(m)) G.pullMeat(s, i); });
      for (let i = 0; i < G.slotCount(s); i++) if (!s.slots[i]) {
        const id = s.customers[0]?.product ?? order[(i + Math.floor(s.clock)) % 5];
        if (s.fridge[id] <= 0) G.buyMeat(s, id);
        G.loadMeat(s, i, id);
      }
      G.toggleLid(s);
    }
    for (const c of [...s.customers]) if (G.canServe(s, c)) {
      qualities.push(Math.max(...s.stock.filter((x) => x.product === c.product).map((x) => x.quality)));
      G.serve(s, c.id);
    }
    for (const u of G.UPGRADES) if (s.money > u.cost + 60) G.buyUpgrade(s, u.id);
  }
  return {
    days: +(s.clock / 24).toFixed(2), earned: s.totalEarned, served: s.served, lost: s.lost, rep: +s.rep.toFixed(2),
    avgQuality: qualities.reduce((a, b) => a + b, 0) / Math.max(1, qualities.length),
    minutesAtX1: (s.clock - 8) * 12 / 60, // 1 h de jeu = 12 s réelles en ×1
    over: s.over, won: s.totalEarned >= TARGET, tempMin, tempMax,
  };
}
