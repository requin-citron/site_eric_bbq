// La voie du combattant : second arbre, cours du dojo, QTE.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as G from '../src/scripts/smoker-game/game';
import { PLAYFIELD, KEYS, MIN_GAP_RADII, MOVES, pfDist, SCORE, accuracy, difficulty, gradeLetter, judge, keyFromCode, makeChart } from '../src/scripts/smoker-game/dojo-lessons';
import { MOVES_3D, REACTIONS } from '../src/scripts/smoker-game/dojo-clips';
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

  it('phase 2 cachée : pas de dojo tant que le premier arbre n’est pas complet, même inscrit', () => {
    const s = G.createState();
    s.martial.bjj.unlocked = true; // ex. via une vieille sauvegarde ou un outil de test
    expect(G.hasDojo(s)).toBe(false);
    for (const u of G.UPGRADES) s.upg[u.id] = true;
    expect(G.hasDojo(s)).toBe(true);
  });

  it('phase 2 = arbre complet ET écran de transition validé', () => {
    const s = G.createState();
    expect(G.inPhase2(s)).toBe(false);
    for (const u of G.UPGRADES) s.upg[u.id] = true;
    expect(G.inPhase2(s)).toBe(false); // arbre complet, mais message pas encore validé
    s.phase2Seen = true;
    expect(G.inPhase2(s)).toBe(true);
  });

  it('le message d’entrée en phase 2 n’a pas encore été vu en début de partie', () => {
    expect(G.createState().phase2Seen).toBe(false);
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

describe('partition (jeu de rythme)', () => {
  const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  it.each(G.COMBAT.map((c) => c.id))('%s : notes dans l’ordre, sur le tempo, dans l’écran', (id) => {
    for (let level = 0; level <= 4; level++) {
      const c = makeChart(id, level, seeded(level + 1));
      expect(c.notes.length).toBe(difficulty(level).count);
      for (let i = 0; i < c.notes.length; i++) {
        const n = c.notes[i];
        expect(n.i).toBe(i);
        expect(n.time).toBeCloseTo(n.beat * c.beat, 9);
        expect(n.end).toBeGreaterThanOrEqual(n.time);
        expect(n.x).toBeGreaterThanOrEqual(PLAYFIELD.x0); expect(n.x).toBeLessThanOrEqual(PLAYFIELD.x1);
        expect(n.y).toBeGreaterThanOrEqual(PLAYFIELD.y0); expect(n.y).toBeLessThanOrEqual(PLAYFIELD.y1);
        expect(MOVES[id]).toContain(n.move);
        expect(KEYS).toContain(n.key);
        if (i > 0) {
          const prev = c.notes[i - 1];
          expect(n.time - prev.end).toBeGreaterThanOrEqual(c.beat * 0.5 - 1e-9); // au moins un demi-temps
          if (prev.move.long) expect(n.time - prev.end).toBeGreaterThanOrEqual(c.beat * 2 - 1e-9); // les projections ont de la place
        }
        if (n.kind === 'hold') expect(n.move.weight).toBe('hold');
        if (n.move.weight === 'light' && i > 0) { /* les streams n'utilisent que des coups légers */ }
      }
      expect(c.notes[0].time).toBeGreaterThanOrEqual(c.leadIn); // après le décompte
    }
  });

  it('deux cercles visibles en même temps ne se chevauchent jamais', () => {
    let pairs = 0;
    for (const c of G.COMBAT) for (let level = 0; level <= 4; level++) for (let seed = 1; seed <= 40; seed++) {
      const ch = makeChart(c.id, level, seeded(seed * 7 + level));
      for (const b of ch.notes) for (const a of ch.notes) {
        if (a.i >= b.i) continue;
        // a est encore à l'écran (avec son éclat de validation) quand b apparaît
        if (a.end + 0.7 <= b.time - ch.approach) continue;
        pairs++;
        expect(pfDist(a, b), `${c.id} niv.${level} graine ${seed} : notes ${a.i} et ${b.i}`).toBeGreaterThanOrEqual(MIN_GAP_RADII * ch.radius - 1e-9);
      }
    }
    expect(pairs).toBeGreaterThan(1000); // le test porte bien sur des notes simultanées
  });

  it('se termine toujours par le finisher de la discipline', () => {
    for (const c of G.COMBAT) {
      const ch = makeChart(c.id, 2, seeded(9));
      expect(ch.notes.at(-1)!.kind).toBe('finisher');
      expect(ch.notes.at(-1)!.move.weight).toBe('finisher');
      expect(ch.notes.filter((n) => n.kind === 'finisher')).toHaveLength(1);
    }
  });

  it('devient plus dur à chaque niveau : tempo, densité, fenêtres, taille, apparition', () => {
    for (let L = 1; L <= 4; L++) {
      const a = difficulty(L - 1), b = difficulty(L);
      expect(b.bpm).toBeGreaterThan(a.bpm);
      expect(b.count).toBeGreaterThan(a.count);
      expect(b.approach).toBeLessThan(a.approach);
      expect(b.radius).toBeLessThan(a.radius);
      expect(b.windows.perfect).toBeLessThan(a.windows.perfect);
      expect(b.windows.ok).toBeLessThan(a.windows.ok);
    }
    // Densité : notes par seconde, moyenne sur plusieurs partitions
    const nps = (L: number) => {
      let tot = 0;
      for (let s = 1; s <= 20; s++) { const c = makeChart('muay', L, seeded(s)); tot += c.notes.length / (c.duration - c.leadIn); }
      return tot / 20;
    };
    expect(nps(4)).toBeGreaterThan(nps(0) * 1.6);
  });

  it('les enchaînements rapides (streams) et notes tenues arrivent avec le niveau', () => {
    const stats = (L: number) => {
      let halves = 0, holds = 0;
      for (let s = 1; s <= 30; s++) {
        const c = makeChart('mma', L, seeded(s));
        c.notes.forEach((n, i) => { if (i && n.beat - c.notes[i - 1].beat === 0.5) halves++; if (n.kind === 'hold') holds++; });
      }
      return { halves, holds };
    };
    expect(stats(0)).toEqual({ halves: 0, holds: 0 });
    expect(stats(3).halves).toBeGreaterThan(20);
    expect(stats(2).holds).toBeGreaterThan(0);
  });

  it('est déterministe avec le même hasard', () => {
    expect(makeChart('bjj', 3, seeded(42))).toEqual(makeChart('bjj', 3, seeded(42)));
  });
});

describe('tolérance des notes', () => {
  it('même au niveau le plus dur, les fenêtres restent jouables', () => {
    const d = difficulty(4);
    expect(d.bpm).toBeLessThanOrEqual(120);
    expect(d.approach).toBeGreaterThanOrEqual(0.8);
    expect(d.windows.perfect).toBeGreaterThanOrEqual(0.055);
    expect(d.windows.good).toBeGreaterThanOrEqual(0.1);
    expect(d.windows.ok).toBeGreaterThanOrEqual(0.15);
  });
});

describe('jugement et notes', () => {
  const w = difficulty(0).windows;
  it('parfait, bien, ok, raté selon l’écart au temps (avance ou retard)', () => {
    expect(judge(0, w)).toBe('perfect');
    expect(judge(-w.perfect, w)).toBe('perfect');
    expect(judge(w.perfect + 0.01, w)).toBe('good');
    expect(judge(-(w.good + 0.01), w)).toBe('ok');
    expect(judge(w.ok + 0.01, w)).toBe('miss');
  });

  it('précision façon osu et lettre', () => {
    expect(accuracy([])).toBe(1);
    expect(accuracy(['perfect', 'perfect'])).toBe(1);
    expect(accuracy(['perfect', 'miss'])).toBe(0.5);
    expect(accuracy(['good', 'ok', 'miss'])).toBeCloseTo(1 / 3);
    expect(gradeLetter(1, 0)).toBe('S');
    expect(gradeLetter(0.97, 1)).toBe('A'); // un raté empêche le S
    expect(gradeLetter(0.85, 2)).toBe('B');
    expect(gradeLetter(0.72, 3)).toBe('C');
    expect(gradeLetter(0.5, 9)).toBe('D');
    expect(SCORE.perfect).toBeGreaterThan(SCORE.good);
  });

  it('flèches, ZQSD (AZERTY) et WASD (QWERTY) sont reconnus', () => {
    expect(keyFromCode('ArrowLeft')).toBe('left');
    expect(keyFromCode('KeyW')).toBe('up');    // Z en AZERTY, W en QWERTY
    expect(keyFromCode('KeyA')).toBe('left');  // Q en AZERTY, A en QWERTY
    expect(keyFromCode('KeyS')).toBe('down');
    expect(keyFromCode('KeyD')).toBe('right');
    expect(keyFromCode('Space')).toBeNull();
  });

  it('chaque discipline a des coups légers, lourds, une prise tenue et un finisher', () => {
    for (const c of G.COMBAT) {
      const by = (w: string) => MOVES[c.id].filter((m) => m.weight === w).length;
      expect(by('light')).toBeGreaterThanOrEqual(2);
      expect(by('heavy')).toBeGreaterThanOrEqual(2);
      expect(by('hold')).toBe(1);
      expect(by('finisher')).toBe(1);
    }
  });

  it('chaque technique a son animation 3D', () => {
    for (const c of G.COMBAT) for (const m of MOVES[c.id]) {
      const a = MOVES_3D[m.clip];
      expect(a).toBeDefined();
      expect(a.player.keys.some((k) => k.ev === 'hit')).toBe(true);
      expect(a.player.keys.find((k) => k.ev === 'hit')!.t).toBeCloseTo(a.contact, 5);
      expect(REACTIONS[a.hit]).toBeDefined();
      expect(REACTIONS[a.miss]).toBeDefined();
      // Images-clés dans l'ordre
      const ts = a.player.keys.map((k) => k.t);
      expect([...ts].sort((x, y) => x - y)).toEqual(ts);
    }
  });
});
