import { FLOOR } from './construct';
import { clock, duration } from './time';
import type { FilteredPlan, Preference, RiskedPlan, ScoredPlan, ScoreTerm } from './types';

export { FLOOR };
export const MAX_PLANS = 5;

export const PREFERENCES: { id: Preference; label: string; hint: string }[] = [
  { id: 'fastest', label: 'Fastest', hint: 'Shortest door to door' },
  { id: 'cheapest', label: 'Cheapest', hint: 'Lowest total fare' },
  { id: 'leastWalking', label: 'Least walking', hint: 'Fewest metres on foot' },
  { id: 'convenient', label: 'Most convenient', hint: 'Fewest changes, least waiting' },
];

type Metric = 'time' | 'fare' | 'walk' | 'changes' | 'wait' | 'risk';
const METRIC: Record<Metric, { label: string; get: (p: RiskedPlan) => number; show: (v: number) => string }> = {
  time: { label: 'Door to door', get: (p) => p.minutes, show: duration },
  fare: { label: 'Fare', get: (p) => p.fare, show: (v) => `₹${v}` },
  walk: { label: 'Walking', get: (p) => p.walkMetres, show: (v) => `${v} m` },
  changes: { label: 'Changes', get: (p) => p.transfers, show: (v) => String(v) },
  wait: { label: 'Waiting', get: (p) => p.waitMinutes, show: (v) => `${Math.round(v)} min` },
  risk: { label: 'Chance of being late', get: (p) => 1 - p.risk.p, show: (v) => `${(v * 100).toFixed(1)}%` },
};
export const WEIGHTS: Record<Preference, Record<Metric, number>> = {
  fastest: { time: 70, risk: 15, changes: 5, fare: 5, walk: 5, wait: 0 },
  cheapest: { fare: 70, risk: 12, time: 10, walk: 4, changes: 4, wait: 0 },
  leastWalking: { walk: 70, risk: 12, time: 8, changes: 5, fare: 5, wait: 0 },
  convenient: { changes: 40, wait: 25, risk: 12, walk: 13, time: 10, fare: 0 },
};

/** Scores each plan 0-100 for a preference. Every metric is scaled between the best and worst plan offered. */
export function scorePlans<T extends RiskedPlan>(plans: T[], pref: Preference): (T & { score: number; terms: ScoreTerm[] })[] {
  const weights = WEIGHTS[pref];
  const keys = (Object.keys(METRIC) as Metric[]).filter((k) => weights[k] > 0);
  const range = Object.fromEntries(
    keys.map((k) => {
      const v = plans.map(METRIC[k].get);
      return [k, [Math.min(...v), Math.max(...v)]];
    }),
  );
  return plans
    .map((plan) => {
      const terms = keys
        .map((k) => {
          const v = METRIC[k].get(plan);
          const [lo, hi] = range[k];
          const points = weights[k] * (hi - lo < 1e-9 ? 1 : 1 - (v - lo) / (hi - lo));
          return { label: METRIC[k].label, value: METRIC[k].show(v), weight: weights[k], points };
        })
        .sort((a, b) => b.weight - a.weight);
      return { ...plan, terms, score: terms.reduce((s, t) => s + t.points, 0) };
    })
    .sort((a, b) => b.score - a.score || b.risk.p - a.risk.p);
}
export const rank = (plans: ScoredPlan[], pref: Preference): ScoredPlan[] => scorePlans(plans, pref);

function dominates(a: RiskedPlan, b: RiskedPlan): boolean {
  return (
    a.minutes <= b.minutes + 0.5 && a.fare <= b.fare && a.walkMetres <= b.walkMetres + 60 &&
    a.transfers <= b.transfers && a.risk.p >= b.risk.p - 0.005
  );
}

export function filterPlans(plans: RiskedPlan[], deadline: number): { viable: RiskedPlan[]; filtered: FilteredPlan[] } {
  const filtered: FilteredPlan[] = [];
  let viable: RiskedPlan[] = [];
  for (const plan of plans) {
    const p = plan.risk.p;
    if (plan.arrive > deadline) {
      filtered.push({ plan, p, code: 'late', reason: `Leaves ${clock(plan.depart)}, arrives ${clock(plan.arrive)}: ${duration(Math.max(1, plan.arrive - deadline))} after the deadline.` });
    } else if (p < FLOOR) {
      filtered.push({ plan, p, code: 'floor', reason: `Leaving at ${clock(plan.depart)} reaches the deadline only ${Math.round(p * 100)}% of the time. The floor is ${FLOOR * 100}%.` });
    } else viable.push(plan);
  }
  // Two plans on the same lines that differ only in how they reach them are one idea: keep the surer one.
  const lines = (p: RiskedPlan): string => p.legs.flatMap((l) => l.lineId ?? []).join('>');
  for (const plan of [...viable].sort((a, b) => a.risk.p - b.risk.p)) {
    if (viable.length <= 3) break;
    const key = lines(plan);
    const twin = key.includes('>') ? viable.find((o) => o !== plan && lines(o) === key) : undefined;
    if (!twin) continue;
    viable = viable.filter((x) => x !== plan);
    filtered.push({ plan, p: plan.risk.p, code: 'surplus', reason: `Same services as ${twin.title}, which is at least as likely to be on time. Only the ends differ.` });
  }
  // Drop plans another plan beats on every count, as long as there is still a real choice left.
  for (const plan of [...viable].sort((a, b) => a.risk.p - b.risk.p)) {
    if (viable.length <= 4) break;
    const better = viable.find((o) => o !== plan && dominates(o, plan));
    if (!better) continue;
    viable = viable.filter((x) => x !== plan);
    filtered.push({ plan, p: plan.risk.p, code: 'dominated', reason: `${better.title} is at least as quick, cheap and reliable, with no more walking.` });
  }
  if (viable.length > MAX_PLANS) {
    // Keep whatever wins a preference; the rest compete on their best position under any of them.
    const standing = new Map<string, number>();
    for (const { id } of PREFERENCES) {
      scorePlans(viable, id).forEach((s, i) => {
        const key = s.id;
        standing.set(key, Math.min(standing.get(key) ?? 99, i + (100 - s.score) / 1000));
      });
    }
    const keep = new Set([...viable].sort((a, b) => standing.get(a.id)! - standing.get(b.id)!).slice(0, MAX_PLANS).map((x) => x.id));
    for (const plan of viable) {
      if (!keep.has(plan.id)) filtered.push({ plan, p: plan.risk.p, code: 'surplus', reason: `Makes the deadline, but does not reach the top ${MAX_PLANS} under any preference.` });
    }
    viable = viable.filter((x) => keep.has(x.id));
  }
  return { viable, filtered };
}
