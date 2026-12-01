import { networks } from '@/data';
import { legLabel, makeProfile, planFrom } from './construct';
import { learnFrom } from './learn';
import { seasonalWeather } from './pipeline';
import { gammaDraw, rng } from './rng';
import { legDelay, positionOf } from './risk';
import { addDays, weekdayIndex } from './time';
import type { CityId, Learned, Plan, RiskContext, TripLeg, TripRecord } from './types';
import { resolvePoint } from './validate';

export const HISTORY_DAYS = 72;

interface Routine {
  from: string;
  to: string;
  deadline: number;
  slack: number;
  /** 0 = Monday */
  days: number[];
  /** Chance the trip happens on an eligible day. */
  rate: number;
  fare: number;
}
const WEEK = [0, 1, 2, 3, 4];
const ROUTINES: Record<CityId, Routine[]> = {
  mumbai: [
    { from: 'bandra', to: 'churchgate', deadline: 570, slack: 11, days: WEEK, rate: 0.82, fare: 0.05 },
    { from: 'churchgate', to: 'bandra', deadline: 1140, slack: 10, days: WEEK, rate: 0.74, fare: 0.05 },
    { from: 'bandra', to: 'bkc', deadline: 660, slack: 9, days: [1, 3], rate: 0.5, fare: 0.3 },
    { from: 'andheri', to: 'ghatkopar', deadline: 1080, slack: 8, days: [2, 4], rate: 0.45, fare: 0.1 },
    { from: 'dadar', to: 'thane', deadline: 720, slack: 11, days: [5], rate: 0.6, fare: 0.1 },
    { from: 'bandra', to: 't2', deadline: 435, slack: 10, days: [0, 4], rate: 0.25, fare: 0 },
    { from: 'juhu', to: 'andheri', deadline: 1260, slack: 8, days: [5, 6], rate: 0.4, fare: 0.4 },
  ],
  pune: [
    { from: 'kothrud', to: 'hinjawadi', deadline: 570, slack: 16, days: WEEK, rate: 0.8, fare: 0 },
    { from: 'hinjawadi', to: 'kothrud', deadline: 1155, slack: 14, days: WEEK, rate: 0.72, fare: 0 },
    { from: 'kothrud', to: 'punestation', deadline: 1080, slack: 8, days: [4, 5], rate: 0.5, fare: 0.2 },
    { from: 'pimpri', to: 'swargate', deadline: 660, slack: 7, days: [5], rate: 0.6, fare: 0.2 },
    { from: 'katraj', to: 'shivajinagar', deadline: 600, slack: 10, days: [2], rate: 0.55, fare: 0.6 },
    { from: 'kothrud', to: 'airport', deadline: 1020, slack: 14, days: [3, 6], rate: 0.35, fare: 0.05 },
  ],
};

/** Past trips up to the day before `today`, plus the corridor values learned from them. */
export function seedHistory(today: string): { trips: TripRecord[]; learned: Learned } {
  const trips: TripRecord[] = [];
  for (const city of ['mumbai', 'pune'] as const) {
    const net = networks[city];
    for (const r of ROUTINES[city]) {
      const origin = resolvePoint(city, r.from)!;
      const dest = resolvePoint(city, r.to)!;
      const profile = makeProfile('Routine', { fare: r.fare });
      const trial = planFrom(net, origin, dest, r.deadline - 90, profile);
      const plan: Plan | null = trial && planFrom(net, origin, dest, r.deadline - trial.minutes - r.slack, profile);
      if (!plan) continue;
      for (let back = HISTORY_DAYS; back >= 1; back--) {
        const date = addDays(today, -back);
        const day = weekdayIndex(date);
        const rand = rng(`${city}:${r.from}:${r.to}:${date}`);
        if (!r.days.includes(day) || rand() > r.rate) continue;
        const ctx: RiskContext = { city, weather: seasonalWeather(city, date), weekday: day < 5, learned: {} };
        // Monday mornings and Friday evenings run a little worse than midweek.
        const rough = (day === 0 && r.deadline < 720) || (day === 4 && r.deadline > 960) ? 1.4 : 1;
        let total = 0;
        let avoided = 0;
        const changes: string[] = [];
        const legs: TripLeg[] = [];
        plan.legs.forEach((leg, i) => {
          const m = legDelay(leg, positionOf(plan.legs, i), ctx);
          let delay = gammaDraw(m.mean * rough * 0.74, m.sd * rough * 0.8, rand);
          const disrupted = leg.mode !== 'walk' && rand() < (leg.mode === 'metro' ? 0.03 : 0.085);
          if (disrupted) {
            const extra = 8 + rand() * 11;
            delay += extra;
            if (rand() < 0.78) {
              avoided += extra * 0.85;
              changes.push(`Switched away from ${legLabel(leg)} at ${leg.from.name} after a ${Math.round(extra)} min hold.`);
            }
          }
          total += delay;
          if (leg.mode !== 'walk') {
            legs.push({
              corridor: leg.corridor, corridorName: leg.corridorName, mode: leg.mode, label: legLabel(leg),
              hour: Math.floor(leg.depart / 60), planned: leg.arrive - leg.depart, delay, disrupted,
            });
          }
        });
        const actualArrive = plan.arrive + Math.max(0, total * 0.85 - avoided);
        const wouldMiss = plan.arrive + total * 0.85 > r.deadline;
        trips.push({
          id: `h-${city}-${r.from}-${r.to}-${date}`, city, date, fromId: r.from, toId: r.to, fromName: origin.name, toName: dest.name,
          deadline: r.deadline, depart: plan.depart, plannedArrive: plan.arrive, actualArrive,
          outcome: actualArrive > r.deadline ? 'late' : avoided > 0 && wouldMiss ? 'saved' : 'ontime',
          fare: plan.fare, legs, changes,
        });
      }
    }
  }
  trips.sort((a, b) => (a.date === b.date ? a.depart - b.depart : a.date < b.date ? -1 : 1));
  let learned: Learned = {};
  for (const t of trips) learned = learnFrom(learned, t.legs).learned;
  return { trips: trips.reverse(), learned };
}
