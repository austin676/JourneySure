import { describe, expect, it } from 'vitest';
import { networks } from '@/data';
import { mixKey, planFrom, PROFILES, retime } from '../construct';
import { seedHistory, HISTORY_DAYS } from '../history';
import { buildInsights } from '../insights';
import { learnFrom } from '../learn';
import { runSearch } from '../pipeline';
import { adapters, rideQuotes } from '../providers';
import { FLOOR, PREFERENCES, rank } from '../rank';
import { arrivalDistribution, assess, onTime } from '../risk';
import { acceptFallback, applySwap, declineFallback, estimate, inject, monitor, positionAt, runsOf, startJourney, swapChoices, targetOf, tripFrom } from '../simulate';
import type { RiskContext, SearchQuery, SearchResult, Weather } from '../types';
import { checkText, resolvePoint, validate } from '../validate';

const now = { date: '2026-12-02', minutes: 60 };
const q = (over: Partial<SearchQuery> = {}): SearchQuery => ({
  city: 'mumbai', fromId: 'bandra', toId: 'churchgate', date: '2026-12-02', deadline: 570, weather: 'dry', ...over,
});
const search = (over: Partial<SearchQuery> = {}, learned = {}): SearchResult => {
  const r = runSearch(q(over), learned, now);
  if (!r.ok) throw new Error(r.errors[0].message);
  return r.result;
};
const ctx = (weather: Weather = 'dry'): RiskContext => ({ city: 'mumbai', weather, weekday: true, learned: {} });

describe('network data', () => {
  it.each(['mumbai', 'pune'] as const)('%s has 40+ places inside its bounds and lines of 8-14 stops', (city) => {
    const net = networks[city];
    expect(net.places.length).toBeGreaterThanOrEqual(40);
    for (const l of net.lines) {
      expect(l.stops.length, l.id).toBeGreaterThanOrEqual(8);
      expect(l.stops.length, l.id).toBeLessThanOrEqual(14);
    }
    for (const p of [...net.places, ...Object.values(net.stops)]) {
      expect(p.lat).toBeGreaterThan(net.bounds.minLat);
      expect(p.lat).toBeLessThan(net.bounds.maxLat);
      expect(p.lon).toBeGreaterThan(net.bounds.minLon);
      expect(p.lon).toBeLessThan(net.bounds.maxLon);
    }
  });
});

describe('validation', () => {
  it('returns typed errors', () => {
    expect(validate(q({ deadline: 30 }), now).errors[0].code).toBe('DEADLINE_PAST');
    expect(validate(q({ date: '2026-12-01' }), now).errors[0].code).toBe('DEADLINE_PAST');
    expect(validate(q({ deadline: NaN }), now).errors[0].code).toBe('DEADLINE_INVALID');
    expect(validate(q({ toId: 'bandra' }), now).errors[0].code).toBe('SAME_PLACE');
    expect(validate(q({ toId: 'atlantis' }), now).errors[0].code).toBe('PLACE_NOT_FOUND');
    expect(validate(q({ toId: '' }), now).errors[0].code).toBe('PLACE_MISSING');
    expect(validate(q({ toId: 'hinjawadi' }), now).errors[0].code).toBe('WRONG_CITY');
    expect(validate(q({ fromId: '@28.6100,77.2000' }), now).errors[0].code).toBe('UNSUPPORTED_AREA');
    expect(checkText('mumbai', 'Nashik', 'to')?.code).toBe('UNSUPPORTED_AREA');
    expect(checkText('mumbai', 'hinjawadi', 'to')?.code).toBe('WRONG_CITY');
    expect(checkText('mumbai', 'vt', 'to')).toBeNull();
    expect(validate(q(), now).ok).toBe(true);
  });
});

describe('providers', () => {
  it('reads timings and slab fares, and quotes rides cheapest first', () => {
    const net = networks.mumbai;
    const line = net.lines.find((l) => l.id === 'wr-f')!;
    const deps = adapters.suburban.getTimings({ net, line, dir: 1, idx: 5, after: 520, count: 3 });
    expect(deps).toHaveLength(3);
    expect(deps[0].depart).toBeGreaterThanOrEqual(520);
    expect(deps[1].depart).toBeGreaterThan(deps[0].depart);
    expect(adapters.suburban.getFare({ mode: 'rail', km: 14, at: 0 })?.amount).toBe(10);
    expect(adapters.rapido.getFare({ mode: 'taxi', km: 4, at: 0 })).toBeNull();
    const quotes = rideQuotes({ mode: 'auto', km: 6, at: 540 });
    expect(quotes).toHaveLength(3);
    expect(quotes[0].amount).toBeLessThanOrEqual(quotes[1].amount);
  });
});

