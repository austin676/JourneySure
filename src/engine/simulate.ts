import { networks } from '@/data';
import { legLabel, mixKey, titleOf } from './construct';
import { alternatives, bansFor, describe, legSwaps, type Bans, type LegSwap } from './fallback';
import { along, sliceTo } from './geo';
import { gammaDraw, hash, rng } from './rng';
import { arrivalDistribution, legDelay, meanOf, onTime, positionOf } from './risk';
import { clock, duration, weekdayIndex } from './time';
import type {
  Disruption, DisruptionType, FallbackOption, Hold, Journey, JourneyEvent, LatLon, Learned, Leg, Outcome, Point,
  RiskContext, ScoredPlan, SearchResult, TripLeg, TripRecord,
} from './types';

export const DISRUPTIONS: { type: DisruptionType; label: string }[] = [
  { type: 'trainDelay', label: 'Train delayed' },
  { type: 'metroSignal', label: 'Metro signal issue' },
  { type: 'busBreakdown', label: 'Bus breakdown' },
  { type: 'roadJam', label: 'Road jam' },
  { type: 'heavyRain', label: 'Heavy rain' },
];

/** `run` tells repeat trips on one plan apart. The same plan, date and run always plays out the same way. */
export function startJourney(plan: ScoredPlan, result: SearchResult, run: string | number): Journey {
  return {
    id: `${plan.id}-${result.query.date}-${run}`,
    planId: plan.id,
    query: result.query,
    originName: result.origin.name,
    dest: result.dest,
    original: { title: plan.title, legs: plan.legs, depart: plan.depart, arrive: plan.arrive, p: plan.risk.p, fare: plan.fare },
    legs: plan.legs,
    depart: plan.depart,
    weather: result.query.weather,
    holds: [],
    pinned: {},
    notBefore: {},
    disruptions: [],
    abandoned: [],
    events: [{ at: plan.depart, kind: 'info', text: `Left ${result.origin.name} on ${plan.title}.` }],
    flagged: [],
    pending: null,
    fallbacksUsed: 0,
    rescued: false,
    revision: 0,
    status: 'active',
  };
}

const liveContext = (j: Journey, learned: Learned): RiskContext => ({
  city: j.query.city, weather: j.weather, weekday: weekdayIndex(j.query.date) < 5, learned,
});

// ---- what actually happens ------------------------------------------------

export interface LegRun {
  legId: string;
  /** Traveller reaches the start of the leg. */
  start: number;
  depart: number;
  /** Minutes in motion, excluding holds. */
  move: number;
  arrive: number;
  holds: { at: number; minutes: number }[];
  /** Observed delay: day-to-day variation plus holds. */
  delay: number;
}
const runCache = new WeakMap<Journey, LegRun[]>();

/** Plays the trip out leg by leg. Deterministic for a given journey state. */
export function runsOf(j: Journey): LegRun[] {
  const hit = runCache.get(j);
  if (hit) return hit;
  // Uses the conditions at planning time and no learned values, so a finished trip never changes.
  const ctx: RiskContext = { city: j.query.city, weather: j.query.weather, weekday: weekdayIndex(j.query.date) < 5, learned: {} };
  const out: LegRun[] = [];
  let cur = j.depart;
  j.legs.forEach((leg, i) => {
    cur = Math.max(cur, j.notBefore[leg.id] ?? cur);
    const model = legDelay(leg, positionOf(j.legs, i), ctx);
    const noise = Math.min(gammaDraw(model.mean * 0.8, model.sd * 0.7, rng(`${j.id}:${leg.id}`)), model.mean + 1.4 * model.sd);
    const mine = j.holds.filter((h) => h.legId === leg.id);
    const before = mine.filter((h) => h.at === undefined).reduce((s, h) => s + h.minutes, 0);
    const pin = j.pinned[leg.id];
    let depart: number;
    let move = leg.arrive - leg.depart;
    let observed = noise;
    if (pin) {
      depart = pin.depart;
      move = pin.move;
      observed = 0;
    } else if (leg.lineId) {
      const gap = leg.headway ?? 10;
      const board = cur <= leg.depart + 0.01 ? leg.depart : leg.depart + Math.ceil((cur - leg.depart) / gap) * gap;
      depart = board + before + noise * 0.35;
      move += noise * 0.65;
    } else {
      depart = cur + (leg.depart - leg.ready) + before + (leg.mode === 'walk' ? 0 : noise * 0.2);
      move += leg.mode === 'walk' ? noise : noise * 0.8;
    }
    const natural = depart + move;
    const holds = mine
      .filter((h): h is Hold & { at: number } => h.at !== undefined)
      .map((h) => ({ at: Math.min(Math.max(h.at, depart), natural), minutes: h.minutes }))
      .sort((a, b) => a.at - b.at);
    const held = holds.reduce((s, h) => s + h.minutes, 0);
    const arrive = natural + held;
    out.push({ legId: leg.id, start: cur, depart, move, arrive, holds, delay: observed + held + before });
    cur = arrive;
  });
  runCache.set(j, out);
  return out;
}

