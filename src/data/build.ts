import { km } from '@/engine/geo';
import type { CityId, Geography, LatLon, Line, Network, Place, ProviderId, RoadMode, Stop, TransitMode, Zone } from '@/engine/types';

export interface RawLine {
  id: string;
  code: string;
  name: string;
  mode: TransitMode;
  provider: ProviderId;
  stops: string;
  /** Full track for services that skip stops. Defaults to the stops served. */
  track?: string;
  speed: number;
  dwell: number;
  headways: number[];
  vehicle: string;
  platforms: [string, string];
  lowLying: number;
  delay: [number, number];
}
export type RawPlace = [id: string, name: string, area: string, lat: number, lon: number, aliases: string];

interface RawCity {
  city: CityId;
  name: string;
  sheet: string;
  centre: LatLon;
  bounds: Network['bounds'];
  stops: string;
  lines: RawLine[];
  places: RawPlace[];
  zones: Zone[];
  geo: Geography;
  roadModes: RoadMode[];
  noAutosAt: (p: LatLon) => boolean;
}

export const WALK_LINK_KM = 1.2;

export function buildNetwork(raw: RawCity): Network {
  const lines: Line[] = raw.lines.map((l) => ({
    id: l.id,
    code: l.code,
    name: l.name,
    mode: l.mode,
    provider: l.provider,
    stops: l.stops.split(' '),
    track: (l.track ?? l.stops).split(' '),
    speedKmh: l.speed,
    dwellMin: l.dwell,
    headways: l.headways,
    vehiclePrefix: l.vehicle,
    platforms: l.platforms,
    lowLying: l.lowLying,
    baseDelay: { mean: l.delay[0], sd: l.delay[1] },
  }));
  const modeOf: Record<string, TransitMode> = {};
  for (const l of lines) for (const s of l.stops) modeOf[s] = l.mode;

  const stops: Record<string, Stop> = {};
  for (const row of raw.stops.trim().split('\n')) {
    const [id, name, lat, lon] = row.split('|');
    if (!modeOf[id]) continue;
    const at = { lat: Number(lat), lon: Number(lon) };
    stops[id] = { id, name, ...at, mode: modeOf[id], noAutos: raw.noAutosAt(at) };
  }
  for (const l of lines) {
    for (const s of [...l.stops, ...l.track]) if (!stops[s]) throw new Error(`Line ${l.id} refers to unknown stop ${s}`);
    if (l.track.filter((s) => l.stops.includes(s)).join() !== l.stops.join()) throw new Error(`Line ${l.id} has a track that does not match its stops`);
  }

  const all = Object.values(stops);
  const walkLinks: Network['walkLinks'] = {};
  for (const a of all) {
    walkLinks[a.id] = [];
    for (const b of all) {
      if (a === b) continue;
      const d = km(a, b);
      if (d <= WALK_LINK_KM) walkLinks[a.id].push({ to: b.id, km: d });
    }
  }
  const places: Place[] = raw.places.map(([id, name, area, lat, lon, aliases]) => ({
    id, name, area, lat, lon, aliases: aliases.split(',').map((a) => a.trim()),
  }));
  return { city: raw.city, name: raw.name, sheet: raw.sheet, centre: raw.centre, bounds: raw.bounds, places, stops, lines, zones: raw.zones, geo: raw.geo, roadModes: raw.roadModes, walkLinks, noAutosAt: raw.noAutosAt };
}
