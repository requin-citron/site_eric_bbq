// Tests unitaires de la sauvegarde (src/scripts/smoker-game/save.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { DEFAULT_KEY, clone, erase, load, pushSnapshot, revive, save, snapLabel, type Snapshot } from '../src/scripts/smoker-game/save';
import { installLocalStorage } from './helpers/storage';

let store: Map<string, string>;
beforeEach(() => { store = installLocalStorage(); });

describe('sauvegarde', () => {
  it('aller-retour : on retrouve la même partie', () => {
    const s = G.createState();
    s.money = 432; s.clock = 37.5; s.upg.oak = true;
    s.slots[1] = { uid: 3, product: 'ribs', temp: 61, smoke: 1, smokeW: 2, burn: 0, hours: 3, ready: false, dry: false };
    save(s, []);
    const back = load();
    expect(back).not.toBeNull();
    expect(back!.current).toEqual({ ...s, messages: [] });
  });

  it('n’enregistre pas les messages en attente', () => {
    const s = G.createState();
    s.messages.push({ text: 'coucou', tone: 'info' });
    save(s, []);
    expect(JSON.parse(store.get(DEFAULT_KEY)!).current.messages).toEqual([]);
  });

  it('chaque clé a sa propre sauvegarde (la page /dev/ ne touche pas au vrai jeu)', () => {
    const a = G.createState(); a.money = 1;
    const b = G.createState(); b.money = 2;
    save(a, []);
    save(b, [], 'test-key');
    expect(load()!.current.money).toBe(1);
    expect(load('test-key')!.current.money).toBe(2);
  });

  it('rien, une version inconnue ou du JSON cassé : null', () => {
    expect(load()).toBeNull();
    store.set(DEFAULT_KEY, JSON.stringify({ v: 999, current: G.createState(), history: [] }));
    expect(load()).toBeNull();
    store.set(DEFAULT_KEY, '{pas du json');
    expect(load()).toBeNull();
  });

  it('erase efface la sauvegarde', () => {
    save(G.createState(), []);
    erase();
    expect(load()).toBeNull();
  });

  it('une sauvegarde ancienne sans les champs récents reçoit leurs valeurs par défaut', () => {
    const old: Record<string, unknown> = { ...G.createState() };
    delete old.fridge; delete old.playSeconds; delete old.staffCooldown;
    (old as { upg: Record<string, boolean> }).upg = { oak: true }; // ancien format incomplet
    const s = revive(old)!;
    expect(s.fridge).toEqual(G.createState().fridge);
    expect(s.staffCooldown).toBe(0);
    expect(s.playSeconds).toBe(0);
    expect(s.upg.oak).toBe(true);
    expect(s.upg.sauce).toBe(false);
    expect(s.upg.serveur).toBe(false); // compétence ajoutée après coup
  });

  it('revive rejette ce qui n’est pas une partie', () => {
    expect(revive(null)).toBeNull();
    expect(revive({ money: 3 })).toBeNull();
    expect(revive('texte')).toBeNull();
  });

  it('clone fait une copie indépendante', () => {
    const s = G.createState();
    const c = clone(s);
    c.fridge.ribs = 99;
    expect(s.fridge.ribs).toBe(1);
  });
});

describe('historique pour remonter le temps', () => {
  it('garde au plus 40 points, les plus récents', () => {
    const history: Snapshot[] = [];
    const s = G.createState();
    for (let i = 0; i < 50; i++) { s.clock = 8 + i * 2; pushSnapshot(history, s); }
    expect(history).toHaveLength(40);
    expect(history[0].clock).toBe(8 + 10 * 2);
    expect(history.at(-1)!.clock).toBe(8 + 49 * 2);
  });

  it('un point de retour est figé : la partie peut continuer sans le modifier', () => {
    const history: Snapshot[] = [];
    const s = G.createState();
    pushSnapshot(history, s);
    s.money = 0;
    expect(history[0].state.money).toBe(150);
    expect(history[0].money).toBe(150);
  });

  it('libellé lisible', () => {
    const history: Snapshot[] = [];
    const s = G.createState();
    s.clock = 24 + 14;
    pushSnapshot(history, s);
    expect(snapLabel(history[0])).toBe('Jour 1 · 14:00'); // le jour 0 est la préparation
  });

  it('l’historique survit au rechargement', () => {
    const history: Snapshot[] = [];
    const s = G.createState();
    pushSnapshot(history, s);
    s.clock = 12;
    pushSnapshot(history, s);
    save(s, history);
    expect(load()!.history.map((h) => h.clock)).toEqual([8, 12]);
  });
});
