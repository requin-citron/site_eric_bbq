import { describe, expect, it } from 'vitest';
import { ambienceTargets, sizzleHeat, type AmbienceInput } from '../src/scripts/smoker-game/ambience';

const base: AmbienceInput = { open: true, mode: 'square', paused: false, sizzle: false, muted: false };

describe('ambiance sonore', () => {
  it('stand ouvert : la foule et la fête, et le forain annonce au micro', () => {
    const t = ambienceTargets(base);
    expect(t.beds.foule).toBeGreaterThan(0.3);
    expect(t.beds.fete).toBeGreaterThan(0);
    expect(t.beds.calme).toBe(0);
    expect(t.announcer).toBe(true);
  });

  it('stand fermé : fond calme, le manège est arrêté donc pas de forain', () => {
    const t = ambienceTargets({ ...base, open: false });
    expect(t.beds.calme).toBeGreaterThan(0);
    expect(t.beds.foule).toBe(0); // la foule seulement quand l'échoppe est ouverte
    expect(t.beds.fete).toBe(0);
    expect(t.announcer).toBe(false);
  });

  it('la viande grésille seulement couvercle ouvert, sur la place', () => {
    expect(ambienceTargets(base).sizzle).toBe(0);
    expect(ambienceTargets({ ...base, sizzle: true }).sizzle).toBeGreaterThan(0);
    expect(ambienceTargets({ ...base, sizzle: true, mode: 'dojo' }).sizzle).toBe(0);
  });

  it('combat sur la place : l’ambiance de la place continue (sans forain ni grésillement)', () => {
    const t = ambienceTargets({ ...base, mode: 'brawl', paused: true, sizzle: true });
    expect(t.beds.foule).toBe(ambienceTargets(base).beds.foule);
    expect(t.announcer).toBe(false);
    expect(t.sizzle).toBe(0);
  });

  it('dojo, chamboule-tout, bombe ou son coupé : aucune ambiance de la place', () => {
    const cases = ['dojo', 'fair', 'nuke'].map((mode) => ambienceTargets({ ...base, mode, sizzle: true }));
    for (const t of [...cases, ambienceTargets({ ...base, muted: true, sizzle: true })]) {
      const { dojo: _dojo, chamboule: _cb, ...place } = t.beds; // (dojo et chamboule-tout ont leur propre fond, testé plus bas)
      expect(Object.values(place).every((v) => v === 0)).toBe(true);
      expect(t.sizzle).toBe(0);
      expect(t.announcer).toBe(false);
    }
  });

  it('en pause, le fond reste mais plus bas, et le forain se tait', () => {
    const t = ambienceTargets({ ...base, paused: true });
    expect(t.beds.foule).toBeLessThan(ambienceTargets(base).beds.foule);
    expect(t.beds.foule).toBeGreaterThan(0);
    expect(t.announcer).toBe(false);
  });
});

describe('bruits de fond coupés (Réglages)', () => {
  it('plus de foule ni de forain, mais la viande et le rabatteur restent', () => {
    const t = ambienceTargets({ ...base, background: false, sizzle: true, rabatteur: true });
    expect([t.beds.foule, t.beds.fete, t.beds.calme]).toEqual([0, 0, 0]);
    expect(t.announcer).toBe(false);
    expect(t.sizzle).toBeGreaterThan(0);
    expect(t.beds.rabatteur).toBeGreaterThan(0);
  });
});

describe('musiques de combat', () => {
  it('combat contre un voleur ou un boss : musique de combat ; U.R.S.S.A.F. : musique du boss', () => {
    const f = ambienceTargets({ ...base, mode: 'brawl', fight: 'fight' });
    expect(f.beds.combat).toBeGreaterThan(0);
    expect(f.beds.boss).toBe(0);
    const b = ambienceTargets({ ...base, mode: 'brawl', fight: 'boss' });
    expect(b.beds.boss).toBeGreaterThan(0);
    expect(b.beds.combat).toBe(0);
    // au niveau du fond sonore, pour s'y mêler
    expect(f.beds.combat).toBeGreaterThanOrEqual(ambienceTargets(base).beds.foule);
  });

  it('pas de musique de combat hors combat ou son coupé', () => {
    expect(ambienceTargets(base).beds.combat).toBe(0);
    expect(ambienceTargets({ ...base, mode: 'brawl', fight: 'boss', muted: true }).beds.boss).toBe(0);
  });
});

describe('dojo', () => {
  it('musique de fond au dojo, coupée pendant un cours (sa musique rythmée) et ailleurs', () => {
    expect(ambienceTargets({ ...base, mode: 'dojo' }).beds.dojo).toBeGreaterThan(0);
    expect(ambienceTargets({ ...base, mode: 'dojo', lesson: true }).beds.dojo).toBe(0);
    expect(ambienceTargets(base).beds.dojo).toBe(0);
    expect(ambienceTargets({ ...base, mode: 'dojo', muted: true }).beds.dojo).toBe(0);
  });
});

describe('chamboule-tout', () => {
  it('son propre fond au stand, rien sur la place, rien si le son est coupé', () => {
    expect(ambienceTargets({ ...base, mode: 'fair' }).beds.chamboule).toBeGreaterThan(0);
    expect(ambienceTargets(base).beds.chamboule).toBe(0);
    expect(ambienceTargets({ ...base, mode: 'fair', muted: true }).beds.chamboule).toBe(0);
  });
});

describe('grésillement', () => {
  it('fumoir froid : pas de grésillement ; il monte avec la chaleur', () => {
    expect(sizzleHeat(20)).toBe(0);
    expect(sizzleHeat(70)).toBe(0);
    expect(sizzleHeat(90)).toBeCloseTo(0.5, 5);
    expect(sizzleHeat(130)).toBe(1);
    expect(ambienceTargets({ ...base, sizzle: sizzleHeat(25) }).sizzle).toBe(0);
    expect(ambienceTargets({ ...base, sizzle: sizzleHeat(120) }).sizzle).toBeGreaterThan(0.5);
  });
});