export interface Position {
  index: number;
  phase: 'waiting' | 'moving' | 'held' | 'arrived';
  frac: number;
  at: LatLon;
}
export function positionAt(j: Journey, t: number): Position {
  const runs = runsOf(j);
  const last = runs.length - 1;
  if (t >= runs[last].arrive) return { index: last, phase: 'arrived', frac: 1, at: j.dest };
  const index = runs.findIndex((r) => t < r.arrive);
  const run = runs[index];
  const leg = j.legs[index];
  if (t < run.depart) return { index, phase: 'waiting', frac: 0, at: leg.path[0] };
  let moving = t - run.depart;
  let held = false;
  for (const h of run.holds) {
    if (t <= h.at) continue;
    const spent = Math.min(t - h.at, h.minutes);
    moving -= spent;
    if (spent < h.minutes) held = true;
  }
  const frac = run.move > 0 ? Math.min(1, Math.max(0, moving / run.move)) : 1;
  return { index, phase: held ? 'held' : 'moving', frac, at: along(leg.path, frac) };
}

export interface LiveEstimate {
  p: number;
  eta: number;
  slack: number;
}
/** The monitor's view at time t: what has been observed so far plus the risk on what is left. */
export function estimate(j: Journey, t: number, learned: Learned): LiveEstimate {
  const deadline = j.query.deadline;
  const runs = runsOf(j);
  const pos = positionAt(j, t);
  const last = runs[runs.length - 1];
  if (pos.phase === 'arrived') return { p: last.arrive <= deadline ? 1 : 0, eta: last.arrive, slack: deadline - last.arrive };
  const ctx = liveContext(j, learned);
  const run = runs[pos.index];
  const holds: Record<string, number> = {};
  for (const h of j.holds) if (h.at === undefined) holds[h.legId] = (holds[h.legId] ?? 0) + h.minutes;
  const waiting = pos.phase === 'waiting';
  const rest = j.legs.slice(waiting ? pos.index : pos.index + 1);
  const model = legDelay(j.legs[pos.index], positionOf(j.legs, pos.index), ctx);
  const residual = waiting ? 0.2 : Math.max(0.15, model.sd * 0.6 * Math.sqrt(1 - pos.frac));
  const dist = arrivalDistribution(rest, waiting ? run.start : run.arrive, ctx, {
    holds, startSd: residual, indexOffset: pos.index + (waiting ? 0 : 1),
  });
  const eta = meanOf(dist);
  return { p: onTime(dist, deadline), eta, slack: deadline - eta };
}

// ---- disruptions ----------------------------------------------------------

