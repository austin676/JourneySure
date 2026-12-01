import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef } from 'react';
import { EASE } from '@/components/ui/kit';
import { networks } from '@/data';
import { useStore } from '@/store';
import { prefersReducedMotion, project } from '@/three/view';

const LENGTH_MS = 2600;

/** First visit only: the city's rail and metro lines draw in, then the deadline rule lands. */
export function Intro() {
  const seen = useStore((s) => s.introSeen);
  return <AnimatePresence>{!seen && <Drawing />}</AnimatePresence>;
}

function Drawing() {
  const city = useStore((s) => s.city);
  const finish = useStore((s) => s.finishIntro);
  const skip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    skip.current?.focus({ preventScroll: true });
    const id = window.setTimeout(finish, LENGTH_MS);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') finish();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('keydown', onKey);
    };
  }, [finish]);

  const { paths, box } = useMemo(() => {
    const net = networks[city];
    const all: { x: number; y: number }[] = [];
    const made = net.lines.filter((l) => l.mode !== 'bus').map((l) => ({
      id: l.id,
      d: l.stops.map((s, i) => {
        const p = project(city, net.stops[s]);
        all.push(p);
        return `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${(-p.y).toFixed(2)}`;
      }).join(''),
    }));
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => -p.y);
    const x = Math.min(...xs) - 2;
    const y = Math.min(...ys) - 2;
    return { paths: made, box: [x, y, Math.max(...xs) - x + 2, Math.max(...ys) - y + 2] };
  }, [city]);

  return (
    <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-white" role="dialog" aria-label="JourneySure" exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}>
      <svg viewBox={box.join(' ')} className="h-[72vh] w-[86vw]" aria-hidden="true">
        {paths.map((p, i) => (
          <motion.path
            key={p.id} d={p.d} fill="none" stroke="#0E1317" strokeWidth="1.5" vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.7, delay: i * 0.05, ease: EASE }}
          />
        ))}
        <motion.line
          x1={box[0] + box[2] - 0.5} x2={box[0] + box[2] - 0.5} y1={box[1]} stroke="#D6342C" strokeWidth="2" vectorEffect="non-scaling-stroke"
          initial={{ y2: box[1] }} animate={{ y2: box[1] + box[3] }} transition={{ duration: 0.8, delay: 1.4, ease: EASE }}
        />
      </svg>
      <p className="absolute bottom-8 left-8 text-[17px] font-semibold tracking-tight">JourneySure <span className="font-normal text-soft">{networks[city].name}</span></p>
      <button ref={skip} type="button" onClick={finish} className="absolute top-6 right-6 border border-ink bg-white px-4 py-1 text-[14px] transition-colors duration-300 hover:bg-ink hover:text-white">
        Skip intro
      </button>
    </motion.div>
  );
}
