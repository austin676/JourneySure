import { km, streetPath } from './geo';
import { adapters, rideQuotes } from './providers';
import { hashId } from './rng';
import { callTime, congestion, peakLoad, timetable } from './schedule';
import type { LatLon, Leg, Mode, Network, Plan, Point, RoadMode, Zone } from './types';

const WALK_KMH = 4.7;
const WALK_DETOUR = 1.22;
const ROAD_DETOUR = 1.32;
const ROAD_KMH: Record<RoadMode, number> = { taxi: 28, auto: 25, bike: 31 };
/** Plans below this on-time probability are not offered. */
export const FLOOR = 0.6;
/** Minutes needed on the platform or at the stop before a vehicle leaves. */
const BOARD_BUFFER = { rail: 2, metro: 2, bus: 1 } as const;
const ACCESS_WALK_KM = 1.5;
const ACCESS_RIDE_KM = 10;

export const MODE_NAME: Record<Mode, string> = {
  rail: 'Train', metro: 'Metro', bus: 'Bus', taxi: 'Taxi', auto: 'Auto', bike: 'Bike taxi', walk: 'Walk',
};

export interface Profile {
  id: string;
  /** Multiplies time spent in a mode. */
  factor: Partial<Record<Mode, number>>;
  walk: number;
  wait: number;
  /** Cost in minutes of each boarding after the first. */
  transfer: number;
  /** Minutes per rupee. */
  fare: number;
  banModes: Mode[];
  /** On-time probability this profile tries to reach by leaving earlier. */
  target: number;
}
export function makeProfile(id: string, over: Partial<Profile> = {}): Profile {
  return { id, factor: {}, walk: 1.25, wait: 1.1, transfer: 4, fare: 0.02, banModes: [], target: 0.9, ...over };
}

export const PROFILES: Profile[] = [
  makeProfile('Balanced', { fare: 0.05, target: 0.93 }),
  makeProfile('Lowest fare', { fare: 0.6, transfer: 3, target: 0.9 }),
  makeProfile('Avoid walking', { walk: 5, fare: 0.03, target: 0.88 }),
  makeProfile('Avoid changes', { transfer: 26, wait: 1.4, fare: 0.05, target: 0.92 }),
  makeProfile('Avoid rail', { factor: { rail: 3.2 }, fare: 0.1, target: 0.86 }),
  makeProfile('Avoid metro', { factor: { metro: 3.2 }, fare: 0.1, target: 0.9 }),
  makeProfile('Avoid rides', { banModes: ['taxi', 'auto', 'bike'], target: 0.91 }),
  makeProfile('Taxi throughout', { banModes: ['rail', 'metro', 'bus', 'auto', 'bike'], fare: 0, target: 0.87 }),
  makeProfile('Auto throughout', { banModes: ['rail', 'metro', 'bus', 'taxi', 'bike'], fare: 0, target: 0.85 }),
  makeProfile('Bike taxi throughout', { banModes: ['rail', 'metro', 'bus', 'taxi', 'auto'], fare: 0, target: 0.88 }),
  makeProfile('Metro with a ride', { factor: { rail: 3, bus: 3, metro: 0.6 }, transfer: 2, fare: 0.02, target: 0.9 }),
  makeProfile('Prefer bus', { factor: { rail: 4, metro: 4 }, banModes: ['taxi', 'auto', 'bike'], target: 0.85 }),
];

export interface Meter {
  searches: number;
  settled: number;
  autosBlocked: number;
}
export const newMeter = (): Meter => ({ searches: 0, settled: 0, autosBlocked: 0 });

export function zoneOf(net: Network, p: LatLon): Zone {
  let best = net.zones[0];
  let d = Infinity;
  for (const z of net.zones) {
    const dz = km(z, p);
    if (dz < d) {
      d = dz;
      best = z;
    }
  }
  return best;
}
const pickupWait = (net: Network, p: LatLon, at: number): number => zoneOf(net, p).wait * (1 + 0.6 * peakLoad(at, true));
const walkMinutes = (d: number): number => Math.max(0.5, ((d * WALK_DETOUR) / WALK_KMH) * 60);
const roadMinutes = (mode: RoadMode, d: number, at: number): number =>
  2 + ((d * ROAD_DETOUR) / ROAD_KMH[mode]) * 60 * (1 + (congestion(at) - 1) * (mode === 'bike' ? 0.55 : 1));

// ---- leg builders ---------------------------------------------------------