/** Index of the leg a disruption would hit, or null when it does not apply. */
export function targetOf(j: Journey, type: DisruptionType, t: number): number | null {
  const pos = positionAt(j, t);
  if (pos.phase === 'arrived' || j.status === 'arrived') return null;
  const wants = (l: Leg): boolean => {
    switch (type) {
      case 'trainDelay': return l.mode === 'rail';
      case 'metroSignal': return l.mode === 'metro';
      case 'busBreakdown': return l.mode === 'bus';
      case 'roadJam': return l.mode === 'taxi' || l.mode === 'auto' || l.mode === 'bike';
      case 'heavyRain': return l.mode !== 'walk';
    }
  };
  if (type === 'heavyRain' && j.weather === 'heavy') return null;
  for (let i = pos.index; i < j.legs.length; i++) if (wants(j.legs[i])) return i;
  return null;
}

/** Below this fraction of a leg the traveller counts as still at its start. */
const UNDERWAY = 0.003;

export interface Anchor {
  from: Point;
  at: number;
  /** Current legs kept, counting a shortened one. */
  keep: number;
  cut: FallbackOption['cut'];
  /** First leg that would be replaced. */
  replaceFrom: number;
}

/** Next call point after the current position, with the time the vehicle reaches it. */
function nextCall(j: Journey, t: number): { index: number; frac: number; at: number } | null {
  const pos = positionAt(j, t);
  const leg = j.legs[pos.index];
  const run = runsOf(j)[pos.index];
  const index = leg.calls?.findIndex((c) => c.frac > pos.frac + 0.005) ?? -1;
  if (index < 0) return null;
  const frac = leg.calls![index].frac;
  return { index, frac, at: t + (frac - pos.frac) * run.move };
}

/** The point in space and time a new plan can start from, given which leg is the problem. */
export function anchorFor(j: Journey, t: number, target: number): Anchor {
  const runs = runsOf(j);
  const pos = positionAt(j, t);
  const i = pos.index;
  const leg = j.legs[i];
  const run = runs[i];
  const leave = (k: number): Anchor => ({ from: j.legs[k].from, at: Math.max(t, runs[k].start), keep: k, cut: null, replaceFrom: k });
  const afterLeg = (): Anchor => ({ from: leg.to, at: run.arrive, keep: i + 1, cut: null, replaceFrom: i + 1 });

  if (target > i && leg.mode !== 'walk') return afterLeg();
  if (pos.phase === 'waiting' || pos.frac < UNDERWAY) return leave(i);
  if (leg.lineId) {
    const call = nextCall(j, t);
    if (!call) return afterLeg();
    const stop = networks[j.query.city].stops[leg.calls![call.index].id];
    const arrive = leg.depart + (leg.arrive - leg.depart) * call.frac;
    return {
      from: stop, at: call.at, keep: i + 1, replaceFrom: i,
      cut: {
        depart: run.depart, move: run.move * call.frac,
        leg: {
          ...leg, to: stop, arrive, toIdx: leg.fromIdx! + call.index + 1, path: sliceTo(leg.path, call.frac),
          distanceKm: leg.distanceKm * call.frac,
          calls: leg.calls!.slice(0, call.index).map((c) => ({ ...c, frac: c.frac / call.frac })),
        },
      },
    };
  }
  const here: Point = { id: '@here', name: 'your position', ...pos.at };
  return {
    from: here, at: t, keep: i + 1, replaceFrom: i,
    cut: {
      depart: run.depart, move: run.move * pos.frac,
      leg: {
        ...leg, to: here, arrive: leg.depart + (leg.arrive - leg.depart) * pos.frac, path: sliceTo(leg.path, pos.frac),
        distanceKm: leg.distanceKm * pos.frac, walkMetres: Math.round((leg.walkMetres * pos.frac) / 10) * 10,
      },
    },
  };
}

/** Scores the option exactly as the live view will once it is taken, so accepting it never moves the number. */
function toOption(j: Journey, t: number, learned: Learned, anchor: Anchor, legs: Leg[], title = titleOf(legs)): FallbackOption {
  const sum = (l: Leg[]): number => l.reduce((s, x) => s + x.fare, 0);
  const option: FallbackOption = {
    id: mixKey(legs), title, summary: describe(legs), legs, at: anchor.at, keepLegs: anchor.keep, cut: anchor.cut,
    arrive: legs[legs.length - 1].arrive, p: 0, extraFare: sum(legs) - sum(j.legs.slice(anchor.keep)),
  };
  const taken = estimate(apply(j, option, { at: t, kind: 'info', text: '' }), t, learned);
  return { ...option, p: taken.p, arrive: taken.eta };
}

