/**
 * Placeholder artwork helpers. Real cover/thumbnail URLs replace these once
 * the storage backend exists; components fall back to these when no URL is set.
 */
const PALETTES: ReadonlyArray<readonly [string, string, string]> = [
  ['#F1E3C6', '#D3AE6C', '#FFF7E6'],
  ['#F4DDD3', '#D8A092', '#FFF1EA'],
  ['#E0E6D6', '#9DB097', '#F6FAF1'],
  ['#E6DEEE', '#A99BC2', '#FAF6FF'],
  ['#F6E7CC', '#DDB57C', '#FFFBF0'],
  ['#DCE5EA', '#8EA9B9', '#F3FAFE'],
  ['#F0D9D6', '#C98C86', '#FFF3F1'],
  ['#E8E2D2', '#B5A67F', '#FBF8EE'],
];

export function tileBackground(seed: number): string {
  const [a, b, glow] = PALETTES[Math.abs(seed) % PALETTES.length];
  const angle = 110 + ((Math.abs(seed) * 37) % 120);
  const gx = 20 + ((Math.abs(seed) * 13) % 60);
  const gy = 15 + ((Math.abs(seed) * 29) % 50);
  return (
    `radial-gradient(circle at ${gx}% ${gy}%, ${glow} 0%, transparent 55%),` +
    `linear-gradient(${angle}deg, ${a}, ${b})`
  );
}

/** Aspect ratio variety for masonry-like grids (stable per seed). */
export function tileAspect(seed: number): string {
  const options = ['4 / 5', '1 / 1', '4 / 3', '3 / 4', '1 / 1', '4 / 5'];
  return options[Math.abs(seed) % options.length];
}
