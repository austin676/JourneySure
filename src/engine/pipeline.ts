import { networks } from '@/data';
import { buildCandidates, newMeter } from './construct';
import { prepareBackups } from './fallback';
import { cityAdapters, usage } from './providers';
import { filterPlans, scorePlans } from './rank';
import { hash } from './rng';
import { assess, probability } from './risk';
import { nowIST, weekdayIndex } from './time';
import type { CityId, Learned, Point, RiskContext, RiskedPlan, ScoredPlan, SearchQuery, SearchResult, ValidationError, Weather } from './types';
import { validate } from './validate';

/** Outlook for a date: wet June to September, dry the rest of the year, fixed per city and day. */
export function seasonalWeather(city: CityId, date: string): Weather {
  const month = Number(date.slice(5, 7));
  const r = (hash(`${city}:${date}:wx`) % 1000) / 1000;
  if (month >= 6 && month <= 9) return r < 0.2 ? 'heavy' : r < 0.65 ? 'rain' : 'dry';
  if (month === 10 || month === 5) return r < 0.12 ? 'rain' : 'dry';
  return 'dry';
}

export const contextFor = (q: SearchQuery, learned: Learned): RiskContext => ({
  city: q.city, weather: q.weather, weekday: weekdayIndex(q.date) < 5, learned,
});
export const searchKey = (q: SearchQuery): string => [q.city, q.fromId, q.toId, q.date, q.deadline, q.weather].join('|');

export type SearchOutcome = { ok: true; result: SearchResult } | { ok: false; errors: ValidationError[] };

/** The full pass: validate, build, score, filter, prepare fallbacks. Records what each stage produced. */
export function runSearch(q: SearchQuery, learned: Learned, now = nowIST()): SearchOutcome {
  const net = networks[q.city];
  const t0 = performance.now();
  const v = validate(q, now);
  if (!v.ok || !v.origin || !v.dest) return { ok: false, errors: v.errors };
  const origin: Point = v.origin;
  const dest: Point = v.dest;
  const t1 = performance.now();

  usage.clear();
  const ctx = contextFor(q, learned);
  const meter = newMeter();
  const notBefore = q.date === now.date ? now.minutes : -240;
  const built = buildCandidates(net, origin, dest, q.deadline, notBefore, (p) => probability(p.legs, q.deadline, ctx), meter);
  const t2 = performance.now();

  const risked: RiskedPlan[] = built.candidates.map((c) => ({ ...c, risk: assess(c.legs, q.deadline, ctx) }));
  const t3 = performance.now();

  const { viable, filtered } = filterPlans(risked, q.deadline);
  const scored: ScoredPlan[] = scorePlans(viable, 'fastest').map((p) => ({ ...p, backups: prepareBackups(net, p, dest, q.deadline, ctx, meter) }));
  const t4 = performance.now();

  const alerts = cityAdapters(net).flatMap((a) => a.getAlerts(ctx, q.deadline - 30));
  const earliestReliable = viable.length ? null : Math.ceil((Math.min(...risked.map((r) => r.risk.p90)) + 2) / 5) * 5;

  return {
    ok: true,
    result: {
      key: searchKey(q), query: q, origin, dest, viable: scored, filtered, alerts,
      earliestReliable: earliestReliable !== null && earliestReliable < 1440 ? earliestReliable : null,
      trace: {
        validation: { ms: t1 - t0, checks: v.checks },
        integration: {
          ms: t2 - t1,
          adapters: cityAdapters(net)
            .filter((a) => a.id !== 'walking')
            .map((a) => ({ name: a.name, timings: usage.get(a.id)?.timings ?? 0, quotes: usage.get(a.id)?.quotes ?? 0 })),
        },
        construction: {
          ms: t2 - t1, windowOpens: built.windowOpens, searches: meter.searches, labelsSettled: meter.settled, autosBlocked: meter.autosBlocked,
          candidates: built.candidates.map((c) => ({ id: c.id, title: c.title, profile: c.profile, depart: c.depart, arrive: c.arrive })),
        },
        risk: { ms: t3 - t2, scores: risked.map((r) => ({ id: r.id, title: r.title, p: r.risk.p, mainRisk: r.risk.mainRisk })) },
        fallback: {
          ms: t4 - t3,
          prepared: scored.flatMap((s) => s.backups.map((b) => ({ planTitle: s.title, trigger: b.trigger, summary: b.summary, p: b.p }))),
        },
      },
    },
  };
}
