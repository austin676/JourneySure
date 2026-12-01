import { addDays, weekdayIndex } from './time';
import type { CityId, Mode, TripLeg, TripRecord } from './types';

export interface InsightFilter {
  city: CityId;
  /** Inclusive first date, or null for all. */
  since: string | null;
  mode: Mode | 'all';
}
export interface CorridorRow {
  corridor: string;
  name: string;
  mode: Mode;
  trips: number;
  /** Share of runs within ON_TIME_MIN minutes of plan. */
  reliability: number;
  meanDelay: number;
}
export interface HeatCell {
  day: number;
  hour: number;
  mean: number;
  n: number;
}
export interface WeekPoint {
  week: string;
  trips: number;
  onTime: number;
}
export interface LegRow {
  key: string;
  label: string;
  trips: number;
  disrupted: number;
  meanHold: number;
}
export interface Insights {
  trips: number;
  onTimeRate: number;
  saved: number;
  late: number;
  /** Trips that hit trouble serious enough to threaten the deadline. */
  threatened: number;
  medianSlack: number;
  corridors: CorridorRow[];
  modes: { mode: Mode; reliability: number; runs: number; meanDelay: number }[];
  heat: HeatCell[];
  weeks: WeekPoint[];
  disruptedLegs: LegRow[];
}
export const ON_TIME_MIN = 5;

const mean = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

export function buildInsights(all: TripRecord[], f: InsightFilter): Insights {
  const trips = all.filter(
    (t) => t.city === f.city && (!f.since || t.date >= f.since) && (f.mode === 'all' || t.legs.some((l) => l.mode === f.mode)),
  );
  const rows: (TripLeg & { date: string })[] = trips.flatMap((t) =>
    t.legs.filter((l) => f.mode === 'all' || l.mode === f.mode).map((l) => ({ ...l, date: t.date })),
  );
  const good = (list: TripLeg[]): number => list.filter((l) => l.delay <= ON_TIME_MIN).length / Math.max(1, list.length);

  const corridors = [...groupBy(rows, (r) => r.corridor)]
    .map(([corridor, list]) => ({
      corridor, name: list[0].corridorName, mode: list[0].mode, trips: list.length,
      reliability: good(list), meanDelay: mean(list.map((l) => l.delay)),
    }))
    .sort((a, b) => b.reliability - a.reliability || b.trips - a.trips);
  const modes = [...groupBy(rows, (r) => r.mode)]
    .map(([, list]) => ({ mode: list[0].mode, reliability: good(list), runs: list.length, meanDelay: mean(list.map((l) => l.delay)) }))
    .sort((a, b) => b.reliability - a.reliability);
  const heat = [...groupBy(rows, (r) => `${weekdayIndex(r.date)}:${r.hour}`)].map(([k, list]) => {
    const [day, hour] = k.split(':').map(Number);
    return { day, hour, mean: mean(list.map((l) => l.delay)), n: list.length };
  });
  const weeks = [...groupBy(trips, (t) => addDays(t.date, -weekdayIndex(t.date)))]
    .map(([week, list]) => ({ week, trips: list.length, onTime: list.filter((t) => t.outcome !== 'late').length / list.length }))
    .sort((a, b) => (a.week < b.week ? -1 : 1));
  const disruptedLegs = [...groupBy(rows, (r) => r.corridor)]
    .map(([key, list]) => {
      const hit = list.filter((l) => l.disrupted);
      return { key, label: list[0].corridorName, trips: list.length, disrupted: hit.length, meanHold: mean(hit.map((l) => l.delay)) };
    })
    .filter((r) => r.disrupted > 0)
    .sort((a, b) => b.disrupted - a.disrupted || b.meanHold - a.meanHold)
    .slice(0, 6);

  const slack = trips.map((t) => t.deadline - t.actualArrive).sort((a, b) => a - b);
  const saved = trips.filter((t) => t.outcome === 'saved').length;
  const late = trips.filter((t) => t.outcome === 'late').length;
  return {
    trips: trips.length,
    onTimeRate: trips.length ? (trips.length - late) / trips.length : 0,
    saved, late, threatened: saved + late,
    medianSlack: slack.length ? slack[Math.floor(slack.length / 2)] : 0,
    corridors, modes, heat, weeks, disruptedLegs,
  };
}
