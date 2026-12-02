import { create, type StateCreator } from 'zustand';
import { seedHistory } from '@/engine/history';
import { learnFrom, type LearningUpdate } from '@/engine/learn';
import { contextFor, runSearch, searchKey, seasonalWeather } from '@/engine/pipeline';
import { probability } from '@/engine/risk';
import {
  acceptFallback, applySwap, declineFallback, inject, monitor, runsOf, startJourney, tripFrom, type SwapChoice,
} from '@/engine/simulate';
import { nextOccurrence, nowIST } from '@/engine/time';
import { diveState, openingEnabled } from '@/three/diveState';
import type {
  CityId, DisruptionType, Journey, Learned, Preference, ScoredPlan, SearchQuery, SearchResult, TripRecord, ValidationError, Weather,
} from '@/engine/types';

// ---- slices ---------------------------------------------------------------

interface CitySlice {
  city: CityId;
  setCity: (city: CityId) => void;
}

export interface Draft {
  fromId: string;
  toId: string;
  deadline: number;
  /** Null means the next time the deadline comes round. */
  date: string | null;
  /** Null means the seasonal outlook for the date. */
  weather: Weather | null;
}
export interface SavedPlace {
  city: CityId;
  placeId: string;
  label: string;
}
interface SearchSlice {
  drafts: Record<CityId, Draft>;
  preference: Preference;
  recents: Record<CityId, string[]>;
  saved: SavedPlace[];
  setDraft: (patch: Partial<Draft>) => void;
  setPreference: (p: Preference) => void;
  toggleSaved: (placeId: string, label: string) => void;
}

interface PlansSlice {
  result: SearchResult | null;
  errors: ValidationError[];
  /** Key plus learning version, so results refresh once history changes. */
  resultStamp: string;
  selectedPlan: string | null;
  hoverLeg: string | null;
  search: (q: SearchQuery) => void;
  selectPlan: (id: string | null) => void;
  setHoverLeg: (id: string | null) => void;
}

export interface LearningNote {
  tripId: string;
  updates: LearningUpdate[];
  pBefore: number;
  pAfter: number;
}
interface JourneySlice {
  journey: Journey | null;
  learning: LearningNote | null;
  begin: (plan: ScoredPlan, result: SearchResult) => void;
  disrupt: (type: DisruptionType) => void;
  accept: (optionId: string) => void;
  decline: () => void;
  swapLeg: (index: number, choice: SwapChoice) => void;
  endJourney: () => void;
}

interface ClockSlice {
  /** Trip clock, minutes after midnight. */
  t: number;
  playing: boolean;
  speed: 1 | 5 | 20;
  /** Time of day shown on the network map when no trip is open. */
  netT: number;
  netPlaying: boolean;
  setPlaying: (on: boolean) => void;
  setSpeed: (s: 1 | 5 | 20) => void;
  /** Moves the trip clock and lets the monitor react. */
  seek: (t: number) => void;
  setNetT: (t: number) => void;
  setNetPlaying: (on: boolean) => void;
}

export interface Routine {
  id: string;
  city: CityId;
  fromId: string;
  toId: string;
  deadline: number;
  /** 0 = Monday */
  days: number[];
  active: boolean;
}
interface TripsSlice {
  trips: TripRecord[];
  learned: Learned;
  learnedVersion: number;
  routines: Routine[];
  saveRoutine: (r: Routine) => void;
  removeRoutine: (id: string) => void;
}

export type SheetTheme = 'day' | 'night';

interface UiSlice {
  /** Opening: the dive, then the gate opening onto the page. Not saved, so it plays on every load. */
  intro: 'dive' | 'open' | 'done';
  paletteOpen: boolean;
  theme: SheetTheme;
  setIntro: (phase: UiSlice['intro']) => void;
  setPalette: (open: boolean) => void;
  setTheme: (theme: SheetTheme) => void;
}

export type Store = CitySlice & SearchSlice & PlansSlice & JourneySlice & ClockSlice & TripsSlice & UiSlice;
type Slice<T> = StateCreator<Store, [], [], T>;

const citySlice: Slice<CitySlice> = (set, get) => ({
  city: 'pune',
  setCity: (city) => {
    if (city !== get().city) set({ city, selectedPlan: null, hoverLeg: null });
  },
});