function replan(j: Journey, t: number, target: number, bans: Bans, learned: Learned): FallbackOption[] {
  const anchor = anchorFor(j, t, target);
  return alternatives(
    networks[j.query.city], anchor.from, j.dest, anchor.at, j.query.deadline, bans, liveContext(j, learned),
    `r${j.revision + 1}-`, [mixKey(j.legs.slice(anchor.replaceFrom))], { indexOffset: anchor.keep, startSd: 0.4 },
  )
    .map((a) => toOption(j, t, learned, anchor, a.legs))
    .sort((a, b) => b.p - a.p || a.arrive - b.arrive)
    .slice(0, 3);
}

/** Applies a disruption at time t and works out the choices open to the traveller. */
export function inject(j: Journey, type: DisruptionType, t: number, learned: Learned): Journey {
  const target = targetOf(j, type, t);
  if (target === null || j.pending) return j;
  const before = estimate(j, t, learned);
  const pos = positionAt(j, t);
  const leg = j.legs[target];
  const spread = hash(`${j.id}:${type}:${j.disruptions.length}`) % 6;
  const underway = target === pos.index && pos.phase !== 'waiting' && pos.frac >= UNDERWAY;
  const label = legLabel(leg);
  const ride = leg.arrive - leg.depart;
  const holds: Hold[] = [];
  let title = '';
  let detail = '';

  if (type === 'heavyRain') {
    for (let i = pos.index; i < j.legs.length; i++) {
      const l = j.legs[i];
      const run = l.arrive - l.depart;
      const minutes = l.mode === 'rail' ? 5 + spread : l.mode === 'metro' ? 1 : l.mode === 'bus' ? run * 0.35 + 3 : l.mode === 'walk' ? run * 0.2 : run * 0.4;
      const now = i === pos.index && pos.phase !== 'waiting';
      holds.push({ legId: l.id, minutes: now ? minutes * (1 - pos.frac) : minutes, ...(now ? { at: t } : {}) });
    }
    title = 'Heavy rain on your route';
    detail = `Every remaining leg is slower. ${label} is the first one affected.`;
  } else {
    const minutes =
      type === 'trainDelay' ? 13 + spread
      : type === 'metroSignal' ? 12 + spread
      : type === 'busBreakdown' ? (leg.headway ?? 10) + 7 + spread
      : Math.max(9, ride * 0.45) + spread;
    const call = underway && leg.lineId ? nextCall(j, t) : null;
    holds.push({ legId: leg.id, minutes, ...(underway ? { at: call ? call.at : t } : {}) });
    const where = call ? `at ${leg.calls![call.index].name}` : underway ? 'where you are now' : `before ${leg.from.name}`;
    const amount = duration(minutes);
    if (type === 'trainDelay') {
      title = `${label} delayed ${amount}`;
      detail = `Service ${leg.vehicleId} towards ${leg.towards} is being held ${where}.`;
    } else if (type === 'metroSignal') {
      title = `Signal issue on ${label}`;
      detail = `Trains towards ${leg.towards} are being held ${where} for about ${amount}.`;
    } else if (type === 'busBreakdown') {
      title = `${label} has broken down`;
      detail = `Bus ${leg.vehicleId} has stopped ${where}. The next one is about ${amount} away.`;
    } else {
      title = `Road jam near ${underway ? 'you' : leg.from.name}`;
      detail = `Your ${label.toLowerCase()} loses about ${amount} ${underway ? where : 'on this stretch'}.`;
    }
  }

  const disruption: Disruption = { id: `${type}-${j.disruptions.length + 1}`, type, at: t, title, detail };
  const next: Journey = {
    ...j,
    weather: type === 'heavyRain' ? 'heavy' : j.weather,
    holds: [...j.holds, ...holds],
    disruptions: [...j.disruptions, disruption],
    events: [...j.events, { at: t, kind: 'delay', text: `${title}. ${detail}` }],
  };
  const stay = estimate(next, t, learned);
  return {
    ...next,
    pending: { title, detail, pBefore: before.p, pStay: stay.p, stayArrive: stay.eta, options: replan(next, t, target, bansFor(leg), learned) },
  };
}