export function walkLeg(id: string, from: Point, to: Point, at: number): Leg {
  const d = km(from, to);
  return {
    id, mode: 'walk', from, to, ready: at, depart: at, arrive: at + walkMinutes(d), fare: 0,
    distanceKm: d * WALK_DETOUR,
    walkMetres: Math.round(d * WALK_DETOUR * 100) * 10,
    provider: 'walking', quotes: [], corridor: 'walk', corridorName: 'Walking', path: streetPath(from, to),
  };
}

export function rideLeg(net: Network, id: string, mode: RoadMode, from: Point, to: Point, at: number): Leg {
  const d = km(from, to);
  const depart = at + pickupWait(net, from, at);
  const quotes = rideQuotes({ mode, km: d * ROAD_DETOUR, at });
  const a = zoneOf(net, from);
  const b = zoneOf(net, to);
  return {
    id, mode, from, to, ready: at, depart, arrive: depart + roadMinutes(mode, d, depart), fare: quotes[0].amount,
    distanceKm: d * ROAD_DETOUR, walkMetres: 0, provider: quotes[0].provider, quotes,
    corridor: `${mode}:${a.id}-${b.id}`,
    corridorName: a === b ? `${MODE_NAME[mode]}, ${a.name}` : `${MODE_NAME[mode]}, ${a.name} to ${b.name}`,
    path: streetPath(from, to),
  };
}

export function transitLeg(net: Network, id: string, lineId: string, dir: 0 | 1, fromIdx: number, toIdx: number, ready: number): Leg | null {
  const line = net.lines.find((l) => l.id === lineId)!;
  const adapter = adapters[line.provider];
  const [dep] = adapter.getTimings({ net, line, dir, idx: fromIdx, after: ready + BOARD_BUFFER[line.mode], count: 1 });
  if (!dep) return null;
  const tt = timetable(net, line);
  const order = tt.order[dir].slice(fromIdx, toIdx + 1).map((s) => net.stops[s]);
  const base = tt.chain[dir][fromIdx];
  const dist = tt.chain[dir][toIdx] - base;
  const fare = adapter.getFare({ mode: line.mode, km: dist, at: dep.depart })!;
  return {
    id, mode: line.mode, from: order[0], to: order[order.length - 1], ready, depart: dep.depart,
    arrive: callTime(net, line, dir, dep.run, toIdx), fare: fare.amount, distanceKm: dist, walkMetres: 0,
    provider: line.provider, quotes: [fare], corridor: line.id, corridorName: line.code,
    path: tt.hops[dir].slice(fromIdx, toIdx).flatMap((hop, i) => (i ? hop.slice(1) : hop)),
    lineId, lineCode: line.code, lineName: line.name, dir, fromIdx, toIdx, towards: dep.towards,
    platform: dep.platform, vehicleId: dep.vehicleId, headway: dep.headway,
    calls: order.slice(1, -1).map((s, i) => ({ id: s.id, name: s.name, frac: (tt.chain[dir][fromIdx + 1 + i] - base) / dist })),
  };
}

// ---- search ---------------------------------------------------------------

type Kind = 'start' | 'walk' | 'ride' | 'transit';
interface Label {
  node: string;
  kind: Kind;
  cost: number;
  time: number;
  boardings: number;
  prev: Label | null;
  mode: Mode;
  lineId: string;
  dir: 0 | 1;
  fromIdx: number;
  toIdx: number;
}

class Heap {
  private a: Label[] = [];
  get size(): number {
    return this.a.length;
  }
  push(x: Label): void {
    const a = this.a;
    let i = a.push(x) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].cost <= x.cost) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = x;
  }
  pop(): Label {
    const a = this.a;
    const top = a[0];
    const x = a.pop()!;
    const n = a.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && a[c + 1].cost < a[c].cost) c++;
        if (a[c].cost >= x.cost) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = x;
    }
    return top;
  }
}

interface Service {
  lineId: string;
  dir: 0 | 1;
  idx: number;
}
const serviceCache = new WeakMap<Network, Map<string, Service[]>>();
function servicesOf(net: Network): Map<string, Service[]> {
  const hit = serviceCache.get(net);
  if (hit) return hit;
  const m = new Map<string, Service[]>();
  for (const line of net.lines) {
    for (const dir of [0, 1] as const) {
      timetable(net, line).order[dir].forEach((stop, idx, order) => {
        if (idx === order.length - 1) return;
        const list = m.get(stop) ?? [];
        list.push({ lineId: line.id, dir, idx });
        m.set(stop, list);
      });
    }
  }
  serviceCache.set(net, m);
  return m;
}

