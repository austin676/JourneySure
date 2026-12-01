import { scaleLinear, scalePoint } from 'd3-scale';
import { line } from 'd3-shape';
import { useState } from 'react';
import type { CorridorRow, HeatCell, WeekPoint } from '@/engine/insights';
import { shortDate, WEEKDAYS } from '@/engine/time';
import { cx, ModeTag, percent } from './kit';

/** Weekly on-time rate. The lowest week is the one red mark. */
export function WeekChart({ weeks }: { weeks: WeekPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 760;
  const H = 240;
  const x = scalePoint<string>().domain(weeks.map((w) => w.week)).range([48, W - 24]).padding(weeks.length === 1 ? 0.5 : 0);
  const low = Math.min(...weeks.map((w) => w.onTime));
  const floor = Math.max(0, Math.floor((low - 0.05) * 5) / 5);
  const y = scaleLinear().domain([floor, 1]).range([H - 36, 20]);
  const px = (w: WeekPoint): number => x(w.week) ?? 0;
  const worst = low < 1 ? weeks.findIndex((w) => w.onTime === low) : -1;
  const shown = hover ?? worst;
  const gap = weeks.length > 1 ? px(weeks[1]) - px(weeks[0]) : 120;
  const path = line<WeekPoint>().x(px).y((w) => y(w.onTime))(weeks) ?? '';
  const tip = weeks[shown];
  return (
    <div className="overflow-x-auto">
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[600px]" role="img" aria-label={`On-time rate by week, ${weeks.length} weeks`} onMouseLeave={() => setHover(null)}>
      {y.ticks(4).map((v) => (
        <g key={v}>
          <line x1="48" x2={W - 24} y1={y(v)} y2={y(v)} stroke="#0E1317" opacity="0.1" />
          <text x="0" y={y(v) + 4} fontSize="11" className="num fill-soft">{percent(v)}</text>
        </g>
      ))}
      {weeks.map((w, i) =>
        i % Math.ceil(weeks.length / 6) === 0 ? (
          <text key={w.week} x={px(w)} y={H - 8} textAnchor="middle" fontSize="11" className="fill-soft">{shortDate(w.week).slice(4)}</text>
        ) : null,
      )}
      {tip && <line x1={px(tip)} x2={px(tip)} y1="20" y2={H - 36} stroke="#0E1317" opacity="0.35" />}
      <path d={path} fill="none" stroke="#0E1317" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {weeks.map((w, i) => (
        <circle key={w.week} cx={px(w)} cy={y(w.onTime)} r={i === shown ? 5 : 4} fill={i === worst ? '#D6342C' : '#0E1317'} stroke="#fff" strokeWidth="2" />
      ))}
      {tip && (
        <text x={W - 24} y={H - 46} textAnchor="end" fontSize="13" className="fill-ink" stroke="#fff" strokeWidth="6" paintOrder="stroke">
          Week of {shortDate(tip.week).slice(4)}: {percent(tip.onTime)} of {tip.trips} trips{shown === worst ? ', the lowest' : ''}
        </text>
      )}
      {weeks.map((w, i) => (
        <rect key={w.week} x={px(w) - gap / 2} y="0" width={gap} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
      ))}
    </svg>
    </div>
  );
}

/** Share of runs close to plan, per corridor. The weakest is red. */
export function CorridorBars({ rows }: { rows: CorridorRow[] }) {
  const worst = rows.length > 1 ? rows[rows.length - 1].corridor : null;
  return (
    <ul className="border-y border-ink">
      {rows.map((r) => (
        <li key={r.corridor} className="grid grid-cols-[1fr_52px] items-center gap-x-4 border-b border-hair py-2.5 last:border-b-0" title={`${r.trips} runs, ${r.meanDelay.toFixed(1)} min average delay`}>
          <span className="flex min-w-0 items-center gap-3">
            <ModeTag mode={r.mode} />
            <span className="truncate text-[13px]">{r.name.replace(/^(Taxi|Auto|Bike taxi), /, '')}</span>
          </span>
          <span className="text-right num text-[13px]">{percent(r.reliability)}</span>
          <span className="relative mt-1.5 h-1.5 bg-hair" aria-hidden="true">
            <span className={cx('absolute inset-y-0 left-0', r.corridor === worst ? 'bg-now' : 'bg-ink')} style={{ width: `${r.reliability * 100}%` }} />
          </span>
          <span className="mt-1 text-right num text-2xs text-soft">{r.trips}</span>
        </li>
      ))}
    </ul>
  );
}

const FIRST_HOUR = 5;
const LAST_HOUR = 22;
/** Average delay by weekday and departure hour. Darker is later; the worst slot is red. */
export function DelayHeatmap({ cells }: { cells: HeatCell[] }) {
  const [hover, setHover] = useState<HeatCell | null>(null);
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => FIRST_HOUR + i);
  // A slot needs a few runs before it can be called the worst.
  const solid = cells.filter((c) => c.n >= 3);
  const worst = (solid.length ? solid : cells).reduce<HeatCell | null>((a, c) => (!a || c.mean > a.mean ? c : a), null);
  const max = Math.max(1, worst?.mean ?? 0);
  const shown = hover ?? worst;
  const pad = (h: number): string => String(h).padStart(2, '0');
  const W = 24;
  const H = 26;
  return (
    <figure>
      <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${32 + hours.length * W} ${7 * H + 24}`} className="w-full min-w-[480px]" role="img" aria-label="Average delay by weekday and hour" onMouseLeave={() => setHover(null)}>
        {WEEKDAYS.map((d, i) => <text key={d} x="0" y={i * H + 17} fontSize="8.5" className="fill-soft">{d}</text>)}
        {hours.map((h, i) => (h % 3 === 0 ? <text key={h} x={32 + i * W + W / 2} y={7 * H + 14} textAnchor="middle" fontSize="8.5" className="num fill-soft">{pad(h)}</text> : null))}
        {WEEKDAYS.map((_, day) => hours.map((hour, i) => {
          const c = cells.find((x) => x.day === day && x.hour === hour);
          const top = !!c && c === worst;
          return (
            <rect
              key={`${day}-${hour}`} x={32 + i * W + 1} y={day * H + 1} width={W - 2} height={H - 2}
              fill={!c ? '#fff' : top ? '#D6342C' : '#0E1317'} fillOpacity={!c || top ? 1 : 0.1 + 0.75 * Math.min(1, c.mean / max)}
              stroke={c && c === shown ? '#0E1317' : '#E4E7E9'} strokeWidth={c && c === shown ? 1.5 : 1}
              onMouseEnter={() => setHover(c ?? null)}
            />
          );
        }))}
      </svg>
      </div>
      <figcaption className="mt-2 flex items-center justify-between gap-6 text-[13px]" aria-live="polite">
        <span>
          {shown && (
            <>
              {WEEKDAYS[shown.day]} <span className="num">{pad(shown.hour)}:00</span>: <span className="num">{shown.mean.toFixed(1)} min</span> over {shown.n} {shown.n === 1 ? 'run' : 'runs'}
              {shown === worst && <span className="text-soft">, the worst slot</span>}
            </>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-soft" aria-hidden="true">
          0
          {[0.1, 0.37, 0.63, 0.9].map((o) => <span key={o} className="h-3 w-4 bg-ink" style={{ opacity: o }} />)}
          <span className="num">{max.toFixed(0)} min</span>
        </span>
      </figcaption>
    </figure>
  );
}

/** One square per trip that came close to missing its deadline. */
export function SaveGrid({ saved, late }: { saved: number; late: number }) {
  return (
    <div className="flex flex-wrap gap-1" role="img" aria-label={`${saved} trips saved by a fallback, ${late} late`}>
      {Array.from({ length: saved + late }, (_, i) => <span key={i} className={cx('h-4 w-4 border border-ink', i < saved && 'bg-ink')} />)}
    </div>
  );
}

/** Moving-average trace for one corridor. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-[13px] text-soft">one trip</span>;
  const y = scaleLinear().domain([0, Math.max(1, ...values)]).range([22, 3]);
  const x = scaleLinear().domain([0, values.length - 1]).range([2, 92]);
  const d = line<number>().x((_, i) => x(i)).y((v) => y(v))(values) ?? '';
  return (
    <svg width="96" height="24" className="block" aria-hidden="true">
      <line x1="0" x2="96" y1="22.5" y2="22.5" stroke="#E4E7E9" />
      <path d={d} fill="none" stroke="#0E1317" strokeWidth="1.5" />
      <circle cx={92} cy={y(values[values.length - 1])} r="2.5" fill="#0E1317" />
    </svg>
  );
}
