// Low & Slow Tycoon : la simulation (sans rendu).
// Unité de temps : l'heure de jeu. 1 s réelle = 5 min de jeu en vitesse ×1.

export type ProductId = 'saucisses' | 'filet' | 'ribs' | 'poitrine' | 'epaule';

export interface Product {
  id: ProductId;
  /** Repère « à point » sur la barre de cuisson (0–1). Plus il est à droite, plus la zone rouge est courte : moins de marge. */
  mark: number;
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
  saucisses: { mark: 0.84, id: 'saucisses', name: 'Saucisses fumées', short: 'Saucisses', cost: 3, price: 16, target: 72, k: 0.55, stall: false, weight: 3 },
  filet: { mark: 0.8, id: 'filet', name: 'Filet mignon', short: 'Filet', cost: 6, price: 28, target: 63, k: 0.4, stall: false, weight: 2 },
  ribs: { mark: 0.75, id: 'ribs', name: 'Travers (ribs)', short: 'Ribs', cost: 8, price: 36, target: 92, k: 0.2, stall: false, weight: 3 },
  poitrine: { mark: 0.72, id: 'poitrine', name: 'Poitrine de porc', short: 'Poitrine', cost: 9, price: 44, target: 90, k: 0.17, stall: false, weight: 2.5 },
  epaule: { mark: 0.68, id: 'epaule', name: 'Épaule effilochée', short: 'Épaule', cost: 12, price: 64, target: 94, k: 0.15, stall: true, weight: 2 },
};
export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];

// Arbre de compétences : 3 branches, chaque palier demande le précédent.
export type BranchId = 'feu' | 'cuisson' | 'stand' | 'auto';
export const BRANCHES: { id: BranchId; name: string; desc: string }[] = [
  { id: 'feu', name: 'Maître du feu', desc: 'Un feu plus stable et plus propre.' },
  { id: 'cuisson', name: 'Pitmaster', desc: 'Plus de place et plus de contrôle sur la cuisson.' },
  { id: 'stand', name: 'Commerçant', desc: 'Plus de clients, plus patients, qui paient mieux.' },
  { id: 'auto', name: 'Automatisation', desc: 'Une équipe payée une fois pour toutes, qui fait tourner le fumoir à ta place.' },
];
export type UpgradeId = 'oak' | 'insul' | 'commis' | 'probe' | 'racks1' | 'racks2' | 'word' | 'totem' | 'sauce' | 'apprenti' | 'second' | 'serveur';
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
  // Fin de jeu : des employés embauchés une fois pour toutes (pas de salaire).
  { id: 'apprenti', branch: 'auto', tier: 1, name: 'Apprenti pitmaster', desc: 'Sort tout seul les pièces dès qu’elles sont à point.', cost: 1500 },
  { id: 'second', branch: 'auto', tier: 2, name: 'Second de cuisine', desc: 'Remplit la grille tout seul, et rachète la viande quand le frigo est vide.', cost: 1800, requires: 'apprenti' },
  { id: 'serveur', branch: 'auto', tier: 3, name: 'Serveur', desc: 'Sert tout seul les clients dès que la pièce est au chaud.', cost: 2000, requires: 'second' },
];

export const LOG_PACKS = [{ qty: 6, cost: 10 }, { qty: 15, cost: 22 }];

/* ---------- Deuxième arbre : la voie du combattant (débloqué quand le premier est complet) ---------- */

export type CombatId = 'bjj' | 'muay' | 'mma';
export interface CombatSkill { id: CombatId; name: string; desc: string; cost: number; requires: CombatId[]; levels: string[] }
export const MAX_LEVEL = 5;
export const PASS_RATIO = 0.7; // part de QTE réussis pour valider un cours
export const COMBAT: CombatSkill[] = [
  {
    id: 'bjj', name: 'Jiu-jitsu brésilien', desc: 'Garde fermée, balayages et clés de bras. Le voleur finira au sol.', cost: 2500, requires: [],
    levels: ['Débutant', 'Ceinture blanche', 'Ceinture bleue', 'Ceinture violette', 'Ceinture marron', 'Ceinture noire'],
  },
  {
    id: 'muay', name: 'Boxe thaï', desc: 'Les huit membres : poings, pieds, genoux et coudes.', cost: 2500, requires: [],
    levels: ['Débutant', 'Nak Muay', 'Terreur du marché', 'Champion des Côtes-d’Armor', 'Champion de Bretagne', 'Kru'],
  },
  {
    id: 'mma', name: 'MMA', desc: 'Tout mélanger. Exige le jiu-jitsu ET la boxe thaï.', cost: 4000, requires: ['bjj', 'muay'],
    levels: ['Débutant', 'Amateur', 'Semi-pro', 'Pro', 'Ceinture régionale', 'Champion de la place des fêtes'],
  },
];
export const ZONE = { min: 105, max: 140 }; // la zone « low & slow »

/**
 * Hors de la zone, ça se paie :
 *  - trop froid : la cuisson n'avance presque plus (vitesse × `cookSpeed`) ;
 *  - trop chaud (au-dessus de 140 °C) : la viande brûle (barre rayée), d'autant plus vite qu'il fait chaud.
 * Et une pièce oubliée sur la grille passe « trop cuite » : la barre de cuisson continue dans le rouge
 * après la cible (`over`). Barre de brûlure qui rejoint la barre de cuisson, ou cuisson au bout du rouge : brûlée,
 * invendable, on ne peut que la jeter.
 */
