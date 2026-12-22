// Low & Slow Tycoon : la simulation (sans rendu).
// Unité de temps : l'heure de jeu. 1 s réelle = 5 min de jeu en vitesse ×1.

export type ProductId = 'saucisses' | 'filet' | 'ribs' | 'poitrine' | 'epaule';

export interface Product {
  id: ProductId;
  name: string;
  short: string;
  cost: number;   // prix d'achat de la pièce crue
  price: number;  // prix de vente de base
  target: number; // température à cœur visée (°C)
  k: number;      // vitesse de montée en température (par heure)
  stall: boolean; // plateau de collagène vers 63–74 °C
  weight: number; // popularité auprès des clients
}

export const PRODUCTS: Record<ProductId, Product> = {
  saucisses: { id: 'saucisses', name: 'Saucisses fumées', short: 'Saucisses', cost: 5, price: 16, target: 72, k: 0.55, stall: false, weight: 3 },
  filet: { id: 'filet', name: 'Filet mignon', short: 'Filet', cost: 9, price: 28, target: 63, k: 0.4, stall: false, weight: 2 },
  ribs: { id: 'ribs', name: 'Travers (ribs)', short: 'Ribs', cost: 12, price: 36, target: 92, k: 0.2, stall: false, weight: 3 },
  poitrine: { id: 'poitrine', name: 'Poitrine de porc', short: 'Poitrine', cost: 14, price: 44, target: 90, k: 0.17, stall: false, weight: 2.5 },
  epaule: { id: 'epaule', name: 'Épaule effilochée', short: 'Épaule', cost: 18, price: 64, target: 94, k: 0.15, stall: true, weight: 2 },
};
export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];

// Arbre de compétences : 3 branches, chaque palier demande le précédent.
export type BranchId = 'feu' | 'cuisson' | 'stand';
export const BRANCHES: { id: BranchId; name: string; desc: string }[] = [
  { id: 'feu', name: 'Maître du feu', desc: 'Un feu plus stable et plus propre.' },
  { id: 'cuisson', name: 'Pitmaster', desc: 'Plus de place et plus de contrôle sur la cuisson.' },
  { id: 'stand', name: 'Commerçant', desc: 'Plus de clients, plus patients, qui paient mieux.' },
];
export type UpgradeId = 'oak' | 'insul' | 'commis' | 'probe' | 'racks1' | 'racks2' | 'word' | 'totem' | 'sauce';
export interface Upgrade { id: UpgradeId; branch: BranchId; tier: number; name: string; desc: string; cost: number; requires?: UpgradeId }
export const UPGRADES: Upgrade[] = [
  { id: 'oak', branch: 'feu', tier: 1, name: 'Chêne sec 2 ans', desc: 'Beaucoup moins de fumée blanche quand on remet une bûche.', cost: 90 },
  { id: 'insul', branch: 'feu', tier: 2, name: 'Foyer isolé', desc: 'Le bois dure 35 % plus longtemps.', cost: 150, requires: 'oak' },
  { id: 'commis', branch: 'feu', tier: 3, name: 'Commis', desc: 'Remet une bûche tout seul quand le feu faiblit.', cost: 260, requires: 'insul' },
  { id: 'probe', branch: 'cuisson', tier: 1, name: 'Sondes sans fil', desc: 'Température à cœur visible sans ouvrir le couvercle.', cost: 60 },
  { id: 'racks1', branch: 'cuisson', tier: 2, name: 'Deuxième grille', desc: '+2 emplacements dans le fumoir (6 au total).', cost: 120, requires: 'probe' },
  { id: 'racks2', branch: 'cuisson', tier: 3, name: 'Troisième grille', desc: '+2 emplacements dans le fumoir (8 au total).', cost: 200, requires: 'racks1' },
  { id: 'word', branch: 'stand', tier: 1, name: 'Bouche-à-oreille', desc: 'Les clients attendent 30 % plus longtemps.', cost: 80 },
  { id: 'totem', branch: 'stand', tier: 2, name: 'Totem lumineux', desc: '+40 % de clients sur le stand.', cost: 220, requires: 'word' },
  { id: 'sauce', branch: 'stand', tier: 3, name: 'Sauce maison', desc: 'Chaque vente rapporte 20 % de plus.', cost: 300, requires: 'totem' },
];

export const LOG_PACKS = [{ qty: 6, cost: 15 }, { qty: 15, cost: 33 }];
export const ZONE = { min: 107, max: 135 }; // la zone « low & slow »
const AMBIENT = 18;