const searchSlice: Slice<SearchSlice> = (set) => ({
  drafts: {
    mumbai: { fromId: 'bandra', toId: '', deadline: 570, date: null, weather: null },
    pune: { fromId: 'kothrud', toId: '', deadline: 570, date: null, weather: null },
  },
  preference: 'fastest',
  recents: { mumbai: ['churchgate', 'bkc', 't2'], pune: ['hinjawadi', 'punestation', 'airport'] },
  saved: [
    { city: 'mumbai', placeId: 'bandra', label: 'Home' },
    { city: 'mumbai', placeId: 'churchgate', label: 'Work' },
    { city: 'pune', placeId: 'kothrud', label: 'Home' },
    { city: 'pune', placeId: 'hinjawadi', label: 'Work' },
  ],
  setDraft: (patch) => set((s) => ({ drafts: { ...s.drafts, [s.city]: { ...s.drafts[s.city], ...patch } } })),
  setPreference: (preference) => set({ preference }),
  toggleSaved: (placeId, label) =>
    set((s) => ({
      saved: s.saved.some((p) => p.city === s.city && p.placeId === placeId)
        ? s.saved.filter((p) => !(p.city === s.city && p.placeId === placeId))
        : [...s.saved, { city: s.city, placeId, label }],
    })),
});

const plansSlice: Slice<PlansSlice> = (set, get) => ({
  result: null,
  errors: [],
  resultStamp: '',
  selectedPlan: null,
  hoverLeg: null,
  search: (q) => {
    const stamp = `${searchKey(q)}#${get().learnedVersion}`;
    if (stamp === get().resultStamp) return;
    const out = runSearch(q, get().learned);
    if (!out.ok) {
      set({ errors: out.errors, result: null, resultStamp: stamp });
      return;
    }
    const recents = [q.toId, ...get().recents[q.city].filter((id) => id !== q.toId)].filter((id) => !id.startsWith('@')).slice(0, 5);
    set((s) => ({ result: out.result, errors: [], resultStamp: stamp, recents: { ...s.recents, [q.city]: recents } }));
  },
  selectPlan: (selectedPlan) => set({ selectedPlan, hoverLeg: null }),
  setHoverLeg: (hoverLeg) => set({ hoverLeg }),
});

const journeySlice: Slice<JourneySlice> = (set, get) => ({
  journey: null,
  learning: null,
  begin: (plan, result) => {
    const journey = startJourney(plan, result, get().learnedVersion);
    set({ journey, learning: null, t: plan.depart - 1, playing: true, speed: 5, selectedPlan: plan.id, hoverLeg: null });
  },
  disrupt: (type) => {
    const { journey, t, learned } = get();
    if (!journey) return;
    const next = inject(journey, type, t, learned);
    if (next !== journey) set({ journey: next, playing: false });
  },
  accept: (optionId) => {
    const { journey, t } = get();
    if (journey) set({ journey: acceptFallback(journey, optionId, t), playing: true });
  },
  decline: () => {
    const { journey, t } = get();
    if (journey) set({ journey: declineFallback(journey, t), playing: true });
  },
  swapLeg: (index, choice) => {
    const { journey, t } = get();
    if (journey) set({ journey: applySwap(journey, index, choice, t) });
  },
  endJourney: () => set({ journey: null, learning: null, playing: false }),
});

const clockSlice: Slice<ClockSlice> = (set, get) => ({
  t: 520,
  playing: false,
  speed: 5,
  netT: 520,
  netPlaying: true,
  setPlaying: (on) => {
    const j = get().journey;
    set({ playing: on && !!j && !j.pending && j.status === 'active' });
  },
  setSpeed: (speed) => set({ speed }),
  seek: (to) => {
    const { journey, learned, trips, learnedVersion } = get();
    if (!journey || journey.pending) return;
    const runs = runsOf(journey);
    const end = runs[runs.length - 1].arrive;
    const t = Math.min(Math.max(to, journey.depart - 1), end);
    if (journey.status === 'arrived') {
      set({ t, playing: false });
      return;
    }
    const seen = monitor(journey, t, learned);
    if (seen.pending) {
      set({ t, journey: seen, playing: false });
      return;
    }
    if (t < end) {
      set(seen === journey ? { t } : { t, journey: seen });
      return;
    }
    // Arrived: file the trip, fold it into the corridor estimates, and re-score the original plan.
    const trip = tripFrom(seen);
    const taught = learnFrom(learned, trip.legs);
    const { original, query } = seen;
    const score = (l: Learned): number => probability(original.legs, query.deadline, contextFor(query, l));
    set({
      t, playing: false, learned: taught.learned, learnedVersion: learnedVersion + 1,
      trips: [trip, ...trips.filter((x) => x.id !== trip.id)],
      learning: { tripId: trip.id, updates: taught.updates, pBefore: score(learned), pAfter: score(taught.learned) },
      journey: {
        ...seen, status: 'arrived', tripId: trip.id,
        events: [...seen.events, { at: end, kind: 'done', text: `Arrived at ${seen.dest.name}.` }],
      },
    });
  },
  setNetT: (netT) => set({ netT: ((netT % 1440) + 1440) % 1440 }),
  setNetPlaying: (netPlaying) => set({ netPlaying }),
});

