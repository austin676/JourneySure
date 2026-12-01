import { legLabel } from './construct';
import { networks } from '@/data';
import { peakLoad } from './schedule';
import { clock } from './time';
import type { CityId, Distribution, FactorId, Leg, RiskContext, RiskFactor, RiskResult, Weather } from './types';

export const FACTOR_LABEL: Record<FactorId, string> = {
  waterlogging: 'Monsoon waterlogging',
  crowding: 'Peak crowding',
  signals: 'Signal failures',
  transfer: 'Transfer time',
  traffic: 'Road congestion',
  busReliability: 'Bus delays and breakdowns',
  rain: 'Rain',
  lastMile: 'First and last mile gaps',
  history: 'Your corridor history',
};
/** Factors each city is scored on, in display order. */
export const CITY_FACTORS: Record<CityId, FactorId[]> = {
  mumbai: ['crowding', 'signals', 'transfer', 'waterlogging', 'traffic', 'history'],
  pune: ['traffic', 'busReliability', 'rain', 'lastMile', 'history'],
};
const WET: Record<Weather, number> = { dry: 0, rain: 0.4, heavy: 1 };

export interface LegDelay {
  mean: number;
  sd: number;
  /** Probability of not boarding the first vehicle. */
  skip: number;
  parts: Partial<Record<FactorId, number>>;
}

/** Trips needed before a corridor's own history carries half the weight. */
const HISTORY_HALF = 6;
const HISTORY_CAP = 0.8;
export const historyWeight = (n: number): number => Math.min(HISTORY_CAP, n / (n + HISTORY_HALF));

export interface LegPosition {
  /** First or last leg of the whole trip. */
  end: boolean;
  /** An earlier leg used a vehicle, so boarding this one is a change. */
  connects: boolean;
}
/** Where leg `i` sits. `offset` counts legs already completed mid-journey. */
export function positionOf(legs: Leg[], i: number, offset = 0): LegPosition {
  return {
    end: i + offset === 0 || i === legs.length - 1,
    connects: legs[i].mode !== 'walk' && (offset > 0 || legs.slice(0, i).some((l) => l.mode !== 'walk')),
  };
}