export const BURN = {
  /** La brûlure commence dès qu'on dépasse la zone. */
  hotFrom: ZONE.max,
  /** Brûlure par heure de jeu, 25 °C au-dessus du seuil (proportionnelle à l'écart). */
  hotRate: 0.12,
};
/** Surcuisson d'une pièce à point qu'on laisse sur la grille. */
export const OVERCOOK = {
  /** Avancée de la barre dans le rouge, en part de la barre entière par heure de jeu.
   *  La zone rouge (1 − mark) se remplit donc plus vite quand elle est courte :
   *  saucisses ≈ 1 h 25 d'oubli (17 s en ×1), épaule ≈ 2 h 40 (32 s). */
  barRate: 0.12,
  /** Au-delà de cette part, la pièce est « trop cuite ». */
  dryFrom: 0.5,
  /** Jusque-là, la note reste parfaite. */
  graceUntil: 0.25,
};

/** Remplissage de la barre de cuisson (0–1) : jusqu'au repère la cuisson, après lui la surcuisson. */
export function cookFill(m: Meat): number {
  const p = PRODUCTS[m.product];
  const over = m.over ?? 0;
  if (over > 0 || m.temp >= p.target) return Math.min(1, p.mark + over * (1 - p.mark));
  return clamp((m.temp / p.target) * p.mark);
}

/** Brûlée : la barre de brûlure (par la droite) a rejoint la barre de cuisson, ou la surcuisson est au bout. */
export function isBurnt(m: Meat): boolean {
  return (m.over ?? 0) >= 1 || m.burn >= 1 || (m.burn > 0 && m.burn + cookFill(m) >= 1);
}

/** Vitesse de cuisson selon la chambre : normale dans la zone, quasi nulle quand il fait trop froid. */
export function cookSpeed(chamber: number): number {
  if (chamber >= ZONE.min) return 1;
  const k = clamp((chamber - 85) / (ZONE.min - 85));
  return Math.max(0.02, 0.05 + 0.95 * k * k);
}

/** Brûlure gagnée par heure de jeu : seulement quand la chambre dépasse la zone. */
export function burnRate(chamber: number): number {
  return chamber > BURN.hotFrom ? ((chamber - BURN.hotFrom) / 25) * BURN.hotRate : 0;
}
const AMBIENT = 18;

export interface Meat {
  uid: number;
  product: ProductId;
  temp: number;   // à cœur
  smoke: number;  // fumée accumulée, pondérée par sa qualité
  smokeW: number; // temps passé à prendre la fumée
  burn: number;   // 0–1, brûlure due à la chaleur (au-dessus de la zone)
  over?: number;  // 0–1, surcuisson : temps passé sur la grille après être à point
  hours: number;
  ready: boolean;
  dry: boolean;
}

export interface Stocked { uid: number; product: ProductId; quality: number; age: number }
export interface Customer { id: number; product: ProductId; patience: number; max: number }
export type Tone = 'info' | 'good' | 'warn' | 'bad';
export interface Message { text: string; tone: Tone }

export interface State {
  clock: number;    // heures depuis le jour 0 à 00:00
  /** Jour 0 d'une nouvelle partie : préparation, le stand reste fermé jusqu'à cette heure (absent des vieilles sauvegardes). */
  prepUntil?: number;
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
  martial: Record<CombatId, { unlocked: boolean; level: number }>;
  dayEarned: number;
  totalEarned: number;
  served: number;
  lost: number;
  commisCooldown: number;
  staffCooldown: number; // les employés travaillent à leur rythme
  over: boolean;
  playSeconds: number; // temps réel joué
  phase2Seen: boolean;  // message d'entrée en phase 2 (parodie) déjà affiché
  thief: Thief | null;  // voleur en approche (phase 2)
  nextThief: number;    // heure (horloge de jeu) à partir de laquelle un voleur peut arriver
  thievesBeaten: number;
  thievesLost: number;
  streak: number;        // victoires d'affilée contre les voleurs
  bestStreak: number;
  tourneeUntil: number;  // Tournée générale active jusqu'à cette heure
  rabatteur: boolean;    // Rabatteur sur la place : clients en continu, patience infinie (jusqu'au prochain combat perdu)
  billets: boolean;      // Pluie de billets (jusqu'à la fin de la série)
  nukeReady: boolean;    // la bombe peut être lancée
  nuked: boolean;        // la place a été atomisée : partie terminée
  fair: { played: number; won: number; net: number; cheat: boolean }; // chamboule-tout : parties, gagnées, bilan (€), code secret utilisé
  insta: boolean;        // compétence « Story Insta » : on peut appeler un voleur
  messages: Message[];
  nextId: number;
}

