import { callTime, headwayAt, nextRuns, peakLoad, timetable, vehicleId } from './schedule';
import type { Departure, FareQuote, Leg, Line, Mode, Network, ProviderId, RiskContext, RoadMode, ServiceAlert } from './types';

export interface TimingRequest {
  net: Network;
  line: Line;
  dir: 0 | 1;
  idx: number;
  after: number;
  count: number;
}
export interface FareRequest {
  mode: Mode;
  km: number;
  at: number;
}
export interface ProviderAdapter {
  id: ProviderId;
  name: string;
  /** App the traveller completes the booking in. */
  app: string;
  modes: Mode[];
  getTimings(req: TimingRequest): Departure[];
  getFare(req: FareRequest): FareQuote | null;
  getAlerts(ctx: RiskContext, at: number): ServiceAlert[];
  deepLink(leg: Leg): string;
}

/** Call counters, reported on the Architecture page. */
export const usage = new Map<ProviderId, { timings: number; quotes: number }>();
function bump(id: ProviderId, key: 'timings' | 'quotes'): void {
  const u = usage.get(id) ?? { timings: 0, quotes: 0 };
  u[key]++;
  usage.set(id, u);
}

type Slabs = [upToKm: number, rupees: number][];
const slab = (km: number, slabs: Slabs): number => (slabs.find(([limit]) => km <= limit) ?? slabs[slabs.length - 1])[1];

interface TransitConfig {
  id: ProviderId;
  name: string;
  app: string;
  mode: 'rail' | 'metro' | 'bus';
  slabs: Slabs;
  ticket: string;
  scheme: string;
  alerts?: ProviderAdapter['getAlerts'];
}
function transit(c: TransitConfig): ProviderAdapter {
  return {
    id: c.id,
    name: c.name,
    app: c.app,
    modes: [c.mode],
    getTimings({ net, line, dir, idx, after, count }) {
      bump(c.id, 'timings');
      const order = timetable(net, line).order[dir];
      return nextRuns(net, line, dir, idx, after, count).map((run) => ({
        run,
        depart: callTime(net, line, dir, run, idx),
        vehicleId: vehicleId(line, dir, run),
        platform: line.platforms[dir],
        headway: headwayAt(line, run),
        towards: net.stops[order[order.length - 1]].name,
      }));
    },
    getFare({ km }) {
      bump(c.id, 'quotes');
      return { provider: c.id, amount: slab(km, c.slabs), note: c.ticket };
    },
    getAlerts: c.alerts ?? (() => []),
    deepLink: (leg) => `${c.scheme}?from=${leg.from.id}&to=${leg.to.id}`,
  };
}

interface RoadRate {
  base: number;
  perKm: number;
  min: number;
}
function ride(id: ProviderId, name: string, rates: Partial<Record<RoadMode, RoadRate>>, scheme: string): ProviderAdapter {
  return {
    id,
    name,
    app: name,
    modes: Object.keys(rates) as Mode[],
    getTimings: () => [],
    getFare({ mode, km, at }) {
      const r = rates[mode as RoadMode];
      if (!r) return null;
      bump(id, 'quotes');
      const surge = 1 + 0.22 * peakLoad(at, true);
      return {
        provider: id,
        amount: Math.round(Math.max(r.min, r.base + r.perKm * km) * surge),
        note: surge > 1.12 ? `${surge.toFixed(2)}x peak rate` : 'standard rate',
      };
    },
    getAlerts: (ctx, at) =>
      id === 'uber' && peakLoad(at, ctx.weekday) > 0.8
        ? [{ provider: id, severity: 'info', text: 'Ride fares are at peak rate and pickups take longer than usual.' }]
        : [],
    deepLink: (leg) =>
      `${scheme}?pickup=${leg.from.lat.toFixed(4)},${leg.from.lon.toFixed(4)}&drop=${leg.to.lat.toFixed(4)},${leg.to.lon.toFixed(4)}`,
  };
}

