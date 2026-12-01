import { networks, outsideTowns } from '@/data';
import { km } from './geo';
import { clock, nowIST, shortDate } from './time';
import type { CityId, LatLon, Place, Point, SearchQuery, ValidationError } from './types';

const OTHER: Record<CityId, CityId> = { mumbai: 'pune', pune: 'mumbai' };

export const coordId = (p: LatLon): string => `@${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
export function insideCity(city: CityId, p: LatLon): boolean {
  const b = networks[city].bounds;
  return p.lat >= b.minLat && p.lat <= b.maxLat && p.lon >= b.minLon && p.lon <= b.maxLon;
}

export function findPlace(city: CityId, text: string): Place | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  const { places } = networks[city];
  return places.find((p) => p.name.toLowerCase() === t) ?? places.find((p) => p.aliases.some((a) => a.toLowerCase() === t));
}

/** Looser match for suggesting the other city: the start of a name or alias is enough. */
function seemsToBeIn(city: CityId, text: string): boolean {
  const t = text.trim().toLowerCase();
  if (findPlace(city, t) || t === networks[city].name.toLowerCase()) return true;
  return t.length >= 4 && networks[city].places.some((p) => [p.name, ...p.aliases].some((n) => n.toLowerCase().startsWith(t)));
}

/** Resolves a place id, a stop id, or an "@lat,lon" point. */
export function resolvePoint(city: CityId, id: string): Point | null {
  const net = networks[city];
  const place = net.places.find((p) => p.id === id);
  if (place) return { id, name: place.name, lat: place.lat, lon: place.lon };
  const stop = net.stops[id];
  if (stop) return { id, name: stop.name, lat: stop.lat, lon: stop.lon };
  const m = /^@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(id);
  if (!m) return null;
  const at = { lat: Number(m[1]), lon: Number(m[2]) };
  const near = net.places.reduce((a, b) => (km(b, at) < km(a, at) ? b : a));
  return { id, name: `Near ${near.name}`, ...at };
}

/** Checks free text typed into a place field that did not match a suggestion. */
export function checkText(city: CityId, text: string, field: 'from' | 'to'): ValidationError | null {
  const t = text.trim();
  const which = field === 'from' ? 'starting point' : 'destination';
  if (!t) return { code: 'PLACE_MISSING', field, message: `Add a ${which}.` };
  if (findPlace(city, t)) return null;
  const other = OTHER[city];
  // An exact town name wins over a loose match: "Nashik" is the city, not Nashik Phata in Pune.
  const town = outsideTowns.find((x) => x.toLowerCase() === t.toLowerCase());
  if (!town && seemsToBeIn(other, t)) {
    return { code: 'WRONG_CITY', field, message: `${t} is in the ${networks[other].name} area. Switch city to plan there.`, suggestCity: other };
  }
  if (town) return { code: 'UNSUPPORTED_AREA', field, message: `${town} is outside the area we cover. JourneySure plans within Mumbai and Pune.` };
  return { code: 'PLACE_NOT_FOUND', field, message: `No place called "${t}" in ${networks[city].name}. Try a station or a neighbourhood.` };
}

function checkId(city: CityId, id: string, field: 'from' | 'to'): ValidationError | null {
  if (!id) return checkText(city, '', field);
  const p = resolvePoint(city, id);
  if (p) {
    return insideCity(city, p) ? null : { code: 'UNSUPPORTED_AREA', field, message: `That point is outside the ${networks[city].name} service area.` };
  }
  const other = OTHER[city];
  if (resolvePoint(other, id)) {
    return { code: 'WRONG_CITY', field, message: `That place is in the ${networks[other].name} area. Switch city to plan there.`, suggestCity: other };
  }
  return { code: 'PLACE_NOT_FOUND', field, message: `We could not find "${id}" in ${networks[city].name}.` };
}

export interface Validated {
  ok: boolean;
  errors: ValidationError[];
  checks: { label: string; detail: string }[];
  origin: Point | null;
  dest: Point | null;
}

export function validate(q: SearchQuery, now = nowIST()): Validated {
  const errors: ValidationError[] = [];
  const from = checkId(q.city, q.fromId, 'from');
  const to = checkId(q.city, q.toId, 'to');
  if (from) errors.push(from);
  if (to) errors.push(to);
  const origin = from ? null : resolvePoint(q.city, q.fromId);
  const dest = to ? null : resolvePoint(q.city, q.toId);
  if (origin && dest && (q.fromId === q.toId || km(origin, dest) < 0.15)) {
    errors.push({ code: 'SAME_PLACE', field: 'to', message: 'Start and destination are the same place. Change one of them.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.date) || Number.isNaN(Date.parse(q.date)) || !Number.isFinite(q.deadline) || q.deadline < 0 || q.deadline >= 1440) {
    errors.push({ code: 'DEADLINE_INVALID', field: 'deadline', message: 'Enter an arrival time between 00:00 and 23:59.' });
  } else if (q.date < now.date || (q.date === now.date && q.deadline <= now.minutes)) {
    errors.push({
      code: 'DEADLINE_PAST', field: 'deadline',
      message: q.date < now.date ? `${shortDate(q.date)} has already passed. Pick a later day.` : `${clock(q.deadline)} has already passed today. Pick a later time, or tomorrow.`,
    });
  }
  const checks: Validated['checks'] = [];
  if (origin) checks.push({ label: 'Start found', detail: origin.name });
  if (dest) checks.push({ label: 'Destination found', detail: dest.name });
  if (origin && dest) checks.push({ label: 'Straight-line distance', detail: `${km(origin, dest).toFixed(1)} km` });
  checks.push({ label: 'Deadline is ahead', detail: `${shortDate(q.date)}, ${clock(q.deadline)}` });
  return { ok: errors.length === 0, errors, checks, origin, dest };
}
