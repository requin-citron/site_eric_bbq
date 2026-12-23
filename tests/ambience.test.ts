import { describe, expect, it } from 'vitest';
import { ambienceTargets, type AmbienceInput } from '../src/scripts/smoker-game/ambience';

const base: AmbienceInput = { open: true, mode: 'square', paused: false, sizzle: false, muted: false };

describe('ambiance sonore', () => {
  it('stand ouvert : la foule et la fête, et le forain annonce au micro', () => {
    const t = ambienceTargets(base);
    expect(t.beds.foule).toBeGreaterThan(0.4);
    expect(t.beds.fete).toBeGreaterThan(0);
    expect(t.beds.calme).toBe(0);
    expect(t.announcer).toBe(true);
  });

  it('stand fermé : fond calme, le manège est arrêté donc pas de forain', () => {
    const t = ambienceTargets({ ...base, open: false });
    expect(t.beds.calme).toBeGreaterThan(t.beds.foule);
    expect(t.beds.fete).toBe(0);
    expect(t.announcer).toBe(false);
  });

  it('la viande grésille seulement couvercle ouvert, sur la place', () => {
    expect(ambienceTargets(base).sizzle).toBe(0);
    expect(ambienceTargets({ ...base, sizzle: true }).sizzle).toBeGreaterThan(0);
    expect(ambienceTargets({ ...base, sizzle: true, mode: 'dojo' }).sizzle).toBe(0);
  });

  it('dojo / combat / chamboule-tout : le fond baisse ; bombe ou son coupé : silence', () => {
    expect(ambienceTargets({ ...base, mode: 'dojo' }).beds.foule).toBeLessThan(ambienceTargets(base).beds.foule * 0.3);
    expect(ambienceTargets({ ...base, mode: 'dojo' }).announcer).toBe(false);
    for (const t of [ambienceTargets({ ...base, mode: 'nuke' }), ambienceTargets({ ...base, muted: true, sizzle: true })]) {
      expect(Object.values(t.beds).every((v) => v === 0)).toBe(true);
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
