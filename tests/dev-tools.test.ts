// Le banc de test /dev/ : chaque outil et chaque scénario doit fonctionner sans erreur.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { SCENARIOS, SECTIONS, advance, placeMeat, syncSlots, type Api } from '../src/dev/tools';
import { installLocalStorage } from './helpers/storage';
import { seedRandom } from './helpers/random';

/** Une fausse API de jeu : mêmes méthodes, sans DOM ni 3D. */
function fakeApi(): Api & { calls: string[] } {
  const calls: string[] = [];
  let state = G.createState();
  const api = {
    calls,
    get state() { return state; },
    history: [],
    speed: 1,
    scene: {} as never,
    saveKey: 'test',
    mutate(fn: (s: G.State) => void) { fn(state); },
    load(next: G.State) { state = next; },
    setSpeed(v: number) { calls.push(`speed:${v}`); },
    newGame() { state = G.createState(); calls.push('newGame'); },
    restore() {},
    gameOver() { calls.push('gameOver'); },
    openDialog(name: string) { calls.push(`dialog:${name}`); },
    hideOverlays() { calls.push('hide'); },
    saveNow() { calls.push('save'); },
    fair: { open() { calls.push('fair:open'); }, close() { calls.push('fair:close'); }, isOpen: () => false },
    dojo: { open() { calls.push('dojo:open'); }, close() { calls.push('dojo:close'); }, isOpen: () => false, setAutoplay(m: string | null) { calls.push(`auto:${m}`); }, playing: false, fight(id: string) { calls.push(`fight:${id}`); } },
  };
  return api as unknown as Api & { calls: string[] };
}

/** Vérifie qu'un état est cohérent. */
function expectValid(s: G.State) {
  expect(Number.isFinite(s.clock)).toBe(true);
  expect(Number.isFinite(s.money)).toBe(true);
  expect(s.slots).toHaveLength(G.slotCount(s));
  expect(s.rep).toBeGreaterThanOrEqual(0);
  expect(s.rep).toBeLessThanOrEqual(5);
  for (const c of s.customers) expect(G.PRODUCT_IDS).toContain(c.product);
}

beforeEach(() => {
  seedRandom(3);
  installLocalStorage();
  vi.stubGlobal('prompt', () => null);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('scénarios', () => {
  it.each(Object.keys(SCENARIOS))('« %s » donne un état valide qui tourne 24 h sans planter', (name) => {
    const s = SCENARIOS[name]();
    expectValid(s);
    advance(s, 24);
    expectValid(s);
  });

  it('« Prêt pour l’automatisation » permet d’embaucher toute l’équipe', () => {
    const s = SCENARIOS['Prêt pour l’automatisation (6 000 €)']();
    for (const id of ['apprenti', 'second', 'serveur'] as const) expect(G.buyUpgrade(s, id)).toBe(true);
  });

  it('« Faillite imminente » finit en faillite', () => {
    const s = SCENARIOS['Faillite imminente']();
    advance(s, 2);
    expect(s.over).toBe(true);
  });
});

describe('outils du menu', () => {
  const all = SECTIONS.flatMap((sec) => sec.tools.map((tool) => [`${sec.title} › ${tool.label}`, tool] as const));

  it('les sections ont des identifiants uniques et ne sont pas vides', () => {
    const ids = SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SECTIONS) expect(s.tools.length).toBeGreaterThan(0);
  });

  it.each(all)('%s', (_label, tool) => {
    const api = fakeApi();
    if (tool.kind === 'action') {
      expect(() => tool.run(api)).not.toThrow();
    } else if (tool.kind === 'number') {
      const v = tool.get(api.state);
      expect(Number.isFinite(v)).toBe(true);
      tool.set(api.state, v); // réécrire la valeur lue ne doit rien casser
    } else {
      tool.set(api.state, !tool.get(api.state));
      tool.set(api.state, !tool.get(api.state));
    }
    expectValid(api.state);
  });

  it('écran de faillite : l’écran s’affiche', () => {
    const api = fakeApi();
    const tool = SECTIONS.find((s) => s.id === 'ecrans')!.tools.find((t) => t.label === 'Écran de faillite')!;
    if (tool.kind === 'action') tool.run(api);
    expect(api.state.over).toBe(true);
    expect(api.calls).toContain('gameOver');
  });
});

describe('aides', () => {
  it('syncSlots suit les grilles débloquées', () => {
    const s = G.createState();
    s.upg.racks1 = true; s.upg.racks2 = true;
    syncSlots(s);
    expect(s.slots).toHaveLength(8);
    s.upg.racks2 = false;
    syncSlots(s);
    expect(s.slots).toHaveLength(6);
  });

  it('placeMeat remplit puis refuse quand la grille est pleine', () => {
    const s = G.createState();
    for (let i = 0; i < 4; i++) expect(placeMeat(s, 'ribs')).toBe(true);
    expect(placeMeat(s, 'ribs')).toBe(false);
  });
});
