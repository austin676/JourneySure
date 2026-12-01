export type CityId = 'mumbai' | 'pune';
export type TransitMode = 'rail' | 'metro' | 'bus';
export type RoadMode = 'taxi' | 'auto' | 'bike';
export type Mode = TransitMode | RoadMode | 'walk';
export type Preference = 'fastest' | 'cheapest' | 'leastWalking' | 'convenient';
export type Weather = 'dry' | 'rain' | 'heavy';

export interface LatLon {
  lat: number;
  lon: number;
}
export interface Place extends LatLon {
  id: string;
  name: string;
  area: string;
  aliases: string[];
}
export interface Stop extends LatLon {
  id: string;
  name: string;
  mode: TransitMode;
  /** True where auto-rickshaws may not operate (Mumbai island city). */
  noAutos: boolean;
}
export interface Line {
  id: string;
  code: string;
  name: string;
  mode: TransitMode;
  provider: ProviderId;
  stops: string[];
  /** Every stop the track passes, including ones this service skips. Gives the line its shape. */
  track: string[];
  speedKmh: number;
  dwellMin: number;
  /** Minutes between vehicles for each hour of the day; 0 means no service. */
  headways: number[];
  vehiclePrefix: string;
  platforms: [string, string];
  /** 0..1 exposure to standing water (rail and road). */
  lowLying: number;
  baseDelay: { mean: number; sd: number };
}
export interface Zone extends LatLon {
  id: string;
  name: string;
  /** Off-peak pickup wait in minutes. */
  wait: number;
}
export interface Geography {
  land: [number, number][][];
  rivers: [number, number][][];
  roads: { name: string; path: [number, number][] }[];
  labels: { text: string; at: [number, number] }[];
}
export interface Network {
  city: CityId;
  name: string;
  sheet: string;
  centre: LatLon;
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number };
  places: Place[];
  stops: Record<string, Stop>;
  lines: Line[];
  zones: Zone[];
  geo: Geography;
  roadModes: RoadMode[];
  /** Stops within walking distance of each stop, with straight-line km. */
  walkLinks: Record<string, { to: string; km: number }[]>;
  noAutosAt: (p: LatLon) => boolean;
}

export interface Point extends LatLon {
  id: string;
  name: string;
}

export type ProviderId =
  | 'suburban'
  | 'metroMumbai'
  | 'best'
  | 'metroPune'
  | 'pmpml'
  | 'uber'
  | 'ola'
  | 'rapido'
  | 'walking';

export interface Departure {
  depart: number;
  /** Departure time from the first stop; identifies the run. */
  run: number;
  vehicleId: string;
  platform: string;
  headway: number;
  towards: string;
}
export interface FareQuote {
  provider: ProviderId;
  amount: number;
  note: string;
}
export interface ServiceAlert {
  provider: ProviderId;
  severity: 'info' | 'caution';
  text: string;
}

export interface Leg {
  id: string;
  mode: Mode;
  from: Point;
  to: Point;
  /** When the traveller is ready to start this leg. */
  ready: number;
  /** Vehicle departure (or the moment movement begins). */
  depart: number;
  arrive: number;
  fare: number;
  distanceKm: number;
  walkMetres: number;
  provider: ProviderId;
  quotes: FareQuote[];
  corridor: string;
  corridorName: string;
  path: LatLon[];
  /** Transit only. */
  lineId?: string;
  lineCode?: string;
  lineName?: string;
  dir?: 0 | 1;
  fromIdx?: number;
  toIdx?: number;
  towards?: string;
  platform?: string;
  vehicleId?: string;
  headway?: number;
  /** Call points between boarding and alighting, as a fraction of the run by distance (0..1). */
  calls?: { id: string; name: string; frac: number }[];
}

export interface Plan {
  id: string;
  profile: string;
  signature: string;
  title: string;
  legs: Leg[];
  depart: number;
  arrive: number;
  minutes: number;
  fare: number;
  walkMetres: number;
  transfers: number;
  waitMinutes: number;
}

export type FactorId =
  | 'waterlogging'
  | 'crowding'
  | 'signals'
  | 'transfer'
  | 'traffic'
  | 'busReliability'
  | 'rain'
  | 'lastMile'
  | 'history';

export interface RiskFactor {
  id: FactorId;
  label: string;
  /** Percentage points of on-time probability; negative lowers it. */
  impact: number;
  reason: string;
}
export interface Distribution {
  t0: number;
  step: number;
  mass: number[];
}
export interface RiskResult {
  p: number;
  expectedArrive: number;
  p10: number;
  p90: number;
  factors: RiskFactor[];
  legDelays: { legId: string; mean: number; sd: number }[];
  riskiestLeg: number;
  mainRisk: string;
  dist: Distribution;
}

export interface LearnedValue {
  ema: number;
  n: number;
  name: string;
  mode: Mode;
  history: number[];
}
export type Learned = Record<string, LearnedValue>;

export interface RiskContext {
  city: CityId;
  weather: Weather;
  weekday: boolean;
  learned: Learned;
}

