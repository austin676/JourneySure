import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, type PointerEvent } from 'react';
import { MODES } from '@/components/ui/modes';
import { networks } from '@/data';
import { vehiclesAt } from '@/engine/schedule';
import { positionAt } from '@/engine/simulate';
import type { CityId, LatLon } from '@/engine/types';
import { useStore } from '@/store';
import { control, currentTime, damp, frameOf, prefersReducedMotion, project, smoothRing, unproject, type RendererProps } from './view';

function pathOf(city: CityId, pts: LatLon[], close = false): string {
  return pts.map((p, i) => {
    const { x, y } = project(city, p);
    return `${i ? 'L' : 'M'}${x.toFixed(3)} ${(-y).toFixed(3)}`;
  }).join('') + (close ? 'Z' : '');
}
/** Zero-length segments with round caps and a non-scaling stroke draw as fixed-size dots. */
const dots = (city: CityId, pts: LatLon[]): string =>
  pts.map((p) => {
    const { x, y } = project(city, p);
    return `M${x.toFixed(3)} ${(-y).toFixed(3)}h0`;
  }).join('');
const ll = ([lat, lon]: [number, number]): LatLon => ({ lat, lon });

export default function FlatMap({ model, hud, onPick }: RendererProps) {
  const svg = useRef<SVGSVGElement>(null);
  const labels = useRef<SVGGElement>(null);
  const sea = useRef<SVGPathElement>(null);
  const vehicles = useRef<SVGPathElement>(null);
  const you = useRef<SVGGElement>(null);
  const cam = useRef({ x: 0, y: 0, span: 30, age: 0 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const { city, live } = model;
  const net = networks[city];
  const frame = useMemo(() => frameOf(model), [model]);
  const stops = useMemo(() => Object.values(net.stops), [net]);
  const target = useRef(frame);
  target.current = frame;

  useEffect(() => {
    cam.current.age = 0;
  }, [city]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let frameNo = 0;
    const still = prefersReducedMotion();
    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop);
      // The first frame can be stamped before this effect ran, so never step backwards.
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const el = svg.current;
      if (!el || document.hidden || el.clientHeight < 120) return;
      const box = { w: el.clientWidth, h: el.clientHeight };
      const f = target.current;
      const aspect = box.w / box.h;
      // `span` is the visible width in km.
      const span = Math.max(f.w, f.h * aspect) / control.zoom;
      const c = cam.current;
      // Fit straight away while the layout settles, then ease.
      const rate = still || c.age < 0.4 ? 1000 : 3.2;
      c.age += dt;
      c.x = damp(c.x, f.x + control.panX, rate, dt);
      c.y = damp(c.y, f.y + control.panY, rate, dt);
      c.span = damp(c.span, span, rate, dt);
      el.setAttribute('viewBox', `${c.x - c.span / 2} ${-c.y - c.span / aspect / 2} ${c.span} ${c.span / aspect}`);
      if (frameNo++ % 6 === 0) {
        hud.scale(c.span / box.w);
        // Place names and sea lines keep their size at every zoom.
        sea.current?.setAttribute('stroke-width', String(c.span / box.w));
        labels.current?.setAttribute('font-size', String((c.span / box.w) * 10));
        vehicles.current?.setAttribute('d', dots(city, vehiclesAt(net, currentTime(live))));
      }
      const { journey, t } = useStore.getState();
      if (you.current) {
        if (live && journey) {
          const p = project(city, positionAt(journey, t).at);
          const k = c.span / box.w;
          you.current.setAttribute('transform', `translate(${p.x} ${-p.y}) scale(${k})`);
          you.current.style.display = '';
        } else you.current.style.display = 'none';
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [city, net, live, hud]);

  const locate = (e: PointerEvent): { at: LatLon; x: number; y: number; perPx: number } => {
    const r = svg.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const perPx = cam.current.span / r.width;
    return { x, y, perPx, at: unproject(city, { x: cam.current.x + (x - r.width / 2) * perPx, y: cam.current.y - (y - r.height / 2) * perPx }) };
  };
  const nearest = (e: PointerEvent): { id: string; name: string } | null => {
    const { at, perPx } = locate(e);
    const here = project(city, at);
    let best = null;
    let d = 10 * perPx;
    for (const s of stops) {
      const p = project(city, s);
      const ds = Math.hypot(p.x - here.x, p.y - here.y);
      if (ds < d) {
        d = ds;
        best = s;
      }
    }
    return best;
  };

  const stroke = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none', strokeLinejoin: 'round' as const };
  const faded = model.routes.length > 0;

  return (
    <svg
      ref={svg}
      className="h-full w-full cursor-crosshair touch-none bg-white"
      role="img"
      aria-label={`Map of ${net.name}: rail, metro and bus lines${faded ? ' with your route' : ''}`}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) {
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (d.moved || Math.hypot(dx, dy) > 4) {
            const k = cam.current.span / svg.current!.clientWidth;
            control.panX -= dx * k;
            control.panY += dy * k;
            drag.current = { x: e.clientX, y: e.clientY, moved: true };
          }
        }
        const { at, x, y } = locate(e);
        hud.cursor(at);
        const s = nearest(e);
        hud.stop(s ? { name: s.name, x, y } : null);
      }}
      onPointerUp={(e) => {
        const moved = drag.current?.moved;
        drag.current = null;
        const s = moved ? null : nearest(e);
        if (s) onPick(s.id);
      }}
      onPointerLeave={() => {
        hud.cursor(null);
        hud.stop(null);
      }}
    >
      <defs>
        <pattern id="sea" width="1" height="0.5" patternUnits="userSpaceOnUse">
          <path ref={sea} d="M0 0.25H1" stroke="var(--color-ink)" strokeWidth="0.012" opacity="0.22" />
        </pattern>
      </defs>
      {net.geo.land.length > 0 && (
        <>
          <rect x="-80" y="-80" width="160" height="160" fill="url(#sea)" />
          {net.geo.land.map((poly, i) => (
            <path key={i} d={pathOf(city, smoothRing(poly).map(ll), true)} {...stroke} fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth={1.25} />
          ))}
        </>
      )}
      {net.geo.rivers.map((r, i) => (
        <g key={i}>
          <path d={pathOf(city, r.map(ll))} {...stroke} stroke="var(--color-ink)" strokeWidth={6} opacity={0.5} />
          <path d={pathOf(city, r.map(ll))} {...stroke} stroke="var(--color-paper)" strokeWidth={4.5} />
        </g>
      ))}
      {net.geo.roads.map((r) => (
        <path key={r.name} d={pathOf(city, r.path.map(ll))} {...stroke} stroke="var(--color-ink)" strokeWidth={1} opacity={0.25} />
      ))}
      <g ref={labels} fontSize="0.4">
        {net.geo.labels.map((l) => {
          const p = project(city, ll(l.at));
          return (
            <text key={l.text} x={p.x} y={-p.y} textAnchor="middle" fill="var(--color-soft)" className="num" style={{ letterSpacing: '0.12em' }}>
              {l.text}
            </text>
          );
        })}
      </g>
      <g opacity={faded ? 0.28 : 1} style={{ transition: 'opacity .6s' }}>
        {net.lines.map((l) => (
          <path
            key={l.id} d={pathOf(city, l.track.map((s) => net.stops[s]))} {...stroke}
            stroke={faded ? 'var(--color-ink)' : MODES[l.mode].color}
            strokeWidth={l.mode === 'bus' ? 1 : 2} strokeDasharray={l.mode === 'bus' ? '5 3' : undefined}
          />
        ))}
        <path d={dots(city, stops)} {...stroke} stroke="var(--color-ink)" strokeWidth={5} strokeLinecap="round" />
        <path d={dots(city, stops)} {...stroke} stroke="var(--color-paper)" strokeWidth={3} strokeLinecap="round" />
      </g>
      <path ref={vehicles} {...stroke} stroke="var(--color-ink)" strokeWidth={3.5} strokeLinecap="square" opacity={faded ? 0.35 : 0.9} />

      {[...model.routes].sort((a, b) => Number(a.active) - Number(b.active)).map((r) => (
        <g key={`${r.id}-${r.active}`}>
          {r.active && <path d={pathOf(city, r.legs.flatMap((l) => l.path))} {...stroke} stroke="var(--color-paper)" strokeWidth={8} opacity={0.9} />}
          <motion.path
            d={pathOf(city, r.legs.flatMap((l) => l.path))} {...stroke}
            stroke={r.active ? 'var(--color-deadline)' : '#9AA3AA'} strokeWidth={r.active ? 3.5 : 2}
            initial={{ opacity: r.active ? 0 : 1 }} animate={{ opacity: r.active && model.focusLeg ? 0.45 : 1 }} transition={{ duration: 0.6 }}
          />
          {r.active && <path d={dots(city, r.legs.slice(1).map((l) => l.from))} {...stroke} stroke="var(--color-ink)" strokeWidth={8} strokeLinecap="round" />}
          {r.active && <path d={dots(city, r.legs.slice(1).map((l) => l.from))} {...stroke} stroke="var(--color-paper)" strokeWidth={5} strokeLinecap="round" />}
        </g>
      ))}
      {model.focusLeg && <path d={pathOf(city, model.focusLeg.path)} {...stroke} stroke="var(--color-deadline)" strokeWidth={5} />}
      {model.origin && <path d={dots(city, [model.origin])} {...stroke} stroke="var(--color-ink)" strokeWidth={11} strokeLinecap="round" />}
      {model.origin && <path d={dots(city, [model.origin])} {...stroke} stroke="var(--color-paper)" strokeWidth={6} strokeLinecap="round" />}
      {model.dest && <path d={dots(city, [model.dest])} {...stroke} stroke="var(--color-ink)" strokeWidth={11} strokeLinecap="square" />}
      <g ref={you} style={{ display: 'none' }}>
        <circle r="13" fill="none" stroke="var(--color-deadline)" className="animate-now" />
        <circle r="6" fill="var(--color-deadline)" stroke="var(--color-paper)" strokeWidth="2" />
      </g>
    </svg>
  );
}
