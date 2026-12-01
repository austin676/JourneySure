import type { CityId, LatLon, Network } from '@/engine/types';
import { buildNetwork } from './build';
import * as mumbai from './mumbai';
import * as pune from './pune';

export const networks: Record<CityId, Network> = {
  mumbai: buildNetwork({
    city: 'mumbai', name: 'Mumbai', sheet: 'BOM', centre: { lat: 19.05, lon: 72.87 },
    bounds: { minLat: 18.88, maxLat: 19.5, minLon: 72.74, maxLon: 73.2 },
    stops: mumbai.stops, lines: mumbai.lines, places: mumbai.places, zones: mumbai.zones, geo: mumbai.geo,
    roadModes: ['taxi', 'auto'],
    noAutosAt: (p: LatLon) => p.lat < mumbai.autoBan.maxLat && p.lon < mumbai.autoBan.maxLon,
  }),
  pune: buildNetwork({
    city: 'pune', name: 'Pune', sheet: 'PNQ', centre: { lat: 18.545, lon: 73.85 },
    bounds: { minLat: 18.4, maxLat: 18.78, minLon: 73.38, maxLon: 74.02 },
    stops: pune.stops, lines: pune.lines, places: pune.places, zones: pune.zones, geo: pune.geo,
    roadModes: ['taxi', 'auto', 'bike'],
    noAutosAt: () => false,
  }),
};

/** Towns people search for that fall outside both service areas. */
export const outsideTowns = ['Nashik', 'Nagpur', 'Delhi', 'Goa', 'Bengaluru', 'Hyderabad', 'Satara', 'Kolhapur', 'Aurangabad', 'Chhatrapati Sambhajinagar', 'Surat', 'Ahmedabad', 'Alibaug', 'Mahabaleshwar', 'Shirdi', 'Solapur', 'Ratnagiri', 'Chennai', 'Kolkata'];