function apply(j: Journey, option: FallbackOption, event: JourneyEvent): Journey {
  const kept = j.legs.slice(0, option.keepLegs - (option.cut ? 1 : 0));
  const legs = [...kept, ...(option.cut ? [option.cut.leg] : []), ...option.legs];
  const ids = new Set(legs.map((l) => l.id));
  const cutId = option.cut?.leg.id;
  // A hold at the stop where the traveller gets off no longer affects them.
  const cutEnds = option.cut ? option.cut.depart + option.cut.move + heldBefore(j, cutId!, option) : Infinity;
  const replaced = j.legs.filter((l) => !ids.has(l.id) || l.id === cutId);
  return {
    ...j,
    legs,
    pinned: option.cut ? { ...j.pinned, [cutId!]: { depart: option.cut.depart, move: option.cut.move } } : j.pinned,
    notBefore: option.legs.length ? { ...j.notBefore, [option.legs[0].id]: option.at } : j.notBefore,
    holds: j.holds.filter((h) => ids.has(h.legId) && !(h.legId === cutId && h.at !== undefined && h.at >= cutEnds - 0.01)),
    abandoned: [
      ...j.abandoned,
      ...replaced
        .filter((l) => l.mode !== 'walk' && j.holds.some((h) => h.legId === l.id))
        .map((leg) => ({ leg, delay: j.holds.filter((h) => h.legId === leg.id).reduce((s, h) => s + h.minutes, 0) })),
    ],
    events: [...j.events, event],
    revision: j.revision + 1,
    pending: null,
  };
}
/** Minutes already spent held on a leg before the point where it is cut. */
function heldBefore(j: Journey, legId: string, option: FallbackOption): number {
  let end = option.cut!.depart + option.cut!.move;
  let held = 0;
  for (const h of j.holds.filter((x) => x.legId === legId && x.at !== undefined).sort((a, b) => a.at! - b.at!)) {
    if (h.at! < end - 0.01) {
      held += h.minutes;
      end += h.minutes;
    }
  }
  return held;
}

export function acceptFallback(j: Journey, optionId: string, t: number): Journey {
  const option = j.pending?.options.find((o) => o.id === optionId);
  if (!j.pending || !option) return j;
  const { pStay, stayArrive } = j.pending;
  const next = apply(j, option, { at: t, kind: 'change', text: `Switched to ${option.title}. On-time chance ${Math.round(pStay * 100)}% to ${Math.round(option.p * 100)}%.` });
  return { ...next, fallbacksUsed: j.fallbacksUsed + 1, rescued: j.rescued || stayArrive > j.query.deadline || pStay < 0.5 };
}
export function declineFallback(j: Journey, t: number): Journey {
  if (!j.pending) return j;
  return { ...j, pending: null, events: [...j.events, { at: t, kind: 'info', text: `Stayed on the current plan at ${Math.round(j.pending.pStay * 100)}% on time.` }] };
}

// ---- mode switch ----------------------------------------------------------

