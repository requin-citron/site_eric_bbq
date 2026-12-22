// La voie du combattant : second arbre, cours du dojo, QTE.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { KEYS, MOVES, grade, keyFromCode, lessonLength, makeLesson, reactionWindow } from '../src/scripts/smoker-game/dojo-lessons';
import { revive } from '../src/scripts/smoker-game/save';

afterEach(() => { vi.restoreAllMocks(); });

const maxedState = () => {
  const s = G.createState();
  for (const u of G.UPGRADES) s.upg[u.id] = true;
  s.money = 100_000;
  return s;
};
const node = (id: G.CombatId) => G.COMBAT.find((c) => c.id === id)!;

describe('second arbre : la voie du combattant', () => {
  it('reste verrouillé tant que l’arbre du fumoir n’est pas complet', () => {
    const s = G.createState();
    s.money = 100_000;
    for (const u of G.UPGRADES.slice(0, -1)) s.upg[u.id] = true; // il en manque un
    expect(G.treeMaxed(s)).toBe(false);
    expect(G.combatState(s, node('bjj'))).toBe('locked');
    expect(G.buyCombat(s, 'bjj')).toBe(false);
  });

  it('annonce le nouvel arbre quand on achète la dernière compétence', () => {
    const s = G.createState();
    s.money = 100_000;
    for (const u of G.UPGRADES) G.buyUpgrade(s, u.id);
    expect(G.treeMaxed(s)).toBe(true);
    expect(s.messages.some((m) => m.text.includes('voie du combattant'))).toBe(true);
  });

  it('JJB et boxe thaï sont accessibles, le MMA exige les deux', () => {
    const s = maxedState();
    expect(G.combatState(s, node('bjj'))).toBe('available');
    expect(G.combatState(s, node('muay'))).toBe('available');
    expect(G.combatState(s, node('mma'))).toBe('locked');
    G.buyCombat(s, 'bjj');
    expect(G.combatState(s, node('mma'))).toBe('locked');
    G.buyCombat(s, 'muay');
    expect(G.combatState(s, node('mma'))).toBe('available');
    expect(G.buyCombat(s, 'mma')).toBe(true);
    expect(s.money).toBe(100_000 - 2500 - 2500 - 4000);
  });

  it('coûte cher (contenu après l’automatisation)', () => {
    for (const c of G.COMBAT) expect(c.cost).toBeGreaterThanOrEqual(2500);
  });

  it('le dojo apparaît dès la première inscription', () => {
    const s = maxedState();
    expect(G.hasDojo(s)).toBe(false);
    G.buyCombat(s, 'muay');
    expect(G.hasDojo(s)).toBe(true);
  });
});

describe('cours du dojo', () => {
  const enrolled = () => { const s = maxedState(); G.buyCombat(s, 'bjj'); return s; };

  it('un cours se paie, et coûte plus cher à chaque niveau', () => {
    const s = enrolled();
    const before = s.money;
    expect(G.lessonCost(s, 'bjj')).toBe(150);
    expect(G.payLesson(s, 'bjj')).toBe(true);
    expect(s.money).toBe(before - 150);
    s.martial.bjj.level = 3;
    expect(G.lessonCost(s, 'bjj')).toBe(450);
  });

  it('pas de cours sans inscription, sans argent ou au niveau max', () => {
    const s = enrolled();
    expect(G.payLesson(s, 'muay')).toBe(false);
    s.martial.bjj.level = G.MAX_LEVEL;
    expect(G.payLesson(s, 'bjj')).toBe(false);
    s.martial.bjj.level = 0; s.money = 10;
    expect(G.payLesson(s, 'bjj')).toBe(false);
  });

  it(`valider ${G.PASS_RATIO * 100} % des techniques fait monter d’un niveau`, () => {
    const s = enrolled();
    expect(G.finishLesson(s, 'bjj', 0.69)).toEqual({ passed: false, level: 0 });
    expect(G.finishLesson(s, 'bjj', 0.7)).toEqual({ passed: true, level: 1 });
    expect(G.levelName(s, 'bjj')).toBe('Ceinture blanche');
  });

  it('les ceintures de JJB vont jusqu’à la noire, sans dépasser le max', () => {
    const s = enrolled();
    for (let i = 0; i < 8; i++) G.finishLesson(s, 'bjj', 1);
    expect(s.martial.bjj.level).toBe(G.MAX_LEVEL);
    expect(G.levelName(s, 'bjj')).toBe('Ceinture noire');
  });

  it('chaque discipline a un nom pour chaque niveau', () => {
    for (const c of G.COMBAT) expect(c.levels).toHaveLength(G.MAX_LEVEL + 1);
  });

  it('la puissance de combat (pour les voleurs) compte le MMA davantage', () => {
    const s = G.createState();
    expect(G.fightPower(s)).toBe(0);
    s.martial.bjj.level = 2; s.martial.muay.level = 1; s.martial.mma.level = 2;
    expect(G.fightPower(s)).toBe(6);
  });

  it('une ancienne sauvegarde sans arts martiaux est reprise proprement', () => {
    const old: Record<string, unknown> = { ...G.createState() };
    delete old.martial;
    expect(revive(old)!.martial).toEqual(G.createState().martial);
    const partial = { ...G.createState(), martial: { bjj: { unlocked: true, level: 2 } } };
    const s = revive(partial)!;
    expect(s.martial.bjj).toEqual({ unlocked: true, level: 2 });
    expect(s.martial.mma).toEqual({ unlocked: false, level: 0 });
  });
});

describe('QTE', () => {
  it('un cours est plus long et plus rapide à chaque niveau', () => {
    expect(lessonLength(0)).toBe(6);
    expect(lessonLength(5)).toBe(11);
    expect(reactionWindow(0)).toBeCloseTo(1.6);
    expect(reactionWindow(5)).toBeLessThan(reactionWindow(0));
    expect(reactionWindow(50)).toBe(0.9); // jamais en dessous
  });

  it('génère des techniques de la bonne discipline, avec une touche valide', () => {
    for (const c of G.COMBAT) {
      const lesson = makeLesson(c.id, 2);
      expect(lesson).toHaveLength(lessonLength(2));
      for (const p of lesson) {
        expect(MOVES[c.id]).toContain(p.move);
        expect(KEYS).toContain(p.key);
        expect(p.window).toBe(reactionWindow(2));
      }
    }
  });

  it('est déterministe avec le même hasard', () => {
    const rnd = () => { let x = 0.1; return () => (x = (x * 9301 + 0.49297) % 1); };
    expect(makeLesson('mma', 1, rnd())).toEqual(makeLesson('mma', 1, rnd()));
  });

  it('flèches, ZQSD (AZERTY) et WASD (QWERTY) sont reconnus', () => {
    expect(keyFromCode('ArrowLeft')).toBe('left');
    expect(keyFromCode('KeyW')).toBe('up');    // Z en AZERTY, W en QWERTY
    expect(keyFromCode('KeyA')).toBe('left');  // Q en AZERTY, A en QWERTY
    expect(keyFromCode('KeyS')).toBe('down');
    expect(keyFromCode('KeyD')).toBe('right');
    expect(keyFromCode('Space')).toBeNull();
  });

  it('parfait dans la première moitié, bien ensuite, raté après', () => {
    expect(grade(0.3, 1)).toBe('perfect');
    expect(grade(0.8, 1)).toBe('good');
    expect(grade(1.2, 1)).toBe('miss');
  });

  it('chaque discipline a au moins 5 techniques', () => {
    for (const c of G.COMBAT) expect(MOVES[c.id].length).toBeGreaterThanOrEqual(5);
  });
});
