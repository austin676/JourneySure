import { useMemo } from 'react';
import { useMatch } from 'react-router-dom';
import { networks } from '@/data';
import type { CityId, LatLon, Leg, Point } from '@/engine/types';
import { resolvePoint } from '@/engine/validate';
import { useStore } from '@/store';

// ---- projection: local kilometres, x east, y north ------------------------

const KM_LAT = 111.195;
export interface XY {
  x: number;
  y: number;
}
export function project(city: CityId, p: LatLon): XY {
  const c = networks[city].centre;
  return { x: (p.lon - c.lon) * KM_LAT * Math.cos((c.lat * Math.PI) / 180), y: (p.lat - c.lat) * KM_LAT };
}
export function unproject(city: CityId, p: XY): LatLon {
  const c = networks[city].centre;
  return { lat: c.lat + p.y / KM_LAT, lon: c.lon + p.x / (KM_LAT * Math.cos((c.lat * Math.PI) / 180)) };
}

/** Rounds a closed outline (Chaikin corner cutting), so the coast reads as surveyed rather than faceted. */
export function smoothRing(ring: [number, number][], passes = 2): [number, number][] {
  let pts = ring;
  for (let k = 0; k < passes; k++) {
    pts = pts.flatMap(([a, b], i): [number, number][] => {
      const [c, d] = pts[(i + 1) % pts.length];
      return [[a * 0.75 + c * 0.25, b * 0.75 + d * 0.25], [a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]];
    });
  }
  return pts;
}

// ---- what the stage shows -------------------------------------------------

export type StageView = 'hero' | 'plan' | 'journey';
export interface StageRoute {
  id: string;
  legs: Leg[];
  active: boolean;
}
export interface StageModel {
  city: CityId;
  view: StageView;
  routes: StageRoute[];
  focusLeg: Leg | null;
  origin: Point | null;
  dest: Point | null;
  /** True while a trip is on the map, so the trip clock drives vehicles and the traveller's dot. */
  live: boolean;
}

/** One source of truth for both the 3D scene and the flat sheet. */
export function useStageModel(): StageModel {
  const city = useStore((s) => s.city);
  const draft = useStore((s) => s.drafts[s.city]);
  const result = useStore((s) => s.result);
  const selected = useStore((s) => s.selectedPlan);
  const hoverLeg = useStore((s) => s.hoverLeg);
  const journey = useStore((s) => s.journey);
  const onResults = !!useMatch('/results');
  const leg = useMatch('/journey/:planId/leg/:legId');
  const legId = leg?.params.legId;

  return useMemo((): StageModel => {
    if (leg && journey && journey.query.city === city) {
      // Once arrived, pull back to show the whole trip unless an earlier leg is picked.
      const finished = journey.status === 'arrived' && legId === journey.legs[journey.legs.length - 1].id;
      const focusId = hoverLeg ?? (finished ? null : legId);
      return {
        city, view: 'journey', live: true,
        routes: [
          ...(journey.revision ? [{ id: 'original', legs: journey.original.legs, active: false }] : []),
          { id: `trip-${journey.revision}`, legs: journey.legs, active: true },
        ],
        focusLeg: journey.legs.find((l) => l.id === focusId) ?? null,
        origin: { ...journey.original.legs[0].from }, dest: journey.dest,
      };
    }
    if (onResults && result && result.query.city === city) {
      const active = result.viable.find((p) => p.id === selected) ?? result.viable[0];
      return {
        city, view: 'plan', live: false,
        routes: result.viable.map((p) => ({ id: p.id, legs: p.legs, active: p === active })),
        focusLeg: active?.legs.find((l) => l.id === hoverLeg) ?? null,
        origin: result.origin, dest: result.dest,
      };
    }
    return {
      city, view: 'hero', live: false, routes: [], focusLeg: null,
      origin: draft.fromId ? resolvePoint(city, draft.fromId) : null,
      dest: draft.toId ? resolvePoint(city, draft.toId) : null,
    };
    // `leg` is a new object every render; only its id and whether it exists matter.
  }, [city, draft, result, selected, hoverLeg, journey, onResults, legId, !!leg]);
}

/** Region the camera should settle on: centre and span in km. */
export interface Frame extends XY {
  w: number;
  h: number;
}
const HOME: Record<CityId, Frame> = {
  mumbai: { x: 0.5, y: -1, w: 24, h: 24 },
  pune: { x: -1.5, y: 1, w: 21, h: 19 },
};
function bounds(city: CityId, pts: LatLon[], pad: number, min: number): Frame {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    const { x, y } = project(city, p);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(min, (x1 - x0) * pad), h: Math.max(min, (y1 - y0) * pad) };
}
export function frameOf(m: StageModel): Frame {
  if (m.focusLeg) return bounds(m.city, m.focusLeg.path, 1.6, 2.2);
  const active = m.routes.find((r) => r.active);
  if (active) return bounds(m.city, active.legs.flatMap((l) => l.path), 1.35, 4);
  if (m.origin && m.dest) return bounds(m.city, [m.origin, m.dest], 1.8, 6);
  return HOME[m.city];
}

// ---- camera input shared by both renderers --------------------------------

/** Plain mutable state: read every frame, never triggers a React render. */
export const control = {
  zoom: 1,
  panX: 0,
  panY: 0,
  spin: 0,
  /** Straight-down view. */
  flat: false,
  /** 0..1 progress down the Plan page. */
  scroll: 0,
};
export function resetControl(): void {
  control.zoom = 1;
  control.panX = 0;
  control.panY = 0;
  control.spin = 0;
}
export const damp = (from: number, to: number, rate: number, dt: number): number => to + (from - to) * Math.exp(-rate * dt);
export const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Readouts on the drawing frame, written straight to the DOM. */
export interface Hud {
  scale: (kmPerPixel: number) => void;
  cursor: (at: LatLon | null) => void;
  stop: (hit: { name: string; x: number; y: number } | null) => void;
}
export interface RendererProps {
  model: StageModel;
  hud: Hud;
  onPick: (stopId: string) => void;
}
export const currentTime = (live: boolean): number => {
  const s = useStore.getState();
  return live ? s.t : s.netT;
};
