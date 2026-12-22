// Préférence système « réduire les animations » : pas de secousses de caméra, flashs adoucis (voir aussi game.css).
export function reducedMotion(): boolean {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}
