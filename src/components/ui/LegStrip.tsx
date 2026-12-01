import { area, curveMonotoneX, line } from 'd3-shape';
import { useMemo } from 'react';
import { legLabel, MODE_NAME } from '@/engine/construct';
import { clock, duration } from '@/engine/time';
import type { Distribution, Leg } from '@/engine/types';
import { cx } from './kit';
import { MODES } from './modes';

export interface Axis {
  start: number;
  end: number;
}
export const axisX = (axis: Axis, t: number): number => ((t - axis.start) / (axis.end - axis.start)) * 100;

interface Props {
  legs: Leg[];
  axis: Axis;
  dist?: Distribution;
  active?: boolean;
  hoverLeg?: string | null;
  onHover?: (id: string | null) => void;
}

/**
 * One plan on a shared time axis. Each segment spans a leg, its width proportional to duration; a
 * pale lead-in shows waiting. The arrival distribution sits above the end and runs into the deadline rule.
 */
export function LegStrip({ legs, axis, dist, active, hoverLeg, onHover }: Props) {
  const curve = useMemo(() => {
    if (!dist) return null;
    const pts: [number, number][] = [];
    let peak = 0;
    // Two-minute bins read as one smooth shape at this size.
    for (let i = 0; i < dist.mass.length; i += 4) {
      const m = dist.mass.slice(i, i + 4).reduce((a, b) => a + b, 0);
      const t = dist.t0 + (i + 2) * dist.step;
      if (t > axis.end) break;
      if (m > 0.0008) pts.push([axisX(axis, t), m]);
      peak = Math.max(peak, m);
    }
    if (pts.length < 3) return null;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const all: [number, number][] = [[first[0] - 0.8, 0], ...pts, [Math.min(100, last[0] + 0.8), 0]];
    const y = (d: [number, number]): number => 26 - (d[1] / peak) * 24;
    return {
      fill: area<[number, number]>().x((d) => d[0]).y0(26).y1(y).curve(curveMonotoneX)(all) ?? '',
      stroke: line<[number, number]>().x((d) => d[0]).y(y).curve(curveMonotoneX)(all) ?? '',
    };
  }, [dist, axis]);

  return (
    <div className={cx('relative', dist ? 'h-[60px]' : 'h-7')}>
      {curve && (
        <svg className="absolute inset-x-0 top-0 h-[26px] w-full overflow-visible" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">
          <path d={curve.fill} fill="#0E1317" opacity={active ? 0.12 : 0.05} />
          <path d={curve.stroke} fill="none" stroke="#0E1317" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={active ? 1 : 0.45} />
        </svg>
      )}
      <ol className="absolute inset-x-0 bottom-0 h-7" onMouseLeave={() => onHover?.(null)}>
        {legs.map((leg) => {
          const m = MODES[leg.mode];
          const left = axisX(axis, leg.ready);
          const width = axisX(axis, leg.arrive) - left;
          const wait = leg.arrive > leg.ready ? ((leg.depart - leg.ready) / (leg.arrive - leg.ready)) * 100 : 0;
          const dim = hoverLeg && hoverLeg !== leg.id;
          const text = `${MODE_NAME[leg.mode]}${leg.lineCode ? ` ${leg.lineCode}` : ''}, ${leg.from.name} to ${leg.to.name}, ${clock(leg.depart)} to ${clock(leg.arrive)}, ${duration(leg.arrive - leg.depart)}`;
          return (
            <li
              key={leg.id}
              title={text}
              onMouseEnter={() => onHover?.(leg.id)}
              className={cx('absolute top-0 h-full transition-opacity duration-300 ease-damp', dim && 'opacity-30')}
              style={{ left: `${left}%`, width: `calc(${width}% - 1px)` }}
            >
              <span className="sr-only">{text}</span>
              {wait > 0 && <span aria-hidden="true" className="absolute top-[7px] left-0 h-[2px] bg-hair" style={{ width: `${wait}%` }} />}
              <svg aria-hidden="true" className="absolute top-[5px] h-1.5" style={{ left: `${wait}%`, width: `${100 - wait}%` }}>
                <line x1="0" y1="3" x2="100%" y2="3" stroke={m.color} strokeWidth={leg.mode === 'walk' ? 2 : 5} strokeDasharray={m.dash} />
              </svg>
              <span aria-hidden="true" className="absolute top-0 left-0 h-4 w-px bg-ink" />
              {width > 11 && leg.mode !== 'walk' && (
                <span aria-hidden="true" className="absolute top-[14px] max-w-full overflow-hidden pl-1 whitespace-nowrap num text-[10px] leading-[14px] text-soft" style={{ left: `${Math.min(wait, 40)}%` }}>
                  {legLabel(leg)}
                </span>
              )}
            </li>
          );
        })}
        <li aria-hidden="true" className="absolute top-0 h-4 w-px bg-ink" style={{ left: `${axisX(axis, legs[legs.length - 1].arrive)}%` }} />
      </ol>
    </div>
  );
}