export interface Meat {
  uid: number;
  product: ProductId;
  temp: number;   // à cœur
  smoke: number;  // fumée accumulée, pondérée par sa qualité
  smokeW: number; // temps passé à prendre la fumée
  burn: number;   // 0–1, carbonisation
  hours: number;
  ready: boolean;
  dry: boolean;
}

export interface Stocked { uid: number; product: ProductId; quality: number; age: number }
export interface Customer { id: number; product: ProductId; patience: number; max: number }
export type Tone = 'info' | 'good' | 'warn' | 'bad';
export interface Message { text: string; tone: Tone }

export interface State {
  clock: number;    // heures depuis le jour 1 à 00:00
  money: number;
  rep: number;      // 0–5
  logs: number;
  fuel: number;     // 0–100
  freshLog: number; // 0–1, bûche qui vient de prendre
  vent: number;     // 0–1, clapet d'air
  lid: boolean;     // couvercle ouvert ?
  temp: number;     // température de la chambre
  intensity: number;
  smokeQ: number;   // 0–1, -1 = pas de fumée
  slots: (Meat | null)[];
  stock: Stocked[];
  customers: Customer[];
  upg: Record<UpgradeId, boolean>;
  fridge: Record<ProductId, number>; // viande crue achetée, pas encore posée
  dayEarned: number;
  totalEarned: number;
  served: number;
  lost: number;
  commisCooldown: number;
  over: boolean;
  messages: Message[];
  nextId: number;
}

