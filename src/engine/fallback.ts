import { legLabel, makeProfile, mixKey, retime, rideLeg, searchLegs, titleOf, walkLeg, type Meter, type Profile } from './construct';
import { km } from './geo';
import { hashId } from './rng';
import { arrivalDistribution, onTime, type EvaluateOptions } from './risk';
import type { Backup, Leg, Mode, Network, Point, RiskContext, RiskedPlan, RoadMode } from './types';

const REPLAN_PROFILES: Profile[] = [
  makeProfile('Quickest', { fare: 0, walk: 1, transfer: 2 }),
  makeProfile('Balanced', { fare: 0.08 }),
  makeProfile('Transit only', { banModes: ['taxi', 'auto', 'bike'], fare: 0.1 }),
  makeProfile('By road', { banModes: ['rail', 'metro', 'bus'], fare: 0 }),
  makeProfile('Avoid rail', { factor: { rail: 3 }, fare: 0.05 }),
  makeProfile('Fewest changes', { transfer: 20, fare: 0.02 }),
];

export interface Bans {
  lines: string[];
  modes: Mode[];
}
/** What to avoid when a given leg is the problem. */
export function bansFor(leg: Leg): Bans {
  return leg.lineId ? { lines: [leg.lineId], modes: [] } : { lines: [], modes: leg.mode === 'walk' ? [] : [leg.mode] };
}

export interface Alternative {
  legs: Leg[];
  arrive: number;
  p: number;
}
/** Distinct ways on from a point in space and time, best on-time probability first. */
export function alternatives(
  net: Network, from: Point, dest: Point, at: number, deadline: number, bans: Bans, ctx: RiskContext,
  idPrefix: string, exclude: string[] = [], opts: EvaluateOptions = {}, meter?: Meter,
): Alternative[] {
  if (km(from, dest) < 0.03) return [];
  const seen = new Set(exclude);
  const out: Alternative[] = [];
  for (const profile of REPLAN_PROFILES) {
    const legs = searchLegs(net, from, dest, at, { profile, banLines: bans.lines, banModes: bans.modes, idPrefix }, meter);
    if (!legs) continue;
    const key = mixKey(legs);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ legs, arrive: legs[legs.length - 1].arrive, p: onTime(arrivalDistribution(legs, at, ctx, opts), deadline) });
  }
  return out.sort((a, b) => b.p - a.p || a.arrive - b.arrive);
}

export function describe(legs: Leg[]): string {
  return legs
    .filter((l) => l.mode !== 'walk' || l.walkMetres >= 250 || legs.length === 1)
    .map((l) => (l.mode === 'walk' ? `walk ${l.walkMetres} m` : `${legLabel(l)} to ${l.to.name}`))
    .join(', then ');
}

/** One or two ready-made ways round the riskiest leg of a ranked plan. */
export function prepareBackups(net: Network, plan: RiskedPlan, dest: Point, deadline: number, ctx: RiskContext, meter?: Meter): Backup[] {
  const i = plan.risk.riskiestLeg;
  const risky = plan.legs[i];
  const head = plan.legs.slice(0, i);
  const options = alternatives(net, risky.from, dest, risky.ready, deadline, bansFor(risky), ctx, `b${i}-`, [mixKey(plan.legs.slice(i))], {}, meter);
  const score = (legs: Leg[]): number => onTime(arrivalDistribution([...head, ...legs], plan.depart, ctx), deadline);
  // Offer two, but never pad the list with a backup that has no real chance.
  const useful = options.filter((o, n) => n === 0 || score(o.legs) >= 0.05).slice(0, 2);
  return useful.map((alt) => ({
    id: hashId(`${plan.id}|${mixKey(alt.legs)}`),
    trigger: `If ${legLabel(risky)} slips at ${risky.from.name}`,
    fromName: risky.from.name,
    legs: alt.legs,
    arrive: alt.arrive,
    p: score(alt.legs),
    summary: describe(alt.legs),
  }));
}

export interface LegSwap {
  mode: Mode;
  title: string;
  legs: Leg[];
  rest: Leg[];
  arrive: number;
  p: number;
  fare: number;
}
/**
 * Ways to cover one leg by another mode, keeping every later leg on its route. Later legs are
 * re-timed, so a slower swap catches the next service instead of the planned one.
 */
export function legSwaps(
  net: Network, leg: Leg, from: Point, at: number, rest: Leg[], deadline: number, ctx: RiskContext,
  idPrefix: string, indexOffset: number, startSd: number,
): LegSwap[] {
  const to = leg.to;
  const d = km(from, to);
  const out: LegSwap[] = [];
  const push = (mode: Mode, legs: Leg[] | null): void => {
    if (!legs?.length) return;
    const later = retime(net, rest, legs[legs.length - 1].arrive);
    if (!later) return;
    const all = [...legs, ...later];
    out.push({
      mode, title: titleOf(legs), legs, rest: later,
      arrive: all[all.length - 1].arrive,
      p: onTime(arrivalDistribution(all, at, ctx, { indexOffset, startSd }), deadline),
      fare: legs.reduce((s, l) => s + l.fare, 0),
    });
  };
  for (const mode of net.roadModes) {
    if (mode === leg.mode || d < 0.4) continue;
    if (mode === 'auto' && (net.noAutosAt(from) || net.noAutosAt(to))) continue;
    push(mode, [rideLeg(net, `${idPrefix}1-${mode}`, mode as RoadMode, from, to, at)]);
  }
  if (leg.mode !== 'walk' && d <= 3) push('walk', [walkLeg(`${idPrefix}1-walk`, from, to, at)]);
  for (const mode of ['rail', 'metro', 'bus'] as const) {
    if (mode === leg.mode) continue;
    const others = (['rail', 'metro', 'bus', 'taxi', 'auto', 'bike'] as Mode[]).filter((m) => m !== mode);
    const legs = searchLegs(net, from, to, at, { profile: makeProfile('Swap', { fare: 0, walk: 1.1 }), banModes: others, idPrefix });
    if (legs && legs.length <= 4 && legs.some((l) => l.mode === mode)) push(mode, legs);
  }
  return out;
}