const tripsSlice: Slice<TripsSlice> = (set) => ({
  trips: [],
  learned: {},
  learnedVersion: 0,
  routines: [
    { id: 'r-mum-am', city: 'mumbai', fromId: 'bandra', toId: 'churchgate', deadline: 570, days: [0, 1, 2, 3, 4], active: true },
    { id: 'r-mum-pm', city: 'mumbai', fromId: 'churchgate', toId: 'bandra', deadline: 1140, days: [0, 1, 2, 3, 4], active: true },
    { id: 'r-pnq-am', city: 'pune', fromId: 'kothrud', toId: 'hinjawadi', deadline: 570, days: [0, 1, 2, 3, 4], active: true },
    { id: 'r-pnq-pm', city: 'pune', fromId: 'hinjawadi', toId: 'kothrud', deadline: 1155, days: [0, 1, 2, 3, 4], active: false },
  ],
  saveRoutine: (r) =>
    set((s) => ({ routines: s.routines.some((x) => x.id === r.id) ? s.routines.map((x) => (x.id === r.id ? r : x)) : [...s.routines, r] })),
  removeRoutine: (id) => set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
});

function applyTheme(theme: SheetTheme): void {
  if (typeof document === 'undefined') return;
  if (theme === 'night') document.documentElement.dataset.theme = 'night';
  else delete document.documentElement.dataset.theme;
}

const uiSlice: Slice<UiSlice> = (set) => ({
  intro: 'done',
  paletteOpen: false,
  theme: 'day',
  setIntro: (intro) => set({ intro }),
  setPalette: (paletteOpen) => set({ paletteOpen }),
  setTheme: (theme) => {
    applyTheme(theme);
    set({ theme });
  },
});

export const useStore = create<Store>()((...a) => ({
  ...citySlice(...a),
  ...searchSlice(...a),
  ...plansSlice(...a),
  ...journeySlice(...a),
  ...clockSlice(...a),
  ...tripsSlice(...a),
  ...uiSlice(...a),
}));

// ---- persistence ----------------------------------------------------------

const STORAGE_KEY = 'journeysure.v2';
const KEEP = [
  'city', 'drafts', 'preference', 'recents', 'saved', 'journey', 'learning', 'trips', 'learned', 'learnedVersion', 'routines', 'theme',
] as const satisfies readonly (keyof Store)[];

function load(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as Partial<Store>;
      useStore.setState(Object.fromEntries(KEEP.filter((k) => k in stored).map((k) => [k, stored[k]])));
    }
  } catch {
    // Storage blocked or unreadable: start fresh for this visit.
  }
  const s = useStore.getState();
  applyTheme(s.theme);
  if (!s.trips.length) useStore.setState(seedHistory(nowIST().date));
  if (s.journey) {
    const end = runsOf(s.journey)[s.journey.legs.length - 1].arrive;
    if (s.journey.status === 'arrived') useStore.setState({ t: end });
  }
  // A shared link's city applies straight away, so the opening flies over the right one.
  const linked = new URLSearchParams(window.location.search).get('city');
  if (linked === 'mumbai' || linked === 'pune') useStore.setState({ city: linked });
  if (openingEnabled() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    diveState.progress = 0;
    useStore.setState({ intro: 'dive' });
  }
  // Open the network view at the current hour, or at the morning peak when services are asleep.
  const m = nowIST().minutes;
  useStore.setState({ netT: m > 345 && m < 1380 ? m : 520 });
}

/** Saved separately so a running clock never rewrites the trip history. */
const CLOCK_KEY = 'journeysure.clock';
function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the session still works, it just won't be remembered.
  }
}

if (typeof localStorage !== 'undefined') {
  load();
  const s = useStore.getState();
  if (s.journey?.status === 'active') {
    const t = Number(localStorage.getItem(CLOCK_KEY));
    useStore.setState({ t: Number.isFinite(t) && t > 0 ? t : s.journey.depart - 1 });
  }
  let timer = 0;
  const flush = (): void => {
    const now = useStore.getState();
    save(STORAGE_KEY, Object.fromEntries(KEEP.map((k) => [k, now[k]])));
    timer = 0;
  };
  useStore.subscribe((now, before) => {
    if (!timer && KEEP.some((k) => now[k] !== before[k])) timer = window.setTimeout(flush, 300);
  });
  flush();
  window.addEventListener('pagehide', () => {
    flush();
    save(CLOCK_KEY, useStore.getState().t);
  });
}

// ---- queries --------------------------------------------------------------

export function draftToQuery(city: CityId, d: Draft): SearchQuery {
  const date = d.date ?? (Number.isFinite(d.deadline) ? nextOccurrence(d.deadline) : nowIST().date);
  return { city, fromId: d.fromId, toId: d.toId, deadline: d.deadline, date, weather: d.weather ?? seasonalWeather(city, date) };
}