export interface SearchOptions {
  profile: Profile;
  banLines?: string[];
  banModes?: Mode[];
  idPrefix?: string;
}

const ORIGIN = '@origin';
const DEST = '@dest';

/**
 * Time-dependent label-setting search over (place, time). The queue is ordered by generalised cost
 * (weighted minutes plus penalties); every label also carries its real clock time, so waits and
 * running times come from the timetable at the moment the traveller gets there.
 */
export function searchLegs(net: Network, origin: Point, dest: Point, depart: number, opts: SearchOptions, meter: Meter = newMeter()): Leg[] | null {
  meter.searches++;
  const { profile: pf } = opts;
  const banned = new Set<Mode>([...pf.banModes, ...(opts.banModes ?? [])]);
  const bannedLines = new Set(opts.banLines ?? []);
  const services = servicesOf(net);
  const lineById = new Map(net.lines.map((l) => [l.id, l]));
  const stopList = Object.values(net.stops);
  const point = (id: string): Point => (id === ORIGIN ? origin : id === DEST ? dest : net.stops[id]);
  const rides = net.roadModes.filter((m) => !banned.has(m));
  const canWalk = !banned.has('walk');
  const originNoAutos = net.noAutosAt(origin);
  const destNoAutos = net.noAutosAt(dest);

  const best = new Map<string, number>();
  const done = new Set<string>();
  const heap = new Heap();
  const offer = (l: Label): void => {
    const key = `${l.node}|${l.kind}`;
    if (done.has(key) || l.cost >= (best.get(key) ?? Infinity)) return;
    best.set(key, l.cost);
    heap.push(l);
  };
  const start: Label = { node: ORIGIN, kind: 'start', cost: 0, time: depart, boardings: 0, prev: null, mode: 'walk', lineId: '', dir: 0, fromIdx: 0, toIdx: 0 };
  heap.push(start);

  const walkTo = (u: Label, node: string, d: number): void => {
    const t = walkMinutes(d);
    offer({ ...start, node, kind: 'walk', cost: u.cost + t * pf.walk * (pf.factor.walk ?? 1), time: u.time + t, boardings: u.boardings, prev: u, mode: 'walk' });
  };
  const rideTo = (u: Label, node: string, d: number, mode: RoadMode): void => {
    const wait = pickupWait(net, point(u.node), u.time);
    const t = roadMinutes(mode, d, u.time + wait);
    const roadKm = d * ROAD_DETOUR;
    // Close estimate for the queue; the exact quote comes from the adapters when the leg is built.
    const fare = mode === 'taxi' ? Math.max(95, 55 + 18 * roadKm) : mode === 'auto' ? Math.max(35, 10 + 17.2 * roadKm) : Math.max(26, 12 + 8.9 * roadKm);
    offer({
      ...start, node, kind: 'ride', prev: u, mode, boardings: u.boardings + 1, time: u.time + wait + t,
      cost: u.cost + wait * pf.wait + t * (pf.factor[mode] ?? 1) + fare * pf.fare + (u.boardings ? pf.transfer : 0),
    });
  };

  while (heap.size) {
    const u = heap.pop();
    const key = `${u.node}|${u.kind}`;
    if (done.has(key)) continue;
    done.add(key);
    meter.settled++;
    if (u.node === DEST) return unwind(net, u, point, depart, opts.idPrefix ?? '');
    const here = point(u.node);
    const toDest = km(here, dest);
    const fresh = u.kind === 'start' || u.kind === 'transit';

    if (canWalk && fresh) {
      if (toDest <= ACCESS_WALK_KM) walkTo(u, DEST, toDest);
      if (u.node === ORIGIN) {
        for (const s of stopList) {
          const d = km(here, s);
          if (d <= ACCESS_WALK_KM) walkTo(u, s.id, d);
        }
      } else for (const l of net.walkLinks[u.node]) walkTo(u, l.to, l.km);
    }

    if (rides.length && fresh) {
      const hereNoAutos = u.node === ORIGIN ? originNoAutos : net.stops[u.node].noAutos;
      const allow = (mode: RoadMode, thereNoAutos: boolean): boolean => {
        if (mode !== 'auto' || (!hereNoAutos && !thereNoAutos)) return true;
        meter.autosBlocked++;
        return false;
      };
      for (const mode of rides) {
        if ((u.node === ORIGIN || toDest <= ACCESS_RIDE_KM) && toDest > 0.5 && allow(mode, destNoAutos)) rideTo(u, DEST, toDest, mode);
        if (u.node !== ORIGIN) continue;
        for (const s of stopList) {
          const d = km(here, s);
          if (d > 0.7 && d <= ACCESS_RIDE_KM && allow(mode, s.noAutos)) rideTo(u, s.id, d, mode);
        }
      }
    }

    if (u.node !== ORIGIN) {
      for (const sv of services.get(u.node) ?? []) {
        const line = lineById.get(sv.lineId)!;
        if (banned.has(line.mode) || bannedLines.has(line.id) || u.lineId === line.id) continue;
        const [dep] = adapters[line.provider].getTimings({ net, line, dir: sv.dir, idx: sv.idx, after: u.time + BOARD_BUFFER[line.mode], count: 1 });
        if (!dep || dep.depart - u.time > 90) continue;
        const order = timetable(net, line).order[sv.dir];
        const board = u.cost + (dep.depart - u.time) * pf.wait + (u.boardings ? pf.transfer : 0) + 12 * pf.fare;
        for (let j = sv.idx + 1; j < order.length; j++) {
          const arr = callTime(net, line, sv.dir, dep.run, j);
          offer({
            node: order[j], kind: 'transit', cost: board + (arr - dep.depart) * (pf.factor[line.mode] ?? 1), time: arr,
            boardings: u.boardings + 1, prev: u, mode: line.mode, lineId: line.id, dir: sv.dir, fromIdx: sv.idx, toIdx: j,
          });
        }
      }
    }
  }
  return null;
}