export interface Backup {
  id: string;
  trigger: string;
  fromName: string;
  legs: Leg[];
  arrive: number;
  p: number;
  summary: string;
}
export interface ScoreTerm {
  label: string;
  value: string;
  weight: number;
  points: number;
}
export interface RiskedPlan extends Plan {
  risk: RiskResult;
}
export interface ScoredPlan extends RiskedPlan {
  score: number;
  terms: ScoreTerm[];
  backups: Backup[];
}
export interface FilteredPlan {
  plan: Plan;
  p: number;
  code: 'late' | 'floor' | 'dominated' | 'surplus';
  reason: string;
}

export interface SearchQuery {
  city: CityId;
  fromId: string;
  toId: string;
  /** YYYY-MM-DD */
  date: string;
  /** Minutes after midnight. */
  deadline: number;
  weather: Weather;
}
export type ValidationCode =
  | 'DEADLINE_PAST'
  | 'DEADLINE_INVALID'
  | 'SAME_PLACE'
  | 'PLACE_NOT_FOUND'
  | 'PLACE_MISSING'
  | 'UNSUPPORTED_AREA'
  | 'WRONG_CITY';
export interface ValidationError {
  code: ValidationCode;
  field: 'from' | 'to' | 'deadline';
  message: string;
  suggestCity?: CityId;
}

export interface StageTrace {
  ms: number;
}
export interface SearchTrace {
  validation: StageTrace & { checks: { label: string; detail: string }[] };
  integration: StageTrace & { adapters: { name: string; timings: number; quotes: number }[] };
  construction: StageTrace & {
    windowOpens: number;
    searches: number;
    labelsSettled: number;
    autosBlocked: number;
    candidates: { id: string; title: string; profile: string; depart: number; arrive: number }[];
  };
  risk: StageTrace & { scores: { id: string; title: string; p: number; mainRisk: string }[] };
  fallback: StageTrace & { prepared: { planTitle: string; trigger: string; summary: string; p: number }[] };
}
export interface SearchResult {
  key: string;
  query: SearchQuery;
  origin: Point;
  dest: Point;
  /** Plans that survive filtering, in construction order. Ranking is applied per preference. */
  viable: ScoredPlan[];
  filtered: FilteredPlan[];
  alerts: ServiceAlert[];
  earliestReliable: number | null;
  trace: SearchTrace;
}

export type DisruptionType = 'trainDelay' | 'busBreakdown' | 'heavyRain' | 'roadJam' | 'metroSignal';
export interface Hold {
  legId: string;
  /** Moment the hold begins. Undefined: the vehicle is late to the boarding point. */
  at?: number;
  minutes: number;
}
export interface Disruption {
  id: string;
  type: DisruptionType;
  at: number;
  title: string;
  detail: string;
}
export interface FallbackOption {
  id: string;
  title: string;
  summary: string;
  /** New legs that replace everything after the kept ones. */
  legs: Leg[];
  /** When the first new leg can begin. */
  at: number;
  /** Number of current legs kept, counting a shortened one. */
  keepLegs: number;
  /** Set when the last kept leg is cut short. */
  cut: { leg: Leg; depart: number; move: number } | null;
  arrive: number;
  p: number;
  extraFare: number;
}
export interface JourneyEvent {
  at: number;
  text: string;
  kind: 'info' | 'delay' | 'change' | 'done';
}
export interface PendingDecision {
  title: string;
  detail: string;
  pBefore: number;
  pStay: number;
  stayArrive: number;
  options: FallbackOption[];
}
export interface Journey {
  id: string;
  planId: string;
  query: SearchQuery;
  originName: string;
  dest: Point;
  original: { title: string; legs: Leg[]; depart: number; arrive: number; p: number; fare: number };
  legs: Leg[];
  depart: number;
  weather: Weather;
  holds: Hold[];
  /** Pinned departure and moving time for legs cut short by a re-plan. */
  pinned: Record<string, { depart: number; move: number }>;
  /** Earliest start for legs added by a re-plan. */
  notBefore: Record<string, number>;
  disruptions: Disruption[];
  /** Observed delay on legs that were later replaced. */
  abandoned: { leg: Leg; delay: number }[];
  events: JourneyEvent[];
  flagged: string[];
  pending: PendingDecision | null;
  fallbacksUsed: number;
  rescued: boolean;
  revision: number;
  status: 'active' | 'arrived';
  tripId?: string;
}

export type Outcome = 'ontime' | 'saved' | 'late';
export interface TripLeg {
  corridor: string;
  corridorName: string;
  mode: Mode;
  label: string;
  hour: number;
  planned: number;
  delay: number;
  disrupted: boolean;
}
export interface TripRecord {
  id: string;
  city: CityId;
  date: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  deadline: number;
  depart: number;
  plannedArrive: number;
  actualArrive: number;
  outcome: Outcome;
  fare: number;
  legs: TripLeg[];
  changes: string[];
}