export function createState(): State {
  return {
    clock: 8, prepUntil: 24, money: 150, rep: 2.5, logs: 8, fuel: 0, freshLog: 0, vent: 0.5, lid: false,
    temp: AMBIENT, intensity: 0, smokeQ: -1,
    slots: [null, null, null, null], stock: [], customers: [],
    upg: { oak: false, insul: false, commis: false, probe: false, racks1: false, racks2: false, word: false, totem: false, sauce: false, apprenti: false, second: false, serveur: false },
    fridge: { saucisses: 3, filet: 0, ribs: 1, poitrine: 1, epaule: 0 },
    martial: { bjj: { unlocked: false, level: 0 }, muay: { unlocked: false, level: 0 }, mma: { unlocked: false, level: 0 } },
    dayEarned: 0, totalEarned: 0, served: 0, lost: 0, commisCooldown: 0, staffCooldown: 0, over: false, playSeconds: 0, phase2Seen: false, thief: null, nextThief: 0, thievesBeaten: 0, thievesLost: 0, streak: 0, bestStreak: 0, tourneeUntil: 0, rabatteur: false, billets: false, nukeReady: false, nuked: false, fair: { played: 0, won: 0, net: 0, cheat: false }, insta: false,
    messages: [], nextId: 1,
  };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const say = (s: State, text: string, tone: Tone = 'info') => s.messages.push({ text, tone });

export const hourOf = (s: State) => s.clock % 24;
export const dayOf = (s: State) => Math.floor(s.clock / 24);
/** Jour 0 : journée de préparation, sans clients, pour lancer les premières cuissons tranquillement. */
export const isPrep = (s: State) => s.clock < (s.prepUntil ?? 0);
export const isOpen = (s: State) => { const h = hourOf(s); return !isPrep(s) && (s.rabatteur || (h >= 11 && h < 22)); };
export const clockLabel = (s: State) => {
  const h = hourOf(s);
  return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
};

/** Part de la note qui dépend de la fumée prise (moyenne, tant que le cœur est sous 60 °C). */
export const SMOKE_WEIGHT = 0.6;

/** Une pièce qui n'a pris (presque) aucune fumée plafonne à 1 étoile. */
export const NO_SMOKE = { below: 0.05, cap: 0.5 };

/** La viande ne prend la fumée que tant que son cœur est sous cette température. */
export const SMOKE_UNTIL = 60;

/** Fumée moyenne prise par la pièce (0–1), ou -1 si elle n'en a pas encore pris.
 *  Le temps passé couvercle ouvert (feu allumé) compte comme zéro fumée. */
export function smokeOf(m: Meat): number {
  return m.smokeW > 0 ? m.smoke / m.smokeW : -1;
}

/** Couleur d'une fumée (0–1) : mêmes seuils pour la jauge du fumoir et la pastille de chaque pièce. */
export function smokeColor(q: number): 'none' | 'blue' | 'grey' | 'white' {
  return q < 0 ? 'none' : q > 0.6 ? 'blue' : q > 0.35 ? 'grey' : 'white';
}

/** Qualité finale (0–1) si on sort la pièce maintenant. */
export function qualityOf(m: Meat): number {
  const d = m.temp - PRODUCTS[m.product].target;
  const over = m.over ?? 0;
  const done = d < -8 ? 0.25 : d < -3 ? 0.65 : d < 0 ? 0.9
    : over <= OVERCOOK.graceUntil ? 1 : 1 - 0.5 * (over - OVERCOOK.graceUntil) / (1 - OVERCOOK.graceUntil);
  const smoke = m.smokeW > 0 ? m.smoke / m.smokeW : 0;
  if (isBurnt(m)) return 0; // brûlée
  const q = clamp(done * (1 - SMOKE_WEIGHT + SMOKE_WEIGHT * smoke) * (1 - 0.6 * m.burn));
  return tookNoSmoke(m) ? Math.min(q, NO_SMOKE.cap) : q;
}

/** Aucune fumée prise (cuite couvercle ouvert, ou fumée toute blanche) : 1 étoile au mieux. */
export function tookNoSmoke(m: Meat): boolean {
  return smokeOf(m) < NO_SMOKE.below;
}

export type MeatStatus = 'raw' | 'cooking' | 'stall' | 'ready' | 'dry' | 'burnt';
export function statusOf(m: Meat): MeatStatus {
  const p = PRODUCTS[m.product];
  const d = m.temp - p.target;
  const over = m.over ?? 0;
  if (isBurnt(m)) return 'burnt';
  if (d >= 0 || over > 0) return over >= OVERCOOK.dryFrom ? 'dry' : 'ready';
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
  s.fuel = Math.min(100, s.fuel + 25);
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
  s.slots[slot] = { uid: s.nextId++, product: id, temp: 5, smoke: 0, smokeW: 0, burn: 0, over: 0, hours: 0, ready: false, dry: false };
  return true;
}

/** En dessous de cette part de la barre de cuisson, la pièce est trop crue pour être vendue. */
export const MIN_SELL_FILL = 0.45;

/** Vendable dès 45 % de la barre (la note reste progressive jusqu'au repère) ; avant, ou brûlée : poubelle. */
export function isSellable(m: Meat): boolean {
  return !isBurnt(m) && cookFill(m) >= MIN_SELL_FILL;
}

export function pullMeat(s: State, slot: number, by?: string): boolean {
  const m = s.slots[slot];
  if (!m) return false;
  if (!s.lid && !by) { say(s, 'Ouvre le couvercle pour sortir la viande.', 'warn'); return false; }
  const q = qualityOf(m);
  s.slots[slot] = null;
  if (statusOf(m) === 'burnt') {
    say(s, `${by ? `${by} jette une pièce brûlée` : 'Pièce brûlée, direct à la poubelle'} (${PRODUCTS[m.product].short.toLowerCase()}).`, 'bad');
    return true;
  }
  if (!isSellable(m)) {
    say(s, `Pièce pas cuite (${PRODUCTS[m.product].short.toLowerCase()}) : invendable, direct à la poubelle.`, 'bad');
    return true;
  }
  s.stock.push({ uid: m.uid, product: m.product, quality: q, age: 0 });
  const p = PRODUCTS[m.product];
  const verdict = q >= 0.85 ? 'parfait' : q >= 0.6 ? 'correct' : statusOf(m) === 'dry' ? 'trop sec' : 'pas terrible';
  say(s, `${by ? `${by} sort ${p.short.toLowerCase()}` : `${p.short} sorti`} : ${'★'.repeat(stars(q))} ${verdict}.`, q >= 0.6 ? 'good' : 'warn');
  return true;
}

/** Ce que font les employés à chaque passage. Ils travaillent vite : pas besoin d'ouvrir le couvercle. */
function staffWork(s: State) {
  // L'apprenti sort ce qui est à point
  if (s.upg.apprenti) {
    // (et jette ce qui a brûlé, et récupère ce qui commence à trop cuire)
    s.slots.forEach((m, i) => { if (m && ['ready', 'dry', 'burnt'].includes(statusOf(m))) pullMeat(s, i, 'L’apprenti'); });
  }
  // Le second remplit la grille : d'abord ce que les clients attendent, sinon ce qui manque au stock
  if (s.upg.second) {
    for (let i = 0; i < slotCount(s); i++) {
      if (s.slots[i]) continue;
      const id = nextToCook(s);
      if (s.fridge[id] <= 0 && s.money >= PRODUCTS[id].cost + 20) { s.money -= PRODUCTS[id].cost; s.fridge[id] += 1; }
      if (s.fridge[id] <= 0) break;
      s.fridge[id] -= 1;
      s.slots[i] = { uid: s.nextId++, product: id, temp: 5, smoke: 0, smokeW: 0, burn: 0, over: 0, hours: 0, ready: false, dry: false };
    }
  }
  // Le serveur sert dès que possible
  if (s.upg.serveur) {
    for (const c of [...s.customers]) if (canServe(s, c)) serve(s, c.id);
  }
}

/** La pièce la plus utile à lancer : demandée et absente, sinon la moins représentée. */
export function nextToCook(s: State): ProductId {
  const count = (id: ProductId) => s.stock.filter((x) => x.product === id).length + s.slots.filter((m) => m?.product === id).length;
  const wanted = s.customers.map((c) => c.product).find((id) => count(id) === 0);
  if (wanted) return wanted;
  return [...PRODUCT_IDS].sort((a, b) => count(a) - count(b) || PRODUCTS[b].weight - PRODUCTS[a].weight)[0];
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
  const gain = Math.round(p.price * (0.6 + 0.6 * item.quality) * (0.85 + s.rep * 0.06) * (s.upg.sauce ? 1.2 : 1));
  s.money += gain; s.dayEarned += gain; s.totalEarned += gain; s.served += 1;
  s.rep = clamp(s.rep + (item.quality - 0.55) * 0.3, 0, 5);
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
  if (treeMaxed(s)) say(s, 'Arbre complet ! Nouvel arbre débloqué : la voie du combattant.', 'good');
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

/* ---------- Voie du combattant ---------- */

/** Le premier arbre est-il complet ? (condition pour voir le second) */
export const treeMaxed = (s: State) => UPGRADES.every((u) => s.upg[u.id]);

export function combatState(s: State, c: CombatSkill): NodeState {
  if (s.martial[c.id].unlocked) return 'owned';
  if (!treeMaxed(s)) return 'locked';
  return c.requires.every((r) => s.martial[r].unlocked) ? 'available' : 'locked';
}

export function buyCombat(s: State, id: CombatId): boolean {
  const c = COMBAT.find((x) => x.id === id)!;
  if (combatState(s, c) !== 'available' || s.money < c.cost) return false;
  s.money -= c.cost;
  s.martial[id].unlocked = true;
  say(s, `Inscrit au cours de ${c.name.toLowerCase()}. Le dojo t’attend !`, 'good');
  return true;
}

/** Le dojo n'existe qu'en phase 2 (premier arbre complet) et après une inscription. */
/** Phase 2 : le premier arbre est complet ET le joueur a validé l'écran de transition. */
export const inPhase2 = (s: State) => treeMaxed(s) && s.phase2Seen;
export const hasDojo = (s: State) => treeMaxed(s) && COMBAT.some((c) => s.martial[c.id].unlocked);
export const lessonCost = (s: State, id: CombatId) => 150 + 100 * s.martial[id].level;
export const levelName = (s: State, id: CombatId) => COMBAT.find((c) => c.id === id)!.levels[s.martial[id].level];

/** Paie un cours. Faux si la discipline n'est pas débloquée, déjà au max, ou trop cher. */
export function payLesson(s: State, id: CombatId): boolean {
  const m = s.martial[id];
  if (!m.unlocked || m.level >= MAX_LEVEL || s.money < lessonCost(s, id)) return false;
  s.money -= lessonCost(s, id);
  return true;
}

/** Fin de cours : `ratio` = part de QTE réussis. Au-dessus de PASS_RATIO, on monte d'un niveau. */
export function finishLesson(s: State, id: CombatId, ratio: number): { passed: boolean; level: number } {
  const m = s.martial[id];
  const passed = ratio >= PASS_RATIO && m.level < MAX_LEVEL;
  if (passed) {
    m.level += 1;
    say(s, `${COMBAT.find((c) => c.id === id)!.name} : ${levelName(s, id)} !`, 'good');
  }
  return { passed, level: m.level };
}

/** Puissance de combat (pour la future mécanique des voleurs). Le MMA compte davantage. */
export const fightPower = (s: State) => s.martial.bjj.level + s.martial.muay.level + 1.5 * s.martial.mma.level;

/* ---------- Les voleurs (phase 2) ---------- */

export type ThiefTarget = 'cash' | 'stock' | 'grill';
/** `boss` : 8, 9 ou 10 = les trois derniers adversaires de la série. */
export interface Thief { id: number; name: string; level: number; target: ThiefTarget; time: number; max: number; boss?: number }

const THIEF_NAMES = [
  'Kévin la Fouine', 'Le Chapardeur de Plérin', 'Dédé Doigts-de-Fée', 'La Mouette', 'Jojo la Saucisse',
  'Le Fantôme du Marché', 'Gégé Pince-Monseigneur', 'Le Ninja de Lannion', 'Bébert la Ruse', 'Le Rôdeur de Paimpol',
];
export const TARGET_LABEL: Record<ThiefTarget, string> = { cash: 'la caisse', stock: 'la viande au chaud', grill: 'une pièce sur la grille' };
/** Temps pour réagir (heures de jeu) : 1,5 h ≈ 18 s en ×1. */
export const THIEF_TIME = 1.5;

/* ---------- Série de victoires (killstreak) ---------- */

/**
 * Les trois boss de fin de série. Précision exigée : `required` à puissance 0, puis −16 points
 * à puissance maximale (s'entraîner au dojo paie) : 72 / 74 / 77 %, au-dessus des meilleurs voleurs (≈ 69 %).
 * `chart` : niveau de la partition. `notes` : combats longs (≈ 22 à 28 s).
 */
export const BOSSES: Record<number, { name: string; subtitle: string; level: number; chart: number; required: number; notes: number }> = {
  8: { name: 'Le Parrain du Marché Noir', subtitle: 'Boss 1 sur 3', level: 7, chart: 3, required: 0.88, notes: 28 },
  9: { name: 'L’Inspecteur des Fraudes', subtitle: 'Boss 2 sur 3', level: 8, chart: 3, required: 0.9, notes: 30 },
  10: { name: 'L’U.R.S.S.A.F.', subtitle: 'Boss final · Union pour le Recouvrement des Saucisses, Sauces Agricoles et Fumées', level: 10, chart: 4, required: 0.93, notes: 36 },
};
/** Bonus de précision des boss à puissance maximale (−16 points). */
export const BOSS_POWER_BONUS = 0.16;
/** Avec le rabatteur, les clients arrivent 2,5 fois plus souvent (file d'attente toujours limitée à 6). */
export const RABATTEUR_RUSH = 2.5;
export type StreakRewardId = 'tournee' | 'rabatteur' | 'billets' | 'bombe';
/** Récompenses automatiques, débloquées en atteignant la série indiquée. */
export const STREAK_REWARDS: { at: number; id: StreakRewardId; name: string; desc: string }[] = [
  { at: 3, id: 'tournee', name: 'Tournée générale', desc: '+50 % de clients pendant 24 h.' },
  { at: 5, id: 'rabatteur', name: 'Rabatteur', desc: 'Il harangue la foule : le stand ne ferme plus, les clients arrivent sans arrêt et attendent sans s’impatienter. Il s’en va dès que tu perds face à un voleur.' },
  { at: 7, id: 'billets', name: 'Pluie de billets', desc: 'Récompenses ×2 jusqu’à la fin de la série.' },
  { at: 10, id: 'bombe', name: 'Bombe atomique au fumé', desc: 'Atomise la place des fêtes. Fin de la partie.' },
];
export const NUKE_STREAK = 10;

/** Délai avant le prochain voleur : 8 à 16 heures de jeu. */
const scheduleThief = (s: State) => { s.nextThief = s.clock + 8 + Math.random() * 8; };

/** Le prochain adversaire est-il un boss ? (après 7, 8 et 9 victoires d'affilée) */
export const nextBoss = (s: State) => (s.streak >= 7 && s.streak < NUKE_STREAK ? s.streak + 1 : 0);

export function spawnThief(s: State): Thief | null {
  const boss = nextBoss(s);
  // Le niveau ne dépend que de la série en cours (pas du temps qui passe ni des victoires passées) :
  // niv. 1–2 sans série, +1 par victoire d'affilée (7–8 juste avant le premier boss). Une défaite remet à zéro.
  const level = boss ? BOSSES[boss].level : Math.min(9, 1 + Math.floor(Math.random() * 2) + s.streak);
  const targets: ThiefTarget[] = ['cash'];
  if (s.stock.length) targets.push('stock', 'stock');
  if (s.slots.some(Boolean)) targets.push('grill');
  const t: Thief = {
    id: s.nextId++, name: boss ? BOSSES[boss].name : THIEF_NAMES[Math.floor(Math.random() * THIEF_NAMES.length)], level,
    target: boss ? 'cash' : targets[Math.floor(Math.random() * targets.length)], time: THIEF_TIME, max: THIEF_TIME, ...(boss ? { boss } : {}),
  };
  s.thief = t;
  say(s, boss ? `BOSS : ${t.name} débarque sur la place !` : `Un voleur approche : ${t.name} (niv. ${t.level}) vise ${TARGET_LABEL[t.target]} !`, 'bad');
  return t;
}

/** Ce que le voleur emporte s'il n'est pas arrêté. */
export function lootOf(s: State, t: Thief): { cash: number; stock: number; grill: number; label: string } {
  if (t.target === 'stock' && s.stock.length) {
    const n = Math.min(s.stock.length, 1 + Math.floor(t.level / 2));
    return { cash: 0, stock: n, grill: 0, label: `${n} pièce${n > 1 ? 's' : ''} au chaud` };
  }
  if (t.target === 'grill' && s.slots.some(Boolean)) return { cash: 0, stock: 0, grill: 1, label: 'une pièce sur la grille' };
  // Entre 8 et 28 % de la caisse, plafonné selon le niveau (270 € au niv. 1, 750 € au niv. 5)
  const cash = Math.min(Math.floor(s.money), 150 + 120 * t.level, Math.round(Math.max(30, s.money * (0.08 + 0.04 * t.level))));
  return { cash, stock: 0, grill: 0, label: `${cash} € dans la caisse` };
}

/** Série perdue : on repart de zéro (la pluie de billets s'arrête). */
function breakStreak(s: State) {
  if (s.streak >= 2) say(s, `Série de ${s.streak} victoires perdue !`, 'bad');
  s.streak = 0;
  s.billets = false;
  if (s.rabatteur) { s.rabatteur = false; say(s, 'Le rabatteur plie bagage : les clients reprennent leur rythme normal.', 'bad'); }
}

function theft(s: State) {
  const t = s.thief!;
  const l = lootOf(s, t);
  s.money -= l.cash;
  s.stock.sort((a, b) => b.quality - a.quality).splice(0, l.stock); // il prend les meilleures
  if (l.grill) { const i = s.slots.findIndex(Boolean); if (i >= 0) s.slots[i] = null; }
  s.rep = clamp(s.rep - 0.1, 0, 5);
  s.thievesLost += 1;
  say(s, `${t.name} s’enfuit avec ${l.label}.`, 'bad');
  breakStreak(s);
  s.thief = null;
  scheduleThief(s);
}

/** Victoire : récompense, série +1, et récompenses de série automatiques. */
function win(s: State, t: Thief, paid = true): number {
  const bounty = paid ? (60 + 40 * Math.min(t.level, 7)) * (s.billets ? 2 : 1) : 0;
  s.money += bounty;
  s.rep = clamp(s.rep + 0.25, 0, 5);
  s.thievesBeaten += 1;
  s.streak += 1;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  if (paid) say(s, `${t.name} est KO ! Récompense${s.billets ? ' doublée' : ''} : +${bounty} €. Série : ${s.streak}.`, 'good');
  for (const r of STREAK_REWARDS) {
    if (r.at !== s.streak) continue;
    if (r.id === 'tournee') s.tourneeUntil = s.clock + 24;
    if (r.id === 'rabatteur') s.rabatteur = true;
    if (r.id === 'billets') s.billets = true;
    if (r.id === 'bombe') s.nukeReady = true;
    say(s, `Série de ${r.at} : ${r.name} ! ${r.desc}`, 'good');
  }
  s.thief = null;
  scheduleThief(s);
  return bounty;
}

/** Laisser filer le voleur (il emporte son butin). */
export function letThiefGo(s: State) { if (s.thief) theft(s); }

/** Puissance maximale : 5 + 5 + 1,5 × 5. */
export const MAX_FIGHT_POWER = MAX_LEVEL * 3.5;

/** Niveau de bagarreur atteint à puissance maximale (au-dessus des voleurs ordinaires, plafonnés à 5). */
export const MAX_FIGHTER_LEVEL = 6.5;

/**
 * Ton niveau effectif de bagarreur, de 0 à 6,5, tiré de la puissance de combat (toutes disciplines).
 * Sans aucune inscription : −1 (bagarre à mains nues, plus dure).
 */
export function fighterLevel(s: State): number {
  if (!COMBAT.some((c) => s.martial[c.id].unlocked)) return -1;
  return (fightPower(s) / MAX_FIGHT_POWER) * MAX_FIGHTER_LEVEL;
}

/** Style du combat (gestes et tenue) : la discipline la mieux maîtrisée, le MMA d'abord à égalité. */
export function fightStyle(s: State): CombatId {
  const owned = (['mma', 'muay', 'bjj'] as CombatId[]).filter((id) => s.martial[id].unlocked);
  if (!owned.length) return 'muay';
  return owned.reduce((best, id) => (s.martial[id].level > s.martial[best].level ? id : best), owned[0]);
}

/**
 * Réglage du combat, à partir de la puissance de combat. Plus tu es fort par rapport au voleur,
 * plus la partition est facile et plus le seuil de victoire est bas.
 * La série durcit tout, même si tu es bien plus fort que le voleur :
 *   partition au moins niveau 1 dès 3 victoires d'affilée, niveau 2 dès 5 ;
 *   précision exigée au moins 60 % dès 4 victoires, 65 % dès 6 (jamais plus de 85 %).
 * Les boss ont leurs propres réglages (les plus durs du jeu).
 */
export function fightSetup(s: State) {
  const t = s.thief!;
  if (t.boss) {
    const b = BOSSES[t.boss];
    const bonus = fighterLevel(s) > 0 ? BOSS_POWER_BONUS * (fightPower(s) / MAX_FIGHT_POWER) : 0;
    return { style: fightStyle(s), chartLevel: b.chart, required: b.required - bonus, notes: b.notes };
  }
  const gap = t.level - fighterLevel(s); // positif : le voleur est plus fort que toi
  const reqFloor = s.streak >= 6 ? 0.65 : s.streak >= 4 ? 0.6 : 0.45;
  const chartFloor = s.streak >= 5 ? 2 : s.streak >= 3 ? 1 : 0;
  return {
    style: fightStyle(s),
    chartLevel: clamp(Math.max(Math.round(1 + gap * 0.75), chartFloor), 0, 4),
    required: clamp(0.6 + 0.06 * gap, reqFloor, 0.85),
    notes: Math.round(8 + 2.5 * Math.min(t.level, 7)), // de ≈ 11 s (niv. 1) à ≈ 20 s (niv. 7 et plus)
  };
}

/** Fin du combat : victoire si la précision atteint le seuil. */
export function resolveFight(s: State, accuracy: number): { won: boolean; bounty: number; label: string } {
  const t = s.thief;
  if (!t) return { won: false, bounty: 0, label: '' };
  const { required } = fightSetup(s);
  if (accuracy >= required) return { won: true, bounty: win(s, t), label: '' };
  const label = lootOf(s, t).label;
  theft(s);
  return { won: false, bounty: 0, label };
}

/* ---------- Chamboule-tout (pari) ---------- */

/** Mise : retirée de la caisse au début de la partie. */
export function fairBet(s: State, bet: number): boolean {
  if (!(bet > 0) || s.money < bet) return false;
  s.money -= bet;
  s.fair.played += 1;
  s.fair.net -= bet;
  return true;
}

/** Fin de partie : gain = mise × multiplicateur (×2 pour 6 boîtes, moitié de la mise pour 5). */
export function fairSettle(s: State, bet: number, knocked: number, mult: number): number {
  const gain = Math.round(bet * mult);
  s.money += gain;
  s.fair.net += gain;
  if (mult > 1) s.fair.won += 1;
  say(s, mult > 1 ? `Chamboule-tout : ${knocked} boîtes, +${gain} € !` : mult > 0 ? `Chamboule-tout : ${knocked} boîtes, ${gain} € récupérés.` : `Chamboule-tout : perdu (${bet} €).`, mult > 1 ? 'good' : mult > 0 ? 'info' : 'bad');
  return gain;
}

/* ---------- Code de triche du chamboule-tout ---------- */

/** 10 clics sur le cochon en peluche secret (étagère de droite, rangée du haut, le plus proche du centre). */
export const FAIR_CHEAT = { clicks: 10, reward: 20_000 };

/** Le forain achète ton silence : une seule fois par partie. */
export function fairCheat(s: State): boolean {
  if (s.fair.cheat) return false;
  s.fair.cheat = true;
  s.money += FAIR_CHEAT.reward;
  say(s, `Le forain te glisse ${FAIR_CHEAT.reward.toLocaleString('fr-FR')} € : « Chut, t’as rien vu. »`, 'good');
  return true;
}

/* ---------- Compétence « Story Insta du Roi du Barbecue » ---------- */

export const INSTA = {
  name: 'Story Insta du Roi du Barbecue',
  desc: 'Tu postes une story « Viens me voler si t’es un homme » devant ton fumoir. Les voleurs accourent : débloque le bouton « Appeler un voleur » pour enchaîner les combats et faire monter ta série.',
  cost: 5_000,
};

export function buyInsta(s: State): boolean {
  if (s.insta || !inPhase2(s) || s.money < INSTA.cost) return false;
  s.money -= INSTA.cost;
  s.insta = true;
  say(s, 'Story publiée : 12 000 vues, 3 menaces, 1 voleur en route.', 'good');
  return true;
}

/** Peut-on appeler un voleur maintenant ? (compétence, phase 2, aucun voleur déjà sur la place) */
export const canCallThief = (s: State) => s.insta && inPhase2(s) && !s.thief && !s.nuked && !s.over;

/** Fait venir un voleur tout de suite (sans attendre le prochain passage). */
export function callThief(s: State): Thief | null {
  if (!canCallThief(s)) return null;
  say(s, 'Tu relances ta story… un voleur mord à l’hameçon !', 'info');
  return spawnThief(s);
}

/** La bombe : la partie est terminée (il faudra en recommencer une). */
export function launchNuke(s: State): boolean {
  if (!s.nukeReady) return false;
  s.nukeReady = false;
  s.nuked = true;
  s.thief = null;
  return true;
}

/* ---------- Simulation ---------- */

export function step(s: State, dh: number) {
  if (s.over || s.nuked) return;
  const prevHour = hourOf(s);
  s.clock += dh;
  const hour = hourOf(s);

  // Feu
  const insul = s.upg.insul ? 0.65 : 1;
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - (3 + 9 * s.vent) * insul * dh);
  s.freshLog = Math.max(0, s.freshLog - dh * 4);
  s.intensity = s.fuel > 0 ? Math.min(1, s.fuel / 35) * (0.3 + 0.7 * s.vent) : 0;

  let teq = AMBIENT + s.intensity * 175;
  // Inertie : la chambre en acier épais réagit lentement (constante de temps ≈ 1 h 40 de jeu).
  let rate = 0.6;
  if (s.lid) { teq = teq * 0.75 + AMBIENT * 0.25; rate = 1.4; }
  s.temp += (teq - s.temp) * (1 - Math.exp(-rate * dh));

  // Fumée : bleue (fine, bonne) ou blanche (épaisse, amère)
  if (s.intensity < 0.02) s.smokeQ = -1;
  else {
    let dirty = (s.fuel / 100) * 0.8 - s.vent * 1.1 + s.freshLog * (s.upg.oak ? 0.2 : 0.45) + 0.05;
    if (s.temp < 90) dirty += 0.1;
    s.smokeQ = 1 - clamp(dirty);
  }

  // Viandes
  for (const m of s.slots) {
    if (!m) continue;
    const p = PRODUCTS[m.product];
    const k = p.k * (p.stall && m.temp >= 63 && m.temp <= 74 ? 0.3 : 1) * cookSpeed(s.temp);
    m.temp += (s.temp - m.temp) * (1 - Math.exp(-k * dh));
    // Fenêtre de fumée : cœur sous 60 °C, feu allumé. Couvercle ouvert, la fumée s'échappe : zéro pour ce moment-là.
    if (m.temp < SMOKE_UNTIL && s.smokeQ >= 0) { m.smoke += s.lid ? 0 : s.smokeQ * dh; m.smokeW += dh; }
    m.burn = Math.min(1, m.burn + burnRate(s.temp) * dh);
    if (m.temp >= p.target) m.over = Math.min(1, (m.over ?? 0) + (OVERCOOK.barRate / (1 - p.mark)) * dh);
    m.hours += dh;
    // Pas de notification : sans sonde, c'est au joueur d'aller vérifier.
    if (!m.ready && m.temp >= p.target) m.ready = true;
    if (!m.dry && (m.over ?? 0) >= OVERCOOK.dryFrom) m.dry = true;
  }

  // Le stock attend au chaud mais perd peu à peu
  for (const x of s.stock) {
    x.age += dh;
    if (x.age > 3) x.quality = Math.max(0.3, x.quality - 0.03 * dh);
  }

  // Clients
  if (isOpen(s)) {
    const peak = (hour >= 12 && hour < 14) || (hour >= 19 && hour < 21) ? 1.6 : 1;
    const arrivals = 1.3 * (0.5 + s.rep / 5) * (s.upg.totem ? 1.4 : 1) * peak * (s.clock < s.tourneeUntil ? 1.5 : 1) * (s.rabatteur ? RABATTEUR_RUSH : 1);
    if (s.customers.length < 6 && Math.random() < arrivals * dh) {
      const max = s.upg.word ? 4.5 : 3.5;
      s.customers.push({ id: s.nextId++, product: pickProduct(), patience: max, max });
    }
  }
  for (const c of [...s.customers]) {
    if (s.rabatteur) { c.patience = c.max; continue; } // le rabatteur les fait patienter
    c.patience -= dh;
    if (c.patience <= 0) {
      s.customers.splice(s.customers.indexOf(c), 1);
      s.rep = clamp(s.rep - 0.06, 0, 5);
      s.lost += 1;
      say(s, `Un client est parti sans ${PRODUCTS[c.product].short.toLowerCase()}.`, 'bad');
    }
  }

  // Fermeture du stand
  if (prevHour < 22 && hour >= 22 && isPrep(s)) say(s, 'Fin de la préparation : demain, le stand ouvre à 11 h. Aie des pièces prêtes !', 'info');
  else if (prevHour < 22 && hour >= 22 && !s.rabatteur) {
    say(s, `Fin du jour ${dayOf(s)} : +${s.dayEarned} € encaissés.`, 'info');
    s.dayEarned = 0;
    s.customers = [];
  }
  if (prevHour < 11 && hour >= 11 && !isPrep(s)) say(s, `Jour ${dayOf(s)} : le stand ouvre !`, 'info');

  // Le commis
  s.commisCooldown = Math.max(0, s.commisCooldown - dh);
  if (s.upg.commis && s.fuel < 18 && s.fuel > 0 && !s.lid && s.commisCooldown <= 0 && addLog(s, true)) {
    s.commisCooldown = 0.3;
    say(s, 'Le commis remet une bûche.', 'info');
  }

  // Les voleurs (phase 2)
  if (inPhase2(s)) {
    if (!s.thief && s.nextThief === 0) scheduleThief(s);
    if (!s.thief && s.clock >= s.nextThief) spawnThief(s);
    if (s.thief) { s.thief.time -= dh; if (s.thief.time <= 0) theft(s); }
  }

  // L'équipe (branche Automatisation)
  s.staffCooldown = Math.max(0, s.staffCooldown - dh);
  if (s.staffCooldown <= 0 && (s.upg.apprenti || s.upg.second || s.upg.serveur)) {
    s.staffCooldown = 0.1;
    staffWork(s);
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