function unwind(net: Network, end: Label, point: (id: string) => Point, depart: number, prefix: string): Leg[] | null {
  const chain: Label[] = [];
  for (let l: Label | null = end; l && l.prev; l = l.prev) chain.unshift(l);
  const legs: Leg[] = [];
  let t = depart;
  for (const l of chain) {
    const id = `${prefix}${legs.length + 1}-${l.lineId || l.mode}`;
    const from = point(l.prev!.node);
    const to = point(l.node);
    // Setting off from a stop itself: there is nothing to walk.
    if (l.kind === 'walk' && from.id === to.id) continue;
    const leg: Leg | null =
      l.kind === 'walk' ? walkLeg(id, from, to, t)
      : l.kind === 'ride' ? rideLeg(net, id, l.mode as RoadMode, from, to, t)
      : transitLeg(net, id, l.lineId, l.dir, l.fromIdx, l.toIdx, t);
    if (!leg) return null;
    legs.push(leg);
    t = leg.arrive;
  }
  return legs;
}

/** Re-times legs in order from a new start, keeping the same route. Null if a service has ended. */
export function retime(net: Network, legs: Leg[], start: number): Leg[] | null {
  const out: Leg[] = [];
  let t = start;
  for (const leg of legs) {
    const next: Leg | null =
      leg.mode === 'walk' ? walkLeg(leg.id, leg.from, leg.to, t)
      : leg.lineId ? transitLeg(net, leg.id, leg.lineId, leg.dir!, leg.fromIdx!, leg.toIdx!, t)
      : rideLeg(net, leg.id, leg.mode as RoadMode, leg.from, leg.to, t);
    if (!next) return null;
    out.push(next);
    t = next.arrive;
  }
  return out;
}

/** Leave later when setting off early would only mean waiting for the first vehicle. */
export function trimStart(net: Network, legs: Leg[]): Leg[] {
  const [first, boarding] = legs;
  if (!boarding?.lineId || first.lineId) return legs;
  const spare = boarding.depart - boarding.ready - BOARD_BUFFER[boarding.mode as 'rail' | 'metro' | 'bus'] - 1.5;
  if (spare <= 0.5) return legs;
  const moved =
    first.mode === 'walk'
      ? walkLeg(first.id, first.from, first.to, first.ready + spare)
      : rideLeg(net, first.id, first.mode as RoadMode, first.from, first.to, first.ready + spare);
  if (moved.arrive > boarding.depart - 1) return legs;
  return [moved, { ...boarding, ready: moved.arrive }, ...legs.slice(2)];
}

/** Tells a station from the area it is named after, e.g. "Thane" to "Thane station". */
function endName(p: Point, other: Point): string {
  return p.name === other.name && 'mode' in p ? `${p.name} station` : p.name;
}
export const fromName = (l: Leg): string => endName(l.from, l.to);
export const toName = (l: Leg): string => endName(l.to, l.from);
export const legLabel = (l: Leg): string => l.lineCode ?? MODE_NAME[l.mode];
/** The sequence of vehicles used; two plans with the same mix count as the same idea. */
export const mixKey = (legs: Leg[]): string =>
  legs.filter((l) => l.mode !== 'walk').map((l) => l.lineId ?? l.mode).join('>') || 'walk';