function railAlerts(ctx: RiskContext, at: number): ServiceAlert[] {
  const out: ServiceAlert[] = [];
  if (ctx.weather === 'heavy') out.push({ provider: 'suburban', severity: 'caution', text: 'Heavy rain: low-lying stretches may run at restricted speed.' });
  if (ctx.city === 'mumbai' && peakLoad(at, ctx.weekday) > 0.7) {
    out.push({ provider: 'suburban', severity: 'info', text: 'Peak loading on suburban platforms. Allow for one missed train.' });
  }
  return out;
}
const busAlerts =
  (provider: ProviderId) =>
  (ctx: RiskContext): ServiceAlert[] => {
    if (ctx.weather === 'dry') return [];
    return ctx.weather === 'heavy'
      ? [{ provider, severity: 'caution', text: 'Waterlogged roads: expect diversions on city buses.' }]
      : [{ provider, severity: 'info', text: 'Rain: city buses are running slower.' }];
  };

export const adapters: Record<ProviderId, ProviderAdapter> = {
  suburban: transit({ id: 'suburban', name: 'Suburban rail', app: 'UTS', mode: 'rail', slabs: [[10, 5], [25, 10], [45, 15], [70, 20], [100, 25]], ticket: 'second class single', scheme: 'uts://ticket', alerts: railAlerts }),
  metroMumbai: transit({ id: 'metroMumbai', name: 'Mumbai Metro', app: 'the metro ticketing app', mode: 'metro', slabs: [[3, 10], [8, 20], [14, 30], [20, 40], [27, 50], [60, 70]], ticket: 'single token', scheme: 'mumbaimetro://ticket' }),
  metroPune: transit({ id: 'metroPune', name: 'Pune Metro', app: 'the Pune Metro app', mode: 'metro', slabs: [[2, 10], [5, 15], [8, 20], [12, 25], [15, 30], [40, 35]], ticket: 'single QR ticket', scheme: 'punemetro://ticket' }),
  best: transit({ id: 'best', name: 'BEST', app: 'Chalo', mode: 'bus', slabs: [[5, 10], [10, 15], [15, 20], [20, 30], [25, 35], [60, 40]], ticket: 'ordinary single', scheme: 'chalo://best', alerts: busAlerts('best') }),
  pmpml: transit({ id: 'pmpml', name: 'PMPML', app: 'Apli PMPML', mode: 'bus', slabs: [[5, 10], [10, 20], [15, 30], [20, 40], [25, 50], [60, 60]], ticket: 'ordinary single', scheme: 'aplipmpml://ticket', alerts: busAlerts('pmpml') }),
  uber: ride('uber', 'Uber', { taxi: { base: 58, perKm: 17.5, min: 95 }, auto: { base: 12, perKm: 17.4, min: 38 }, bike: { base: 16, perKm: 8.4, min: 30 } }, 'uber://ride'),
  ola: ride('ola', 'Ola', { taxi: { base: 49, perKm: 18.6, min: 92 }, auto: { base: 9, perKm: 18.2, min: 37 } }, 'olacabs://ride'),
  rapido: ride('rapido', 'Rapido', { auto: { base: 10, perKm: 17.1, min: 35 }, bike: { base: 12, perKm: 8.9, min: 26 } }, 'rapido://ride'),
  walking: {
    id: 'walking',
    name: 'On foot',
    app: '',
    modes: ['walk'],
    getTimings: () => [],
    getFare: () => ({ provider: 'walking', amount: 0, note: 'no fare' }),
    getAlerts: () => [],
    deepLink: () => '',
  },
};

const rideAdapters = [adapters.uber, adapters.ola, adapters.rapido];

/** Quotes from every ride provider serving a mode, cheapest first. */
export function rideQuotes(req: FareRequest): FareQuote[] {
  return rideAdapters
    .map((a) => a.getFare(req))
    .filter((q): q is FareQuote => q !== null)
    .sort((a, b) => a.amount - b.amount);
}
export function cityAdapters(net: Network): ProviderAdapter[] {
  const ids = new Set<ProviderId>(net.lines.map((l) => l.provider));
  return [...[...ids].map((id) => adapters[id]), ...rideAdapters, adapters.walking];
}
