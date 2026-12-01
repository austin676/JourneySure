import type { LatLon } from './types';

const R = 6371;
const rad = Math.PI / 180;

/** Equirectangular distance in km; accurate to well under 1% at city scale. */
export function km(a: LatLon, b: LatLon): number {
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * R;
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
export function mix(a: LatLon, b: LatLon, t: number): LatLon {
  return { lat: lerp(a.lat, b.lat, t), lon: lerp(a.lon, b.lon, t) };
}
export function pathLength(path: LatLon[]): number {
  let sum = 0;
  for (let i = 1; i < path.length; i++) sum += km(path[i - 1], path[i]);
  return sum;
}
export function along(path: LatLon[], frac: number): LatLon {
  if (path.length === 1) return path[0];
  const target = pathLength(path) * Math.min(1, Math.max(0, frac));
  let seen = 0;
  for (let i = 1; i < path.length; i++) {
    const d = km(path[i - 1], path[i]);
    if (seen + d >= target) return mix(path[i - 1], path[i], d === 0 ? 0 : (target - seen) / d);
    seen += d;
  }
  return path[path.length - 1];
}
export function sliceTo(path: LatLon[], frac: number): LatLon[] {
  const total = pathLength(path);
  const target = total * Math.min(1, Math.max(0, frac));
  const out: LatLon[] = [path[0]];
  let seen = 0;
  for (let i = 1; i < path.length; i++) {
    const d = km(path[i - 1], path[i]);
    if (seen + d >= target) {
      out.push(mix(path[i - 1], path[i], d === 0 ? 0 : (target - seen) / d));
      return out;
    }
    out.push(path[i]);
    seen += d;
  }
  return out;
}
/** A street-like dogleg between two points, so ground legs don't read as crow-flight. */
export function streetPath(a: LatLon, b: LatLon): LatLon[] {
  const d = km(a, b);
  if (d < 0.12) return [a, b];
  const steps = Math.max(1, Math.min(6, Math.round(d / 1.6)));
  const out: LatLon[] = [a];
  for (let i = 0; i < steps; i++) {
    const p = mix(a, b, i / steps);
    const q = mix(a, b, (i + 1) / steps);
    out.push(i % 2 === 0 ? { lat: lerp(p.lat, q.lat, 0.72), lon: lerp(p.lon, q.lon, 0.22) } : { lat: lerp(p.lat, q.lat, 0.22), lon: lerp(p.lon, q.lon, 0.72) });
    out.push(q);
  }
  return out;
}
export function inPolygon(lat: number, lon: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
