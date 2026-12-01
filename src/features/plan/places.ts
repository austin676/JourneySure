import Fuse, { type FuseResultMatch } from 'fuse.js';
import { networks } from '@/data';
import type { CityId } from '@/engine/types';

export interface PlaceOption {
  id: string;
  name: string;
  area: string;
  aliases: string[];
}
export interface PlaceHit {
  option: PlaceOption;
  /** Matched character ranges in the name. */
  ranges: [number, number][];
  /** Alias that matched, when the name did not. */
  via: string | null;
}

const KIND = { rail: 'Railway station', metro: 'Metro station', bus: 'Bus stop' } as const;
const cache = new Map<CityId, { all: PlaceOption[]; fuse: Fuse<PlaceOption> }>();

function indexOf(city: CityId): { all: PlaceOption[]; fuse: Fuse<PlaceOption> } {
  const hit = cache.get(city);
  if (hit) return hit;
  const net = networks[city];
  const taken = new Set(net.places.map((p) => p.name));
  const all: PlaceOption[] = [
    ...net.places.map(({ id, name, area, aliases }) => ({ id, name, area, aliases })),
    ...Object.values(net.stops).filter((s) => !taken.has(s.name)).map((s) => ({ id: s.id, name: s.name, area: KIND[s.mode], aliases: [] })),
  ];
  const made = {
    all,
    fuse: new Fuse(all, {
      keys: [{ name: 'name', weight: 0.65 }, { name: 'aliases', weight: 0.28 }, { name: 'area', weight: 0.07 }],
      includeMatches: true, threshold: 0.34, ignoreLocation: true, minMatchCharLength: 2,
    }),
  };
  cache.set(city, made);
  return made;
}

/** Long runs only, so stray single-letter matches are not highlighted. */
function rangesOf(match: FuseResultMatch | undefined): [number, number][] {
  if (!match) return [];
  const all = match.indices.map(([a, b]) => [a, b] as [number, number]);
  const long = all.filter(([a, b]) => b - a >= 1);
  return long.length ? long : all;
}

export function searchPlaces(city: CityId, text: string, limit = 7): PlaceHit[] {
  const t = text.trim();
  if (!t) return [];
  const lower = t.toLowerCase();
  const { all, fuse } = indexOf(city);
  const exact = all
    .filter((o) => o.name.toLowerCase().startsWith(lower))
    .map((option) => ({ option, ranges: [[0, t.length - 1]] as [number, number][], via: null }));
  const seen = new Set(exact.map((e) => e.option.id));
  const fuzzy = fuse.search(t, { limit: limit * 2 }).filter((r) => !seen.has(r.item.id)).map((r): PlaceHit => {
    const byName = r.matches?.find((m) => m.key === 'name');
    const byAlias = r.matches?.find((m) => m.key === 'aliases');
    const inName = r.item.name.toLowerCase().includes(lower);
    return { option: r.item, ranges: rangesOf(byName), via: !inName && byAlias?.value ? byAlias.value : null };
  });
  // Prefer an alias that starts with the query ("vt" should find CSMT first).
  fuzzy.sort((a, b) => Number(b.option.aliases.some((x) => x.startsWith(lower))) - Number(a.option.aliases.some((x) => x.startsWith(lower))));
  return [...exact, ...fuzzy].slice(0, limit);
}
