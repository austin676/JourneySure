/**
 * Opening dive, shared between the overlay (which owns the timing) and whichever renderer is on screen.
 * Plain mutable state, read every frame. Kept free of three.js so the 3D code stays in its own chunk.
 */
export const diveState = {
  /** 0..1 through the dive. Stays at 1 once it is over, so everything is fully drawn. */
  progress: 1,
  /** Set by the renderer once it has drawn a few frames. */
  ready: false,
  /** Camera height in km and position, for the readout. */
  altitude: 0,
  lat: 0,
  lon: 0,
  /** Pointer position, -1..1, for looking around. */
  px: 0,
  py: 0,
};

const KEY = 'journeysure.opening';
export function openingEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}
export function setOpeningEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    // Storage blocked: the choice lasts until the next load.
  }
}

let webgl: boolean | null = null;
export function canUseWebGL(): boolean {
  if (webgl === null) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      webgl = !!gl;
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
const MAP_KEY = 'journeysure.map';
export function prefersFlatMap(): boolean {
  try {
    return localStorage.getItem(MAP_KEY) === 'flat';
  } catch {
    return false;
  }
}
export function saveMapChoice(flat: boolean): void {
  try {
    localStorage.setItem(MAP_KEY, flat ? 'flat' : 'model');
  } catch {
    // Choice just isn't remembered.
  }
}
/** Whether the opening can use the 3D city. Otherwise it dives through the 2D network. */
export const divesIn3d = (): boolean => window.matchMedia('(min-width: 900px)').matches && canUseWebGL() && !prefersFlatMap();
