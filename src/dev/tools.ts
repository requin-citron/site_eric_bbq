// Banc de test : la liste des outils du menu /dev/.
// Pour ajouter un outil, ajoute une entrée dans une section (ou une nouvelle section) :
//   - action : un bouton qui lance run(api)
//   - number : un champ numérique branché sur get/set
//   - toggle : une case à cocher branchée sur get/set
import * as G from '../scripts/smoker-game/game';
import type { GameApi } from '../scripts/smoker-game/main';
import type { State } from '../scripts/smoker-game/game';

export type Api = NonNullable<GameApi>;
export type Tool =
  | { kind: 'action'; label: string; hint?: string; run: (api: Api) => void | string }
  | { kind: 'number'; label: string; min?: number; max?: number; step?: number; get: (s: State) => number; set: (s: State, v: number) => void }
  | { kind: 'toggle'; label: string; get: (s: State) => boolean; set: (s: State, v: boolean) => void };
export interface Section { id: string; title: string; tools: Tool[] }

/* ---------- Aides ---------- */

const act = (label: string, run: (api: Api) => void | string, hint?: string): Tool => ({ kind: 'action', label, run, hint });
const edit = (label: string, fn: (s: State) => void, hint?: string): Tool => act(label, (api) => api.mutate(fn), hint);

/** Fait avancer la simulation de `hours` heures de jeu. */
export function advance(s: State, hours: number) {
  let left = hours;
  while (left > 0 && !s.over) { const d = Math.min(left, 0.02); G.step(s, d); left -= d; }
}

/** Remet le nombre d'emplacements en accord avec les grilles débloquées. */
export function syncSlots(s: State) {
  const n = G.slotCount(s);
  while (s.slots.length < n) s.slots.push(null);
  if (s.slots.length > n) s.slots.length = n;
}

export function placeMeat(s: State, id: G.ProductId, temp = 5) {
  const i = s.slots.findIndex((m, k) => !m && k < G.slotCount(s));
  if (i < 0) return false;
  s.slots[i] = { uid: s.nextId++, product: id, temp, smoke: 1, smokeW: 1, burn: 0, hours: 0, ready: false, dry: false };
  return true;
}

export function spawnCustomer(s: State, id: G.ProductId, patience = 3.5) {
  s.customers.push({ id: s.nextId++, product: id, patience, max: Math.max(patience, 3.5) });
}

/**
 * Règle la série comme si on l'avait gagnée combat après combat : les récompenses qui vont avec
 * (tournée, rabatteur, pluie de billets, bombe) sont données, celles d'au-dessus retirées.
 */
const setStreak = (s: State, n: number) => {
  s.streak = Math.max(0, Math.min(G.NUKE_STREAK, n));
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  const got = (id: G.StreakRewardId) => s.streak >= G.STREAK_REWARDS.find((r) => r.id === id)!.at;
  if (got('tournee') && s.tourneeUntil < s.clock) s.tourneeUntil = s.clock + 24;
  s.rabatteur = got('rabatteur');
  s.billets = got('billets');
  s.nukeReady = got('bombe');
};
const setHour = (s: State, h: number) => { s.clock = Math.floor(s.clock / 24) * 24 + h; };
const unlockAll = (s: State, v: boolean) => { for (const u of G.UPGRADES) s.upg[u.id] = v; syncSlots(s); };

/** États prêts à l'emploi. */
export const SCENARIOS: Record<string, () => State> = {
  'Début de partie': () => G.createState(),
  'Stand ouvert, feu en place': () => {
    const s = G.createState();
    s.clock = 24 + 11.5; s.fuel = 60; s.temp = 122; s.logs = 12; // jour 1 : après la préparation
    placeMeat(s, 'ribs', 60); placeMeat(s, 'saucisses', 70); placeMeat(s, 'poitrine', 85); placeMeat(s, 'filet', 40);
    spawnCustomer(s, 'saucisses'); spawnCustomer(s, 'ribs');
    s.stock.push({ uid: s.nextId++, product: 'saucisses', quality: 0.9, age: 0 });
    return s;
  },
  'Prêt pour l’automatisation (6 000 €)': () => {
    const s = G.createState();
    for (const u of G.UPGRADES) if (u.branch !== 'auto') s.upg[u.id] = true;
    syncSlots(s);
    s.clock = 24 * 5 + 12; s.money = 6000; s.totalEarned = 4000; s.rep = 4.5; s.fuel = 60; s.temp = 120; s.logs = 30;
    return s;
  },
  'Faillite imminente': () => {
    const s = G.createState();
    s.clock = 24 + 15; s.money = 1; s.logs = 0; s.fuel = 2; s.temp = 60;
    s.fridge = { saucisses: 0, filet: 0, ribs: 0, poitrine: 0, epaule: 0 };
    return s;
  },
  'Équipe complète (tout débloqué)': () => {
    const s = G.createState();
    unlockAll(s, true);
    s.clock = 24 * 3 + 19; s.money = 1200; s.totalEarned = 1900; s.rep = 5; s.fuel = 70; s.temp = 118; s.logs = 30;
    for (const id of G.PRODUCT_IDS) placeMeat(s, id, 50 + Math.random() * 40);
    for (let i = 0; i < 5; i++) spawnCustomer(s, G.PRODUCT_IDS[i]);
    return s;
  },
  'Dojo ouvert (tout inscrit, 20 000 €)': () => {
    const s = G.createState();
    unlockAll(s, true);
    for (const c of G.COMBAT) s.martial[c.id].unlocked = true;
    s.phase2Seen = true;
    s.clock = 24 * 8 + 15; s.money = 20000; s.totalEarned = 15000; s.rep = 5; s.fuel = 60; s.temp = 120; s.logs = 40;
    return s;
  },
  'Nuit, stand fermé': () => {
    const s = G.createState();
    s.clock = 24 + 23; s.fuel = 40; s.temp = 115; placeMeat(s, 'epaule', 66);
    return s;
  },
};

