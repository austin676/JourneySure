import type { CityId } from '@/engine/types';

/** Rail line each opening follows at street level, in flying order. */
export const DIVE_ROUTE: Record<CityId, { line: string; stops: string[] }> = {
  mumbai: { line: 'wr-sc', stops: ['ba', 'mm', 'mru', 'ddw', 'pbd', 'pl', 'mx', 'mmc', 'gtr', 'cyr'] },
  pune: { line: 'purple', stops: ['pudp', 'pubp', 'pukd', 'purh', 'pusj', 'pudc', 'pukp', 'pumd', 'pusw'] },
};
export const DIVE_SECONDS = 8.4;
/** Share of the running time spent falling; the rest is flown along the track. */
export const LEVEL_OFF = 0.54;
