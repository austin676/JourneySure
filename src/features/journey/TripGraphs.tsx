import { useMemo } from 'react';
import { MODES } from '@/components/ui/modes';
import type { LegRun } from '@/engine/simulate';
import { clock, duration } from '@/engine/time';
import type { Journey, Leg } from '@/engine/types';
import { useStore } from '@/store';

/** Live progress: legs as they are running, a red dot for now, and the slack left before the deadline. */
export function TripLine({ journey, runs, eta }: { journey: Journey; runs: LegRun[]; eta: number }) {
  const t = useStore((s) => s.t);
  const { deadline } = journey.query;
  const end = runs[runs.length - 1].arrive;
  const start = journey.depart;
  const stop = Math.max(deadline, end, eta) + Math.max(3, (Math.max(deadline, end) - start) * 0.07);
  const x = (m: number): number => ((m - start) / (stop - start)) * 400;
  const now = Math.min(Math.max(t, start), end);
  const a = Math.min(eta, deadline);
  const b = Math.max(eta, deadline);
  const gap = x(b) - x(a);
  return (
    <svg viewBox="0 -2 400 66" className="w-full overflow-visible" role="img" aria-label={`Expected at ${clock(eta)}, deadline ${clock(deadline)}`}>
      {runs.map((r, i) => {
        const m = MODES[journey.legs[i].mode];
        const thick = journey.legs[i].mode === 'walk' ? 2 : 5;
        return (
          <g key={r.legId}>
            <line x1={x(r.start)} x2={x(r.depart)} y1="24" y2="24" stroke="#C9CFD3" strokeWidth="1.5" />
            <line x1={x(r.depart)} x2={x(r.arrive)} y1="24" y2="24" stroke={m.color} strokeWidth={thick} strokeDasharray={m.dash} opacity={r.arrive <= now ? 1 : 0.45} />
            {r.holds.map((h) => <line key={h.at} x1={x(h.at)} x2={x(h.at + h.minutes)} y1="24" y2="24" stroke="#0E1317" strokeWidth="9" strokeDasharray="1 2" />)}
            <line x1={x(r.start)} x2={x(r.start)} y1="17" y2="31" stroke="#0E1317" />
          </g>
        );
      })}
      <line x1={x(deadline)} x2={x(deadline)} y1="6" y2="50" stroke="#0E1317" strokeWidth="2" />
      <path d={`M${x(a)} 40 V46 H${x(b)} V40`} fill="none" stroke="#0E1317" />
      {gap > 4 && <line x1={x(a)} x2={x(b)} y1="46" y2="46" stroke="#0E1317" strokeWidth={eta > deadline ? 3 : 1} />}
      <text x={x(deadline)} y="2" textAnchor="middle" fontSize="11" className="num fill-ink">{clock(deadline)}</text>
      <text x={Math.min(392, (x(a) + x(b)) / 2)} y="60" textAnchor={x(b) > 340 ? 'end' : 'middle'} fontSize="11" className="fill-soft">
        {eta <= deadline ? `${duration(deadline - Math.floor(eta))} slack` : `${duration(Math.max(1, Math.floor(eta) - deadline))} past deadline`}
      </text>
      <line x1={x(start)} x2={x(now)} y1="24" y2="24" stroke="#D6342C" strokeWidth="1.5" />
      <circle cx={x(now)} cy="24" r="6" fill="#D6342C" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

const W = 400;
const H = 168;
const PAD = { l: 8, r: 8, t: 14, b: 22 };

/**
 * String-line diagram, as railway timetables are drawn: time across, share of the journey up. Steep
 * lines are fast, flat lines are waits. Planned in grey, actual in black up to now.
 */
export function StringLine({ journey, runs }: { journey: Journey; runs: LegRun[] }) {
  const t = useStore((s) => Math.round(s.t * 4) / 4);
  const { deadline } = journey.query;
  const geometry = useMemo(() => {
    const t0 = journey.depart;
    const t1 = Math.max(deadline, runs[runs.length - 1].arrive, journey.original.arrive) + 3;
    const sum = (legs: Leg[]): number => legs.reduce((s, l) => s + l.distanceKm, 0) || 1;
    const X = (m: number): number => PAD.l + ((m - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
    const Y = (f: number): number => H - PAD.b - f * (H - PAD.t - PAD.b);
    const plannedTotal = sum(journey.original.legs);
    const planned: [number, number][] = [];
    let d = 0;
    for (const l of journey.original.legs) {
      planned.push([l.ready, d / plannedTotal], [l.depart, d / plannedTotal]);
      d += l.distanceKm;
      planned.push([l.arrive, d / plannedTotal]);
    }
    const actualTotal = sum(journey.legs);
    const actual: [number, number][] = [];
    d = 0;
    runs.forEach((r, i) => {
      const km = journey.legs[i].distanceKm;
      actual.push([r.start, d / actualTotal], [r.depart, d / actualTotal]);
      let moved = 0;
      let cursor = r.depart;
      for (const h of r.holds) {
        moved += h.at - cursor;
        const f = (d + km * (r.move ? moved / r.move : 1)) / actualTotal;
        actual.push([h.at, f], [h.at + h.minutes, f]);
        cursor = h.at + h.minutes;
      }
      d += km;
      actual.push([r.arrive, d / actualTotal]);
    });
    return { X, Y, planned, actual, t0, t1 };
  }, [journey, runs, deadline]);

  const { X, Y, planned, actual, t0, t1 } = geometry;
  const draw = (pts: [number, number][]): string => pts.map(([m, f], i) => `${i ? 'L' : 'M'}${X(m).toFixed(1)} ${Y(f).toFixed(1)}`).join('');
  const past: [number, number][] = [];
  for (let i = 0; i < actual.length; i++) {
    if (actual[i][0] <= t) {
      past.push(actual[i]);
      continue;
    }
    if (i) {
      const [m0, f0] = actual[i - 1];
      const [m1, f1] = actual[i];
      if (t > m0) past.push([t, f0 + ((f1 - f0) * (t - m0)) / Math.max(0.01, m1 - m0)]);
    }
    break;
  }
  const head = past[past.length - 1];
  const step = t1 - t0 > 100 ? 30 : t1 - t0 > 45 ? 15 : 10;
  const ticks: number[] = [];
  for (let m = Math.ceil(t0 / step) * step; m < t1; m += step) ticks.push(m);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Planned and actual progress over time">
        {ticks.map((m) => (
          <g key={m}>
            <line x1={X(m)} x2={X(m)} y1={PAD.t} y2={H - PAD.b} stroke="#0E1317" opacity="0.08" />
            {Math.abs(m - deadline) > step * 0.45 && <text x={X(m)} y={H - 6} textAnchor="middle" fontSize="10" className="num fill-soft">{clock(m)}</text>}
          </g>
        ))}
        {[0, 0.5, 1].map((f) => <line key={f} x1={PAD.l} x2={W - PAD.r} y1={Y(f)} y2={Y(f)} stroke="#0E1317" opacity={f === 0 ? 1 : 0.08} />)}
        <line x1={X(deadline)} x2={X(deadline)} y1="4" y2={H - PAD.b} stroke="#0E1317" strokeWidth="2" />
        <text x={X(deadline)} y={H - 6} textAnchor="middle" fontSize="10" className="num fill-ink">{clock(deadline)}</text>
        <path d={draw(planned)} fill="none" stroke="#A3ACB3" strokeWidth="2" strokeLinejoin="round" />
        {past.length > 1 && <path d={draw(past)} fill="none" stroke="#0E1317" strokeWidth="2" strokeLinejoin="round" />}
        {head && <circle cx={X(head[0])} cy={Y(head[1])} r="4.5" fill="#D6342C" stroke="#fff" strokeWidth="2" />}
      </svg>
      <figcaption className="mt-1 flex gap-6 text-[13px] text-soft">
        <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-[#A3ACB3]" />Planned</span>
        <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-ink" />Actual</span>
        <span className="ml-auto">Flat means waiting</span>
      </figcaption>
    </figure>
  );
}