/** Delay expected on one leg, split by cause. `off` removes causes, for counterfactuals. */
export function legDelay(leg: Leg, pos: LegPosition, ctx: RiskContext, off?: ReadonlySet<FactorId>): LegDelay {
  const ride = leg.arrive - leg.depart;
  const peak = peakLoad(leg.depart, ctx.weekday);
  const wet = WET[ctx.weather];
  const line = leg.lineId ? networks[ctx.city].lines.find((l) => l.id === leg.lineId) : undefined;
  const mumbai = ctx.city === 'mumbai';
  const parts: Partial<Record<FactorId, number>> = {};
  let skip = 0;
  let mean: number;
  let variance: number;

  switch (leg.mode) {
    case 'walk':
      mean = 0.15 + ride * 0.03;
      variance = (0.4 + ride * 0.06) ** 2;
      if (!mumbai && pos.end) parts.lastMile = 0.1 + ride * 0.05;
      break;
    case 'taxi':
    case 'auto':
    case 'bike': {
      const exposure = leg.mode === 'bike' ? 0.5 : 1;
      mean = 0.6 + ride * 0.05 * exposure;
      variance = (1 + ride * 0.09 * exposure) ** 2;
      parts.traffic = ride * (0.02 + 0.1 * peak) * exposure * (mumbai ? 1 : 1.2);
      if (!mumbai) parts.lastMile = 0.4 + 0.22 * (leg.depart - leg.ready);
      break;
    }
    default: {
      mean = line!.baseDelay.mean;
      variance = line!.baseDelay.sd ** 2;
      if (leg.mode === 'bus') {
        parts.traffic = ride * (0.02 + 0.07 * peak) * (mumbai ? 1 : 1.2);
        if (!mumbai) {
          // The larger share of a PMPML bus's base delay is down to reliability, so it can be explained.
          parts.busReliability = mean * 0.6;
          mean *= 0.4;
          variance *= 0.5;
        }
      }
      if (mumbai && peak > 0) {
        parts.crowding = peak * (leg.mode === 'rail' ? 0.9 : leg.mode === 'bus' ? 0.7 : 0.3);
        skip = peak * (leg.mode === 'rail' ? (/Fast/.test(leg.lineCode ?? '') ? 0.17 : 0.1) : leg.mode === 'bus' ? 0.06 : 0.03);
      }
      if (mumbai && leg.mode !== 'bus') parts.signals = leg.mode === 'rail' ? 0.7 + ride * 0.018 : 0.25;
    }
  }

  if (wet > 0) {
    const low = line?.lowLying ?? 0.6;
    const hit =
      leg.mode === 'rail' ? wet * (3 + 6 * low)
      : leg.mode === 'metro' ? wet * 0.8
      : leg.mode === 'bus' ? wet * ride * (0.18 + 0.22 * low)
      : leg.mode === 'walk' ? wet * ride * 0.15
      : wet * ride * (leg.mode === 'bike' ? 0.42 : 0.34);
    parts[mumbai ? 'waterlogging' : 'rain'] = hit;
  }
  if (mumbai && pos.connects) parts.transfer = leg.mode === 'rail' ? 0.9 : 0.6;

  const learned = leg.mode === 'walk' ? undefined : ctx.learned[leg.corridor];
  if (learned) {
    let typical = mean;
    for (const [id, v] of Object.entries(parts)) if (id !== 'waterlogging' && id !== 'rain') typical += v;
    parts.history = historyWeight(learned.n) * (learned.ema - typical);
  }

  if (off?.has('crowding')) skip = 0;
  for (const [id, v] of Object.entries(parts) as [FactorId, number][]) {
    if (off?.has(id)) continue;
    mean += v;
    variance += id === 'history' ? Math.sign(v) * (0.45 * v) ** 2 : (0.85 * v) ** 2;
  }
  return { mean: Math.max(0.05, mean), sd: Math.sqrt(Math.max(0.04, variance)), skip, parts };
}

// ---- distribution ---------------------------------------------------------

export const STEP = 0.5;

function gammaMass(mean: number, sd: number): Float64Array {
  const k = (mean / sd) ** 2;
  const theta = (sd * sd) / mean;
  const n = Math.min(160, Math.max(4, Math.ceil((mean + sd * 5) / STEP)));
  const m = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * STEP;
    m[i] = Math.exp((k - 1) * Math.log(x) - x / theta);
    total += m[i];
  }
  for (let i = 0; i < n; i++) m[i] /= total;
  return m;
}

export interface EvaluateOptions {
  off?: ReadonlySet<FactorId>;
  /** Known extra minutes before departure, by leg id. */
  holds?: Record<string, number>;
  /** Spread of the starting moment, in minutes. */
  startSd?: number;
  /** Position of legs[0] in the whole trip, so first/last rules still apply mid-journey. */
  indexOffset?: number;
}

/**
 * Pushes a probability mass for "time of arrival at this point" through every leg. Connections are
 * resolved per time bin: mass that lands after the planned departure boards a later vehicle.
 */
