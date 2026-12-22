// Le tutoriel : chaque étape a un titre, un texte, et sa cible existe vraiment dans l'interface.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TUTO_BASE, TUTO_PHASE2 } from '../src/scripts/smoker-game/tutorial';

const markup = readFileSync(new URL('../src/components/game/Game.astro', import.meta.url), 'utf8');
const SCENE_ANCHORS = ['firebox', 'woodpile', 'damper', 'lid', 'stand', 'smoker'];

/** Vérifie grossièrement qu'un sélecteur simple correspond à quelque chose dans le balisage. */
function inMarkup(sel: string): boolean {
  const cls = [...sel.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  const attrs = [...sel.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].map((m) => (m[2] !== undefined ? `${m[1]}="${m[2]}"` : m[1]));
  return [...cls, ...attrs].every((t) => markup.includes(t));
}

describe('tutoriel', () => {
  for (const [name, steps] of [['fumoir', TUTO_BASE], ['phase 2', TUTO_PHASE2]] as const) {
    it(`${name} : étapes complètes et cibles valides`, () => {
      expect(steps.length).toBeGreaterThan(4);
      for (const st of steps) {
        expect(st.title.length).toBeGreaterThan(2);
        expect(st.text.length).toBeGreaterThan(20);
        if (!st.target) continue;
        if (st.target.startsWith('3d:')) expect(SCENE_ANCHORS).toContain(st.target.slice(3));
        else expect(st.target.split(',').some((sel) => inMarkup(sel.trim())), st.target).toBe(true);
      }
    });
  }

  it('le fumoir montre le foyer, le clapet et le couvercle en 3D', () => {
    const targets = TUTO_BASE.map((s) => s.target);
    for (const t of ['3d:firebox', '3d:damper', '3d:lid']) expect(targets).toContain(t);
  });

  it('la phase 2 explique voleurs, dojo, série, boss et bombe', () => {
    const all = TUTO_PHASE2.map((s) => s.title + s.text).join(' ').toLowerCase();
    for (const w of ['voleur', 'dojo', 'série', 'boss', 'bombe', 'puissance']) expect(all).toContain(w);
  });
});
