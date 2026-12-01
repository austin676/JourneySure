import { km } from './geo';
import { hash } from './rng';
import type { Line, Network } from './types';

const DETOUR = { rail: 1.08, metro: 1.08, bus: 1.28 } as const;

const CONGESTION = [1, 1, 1, 1, 1, 1, 1.05, 1.2, 1.48, 1.62, 1.5, 1.3, 1.2, 1.18, 1.2, 1.25, 1.35, 1.52, 1.66, 1.62, 1.42, 1.22, 1.08, 1];
const PEAK = [0, 0, 0, 0, 0, 0.1, 0.25, 0.6, 0.95, 1, 0.75, 0.35, 0.15, 0.12, 0.15, 0.25, 0.45, 0.8, 1, 0.95, 0.6, 0.3, 0.12, 0.05];

function hourly(table: number[], min: number): number {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const f = (m - h * 60) / 60;
  return table[h] * (1 - f) + table[(h + 1) % 24] * f;
}
/** Road travel-time multiplier for a time of day. */
export const congestion = (min: number): number => hourly(CONGESTION, min);
/** Passenger load, 0 (empty) to 1 (peak). Weekends run at about a third. */
export const peakLoad = (min: number, weekday: boolean): number => hourly(PEAK, min) * (weekday ? 1 : 0.35);

interface Timetable {
  /** Stop ids in running order, per direction. */
  order: [string[], string[]];
  /** Minutes from the first stop. */
  offsets: [number[], number[]];
  /** Distance from the first stop, km along the line. */
  chain: [number[], number[]];
  departures: [number[], number[]];
}
const cache = new WeakMap<Line, Timetable>();

export function timetable(net: Network, line: Line): Timetable {
  const hit = cache.get(line);
  if (hit) return hit;
  const build = (ids: string[]) => {
    const off = [0];
    const dist = [0];
    for (let i = 1; i < ids.length; i++) {
      const d = km(net.stops[ids[i - 1]], net.stops[ids[i]]) * DETOUR[line.mode];
      dist.push(dist[i - 1] + d);
      off.push(off[i - 1] + (d / line.speedKmh) * 60 + line.dwellMin);
    }
    return { off, dist };
  };
  const departures = (dir: number): number[] => {
    const out: number[] = [];
    let t = -1;
    for (let h = 0; h < 24; h++) {
      const gap = line.headways[h];
      if (!gap) {
        t = -1;
        continue;
      }
      if (t < 0) t = h * 60 + (hash(`${line.id}:${dir}`) % 10);
      while (t < (h + 1) * 60) {
        out.push(t);
        t += gap;
      }
    }
    return out;
  };
  const back = [...line.stops].reverse();
  const a = build(line.stops);
  const b = build(back);
  const made: Timetable = {
    order: [line.stops, back],
    offsets: [a.off, b.off],
    chain: [a.dist, b.dist],
    departures: [departures(0), departures(1)],
  };
  cache.set(line, made);
  return made;
}

/** Time a run calls at stop `idx`. Buses slow down with road congestion. */
export function callTime(net: Network, line: Line, dir: 0 | 1, run: number, idx: number): number {
  const off = timetable(net, line).offsets[dir][idx];
  return run + off * (line.mode === 'bus' ? congestion(run + off / 2) : 1);
}

/** Runs calling at `idx` at or after `after`, soonest first. */
export function nextRuns(net: Network, line: Line, dir: 0 | 1, idx: number, after: number, count: number): number[] {
  const deps = timetable(net, line).departures[dir];
  let lo = 0;
  let hi = deps.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (callTime(net, line, dir, deps[mid], idx) >= after) hi = mid;
    else lo = mid + 1;
  }
  return deps.slice(lo, lo + count);
}

export function headwayAt(line: Line, min: number): number {
  const h = Math.floor((((min % 1440) + 1440) % 1440) / 60);
  return line.headways[h] || line.headways[Math.max(0, h - 1)] || 20;
}

export function vehicleId(line: Line, dir: 0 | 1, run: number): string {
  const n = hash(`${line.id}/${dir}/${run}`);
  if (line.mode === 'bus') {
    const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    return `${line.vehiclePrefix}${letters[n % 23]}${letters[(n >> 5) % 23]}-${1000 + ((n >>> 9) % 9000)}`;
  }
  if (line.mode === 'metro') return `${line.vehiclePrefix}${String(1 + (n % 42)).padStart(2, '0')}`;
  return `${line.vehiclePrefix}${String(n % 1000).padStart(3, '0')}`;
}

export interface LiveVehicle {
  lineId: string;
  lat: number;
  lon: number;
  toLat: number;
  toLon: number;
}
/** Every transit vehicle on the network at a given minute. */
export function vehiclesAt(net: Network, min: number, out: LiveVehicle[] = []): LiveVehicle[] {
  out.length = 0;
  for (const line of net.lines) {
    const tt = timetable(net, line);
    for (const dir of [0, 1] as const) {
      const order = tt.order[dir];
      const last = order.length - 1;
      for (const run of tt.departures[dir]) {
        if (run > min) break;
        if (run + tt.offsets[dir][last] * 1.7 < min || callTime(net, line, dir, run, last) < min) continue;
        for (let i = 1; i <= last; i++) {
          const t1 = callTime(net, line, dir, run, i);
          if (t1 < min) continue;
          const t0 = callTime(net, line, dir, run, i - 1);
          const a = net.stops[order[i - 1]];
          const b = net.stops[order[i]];
          const f = t1 === t0 ? 0 : (min - t0) / (t1 - t0);
          out.push({ lineId: line.id, lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, toLat: b.lat, toLon: b.lon });
          break;
        }
      }
    }
  }
  return out;
}
