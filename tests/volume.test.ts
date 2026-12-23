import { describe, expect, it } from 'vitest';
import { getVolume, onVolume, setVolume } from '../src/scripts/smoker-game/volume';

describe('volume général', () => {
  it('borné entre 0 et 1, et prévient les sons en cours', () => {
    const seen: number[] = [];
    onVolume((v) => seen.push(v));
    setVolume(0.5);
    expect(getVolume()).toBe(0.5);
    setVolume(3);
    expect(getVolume()).toBe(1);
    setVolume(-1);
    expect(getVolume()).toBe(0);
    expect(seen).toEqual([0.5, 1, 0]);
  });
});
