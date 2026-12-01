import { seasonalWeather } from '@/engine/pipeline';
import { clock, nextOccurrence, parseClock } from '@/engine/time';
import type { CityId, Preference, SearchQuery, Weather } from '@/engine/types';

export const isCity = (v: string | null): v is CityId => v === 'mumbai' || v === 'pune';
const isWeather = (v: string | null): v is Weather => v === 'dry' || v === 'rain' || v === 'heavy';
export const isPreference = (v: string | null): v is Preference =>
  v === 'fastest' || v === 'cheapest' || v === 'leastWalking' || v === 'convenient';

/** Query string for a search. Every shareable link carries its own date, so it keeps meaning the same trip. */
export function queryParams(q: SearchQuery, extra: Record<string, string | null | undefined> = {}): string {
  const p = new URLSearchParams({ city: q.city, from: q.fromId, to: q.toId, by: clock(q.deadline), on: q.date });
  if (q.weather !== seasonalWeather(q.city, q.date)) p.set('wx', q.weather);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  return `?${p.toString().replace(/%3A/g, ':').replace(/%40/g, '@').replace(/%2C/g, ',')}`;
}

export function readQuery(params: URLSearchParams, fallbackCity: CityId): SearchQuery {
  const cityParam = params.get('city');
  const city = isCity(cityParam) ? cityParam : fallbackCity;
  const deadline = parseClock(params.get('by') ?? '09:30') ?? NaN;
  const date = params.get('on') ?? nextOccurrence(Number.isFinite(deadline) ? deadline : 570);
  const wx = params.get('wx');
  return { city, fromId: params.get('from') ?? '', toId: params.get('to') ?? '', deadline, date, weather: isWeather(wx) ? wx : seasonalWeather(city, date) };
}