export function arrivalDistribution(legs: Leg[], start: number, ctx: RiskContext, opts: EvaluateOptions = {}): Distribution {
  const offset = opts.indexOffset ?? 0;
  const planned = legs.length ? legs[legs.length - 1].arrive : start;
  const n = Math.ceil((Math.max(planned - start, 10) + 150) / STEP);
  let mass = new Float64Array(n);
  if (opts.startSd) {
    const g = gammaMass(opts.startSd, opts.startSd);
    g.forEach((v, i) => (mass[Math.min(n - 1, i)] += v));
  } else mass[0] = 1;
  const noMiss = opts.off?.has('transfer');

  legs.forEach((leg, i) => {
    const next = new Float64Array(n);
    const add = (t: number, m: number): void => {
      const x = (t - start) / STEP;
      const j = Math.max(0, Math.floor(x));
      const f = Math.min(1, Math.max(0, x - j));
      next[Math.min(n - 1, j)] += m * (1 - f);
      next[Math.min(n - 1, j + 1)] += m * f;
    };
    const d = legDelay(leg, positionOf(legs, i, offset), ctx, opts.off);
    const hold = opts.holds?.[leg.id] ?? 0;
    const run = leg.arrive - leg.depart;
    for (let b = 0; b < n; b++) {
      const m = mass[b];
      if (m < 1e-9) continue;
      const t = start + b * STEP;
      if (leg.lineId) {
        const gap = leg.headway ?? 10;
        let dep = leg.depart + hold;
        if (t > dep + 0.01) dep = noMiss ? t : dep + Math.ceil((t - dep) / gap) * gap;
        add(dep + run, m * (1 - d.skip));
        if (d.skip) add(dep + run + gap, m * d.skip);
      } else add(t + (leg.arrive - leg.ready) + hold, m);
    }
    const delay = gammaMass(d.mean, d.sd);
    const out = new Float64Array(n);
    for (let b = 0; b < n; b++) {
      const m = next[b];
      if (m < 1e-9) continue;
      for (let j = 0; j < delay.length; j++) out[Math.min(n - 1, b + j)] += m * delay[j];
    }
    mass = out;
  });
  return { t0: start, step: STEP, mass: Array.from(mass) };
}

export function onTime(dist: Distribution, deadline: number): number {
  const x = (deadline - dist.t0) / dist.step;
  if (x < 0) return 0;
  let p = 0;
  const whole = Math.floor(x);
  for (let i = 0; i < whole && i < dist.mass.length; i++) p += dist.mass[i];
  if (whole < dist.mass.length) p += dist.mass[whole] * (x - whole);
  return Math.min(0.999, p);
}
export function quantile(dist: Distribution, q: number): number {
  let sum = 0;
  for (let i = 0; i < dist.mass.length; i++) {
    sum += dist.mass[i];
    if (sum >= q) return dist.t0 + (i + 0.5) * dist.step;
  }
  return dist.t0 + dist.mass.length * dist.step;
}
export function meanOf(dist: Distribution): number {
  return dist.mass.reduce((s, m, i) => s + m * (dist.t0 + (i + 0.5) * dist.step), 0);
}

export function probability(legs: Leg[], deadline: number, ctx: RiskContext): number {
  return onTime(arrivalDistribution(legs, legs[0].ready, ctx), deadline);
}

// ---- explanation ----------------------------------------------------------

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const mins = (v: number): string => `${v.toFixed(1)} min`;

