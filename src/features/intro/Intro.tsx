import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef } from 'react';
import { EASE } from '@/components/ui/kit';
import { networks } from '@/data';
import { vehiclesAt } from '@/engine/schedule';
import { clock } from '@/engine/time';
import { useStore } from '@/store';
import { DIVE_ROUTE, DIVE_SECONDS, LEVEL_OFF } from '@/three/diveTiming';
import { diveState, divesIn3d } from '@/three/diveState';
import { FlatDive } from './FlatDive';

/** Give up if the 3D city has not appeared by then, or if the whole thing runs far too long. */
const LOAD_LIMIT_MS = 7000;
const RUN_LIMIT_MS = DIVE_SECONDS * 1000 * 1.8;
const MINUTES_SHOWN = 45;
const APERTURE_SECONDS = 1.15;

/**
 * Plays on every page load. Falls from above the city, flies a rail line through its time gates, and
 * goes through the deadline gate into the app. This overlay keeps time and draws the readouts; the
 * map stage underneath renders the flight.
 */
export function Intro() {
  const phase = useStore((s) => s.intro);
  if (phase === 'dive') return <Flight />;
  if (phase === 'open') return <Aperture />;
  return null;
}

function Flight() {
  const city = useStore((s) => s.city);
  const draftDeadline = useStore((s) => s.drafts[s.city].deadline);
  const deadline = Number.isFinite(draftDeadline) ? draftDeadline : 570;
  const setIntro = useStore((s) => s.setIntro);
  const in3d = useMemo(divesIn3d, []);
  const dialog = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);
  const altitude = useRef<HTMLElement>(null);
  const position = useRef<HTMLElement>(null);
  const time = useRef<HTMLElement>(null);

  const captions = useMemo(() => {
    const net = networks[city];
    const line = net.lines.find((l) => l.id === DIVE_ROUTE[city].line)!;
    const tracks = net.lines.filter((l) => l.mode !== 'bus').length;
    return [
      { from: 0, text: `${tracks} rail and metro lines` },
      { from: 0.2, text: `${Object.keys(net.stops).length} stations and stops` },
      { from: 0.37, text: `${vehiclesAt(net, deadline - 40).length} services moving at ${clock(deadline - 40)}` },
      { from: LEVEL_OFF, text: `Along the ${line.name}` },
      { from: 0.86, text: `Arrive by ${clock(deadline)}` },
    ];
  }, [city, deadline]);

  useEffect(() => {
    dialog.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setIntro('open');
    };
    const onMove = (e: PointerEvent): void => {
      diveState.px = (e.clientX / window.innerWidth) * 2 - 1;
      diveState.py = (e.clientY / window.innerHeight) * 2 - 1;
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', onMove);

    diveState.progress = 0;
    diveState.ready = !in3d;
    const opened = performance.now();
    let began = 0;
    let last = opened;
    let shown = -1;
    let raf = 0;
    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      if (!diveState.ready) {
        if (now - opened > LOAD_LIMIT_MS) setIntro('open');
        return;
      }
      if (!began) began = now;
      if (panel.current) panel.current.style.opacity = '1';
      const p = Math.min(1, diveState.progress + dt / DIVE_SECONDS);
      diveState.progress = p;
      if (veil.current) veil.current.style.opacity = String(Math.min(1, Math.max(0, (p - 0.95) / 0.045)));
      const i = captions.reduce((a, c, n) => (p >= c.from ? n : a), 0);
      if (i !== shown && caption.current) {
        shown = i;
        caption.current.textContent = captions[i].text;
        caption.current.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.22,0.8,0.24,1)' });
      }
      const a = diveState.altitude;
      if (altitude.current) altitude.current.textContent = a >= 1 ? `${a.toFixed(1)} km` : `${Math.round(a * 1000)} m`;
      if (position.current) position.current.textContent = `${diveState.lat.toFixed(4)}N ${diveState.lon.toFixed(4)}E`;
      if (time.current) time.current.textContent = clock(deadline - MINUTES_SHOWN * (1 - Math.min(1, p / 0.96)));
      if (p >= 1 || now - began > RUN_LIMIT_MS) setIntro('open');
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      diveState.progress = 1;
      root.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
    };
  }, [captions, deadline, in3d, setIntro]);

  return (
    <div ref={dialog} tabIndex={-1} className="fixed inset-0 z-[81] touch-none overflow-hidden outline-none focus-visible:shadow-none focus-visible:outline-none" role="dialog" aria-modal="true" aria-label={`Opening: a flight into ${networks[city].name}`}>
      {!in3d && <FlatDive city={city} />}
      <div ref={veil} className="absolute inset-0 bg-white opacity-0" aria-hidden="true" />
      <div ref={panel} className="absolute inset-0 opacity-0 transition-opacity duration-700" aria-hidden="true">
        <div className="absolute bottom-6 left-6 max-w-[calc(100vw-48px)] border border-ink bg-white px-5 py-4 md:bottom-8 md:left-8">
          <p className="text-[40px] leading-[44px] font-medium tracking-[-0.035em] max-sm:text-[28px] max-sm:leading-8">{networks[city].name}</p>
          <p ref={caption} className="mt-1 min-h-6 text-soft">{captions[0].text}</p>
        </div>
        <dl className="absolute right-8 bottom-8 grid w-[232px] grid-cols-[88px_1fr] border border-ink bg-white num text-2xs max-sm:hidden">
          {([['Altitude', altitude], ['Position', position], ['Time', time]] as const).map(([label, ref]) => (
            <div key={label} className="col-span-2 grid grid-cols-subgrid border-b border-hair last:border-b-0">
              <dt className="px-3 py-1 text-soft">{label}</dt>
              <dd ref={ref} className="border-l border-hair px-3 py-1" />
            </div>
          ))}
        </dl>
      </div>
      <p className="absolute top-6 left-6 flex items-center gap-2 bg-white px-2 py-1 md:left-8">
        <svg width="30" height="18" viewBox="0 0 30 18" aria-hidden="true">
          <path d="M0 14 H8 L15 5 H22" fill="none" stroke="#0E1317" strokeWidth="2" />
          <path d="M28 0 V18" stroke="#D6342C" strokeWidth="2" />
        </svg>
        <span className="text-[17px] font-semibold tracking-tight">JourneySure</span>
      </p>
      <button
        type="button" onClick={() => setIntro('open')}
        className="absolute top-6 right-6 border border-ink bg-white px-4 py-1 text-[14px] transition-colors duration-300 hover:bg-ink hover:text-white md:right-8"
      >
        Skip intro
      </button>
    </div>
  );
}

/** The deadline gate, opening from the middle of the screen onto the page behind it. */
function Aperture() {
  const setIntro = useStore((s) => s.setIntro);
  useEffect(() => {
    // Animations can be dropped in a hidden tab, so don't rely on the callback alone.
    const id = window.setTimeout(() => setIntro('done'), (APERTURE_SECONDS + 1) * 1000);
    return () => window.clearTimeout(id);
  }, [setIntro]);
  return (
    <div className="pointer-events-none fixed inset-0 z-[81] overflow-hidden" aria-hidden="true">
      <motion.div
        className="absolute border-2 border-now"
        // The spread paints solid paper around the opening; it is a mask, not a drop shadow.
        style={{ boxShadow: '0 0 0 200vmax #fff' }}
        initial={{ top: '44%', bottom: '44%', left: '47%', right: '47%' }}
        animate={{ top: '-4%', bottom: '-4%', left: '-4%', right: '-4%' }}
        // The short wait lets the map resize into its panel while it is still covered.
        transition={{ duration: APERTURE_SECONDS, delay: 0.18, ease: EASE }}
        onAnimationComplete={() => setIntro('done')}
      />
    </div>
  );
}