export interface SwapChoice {
  swap: LegSwap;
  option: FallbackOption;
}
/** Other ways to cover one leg, leaving the rest of the route as it is. */
export function swapChoices(j: Journey, legIndex: number, t: number, learned: Learned): SwapChoice[] {
  const pos = positionAt(j, t);
  if (pos.phase === 'arrived' || legIndex < pos.index || j.pending) return [];
  const leg = j.legs[legIndex];
  const anchor: Anchor =
    legIndex === pos.index
      ? anchorFor(j, t, legIndex)
      : { from: leg.from, at: runsOf(j)[legIndex].start, keep: legIndex, cut: null, replaceFrom: legIndex };
  if (anchor.replaceFrom !== legIndex) return [];
  return legSwaps(
    networks[j.query.city], leg, anchor.from, anchor.at, j.legs.slice(legIndex + 1), j.query.deadline,
    liveContext(j, learned), `s${j.revision + 1}-`, anchor.keep, 0.4,
  ).map((swap) => {
    const option = toOption(j, t, learned, anchor, [...swap.legs, ...swap.rest], swap.title);
    return { swap: { ...swap, p: option.p, arrive: option.arrive }, option };
  });
}
export function applySwap(j: Journey, legIndex: number, choice: SwapChoice, t: number): Journey {
  const from = legLabel(j.legs[legIndex]);
  return apply(j, choice.option, { at: t, kind: 'change', text: `Swapped ${from} for ${choice.swap.title}. The rest of the route is unchanged.` });
}

// ---- monitoring and completion --------------------------------------------

/** Minutes behind plan before the monitor reports a late leg. */
export const LATE_BY = 3;

/** Checks progress against the plan. Returns the same object when there is nothing new. */
export function monitor(j: Journey, t: number, learned: Learned): Journey {
  if (j.status === 'arrived' || j.pending) return j;
  const pos = positionAt(j, t);
  const runs = runsOf(j);
  const done = pos.phase === 'arrived' ? pos.index + 1 : pos.index;
  for (let i = 0; i < done; i++) {
    const leg = j.legs[i];
    const key = `${j.revision}:${leg.id}`;
    const late = runs[i].arrive - leg.arrive;
    if (leg.mode === 'walk' || late < LATE_BY || j.flagged.includes(key) || j.pinned[leg.id]) continue;
    const at = runs[i].arrive;
    const est = estimate(j, t, learned);
    const next: Journey = {
      ...j, flagged: [...j.flagged, key],
      events: [...j.events, { at, kind: 'delay', text: `${legLabel(leg)} reached ${leg.to.name} ${duration(late)} behind plan. ${Math.round(est.p * 100)}% on time.` }],
    };
    if (est.p >= 0.5 || pos.phase === 'arrived') return next;
    const options = replan(next, t, pos.index + 1, { lines: [], modes: [] }, learned).filter((o) => o.p > est.p + 0.1);
    if (!options.length) return next;
    return {
      ...next,
      pending: { title: `Running ${duration(late)} late`, detail: 'The rest of this plan is unlikely to make the deadline.', pBefore: j.original.p, pStay: est.p, stayArrive: est.eta, options },
    };
  }
  return j;
}

export function tripFrom(j: Journey): TripRecord {
  const runs = runsOf(j);
  const last = runs[runs.length - 1];
  const gone = new Set(j.abandoned.map((a) => a.leg.id));
  const row = (leg: Leg, delay: number, disrupted: boolean): TripLeg => ({
    corridor: leg.corridor, corridorName: leg.corridorName, mode: leg.mode, label: legLabel(leg),
    hour: Math.floor((((leg.depart % 1440) + 1440) % 1440) / 60), planned: leg.arrive - leg.depart, delay, disrupted,
  });
  const late = last.arrive > j.query.deadline;
  const outcome: Outcome = late ? 'late' : j.rescued ? 'saved' : 'ontime';
  return {
    id: `t-${j.id}`, city: j.query.city, date: j.query.date, fromId: j.query.fromId, toId: j.query.toId,
    fromName: j.originName, toName: j.dest.name, deadline: j.query.deadline, depart: j.depart,
    plannedArrive: j.original.arrive, actualArrive: last.arrive, outcome,
    fare: j.legs.reduce((s, l) => s + l.fare, 0),
    legs: [
      ...j.abandoned.map((a) => row(a.leg, a.delay, true)),
      ...j.legs.flatMap((leg, i) =>
        leg.mode === 'walk' || gone.has(leg.id) ? [] : [row(leg, runs[i].delay, j.holds.some((h) => h.legId === leg.id))],
      ),
    ],
    changes: j.events.filter((e) => e.kind === 'change').map((e) => `${clock(e.at)} ${e.text}`),
  };
}