/* ---------- Le menu ---------- */

export const SECTIONS: Section[] = [
  {
    id: 'scenarios', title: 'Scénarios',
    tools: Object.entries(SCENARIOS).map(([name, make]) => act(name, (api) => { api.load(make()); api.setSpeed(1); return `Scénario « ${name} » chargé`; })),
  },
  {
    id: 'temps', title: 'Temps',
    tools: [
      act('Pause', (api) => api.setSpeed(0)),
      act('×1', (api) => api.setSpeed(1)),
      act('×4', (api) => api.setSpeed(4)),
      act('×16', (api) => api.setSpeed(16), 'Vitesse réservée au test'),
      act('×32', (api) => api.setSpeed(32), 'Vitesse réservée au test'),
      { kind: 'number', label: 'Heure', min: 0, max: 23.99, step: 0.25, get: (s) => +G.hourOf(s).toFixed(2), set: setHour },
      // Ouverture / fermeture : si on est encore au jour 0 (préparation), on passe au jour 1
      edit('Aller à 10 h 55 (ouverture)', (s) => { if (G.isPrep(s)) s.clock = s.prepUntil ?? 24; setHour(s, 10.9); }),
      edit('Aller à 21 h 55 (fermeture)', (s) => { if (G.isPrep(s)) s.clock = s.prepUntil ?? 24; setHour(s, 21.9); }),
      edit('Avancer de 1 h', (s) => advance(s, 1)),
      edit('Avancer de 6 h', (s) => advance(s, 6)),
      edit('Avancer de 24 h', (s) => advance(s, 24)),
    ],
  },
  {
    id: 'argent', title: 'Argent et réputation',
    tools: [
      { kind: 'number', label: 'Argent (€)', min: 0, step: 10, get: (s) => Math.floor(s.money), set: (s, v) => { s.money = v; } },
      { kind: 'number', label: 'Encaissé total (€)', min: 0, step: 50, get: (s) => s.totalEarned, set: (s, v) => { s.totalEarned = v; } },
      { kind: 'number', label: 'Réputation (0–5)', min: 0, max: 5, step: 0.1, get: (s) => +s.rep.toFixed(1), set: (s, v) => { s.rep = v; } },
      edit('+100 €', (s) => { s.money += 100; }),
      edit('+1 000 €', (s) => { s.money += 1000; }),
      edit('+5 000 €', (s) => { s.money += 5000; }),
    ],
  },
  {
    id: 'feu', title: 'Feu et fumée',
    tools: [
      { kind: 'number', label: 'Température (°C)', min: 0, max: 260, step: 5, get: (s) => Math.round(s.temp), set: (s, v) => { s.temp = v; } },
      { kind: 'number', label: 'Bois dans le foyer (0–100)', min: 0, max: 100, step: 5, get: (s) => Math.round(s.fuel), set: (s, v) => { s.fuel = v; } },
      { kind: 'number', label: 'Clapet (0–100 %)', min: 0, max: 100, step: 5, get: (s) => Math.round(s.vent * 100), set: (s, v) => { s.vent = v / 100; } },
      { kind: 'number', label: 'Bûches en stock', min: 0, step: 1, get: (s) => s.logs, set: (s, v) => { s.logs = v; } },
      edit('Feu parfait (120 °C)', (s) => { s.temp = 120; s.fuel = 55; s.vent = 0.5; s.freshLog = 0; }),
      edit('Feu éteint', (s) => { s.fuel = 0; s.temp = 30; }),
      edit('Surchauffe (195 °C)', (s) => { s.temp = 195; s.fuel = 100; s.vent = 1; }),
      edit('Fumée blanche', (s) => { s.fuel = 95; s.vent = 0.05; s.freshLog = 1; }),
    ],
  },
  {
    id: 'viande', title: 'Viande et grille',
    tools: [
      ...G.PRODUCT_IDS.map((id) => edit(`Poser : ${G.PRODUCTS[id].short}`, (s) => { placeMeat(s, id); }, 'Sans ouvrir le couvercle ni payer')),
      edit('Remplir la grille', (s) => { while (placeMeat(s, G.PRODUCT_IDS[Math.floor(Math.random() * 5)], 20 + Math.random() * 40)); }),
      edit('Tout mettre à point', (s) => { for (const m of s.slots) if (m) m.temp = G.PRODUCTS[m.product].target + 2; }),
      edit('Tout faire sécher', (s) => { for (const m of s.slots) if (m) m.temp = G.PRODUCTS[m.product].target + 16; }),
      edit('Vider la grille', (s) => { s.slots = s.slots.map(() => null); }),
      edit('Frigo plein (×5)', (s) => { for (const id of G.PRODUCT_IDS) s.fridge[id] = 5; }),
    ],
  },
  {
    id: 'clients', title: 'Clients et stock',
    tools: [
      edit('Un client', (s) => spawnCustomer(s, G.PRODUCT_IDS[Math.floor(Math.random() * 5)])),
      edit('Rush : 6 clients', (s) => { for (let i = 0; i < 6; i++) spawnCustomer(s, G.PRODUCT_IDS[i % 5]); }),
      edit('Patience presque finie', (s) => { for (const c of s.customers) c.patience = 0.15; }),
      edit('Vider la file', (s) => { s.customers = []; }),
      edit('Stock : 1 de chaque ★★★', (s) => { for (const id of G.PRODUCT_IDS) s.stock.push({ uid: s.nextId++, product: id, quality: 1, age: 0 }); }),
      edit('Vider le stock', (s) => { s.stock = []; }),
    ],
  },
  {
    id: 'competences', title: 'Compétences',
    tools: [
      edit('Tout débloquer', (s) => unlockAll(s, true)),
      edit('Tout verrouiller', (s) => unlockAll(s, false)),
      edit('Embaucher toute l’équipe', (s) => { s.upg.apprenti = s.upg.second = s.upg.serveur = true; }),
      ...G.UPGRADES.map((u): Tool => ({ kind: 'toggle', label: u.name, get: (s) => s.upg[u.id], set: (s, v) => { s.upg[u.id] = v; syncSlots(s); } })),
    ],
  },
  {
    id: 'combat', title: 'Combat et dojo',
    tools: [
      edit('Compléter l’arbre du fumoir', (s) => unlockAll(s, true), 'Condition pour voir la voie du combattant'),
      edit('Revoir le message de phase 2', (s) => { unlockAll(s, true); s.phase2Seen = false; }, 'S’affiche dès que le premier arbre est complet'),
      edit('Inscrire à tout', (s) => { for (const c of G.COMBAT) s.martial[c.id].unlocked = true; }),
      edit('Tout désinscrire', (s) => { for (const c of G.COMBAT) s.martial[c.id] = { unlocked: false, level: 0 }; }),
      edit('Niveau max partout', (s) => { for (const c of G.COMBAT) s.martial[c.id] = { unlocked: true, level: G.MAX_LEVEL }; }),
      ...G.COMBAT.map((c): Tool => ({ kind: 'toggle', label: `Inscrit : ${c.name}`, get: (s) => s.martial[c.id].unlocked, set: (s, v) => { s.martial[c.id].unlocked = v; } })),
      ...G.COMBAT.map((c): Tool => ({ kind: 'number', label: `Niveau ${c.name} (0–5)`, min: 0, max: G.MAX_LEVEL, step: 1, get: (s) => s.martial[c.id].level, set: (s, v) => { s.martial[c.id].level = Math.max(0, Math.min(G.MAX_LEVEL, Math.round(v))); } })),
      act('Aller au dojo', (api) => { api.mutate((s) => { if (!G.hasDojo(s)) { unlockAll(s, true); s.phase2Seen = true; s.martial.bjj.unlocked = true; } }); api.dojo.open(); }),
      act('Quitter le dojo', (api) => api.dojo.close()),
      act('Cours : pilote auto parfait', (api) => { api.dojo.setAutoplay('perfect'); return 'Pilote auto : tout parfait'; }, 'Joue le cours tout seul, sans faute'),
      act('Cours : pilote auto raté', (api) => { api.dojo.setAutoplay('miss'); return 'Pilote auto : tout raté'; }),
      act('Cours : rendre la main', (api) => { api.dojo.setAutoplay(null); return 'Pilote auto coupé'; }),
    ],
  },
  {
    id: 'voleurs', title: 'Voleurs (phase 2)',
    tools: [
      edit('Passer en phase 2', (s) => { unlockAll(s, true); s.phase2Seen = true; }),
      ...[1, 3, 5, 8, 9].map((lvl) => edit(lvl === 9 ? 'Faire venir un voleur niv. MAX (9)' : `Faire venir un voleur niv. ${lvl}`, (s) => {
        unlockAll(s, true); s.phase2Seen = true;
        // Toujours un voleur ordinaire, même si la série en cours appellerait un boss
        const streak = s.streak;
        if (G.nextBoss(s)) s.streak = 0;
        s.thief = null;
        G.spawnThief(s);
        s.streak = streak;
        s.thief!.level = lvl;
      })),
      edit('Le voleur a 2 s pour agir', (s) => { if (s.thief) s.thief.time = 0.15; }),
      edit('Chasser le voleur (sans combat)', (s) => { s.thief = null; }),
      act('Bagarre !', (api) => { if (!api.state.thief) return 'Aucun voleur'; api.dojo.fight(); }),
      { kind: 'number', label: 'Voleurs battus', min: 0, step: 1, get: (s) => s.thievesBeaten, set: (s, v) => { s.thievesBeaten = Math.max(0, Math.round(v)); } },
      { kind: 'number', label: 'Série de victoires', min: 0, max: 10, step: 1, get: (s) => s.streak, set: (s, v) => setStreak(s, Math.round(v)) },
      edit('Série à 7 (boss 1 au prochain)', (s) => { unlockAll(s, true); s.phase2Seen = true; setStreak(s, 7); s.thief = null; s.nextThief = s.clock + 0.05; }),
      edit('Série à 9 (U.R.S.S.A.F. au prochain)', (s) => { unlockAll(s, true); s.phase2Seen = true; setStreak(s, 9); s.thief = null; s.nextThief = s.clock + 0.05; }),
      edit('Bombe prête', (s) => { unlockAll(s, true); s.phase2Seen = true; setStreak(s, 10); }),
      edit('Rabatteur sur la place', (s) => { s.rabatteur = true; }),
      { kind: 'toggle', label: 'Story Insta (appeler un voleur)', get: (s) => s.insta, set: (s, v) => { s.insta = v; } },
      edit('Appeler un voleur', (s) => { s.insta = true; unlockAll(s, true); s.phase2Seen = true; G.callThief(s); }),
    ],
  },
  {
    id: 'chamboule', title: 'Chamboule-tout',
    tools: [
      act('Ouvrir le stand', (api) => api.fair.open()),
      act('Fermer le stand', (api) => api.fair.close()),
      edit('Remettre le bilan à zéro', (s) => { s.fair = { played: 0, won: 0, net: 0, cheat: s.fair.cheat }; }),
      { kind: 'toggle', label: 'Code du cochon déjà utilisé', get: (s) => s.fair.cheat, set: (s, v) => { s.fair.cheat = v; } },
    ],
  },
  {
    id: 'ecrans', title: 'Écrans et menus',
    tools: [
      act('Écran de faillite', (api) => { api.mutate((s) => { s.over = true; }); api.gameOver(); }),
      act('Masquer les écrans', (api) => { api.mutate((s) => { s.over = false; }); api.hideOverlays(); }),
      act('Menu Acheter', (api) => api.openDialog('shop')),
      act('Menu Améliorations', (api) => api.openDialog('tree')),
      act('Menu Réglages', (api) => api.openDialog('settings')),
    ],
  },
  {
    id: 'sauvegarde', title: 'Sauvegarde',
    tools: [
      act('Sauvegarder maintenant', (api) => { api.saveNow(); return 'Sauvegardé'; }),
      act('Copier l’état (JSON)', (api) => {
        const json = JSON.stringify(api.state, null, 2);
        navigator.clipboard?.writeText(json).catch(() => {});
        return 'État copié dans le presse-papiers';
      }),
      act('Coller un état (JSON)', (api) => {
        const raw = prompt('Colle un état JSON :');
        if (!raw) return;
        try { api.load({ ...G.createState(), ...JSON.parse(raw), messages: [] }); return 'État importé'; } catch { return 'JSON invalide'; }
      }),
      act('Nouvelle partie', (api) => api.newGame()),
      act('Effacer la sauvegarde de test', (api) => { localStorage.removeItem(api.saveKey); return 'Sauvegarde de test effacée (rechargement conseillé)'; }),
    ],
  },
];