function reasonFor(id: FactorId, legs: Leg[], delays: LegDelay[], ctx: RiskContext): string {
  const total = delays.reduce((s, d) => s + (d.parts[id] ?? 0), 0);
  let worst = 0;
  delays.forEach((d, i) => {
    if (Math.abs(d.parts[id] ?? 0) > Math.abs(delays[worst].parts[id] ?? 0)) worst = i;
  });
  const leg = legs[worst];
  const label = legLabel(leg);
  switch (id) {
    case 'crowding': {
      const skip = Math.max(...delays.map((d) => d.skip));
      if (skip < 0.005) return 'Light loads at this hour. Boarding the first vehicle is near certain.';
      const full = delays.findIndex((d) => d.skip === skip);
      return `${legLabel(legs[full])} leaves ${legs[full].from.name} at ${clock(legs[full].depart)}, with a ${Math.round(skip * 100)}% chance the first one is too full to board.`;
    }
    case 'signals':
      return total < 0.05 ? 'No rail or metro on this route.' : `Signalling holds add ${mins(total)} on average, mostly on ${label}.`;
    case 'transfer': {
      const boardings = legs.filter((l, i) => l.lineId && i > 0);
      if (!boardings.length) return 'No timed connections on this route.';
      const changes = legs.filter((l, i) => l.lineId && positionOf(legs, i).connects).length;
      const tight = boardings.reduce((a, b) => (b.depart - b.ready < a.depart - a.ready ? b : a));
      if (!changes) return `No changes. You reach ${tight.from.name} ${Math.max(1, Math.round(tight.depart - tight.ready))} min before departure; missing it costs ${Math.round(tight.headway ?? 10)} min.`;
      return `${plural(changes, 'timed connection')}. The tightest leaves ${Math.max(1, Math.round(tight.depart - tight.ready))} min at ${tight.from.name}; missing it costs ${Math.round(tight.headway ?? 10)} min.`;
    }
    case 'waterlogging':
    case 'rain':
      if (ctx.weather === 'dry') return 'Dry conditions. No effect on this trip.';
      return `${ctx.weather === 'heavy' ? 'Heavy rain' : 'Rain'} adds ${mins(total)} in total. ${label} is the most exposed leg.`;
    case 'traffic':
      return total < 0.05 ? 'Nothing on this route uses the road.' : `Traffic around ${clock(leg.depart)} can add ${mins(total)}, mostly on the ${leg.mode === 'bus' ? label : label.toLowerCase()} from ${leg.from.name}.`;
    case 'busReliability':
      return total < 0.05 ? 'No buses on this route.' : `Late running and breakdowns add ${mins(total)} on average on ${label}.`;
    case 'lastMile':
      return total < 0.05 ? 'Short, predictable access at both ends.' : `Pickup and walking time at the ends can slip by ${mins(total)}.`;
    case 'history': {
      const rows = legs.map((l) => ctx.learned[l.corridor]).filter(Boolean);
      if (!rows.length) return 'No trips recorded on these corridors yet.';
      const value = ctx.learned[leg.corridor] ?? rows[0];
      const part = delays[worst].parts.history ?? 0;
      const direction = part < 0 ? 'less' : 'more';
      return `${plural(value.n, 'recorded trip')} on ${value.name}. Weighted to the latest, they run ${mins(value.ema)} late, so this estimate allows ${mins(Math.abs(part))} ${direction} than the timetable alone.`;
    }
  }
}

export function assess(legs: Leg[], deadline: number, ctx: RiskContext): RiskResult {
  const start = legs[0].ready;
  const dist = arrivalDistribution(legs, start, ctx);
  const p = onTime(dist, deadline);
  const delays = legs.map((l, i) => legDelay(l, positionOf(legs, i), ctx));
  const factors: RiskFactor[] = CITY_FACTORS[ctx.city].map((id) => ({
    id,
    label: FACTOR_LABEL[id],
    impact: (p - onTime(arrivalDistribution(legs, start, ctx, { off: new Set([id]) }), deadline)) * 100,
    reason: reasonFor(id, legs, delays, ctx),
  }));
  let riskiest = 0;
  let worst = -1;
  delays.forEach((d, i) => {
    const size = legs[i].mode === 'walk' ? -1 : d.mean + d.sd + d.skip * (legs[i].headway ?? 0);
    if (size > worst) {
      worst = size;
      riskiest = i;
    }
  });
  const top = factors.reduce((a, b) => (b.impact < a.impact ? b : a));
  const mainRisk =
    top.impact > -0.5
      ? `Low risk. Largest exposure is ${legLabel(legs[riskiest])}.`
      : `${top.label}, ${top.impact.toFixed(1).replace('-', '\u2212')} pts. Riskiest leg is ${legLabel(legs[riskiest])}.`;
  return {
    p, factors, dist, mainRisk, riskiestLeg: riskiest,
    expectedArrive: meanOf(dist), p10: quantile(dist, 0.1), p90: quantile(dist, 0.9),
    legDelays: legs.map((l, i) => ({ legId: l.id, mean: delays[i].mean, sd: delays[i].sd })),
  };
}