export function createState(): State {
  return {
    clock: 9, money: 100, rep: 2.5, logs: 8, fuel: 0, freshLog: 0, vent: 0.5, lid: false,
    temp: AMBIENT, intensity: 0, smokeQ: -1,
    slots: [null, null, null, null], stock: [], customers: [],
    upg: { oak: false, insul: false, commis: false, probe: false, racks1: false, racks2: false, word: false, totem: false, sauce: false },
    fridge: { saucisses: 2, filet: 0, ribs: 1, poitrine: 0, epaule: 0 },
    dayEarned: 0, totalEarned: 0, served: 0, lost: 0, commisCooldown: 0, over: false,
    messages: [], nextId: 1,
  };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const say = (s: State, text: string, tone: Tone = 'info') => s.messages.push({ text, tone });

export const hourOf = (s: State) => s.clock % 24;
export const dayOf = (s: State) => Math.floor(s.clock / 24) + 1;
export const isOpen = (s: State) => { const h = hourOf(s); return h >= 11 && h < 22; };
export const clockLabel = (s: State) => {
  const h = hourOf(s);
  return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
};

/** Qualité finale (0–1) si on sort la pièce maintenant. */
export function qualityOf(m: Meat): number {
  const d = m.temp - PRODUCTS[m.product].target;
  const done = d < -8 ? 0.15 : d < -3 ? 0.55 : d < 0 ? 0.85 : d <= 8 ? 1 : d <= 14 ? 0.75 : 0.45;
  const smoke = m.smokeW > 0 ? m.smoke / m.smokeW : 0;
  return clamp(done * (0.55 + 0.45 * smoke) * (1 - 0.7 * m.burn));
}

export type MeatStatus = 'raw' | 'cooking' | 'stall' | 'ready' | 'dry';
export function statusOf(m: Meat): MeatStatus {
  const p = PRODUCTS[m.product];
  const d = m.temp - p.target;
  if (d > 8) return 'dry';
  if (d >= 0) return 'ready';
  if (p.stall && m.temp >= 63 && m.temp <= 74) return 'stall';
  return m.temp < 40 ? 'raw' : 'cooking';
}

export const stars = (q: number) => (q >= 0.85 ? 3 : q >= 0.6 ? 2 : 1);

/* ---------- Actions du joueur ---------- */

export function addLog(s: State, auto = false): boolean {
  if (s.logs <= 0) { if (!auto) say(s, 'Plus de bûches : passe à la boutique.', 'warn'); return false; }
  if (s.fuel > 92) { if (!auto) say(s, 'Le foyer est plein.', 'warn'); return false; }
  const wasOut = s.fuel <= 0;
  s.logs -= 1;
  s.fuel = Math.min(100, s.fuel + 20);
  s.freshLog = 1;
  if (wasOut && !auto) say(s, 'Le feu prend. Laisse monter vers 110–135 °C.', 'good');
  return true;
}

export function setVent(s: State, v: number) { s.vent = clamp(v); }

export function toggleLid(s: State) { s.lid = !s.lid; }

export function slotCount(s: State) { return 4 + (s.upg.racks1 ? 2 : 0) + (s.upg.racks2 ? 2 : 0); }

export function loadMeat(s: State, slot: number, id: ProductId): boolean {
  const p = PRODUCTS[id];
  if (!s.lid) { say(s, 'Ouvre le couvercle pour poser la viande.', 'warn'); return false; }
  if (s.slots[slot]) return false;
  if (s.fridge[id] <= 0) { say(s, `Plus de ${p.short.toLowerCase()} au frigo : passe par « Acheter ».`, 'warn'); return false; }
  s.fridge[id] -= 1;
  s.slots[slot] = { uid: s.nextId++, product: id, temp: 5, smoke: 0, smokeW: 0, burn: 0, hours: 0, ready: false, dry: false };
  return true;
}

export function pullMeat(s: State, slot: number): boolean {
  const m = s.slots[slot];
  if (!m) return false;
  if (!s.lid) { say(s, 'Ouvre le couvercle pour sortir la viande.', 'warn'); return false; }
  const q = qualityOf(m);
  s.slots[slot] = null;
  s.stock.push({ uid: m.uid, product: m.product, quality: q, age: 0 });
  const p = PRODUCTS[m.product];
  const verdict = q >= 0.85 ? 'parfait' : q >= 0.6 ? 'correct' : statusOf(m) === 'dry' ? 'trop sec' : 'pas terrible';
  say(s, `${p.short} sorti : ${'★'.repeat(stars(q))} ${verdict}.`, q >= 0.6 ? 'good' : 'warn');
  return true;
}

export function canServe(s: State, c: Customer) { return s.stock.some((x) => x.product === c.product); }

export function serve(s: State, customerId: number): boolean {
  const i = s.customers.findIndex((c) => c.id === customerId);
  if (i < 0) return false;
  const c = s.customers[i];
  const items = s.stock.filter((x) => x.product === c.product).sort((a, b) => b.quality - a.quality);
  if (!items.length) { say(s, `Pas de ${PRODUCTS[c.product].short.toLowerCase()} en stock.`, 'warn'); return false; }
  const item = items[0];
  s.stock.splice(s.stock.indexOf(item), 1);
  s.customers.splice(i, 1);
  const p = PRODUCTS[c.product];
  const gain = Math.round(p.price * (0.4 + 0.8 * item.quality) * (0.85 + s.rep * 0.06) * (s.upg.sauce ? 1.2 : 1));
  s.money += gain; s.dayEarned += gain; s.totalEarned += gain; s.served += 1;
  s.rep = clamp(s.rep + (item.quality - 0.6) * 0.3, 0, 5);
  say(s, item.quality >= 0.85 ? `Client ravi : +${gain} €` : item.quality >= 0.6 ? `Vendu : +${gain} €` : `Client déçu : +${gain} €`, item.quality >= 0.6 ? 'good' : 'warn');
  return true;
}

export type NodeState = 'owned' | 'available' | 'locked';
export function nodeState(s: State, u: Upgrade): NodeState {
  if (s.upg[u.id]) return 'owned';
  return !u.requires || s.upg[u.requires] ? 'available' : 'locked';
}

export function buyUpgrade(s: State, id: UpgradeId): boolean {
  const u = UPGRADES.find((x) => x.id === id)!;
  if (nodeState(s, u) !== 'available' || s.money < u.cost) return false;
  s.money -= u.cost;
  s.upg[id] = true;
  if (id === 'racks1' || id === 'racks2') s.slots.push(null, null);
  say(s, `${u.name} débloqué.`, 'good');
  return true;
}

export function buyLogs(s: State, pack: number): boolean {
  const p = LOG_PACKS[pack];
  if (!p || s.money < p.cost) { say(s, 'Pas assez d’argent pour du bois.', 'bad'); return false; }
  s.money -= p.cost;
  s.logs += p.qty;
  return true;
}

export function buyMeat(s: State, id: ProductId): boolean {
  const p = PRODUCTS[id];
  if (s.money < p.cost) { say(s, `Pas assez d’argent pour ${p.short.toLowerCase()}.`, 'bad'); return false; }
  s.money -= p.cost;
  s.fridge[id] += 1;
  return true;
}

/* ---------- Simulation ---------- */

export function step(s: State, dh: number) {
  if (s.over) return;
  const prevHour = hourOf(s);
  s.clock += dh;
  const hour = hourOf(s);

  // Feu
  const insul = s.upg.insul ? 0.65 : 1;
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - (4 + 14 * s.vent) * insul * dh);
  s.freshLog = Math.max(0, s.freshLog - dh * 3);
  s.intensity = s.fuel > 0 ? Math.min(1, s.fuel / 35) * (0.3 + 0.7 * s.vent) : 0;

  let teq = AMBIENT + s.intensity * 175;
  let rate = 1.1;
  if (s.lid) { teq = teq * 0.55 + AMBIENT * 0.45; rate = 3; }
  s.temp += (teq - s.temp) * (1 - Math.exp(-rate * dh));

  // Fumée : bleue (fine, bonne) ou blanche (épaisse, amère)
  if (s.intensity < 0.02) s.smokeQ = -1;
  else {
    let dirty = (s.fuel / 100) * 0.9 - s.vent * 1.1 + s.freshLog * (s.upg.oak ? 0.35 : 0.8) + 0.15;
    if (s.temp < 90) dirty += 0.2;
    s.smokeQ = 1 - clamp(dirty);
  }

  // Viandes
  for (const m of s.slots) {
    if (!m) continue;
    const p = PRODUCTS[m.product];
    const k = p.k * (p.stall && m.temp >= 63 && m.temp <= 74 ? 0.3 : 1);
    m.temp += (s.temp - m.temp) * (1 - Math.exp(-k * dh));
    if (m.temp < 60 && s.smokeQ >= 0 && !s.lid) { m.smoke += s.smokeQ * dh; m.smokeW += dh; }
    if (s.temp > 160) m.burn = Math.min(1, m.burn + ((s.temp - 160) / 40) * dh * 0.5);
    m.hours += dh;
    if (!m.ready && m.temp >= p.target) { m.ready = true; say(s, `${p.short} à point (${Math.round(m.temp)} °C à cœur) !`, 'good'); }
    if (!m.dry && m.temp >= p.target + 9) { m.dry = true; say(s, `${p.short} est en train de sécher !`, 'bad'); }
  }

  // Le stock attend au chaud mais perd peu à peu
  for (const x of s.stock) {
    x.age += dh;
    if (x.age > 1.5) x.quality = Math.max(0.15, x.quality - 0.05 * dh);
  }

  // Clients
  if (isOpen(s)) {
    const peak = (hour >= 12 && hour < 14) || (hour >= 19 && hour < 21) ? 1.6 : 1;
    const arrivals = 1.3 * (0.5 + s.rep / 5) * (s.upg.totem ? 1.4 : 1) * peak;
    if (s.customers.length < 6 && Math.random() < arrivals * dh) {
      const max = s.upg.word ? 3.25 : 2.5;
      s.customers.push({ id: s.nextId++, product: pickProduct(), patience: max, max });
    }
  }
  for (const c of [...s.customers]) {
    c.patience -= dh;
    if (c.patience <= 0) {
      s.customers.splice(s.customers.indexOf(c), 1);
      s.rep = clamp(s.rep - 0.12, 0, 5);
      s.lost += 1;
      say(s, `Un client est parti sans ${PRODUCTS[c.product].short.toLowerCase()}.`, 'bad');
    }
  }

  // Fermeture du stand
  if (prevHour < 22 && hour >= 22) {
    say(s, `Fin du jour ${dayOf(s)} : +${s.dayEarned} € encaissés.`, 'info');
    s.dayEarned = 0;
    s.customers = [];
  }
  if (prevHour < 11 && hour >= 11) say(s, `Jour ${dayOf(s)} : le stand ouvre !`, 'info');

  // Le commis
  s.commisCooldown = Math.max(0, s.commisCooldown - dh);
  if (s.upg.commis && s.fuel < 18 && s.fuel > 0 && !s.lid && s.commisCooldown <= 0 && addLog(s, true)) {
    s.commisCooldown = 0.3;
    say(s, 'Le commis remet une bûche.', 'info');
  }

  // Faillite : plus rien pour relancer l'affaire
  const cheapest = Math.min(...PRODUCT_IDS.map((id) => PRODUCTS[id].cost));
  if (s.money < cheapest && !s.stock.length && s.slots.every((x) => !x) && (s.logs === 0 || s.money < LOG_PACKS[0].cost) && PRODUCT_IDS.every((id) => !s.fridge[id]) && s.fuel <= 0) {
    s.over = true;
  }
}

function pickProduct(): ProductId {
  const total = PRODUCT_IDS.reduce((a, id) => a + PRODUCTS[id].weight, 0);
  let r = Math.random() * total;
  for (const id of PRODUCT_IDS) { r -= PRODUCTS[id].weight; if (r <= 0) return id; }
  return 'ribs';
}