describe('construction', () => {
  it('builds continuous, time-consistent legs', () => {
    for (const plan of search().viable) {
      for (let i = 0; i < plan.legs.length; i++) {
        const l = plan.legs[i];
        expect(l.depart).toBeGreaterThanOrEqual(l.ready - 1e-6);
        expect(l.arrive).toBeGreaterThan(l.depart);
        expect(l.from.id).not.toBe(l.to.id);
        if (i) {
          expect(l.ready).toBeCloseTo(plan.legs[i - 1].arrive, 5);
          expect(l.from.id).toBe(plan.legs[i - 1].to.id);
        }
      }
    }
  });
  it('is deterministic', () => {
    expect(search().viable).toEqual(search().viable);
  });
  it('offers at least three different mixes for Bandra to Churchgate', () => {
    const r = search();
    expect(new Set(r.viable.map((p) => mixKey(p.legs))).size).toBeGreaterThanOrEqual(3);
    expect(r.filtered.length).toBeGreaterThan(0);
  });
  it('never sends an auto into the island city', () => {
    for (const to of ['churchgate', 'dadar', 'worli', 'fort']) {
      const r = search({ fromId: 'juhu', toId: to });
      for (const p of [...r.viable, ...r.filtered.map((f) => f.plan)]) {
        for (const l of p.legs) if (l.mode === 'auto') expect(networks.mumbai.noAutosAt(l.from) || networks.mumbai.noAutosAt(l.to)).toBe(false);
      }
      expect(r.trace.construction.autosBlocked).toBeGreaterThan(0);
    }
  });
  it('depends on the time of day', () => {
    const net = networks.mumbai;
    const a = resolvePoint('mumbai', 'bandra')!;
    const b = resolvePoint('mumbai', 'churchgate')!;
    const taxi = PROFILES.find((p) => p.id === 'Taxi throughout')!;
    expect(planFrom(net, a, b, 560, taxi)!.minutes).toBeGreaterThan(planFrom(net, a, b, 300, taxi)!.minutes + 8);
  });
  it('re-times a route without changing it', () => {
    const plan = search().viable[0];
    const later = retime(networks.mumbai, plan.legs, plan.depart + 30)!;
    expect(mixKey(later)).toBe(mixKey(plan.legs));
    expect(later[later.length - 1].arrive).toBeGreaterThan(plan.arrive);
  });
  it('finds at least two usable plans across a spread of trips in both cities', () => {
    const trips = [['mumbai', 'virar', 'fort'], ['mumbai', 'panvel', 'bkc'], ['mumbai', 'thane', 'nariman'], ['mumbai', 'powai', 'colaba'], ['mumbai', 'vashi', 'andheri'], ['pune', 'kothrud', 'hinjawadi'], ['pune', 'nigdi', 'kharadi'], ['pune', 'katraj', 'airport'], ['pune', 'lonavala', 'camp']] as const;
    for (const [city, fromId, toId] of trips) {
      for (const deadline of [570, 840, 1200]) {
        expect(search({ city, fromId, toId, deadline }).viable.length, `${fromId}-${toId}@${deadline}`).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('risk', () => {
  const plan = search().viable[0];
  it('keeps the distribution normalised and monotone in the deadline', () => {
    const d = arrivalDistribution(plan.legs, plan.depart, ctx());
    expect(d.mass.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
    expect(onTime(d, 575)).toBeGreaterThan(onTime(d, 560));
  });
  it('gets worse in heavy rain and explains why', () => {
    const dry = assess(plan.legs, 570, ctx());
    const wet = assess(plan.legs, 570, ctx('heavy'));
    expect(wet.p).toBeLessThan(dry.p - 0.02);
    expect(wet.factors.find((f) => f.id === 'waterlogging')!.impact).toBeLessThan(-2);
    expect(dry.factors.find((f) => f.id === 'waterlogging')!.impact).toBeCloseTo(0, 6);
  });
  it('uses different factors per city', () => {
    const pune = search({ city: 'pune', fromId: 'kothrud', toId: 'hinjawadi' }).viable[0];
    expect(pune.risk.factors.map((f) => f.id)).toContain('busReliability');
    expect(plan.risk.factors.map((f) => f.id)).toContain('crowding');
  });
  it('responds to learned history', () => {
    const l = plan.legs.find((x) => x.lineId)!;
    const slow = { [l.corridor]: { ema: 9, n: 20, name: l.corridorName, mode: l.mode, history: [] } };
    expect(assess(plan.legs, 570, { ...ctx(), learned: slow }).p).toBeLessThan(plan.risk.p);
  });
});

describe('ranking', () => {
  it('filters late and unreliable plans', () => {
    const r = search();
    for (const p of r.viable) {
      expect(p.arrive).toBeLessThanOrEqual(570);
      expect(p.risk.p).toBeGreaterThanOrEqual(FLOOR);
    }
    expect(r.filtered.every((f) => f.reason.length > 10)).toBe(true);
  });
  it('changes the top plan with the preference', () => {
    const r = search();
    expect(new Set(PREFERENCES.map((p) => rank(r.viable, p.id)[0].id)).size).toBeGreaterThan(1);
    expect(rank(r.viable, 'cheapest')[0].fare).toBe(Math.min(...r.viable.map((p) => p.fare)));
  });
  it('suggests a workable deadline when nothing fits', () => {
    const r = runSearch(q({ deadline: 80 }), {}, now);
    if (!r.ok) throw new Error('should validate');
    expect(r.result.viable).toHaveLength(0);
    expect(r.result.earliestReliable).toBeGreaterThan(80);
    const again = runSearch(q({ deadline: r.result.earliestReliable! }), {}, now);
    expect(again.ok && again.result.viable.length).toBeGreaterThan(0);
  });
});

describe('fallback', () => {
  it('prepares backups that avoid the riskiest leg', () => {
    for (const p of search().viable) {
      expect(p.backups.length).toBeGreaterThan(0);
      const risky = p.legs[p.risk.riskiestLeg];
      for (const b of p.backups) {
        if (risky.lineId) expect(b.legs.some((l) => l.lineId === risky.lineId)).toBe(false);
        else expect(b.legs.some((l) => l.mode === risky.mode)).toBe(false);
      }
    }
  });
});

describe('live journey', () => {
  const result = search();
  const plan = result.viable.find((p) => p.legs.some((l) => l.mode === 'rail'))!;
  const fresh = () => startJourney(plan, result, 'x1');
  const railIdx = plan.legs.findIndex((l) => l.mode === 'rail');

  it('moves continuously and arrives', () => {
    const j = fresh();
    const end = runsOf(j)[j.legs.length - 1].arrive;
    expect(positionAt(j, j.depart - 1).phase).toBe('waiting');
    expect(positionAt(j, end + 0.1).phase).toBe('arrived');
    let prev = -1;
    for (let t = j.depart; t < end; t += 0.5) {
      const p = positionAt(j, t);
      const score = p.index + p.frac;
      expect(score).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = score;
    }
  });

  it('re-plans around a train delay mid-ride without jumping the traveller', () => {
    const j = fresh();
    const run = runsOf(j)[railIdx];
    const t = run.depart + run.move * 0.3;
    const before = positionAt(j, t);
    const hit = inject(j, 'trainDelay', t, {});
    expect(hit.pending).not.toBeNull();
    expect(hit.pending!.pStay).toBeLessThan(hit.pending!.pBefore);
    expect(hit.pending!.options.length).toBeGreaterThan(0);
    for (const o of hit.pending!.options) {
      expect(o.legs.some((l) => l.lineId === j.legs[railIdx].lineId)).toBe(false);
      const ok = acceptFallback(hit, o.id, t);
      const after = positionAt(ok, t);
      expect(after.at.lat).toBeCloseTo(before.at.lat, 4);
      expect(after.at.lon).toBeCloseTo(before.at.lon, 4);
      expect(mixKey(ok.legs)).not.toBe(mixKey(j.legs));
      expect(ok.legs[ok.legs.length - 1].to.id).toBe('churchgate');
      expect(new Set(ok.legs.map((l) => l.id)).size).toBe(ok.legs.length);
      expect(ok.pending).toBeNull();
      expect(estimate(ok, t, {}).p).toBeCloseTo(o.p, 6);
    }
    const stay = declineFallback(hit, t);
    expect(stay.legs).toEqual(j.legs);
    expect(runsOf(stay).at(-1)!.arrive).toBeGreaterThan(runsOf(j).at(-1)!.arrive + 8);
  });

  it('keeps position steady at every stage, for every disruption and plan', () => {
    for (const weather of ['dry', 'rain'] as const) {
      const r = search({ fromId: 'thane', toId: 'nariman', weather });
      for (const p of r.viable) {
        const j = startJourney(p, r, 'x2');
        const end = runsOf(j).at(-1)!.arrive;
        for (let k = 0; k < 12; k++) {
          const t = j.depart + ((end - j.depart) * k) / 12 + 0.01;
          for (const type of ['trainDelay', 'metroSignal', 'roadJam', 'heavyRain'] as const) {
            if (targetOf(j, type, t) === null) continue;
            const hit = inject(j, type, t, {});
            for (const o of hit.pending!.options) {
              const ok = acceptFallback(hit, o.id, t);
              const a = positionAt(j, t).at;
              const b = positionAt(ok, t).at;
              expect(Math.abs(a.lat - b.lat) + Math.abs(a.lon - b.lon), `${p.title} ${type} k${k} ${o.title}`).toBeLessThan(0.0005);
              for (const run of runsOf(ok)) expect(run.arrive).toBeGreaterThanOrEqual(run.start - 1e-6);
            }
          }
        }
      }
    }
  });

  it('swaps one leg and leaves the rest of the route alone', () => {
    const r = search({ fromId: 'thane', toId: 'nariman' });
    const p = r.viable.find((x) => x.legs.length >= 3)!;
    const j = startJourney(p, r, 'x3');
    const choices = swapChoices(j, 1, j.depart + 0.1, {});
    expect(choices.length).toBeGreaterThan(0);
    const next = applySwap(j, 1, choices[0], j.depart + 0.1);
    expect(next.legs.slice(-1)[0].id).toBe(j.legs.slice(-1)[0].id);
    expect(next.legs[0]).toEqual(j.legs[0]);
  });

  it('records the trip, learns from it, and changes a later score', () => {
    const j = fresh();
    const t = runsOf(j)[railIdx].depart + 1;
    const hit = inject(j, 'trainDelay', t, {});
    const done = acceptFallback(hit, hit.pending!.options[0].id, t);
    const end = runsOf(done).at(-1)!.arrive;
    expect(monitor(done, end + 1, {}).events.length).toBeGreaterThanOrEqual(done.events.length);
    expect(estimate(done, end + 1, {}).eta).toBeCloseTo(end, 5);
    const trip = tripFrom(done);
    const corridor = j.legs[railIdx].corridor;
    expect(trip.legs.find((l) => l.corridor === corridor)?.disrupted).toBe(true);
    const { learned, updates } = learnFrom({}, trip.legs);
    expect(updates.length).toBe(trip.legs.length);
    const after = search({}, learned).viable.find((p) => p.legs.some((l) => l.corridor === corridor))!;
    expect(after.risk.factors.find((f) => f.id === 'history')!.impact).not.toBeCloseTo(0, 2);
  });
});

describe('history and insights', () => {
  const { trips, learned } = seedHistory('2026-12-02');
  it('covers 60+ days with a believable mix of outcomes in both cities', () => {
    expect(HISTORY_DAYS).toBeGreaterThanOrEqual(60);
    for (const city of ['mumbai', 'pune'] as const) {
      const mine = trips.filter((t) => t.city === city);
      expect(mine.length).toBeGreaterThan(60);
      const share = (o: string) => mine.filter((t) => t.outcome === o).length / mine.length;
      expect(share('ontime')).toBeGreaterThan(0.6);
      expect(share('saved')).toBeGreaterThan(0.01);
      expect(share('late')).toBeGreaterThan(0.02);
      expect(share('late')).toBeLessThan(0.3);
    }
    expect(Object.keys(learned).length).toBeGreaterThan(8);
  });
  it('aggregates and respects filters', () => {
    const all = buildInsights(trips, { city: 'mumbai', since: null, mode: 'all' });
    const rail = buildInsights(trips, { city: 'mumbai', since: null, mode: 'rail' });
    const recent = buildInsights(trips, { city: 'mumbai', since: '2026-11-18', mode: 'all' });
    expect(all.corridors.length).toBeGreaterThan(2);
    expect(rail.corridors.every((c) => c.mode === 'rail')).toBe(true);
    expect(recent.trips).toBeLessThan(all.trips);
    expect(all.threatened).toBe(all.saved + all.late);
  });
});
