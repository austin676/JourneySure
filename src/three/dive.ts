import * as THREE from 'three';
import { networks } from '@/data';
import type { CityId } from '@/engine/types';
import { DIVE_ROUTE, DIVE_SECONDS, LEVEL_OFF } from './diveTiming';
import { project } from './view';

/** Buildings keep this far back from the flown track, in km. */
export const DIVE_CLEARANCE = 0.32;

const EYE = 0.36;
const START_ALTITUDE = 104;
/** Where along the track each time gate stands. The last is the deadline. */
export const GATES = [0.2, 0.38, 0.56, 0.74, 0.93];
/** Altitudes of the drawing frames the camera falls through. */
export const SHEETS = [66, 38, 20, 9];

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface DivePose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  roll: number;
  fov: number;
}
export interface DivePath {
  track: THREE.CatmullRomCurve3;
  /** Ground point the city rises around. */
  core: THREE.Vector3;
  pose: (p: number, out: DivePose) => DivePose;
}
export const newPose = (): DivePose => ({ position: new THREE.Vector3(), target: new THREE.Vector3(), roll: 0, fov: 30 });

/**
 * A fall that flattens out onto a rail line, then a run along it. Position and speed both match at
 * the join, so there is no visible change of hands between the two halves.
 */
export function buildDive(city: CityId): DivePath {
  const net = networks[city];
  const points = DIVE_ROUTE[city].stops.map((id) => {
    const { x, y } = project(city, net.stops[id]);
    return new THREE.Vector3(x, EYE, -y);
  });
  const track = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.2);
  const length = track.getLength();
  const heading = track.getTangentAt(0);
  const entry = track.getPointAt(0);

  const fallSeconds = DIVE_SECONDS * LEVEL_OFF;
  const runSeconds = DIVE_SECONDS - fallSeconds;
  const START_PACE = 0.78;
  const EASE_IN = 1.35;
  const entrySpeed = (length * START_PACE) / runSeconds;
  const reach = (entrySpeed * fallSeconds) / (3 * EASE_IN);

  const side = new THREE.Vector3(-heading.z, 0, heading.x);
  const p0 = entry.clone().addScaledVector(heading, -20).setY(START_ALTITUDE);
  const p1 = entry.clone().addScaledVector(heading, -16).addScaledVector(side, 5).setY(30);
  const p2 = entry.clone().addScaledVector(heading, -reach);
  const fall = new THREE.CubicBezierCurve3(p0, p1, p2, entry);
  const runLook = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const behind = new THREE.Vector3();

  const pose = (p: number, out: DivePose): DivePose => {
    const run = Math.max(0, (p - LEVEL_OFF) / (1 - LEVEL_OFF));
    const s = run * (START_PACE + (1 - START_PACE) * run);
    const lookAhead = Math.min(1, s + 1.1 / length);
    track.getPointAt(lookAhead, runLook);
    // Past the end of the line, keep looking straight on.
    const extra = Math.max(0, s + 1.1 / length - 1) * length;
    if (extra > 0) runLook.addScaledVector(track.getTangentAt(1, ahead), extra);
    runLook.y = EYE - 0.1;

    if (p < LEVEL_OFF) {
      const u = (p / LEVEL_OFF) ** EASE_IN;
      fall.getPoint(u, out.position);
      // Begin looking at the ground below the entry point and lift towards the horizon.
      out.target.copy(entry).setY(0).lerp(runLook, smooth(0.45, 1, u));
      out.roll = Math.sin(Math.PI * smooth(0.05, 1, u)) * 0.3;
    } else {
      track.getPointAt(Math.min(1, s), out.position);
      out.target.copy(runLook);
      // Lean into bends. Eased in from zero so the join stays level.
      track.getTangentAt(Math.max(0, s - 0.03), behind);
      track.getTangentAt(Math.min(1, s + 0.06), ahead);
      const bend = behind.x * ahead.z - behind.z * ahead.x;
      out.roll = -bend * 0.9 * smooth(0, 0.18, run);
    }
    out.fov = 34 + 34 * smooth(0.3, 0.68, p);
    return out;
  };
  return { track, core: entry.clone().setY(0), pose };
}

/** How far each part of the city has been drawn at a point in the dive. */
export const reveal = {
  lines: (p: number): number => smooth(0, 0.3, p),
  stops: (p: number): number => smooth(0.16, 0.36, p),
  blocks: (p: number): number => smooth(0.14, 0.6, p),
  vehicles: (p: number): number => smooth(0.3, 0.5, p),
  /** Lines slim down near the ground, where a map-width tube would look like a pipe. */
  slim: (p: number): number => (p < 1 ? smooth(0.34, 0.5, p) : 0),
};
