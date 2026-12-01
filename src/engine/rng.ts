export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function hashId(text: string): string {
  return hash(text).toString(36).padStart(7, '0').slice(0, 7);
}
/** mulberry32 */
export function rng(seed: number | string): () => number {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussian(r: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}
/** Marsaglia-Tsang gamma draw, parameterised by mean and standard deviation. */
export function gammaDraw(mean: number, sd: number, r: () => number): number {
  if (mean <= 0) return 0;
  const k = (mean / sd) ** 2;
  const theta = (sd * sd) / mean;
  const boost = k < 1 ? Math.pow(r(), 1 / k) : 1;
  const d = (k < 1 ? k + 1 : k) - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = gaussian(r);
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    if (Math.log(1 - r()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v * theta * boost;
  }
}