export const titleOf = (legs: Leg[]): string =>
  legs.filter((l) => l.mode !== 'walk').map(legLabel).join(' + ') || 'Walk';

export function makePlan(legs: Leg[], profileId: string, variant = ''): Plan {
  const depart = legs[0].ready;
  const arrive = legs[legs.length - 1].arrive;
  const vehicles = legs.filter((l) => l.mode !== 'walk').length;
  const signature = mixKey(legs) + variant;
  return {
    id: hashId(`${signature}|${legs[0].from.id}|${legs[legs.length - 1].to.id}`),
    profile: profileId, signature, title: titleOf(legs), legs, depart, arrive,
    minutes: arrive - depart,
    fare: legs.reduce((s, l) => s + l.fare, 0),
    walkMetres: legs.reduce((s, l) => s + l.walkMetres, 0),
    transfers: Math.max(0, vehicles - 1),
    waitMinutes: legs.reduce((s, l) => s + (l.depart - l.ready), 0),
  };
}

export function planFrom(net: Network, origin: Point, dest: Point, depart: number, pf: Profile, meter?: Meter, banLines: string[] = []): Plan | null {
  const legs = searchLegs(net, origin, dest, depart, { profile: pf, banLines }, meter);
  return legs && makePlan(trimStart(net, legs), pf.id);
}

export interface Construction {
  windowOpens: number;
  candidates: Plan[];
}

/**
 * Builds a varied candidate set for an arrive-by request. Each profile is searched with its own
 * penalties, leaving progressively earlier until it reaches its reliability target or the departure
 * window opens. The latest feasible start of the quickest idea is added as its own candidate.
 */
export function buildCandidates(
  net: Network, origin: Point, dest: Point, deadline: number, notBefore: number,
  probability: (p: Plan) => number, meter: Meter,
): Construction {
  const quickestProfile = makeProfile('Quickest', { fare: 0, walk: 1, wait: 1, transfer: 1 });
  let quickest = planFrom(net, origin, dest, deadline - 75, quickestProfile, meter);
  if (quickest) quickest = planFrom(net, origin, dest, deadline - quickest.minutes - 8, quickestProfile, meter) ?? quickest;
  if (!quickest) return { windowOpens: notBefore, candidates: [] };
  const fastest = quickest.minutes;
  const windowOpens = Math.max(notBefore, deadline - Math.max(fastest * 2, fastest + 55));
  const found = new Map<string, Plan>();

  const attempt = (pf: Profile, banLines: string[] = []): void => {
    const early = planFrom(net, origin, dest, windowOpens, pf, meter, banLines);
    if (!early) return;
    let pick = early;
    if (early.arrive <= deadline) {
      let bestP = -1;
      for (const slack of [2, 4, 6, 9, 12, 16, 21, 28, 38]) {
        const at = deadline - early.minutes - slack;
        const plan = at <= windowOpens ? early : planFrom(net, origin, dest, at, pf, meter, banLines);
        if (plan && plan.arrive <= deadline) {
          const p = probability(plan);
          if (p > bestP) {
            bestP = p;
            pick = plan;
          }
          if (p >= pf.target) break;
        }
        if (at <= windowOpens) break;
      }
    }
    if (!found.has(pick.signature)) found.set(pick.signature, pick);
  };
  for (const pf of PROFILES) attempt(pf);
  // Then take the most-used lines away one at a time, so the set does not lean on a single service.
  const used = new Map<string, number>();
  for (const plan of found.values()) for (const l of plan.legs) if (l.lineId) used.set(l.lineId, (used.get(l.lineId) ?? 0) + 1);
  for (const [lineId] of [...used].sort((a, b) => b[1] - a[1]).slice(0, 2)) {
    attempt(makeProfile(`Without ${net.lines.find((l) => l.id === lineId)!.code}`, { fare: 0.08, target: 0.9 }), [lineId]);
  }

  for (let back = 0; back <= 20; back += 2) {
    const at = deadline - fastest - back;
    if (at < windowOpens) break;
    const legs = searchLegs(net, origin, dest, at, { profile: quickestProfile }, meter);
    if (!legs) continue;
    const plan = makePlan(trimStart(net, legs), 'Latest start', '#last');
    if (plan.arrive > deadline) continue;
    const p = probability(plan);
    if (p < 0.1) continue;
    if (p < FLOOR) found.set(plan.signature, plan);
    break;
  }
  return { windowOpens, candidates: [...found.values()].slice(0, 14) };
}
