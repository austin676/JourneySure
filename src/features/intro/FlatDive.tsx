import { useEffect, useMemo, useRef } from 'react';
import { MODES } from '@/components/ui/modes';
import { networks } from '@/data';
import type { CityId } from '@/engine/types';
import { diveState } from '@/three/diveState';
import { DIVE_ROUTE, LEVEL_OFF } from '@/three/diveTiming';
import { project, smoothRing, unproject } from '@/three/view';

const WIDE_KM = 80;
const CLOSE_KM = 1.1;
const FRAMES = 7;

/** The same opening for small screens and the 2D map: an accelerating zoom down to one rail line. */
export function FlatDive({ city }: { city: CityId }) {
  const svg = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);
  const frames = useRef<(SVGRectElement | null)[]>([]);
  const net = networks[city];

  const art = useMemo(() => {
    const xy = (p: { lat: number; lon: number }): string => {
      const { x, y } = project(city, p);
      return `${x.toFixed(3)} ${(-y).toFixed(3)}`;
    };
    return {
      land: net.geo.land.map((r) => `M${smoothRing(r).map(([lat, lon]) => xy({ lat, lon })).join('L')}Z`),
      rivers: net.geo.rivers.map((r) => `M${r.map(([lat, lon]) => xy({ lat, lon })).join('L')}`),
      tracks: net.lines.map((l) => ({ id: l.id, mode: l.mode, d: `M${l.track.map((s) => xy(net.stops[s])).join('L')}` })),
      stops: Object.values(net.stops).map((s) => `M${xy(s)}h0`).join(''),
      route: DIVE_ROUTE[city].stops.map((s) => project(city, net.stops[s])),
    };
  }, [city, net]);

  useEffect(() => {
    let raf = 0;
    const loop = (): void => {
      raf = requestAnimationFrame(loop);
      const el = svg.current;
      if (!el?.clientWidth) return;
      const p = diveState.progress;
      const fall = Math.min(1, p / LEVEL_OFF);
      const eased = fall * fall * (3 - 2 * fall);
      const run = Math.max(0, (p - LEVEL_OFF) / (1 - LEVEL_OFF));
      const span = WIDE_KM * (CLOSE_KM * 2.4 / WIDE_KM) ** eased * (1 / 2.4) ** run;
      // Along the route at an even pace, by stop.
      const route = art.route;
      const f = run * run * (3 - 2 * run) * (route.length - 1);
      const i = Math.min(route.length - 2, Math.floor(f));
      const k = f - i;
      const x = (route[i].x + (route[i + 1].x - route[i].x) * k) * eased;
      const y = (route[i].y + (route[i + 1].y - route[i].y) * k) * eased;
      const h = (span * el.clientHeight) / el.clientWidth;
      el.setAttribute('viewBox', `${x - span / 2} ${-y - h / 2} ${span} ${h}`);
      // Kilometres per pixel: holds lines at pen width. A non-scaling stroke would break the draw-on dash.
      lines.current?.style.setProperty('--pen', String((span / el.clientWidth) * (1 + run)));
      lines.current?.style.setProperty('stroke-dashoffset', String(1 - Math.min(1, p / 0.28)));
      // Drawing frames rush outwards past the viewer, one after another.
      frames.current.forEach((r, n) => {
        if (!r) return;
        const depth = (n / FRAMES + p * 2.6) % 1;
        const size = span * 0.06 * 34 ** depth;
        r.setAttribute('x', String(x - size / 2));
        r.setAttribute('y', String(-y - (size * h) / span / 2));
        r.setAttribute('width', String(size));
        r.setAttribute('height', String((size * h) / span));
        r.setAttribute('opacity', String(Math.sin(Math.PI * depth) * 0.45));
      });
      const here = unproject(city, { x, y });
      diveState.altitude = span * 1.2;
      diveState.lat = here.lat;
      diveState.lon = here.lon;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [art, city]);

  const pen = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
  return (
    <svg ref={svg} className="absolute inset-0 h-full w-full bg-white" aria-hidden="true">
      {art.land.map((d, i) => <path key={i} d={d} {...pen} stroke="#0E1317" strokeWidth={1.25} />)}
      {art.rivers.map((d, i) => <path key={i} d={d} {...pen} stroke="#7D8790" strokeWidth={4} />)}
      <g ref={lines} style={{ strokeDasharray: 1, strokeDashoffset: 1 }}>
        {art.tracks.map((t) => (
          <path key={t.id} d={t.d} pathLength={1} fill="none" strokeLinejoin="round" stroke={MODES[t.mode].color} style={{ strokeWidth: `calc(var(--pen) * ${t.mode === 'bus' ? 1 : 2}px)` }} />
        ))}
      </g>
      <path d={art.stops} {...pen} stroke="#0E1317" strokeWidth={6} strokeLinecap="round" />
      {Array.from({ length: FRAMES }, (_, n) => (
        <rect
          key={n} {...pen} stroke="#0E1317" strokeWidth={1}
          ref={(el) => {
            frames.current[n] = el;
          }}
        />
      ))}
    </svg>
  );
}
