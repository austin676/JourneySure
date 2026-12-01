import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx, DrawnLoader } from '@/components/ui/kit';
import { networks } from '@/data';
import type { LatLon } from '@/engine/types';
import FlatMap from './FlatMap';
import { control, frameOf, resetControl, type Hud, type RendererProps, type StageModel } from './view';

const Scene = lazy(() => import('./Scene'));

function canUseWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
/** Falls back to the flat sheet if the 3D renderer throws. */
class Guard extends Component<{ fallback: ReactNode; onFail: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(): void {
    this.props.onFail();
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const dms = (p: LatLon): string => `${p.lat.toFixed(4)}N ${p.lon.toFixed(4)}E`;
/** Rounds to a scale a draughtsman would write, e.g. 1:50,000. */
function niceScale(kmPerPixel: number): string {
  const raw = (kmPerPixel * 1e6) / 0.2646;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].reduce((a, b) => (Math.abs(b * mag - raw) < Math.abs(a * mag - raw) ? b : a));
  return `1:${Math.round(step * mag).toLocaleString('en-US')}`;
}

const MAP_KEY = 'journeysure.map';
const readMapChoice = (): string | null => {
  try {
    return localStorage.getItem(MAP_KEY);
  } catch {
    return null;
  }
};

interface Props {
  model: StageModel;
  sheet: string;
  onPick: (stopId: string) => void;
  className?: string;
  children?: ReactNode;
}

/** The drawing sheet: a map (3D model or flat plan) inside a frame with ticks, readouts and a title block. */
export function MapStage({ model, sheet, onPick, className, children }: Props) {
  const net = networks[model.city];
  const capable = useMemo(canUseWebGL, []);
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 900px)').matches);
  const [failed, setFailed] = useState(false);
  const [flatChoice, setFlatChoice] = useState(() => readMapChoice() === 'flat');
  const [plan, setPlan] = useState(false);
  const scale = useRef<HTMLSpanElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const can3d = capable && wide && !failed;
  const use3d = can3d && !flatChoice;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const on = (): void => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const frame = frameOf(model);
  const frameKey = [frame.x, frame.y, frame.w, frame.h].map((v) => v.toFixed(2)).join();
  useEffect(resetControl, [frameKey, model.city]);
  useEffect(() => {
    control.flat = plan;
  }, [plan]);

  const datum = dms(net.centre);
  const hud = useMemo<Hud>(
    () => ({
      scale: (k) => {
        if (scale.current) scale.current.textContent = niceScale(k);
      },
      cursor: (at) => {
        if (cursor.current) cursor.current.textContent = at ? dms(at) : datum;
      },
      stop: (hit) => {
        const el = tip.current;
        if (!el) return;
        el.style.opacity = hit ? '1' : '0';
        if (!hit) return;
        el.textContent = hit.name;
        const room = (root.current?.clientWidth ?? 0) - hit.x;
        el.style.transform = `translate(${hit.x + (room < 220 ? -12 : 14)}px, ${hit.y - 14}px)${room < 220 ? ' translateX(-100%)' : ''}`;
      },
    }),
    [datum],
  );

  // On the full-screen journey map nothing else scrolls, so the wheel can zoom. Elsewhere it needs Ctrl or Cmd.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      if (model.view !== 'journey' && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      control.zoom = Math.min(8, Math.max(0.35, control.zoom * Math.exp(-e.deltaY * 0.0015)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [model.view]);

  const zoom = (k: number): void => {
    control.zoom = Math.min(8, Math.max(0.35, control.zoom * k));
  };
  const props: RendererProps = { model, hud, onPick };
  const flat = <FlatMap {...props} />;
  const tool = 'h-8 min-w-8 border-l border-ink px-2 text-[13px] transition-colors duration-300 first:border-l-0 hover:bg-ink hover:text-white focus-visible:relative focus-visible:z-10';
  const ticks = Array.from({ length: 11 }, (_, i) => `${(i + 0.5) * (100 / 11)}%`);

  return (
    <section ref={root} aria-label="Map" className={cx('relative overflow-hidden bg-white', className)} data-renderer={use3d ? '3d' : '2d'}>
      <div className="absolute inset-0">
        {use3d ? (
          <Guard fallback={flat} onFail={() => setFailed(true)}>
            <Suspense fallback={<div className="grid h-full place-items-center bg-white"><DrawnLoader label={`Drawing ${net.name}`} /></div>}>
              <Scene {...props} onFail={() => setFailed(true)} />
            </Suspense>
          </Guard>
        ) : flat}
      </div>

      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <g stroke="#0E1317" strokeWidth="1">
          {ticks.map((x) => (
            <g key={x}>
              <line x1={x} x2={x} y1="0" y2="8" />
              <line x1={x} x2={x} y1="100%" y2="100%" transform="translate(0 -8)" />
              <line y1={x} y2={x} x1="0" x2="8" />
            </g>
          ))}
          <path d="M16 24 H32 M24 16 V32" />
        </g>
      </svg>

      <div ref={tip} className="pointer-events-none absolute top-0 left-0 z-10 border border-ink bg-white px-2 text-[13px] whitespace-nowrap opacity-0 transition-opacity duration-200" aria-hidden="true" />

      <p className="pointer-events-none absolute top-4 left-10 bg-white/90 px-1 num text-2xs max-sm:hidden">
        <span ref={cursor}>{datum}</span>
      </p>

      <div className="absolute top-4 right-4 z-10 flex gap-2">
        {can3d && (
          <div className="flex border border-ink bg-white" role="group" aria-label="Map type">
            {[['3D', false], ['2D', true]].map(([label, value]) => (
              <button
                key={String(label)} type="button" aria-pressed={flatChoice === value}
                className={cx(tool, 'num text-2xs', flatChoice === value && 'bg-ink text-white')}
                onClick={() => {
                  setFlatChoice(value as boolean);
                  try {
                    localStorage.setItem(MAP_KEY, value ? 'flat' : 'model');
                  } catch {
                    // Choice just isn't remembered.
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex border border-ink bg-white" role="group" aria-label="Map view">
          {use3d && (
            <button type="button" className={cx(tool, plan && 'bg-ink text-white')} aria-pressed={plan} onClick={() => setPlan(!plan)}>
              Top view
            </button>
          )}
          <button type="button" className={tool} aria-label="Zoom out" onClick={() => zoom(1 / 1.5)}>&minus;</button>
          <button type="button" className={tool} aria-label="Zoom in" onClick={() => zoom(1.5)}>+</button>
          <button type="button" className={tool} onClick={resetControl}>Fit</button>
        </div>
      </div>

      <dl className="pointer-events-none absolute right-0 bottom-0 z-10 grid w-[232px] grid-cols-[72px_1fr] border-t border-l border-ink bg-white num text-2xs max-md:hidden">
        {[['Sheet', `${net.sheet}-${sheet}`], ['Datum', datum]].map(([k, v]) => (
          <div key={k} className="col-span-2 grid grid-cols-subgrid border-b border-hair">
            <dt className="px-3 py-1 text-soft">{k}</dt>
            <dd className="border-l border-hair px-3 py-1">{v}</dd>
          </div>
        ))}
        <dt className="px-3 py-1 text-soft">Scale</dt>
        <dd className="border-l border-hair px-3 py-1"><span ref={scale}>1:50,000</span></dd>
      </dl>
      {children}
    </section>
  );
}
