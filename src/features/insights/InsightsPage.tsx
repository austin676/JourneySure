import { useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CorridorBars, DelayHeatmap, SaveGrid, Spark, WeekChart } from '@/components/ui/InsightChart';
import { Button, cx, Empty, ModeTag, percent, Segmented } from '@/components/ui/kit';
import { MODES, riskTone } from '@/components/ui/modes';
import { networks } from '@/data';
import { MODE_NAME } from '@/engine/construct';
import { buildInsights, ON_TIME_MIN } from '@/engine/insights';
import { addDays, duration, nowIST } from '@/engine/time';
import type { Mode } from '@/engine/types';
import { useStore } from '@/store';

type Range = '14' | '30' | 'all';
const isRange = (v: string | null): v is Range => v === '14' || v === '30' || v === 'all';

function Panel({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cx('min-w-0 bg-white p-6 md:p-8', className)}>
      <h2 className="text-lg font-medium">{title}</h2>
      {note && <p className="mb-4 max-w-[60ch] text-[13px] leading-5 text-soft">{note}</p>}
      {children}
    </section>
  );
}

export function InsightsPage() {
  const [params, setParams] = useSearchParams();
  const city = useStore((s) => s.city);
  const trips = useStore((s) => s.trips);
  const learned = useStore((s) => s.learned);
  const net = networks[city];
  const rangeParam = params.get('range');
  const range: Range = isRange(rangeParam) ? rangeParam : 'all';
  const modes = useMemo<Mode[]>(() => {
    const used = new Set(trips.filter((t) => t.city === city).flatMap((t) => t.legs.map((l) => l.mode)));
    return (['rail', 'metro', 'bus', 'taxi', 'auto', 'bike'] as Mode[]).filter((m) => used.has(m));
  }, [trips, city]);
  const modeParam = params.get('mode') as Mode | null;
  const mode: Mode | 'all' = modeParam && modes.includes(modeParam) ? modeParam : 'all';
  const data = useMemo(
    () => buildInsights(trips, { city, mode, since: range === 'all' ? null : addDays(nowIST().date, -Number(range)) }),
    [trips, city, mode, range],
  );
  const set = (key: string, value: string): void => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const corridors = useMemo(() => {
    // Corridor values are shared across cities in one map; a corridor belongs to this city if its trips do.
    const here = new Set(trips.filter((t) => t.city === city).flatMap((t) => t.legs.map((l) => l.corridor)));
    return Object.entries(learned).filter(([k, v]) => here.has(k) && (mode === 'all' || v.mode === mode)).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
  }, [trips, learned, city, mode]);

  return (
    <main className="mx-auto max-w-[1376px] px-4 pb-16 md:px-8">
      <header className="grid items-end gap-x-12 gap-y-6 py-8 md:grid-cols-[1fr_auto]">
        <div>
          <h1 className="text-[40px] leading-[44px] font-medium tracking-[-0.035em] text-balance">
            {data.trips ? <>You made <span className={cx('num tracking-[-0.06em]', riskTone(data.onTimeRate).textClass)}>{percent(data.onTimeRate)}</span> of your deadlines in {net.name}</> : `Insights for ${net.name}`}
          </h1>
          {data.trips > 0 && (
            <p className="mt-2 text-soft">
              {data.trips} trips. Half arrived with at least {duration(Math.max(0, data.medianSlack))} to spare.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-4">
          <Segmented<Range>
            label="Date range" size="sm" value={range} onChange={(v) => set('range', v)}
            options={[{ id: '14', label: '14 days' }, { id: '30', label: '30 days' }, { id: 'all', label: 'All' }]}
          />
          <div role="group" aria-label="Mode filter" className="inline-flex flex-wrap border border-ink bg-white">
            <button
              type="button"
              aria-pressed={mode === 'all'}
              onClick={() => set('mode', 'all')}
              className={cx(
                'h-8 px-2.5 text-[13px] whitespace-nowrap transition-colors duration-300 ease-damp',
                mode === 'all' ? 'bg-ink text-paper' : 'hover:bg-wash',
              )}
            >
              All modes
            </button>
            {modes.map((m) => {
              const ms = MODES[m];
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => set('mode', m)}
                  className={cx(
                    'flex h-8 items-center gap-1.5 border-l border-ink px-2.5 text-[13px] whitespace-nowrap transition-colors duration-300 ease-damp',
                    !active && 'hover:bg-wash',
                  )}
                  style={active ? { backgroundColor: ms.color, color: ms.tagText } : undefined}
                >
                  <span className="h-2.5 w-1" style={{ backgroundColor: active ? ms.tagText : ms.color }} aria-hidden="true" />
                  {MODE_NAME[m]}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {data.trips === 0 ? (
        <Empty title="No trips match these filters" body="Widen the dates or include every mode.">
          <Button onClick={() => setParams({ city }, { replace: true })}>Clear filters</Button>
          <Link to={`/plan?city=${city}`} className="inline-flex h-12 items-center underline underline-offset-4">Plan a journey</Link>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-px border border-ink bg-ink md:grid-cols-12">
          <Panel className="md:col-span-8" title="On time by week" note="Share of trips that met their deadline, with or without a fallback.">
            <WeekChart weeks={data.weeks} />
          </Panel>
          <Panel className="md:col-span-4" title="Fallbacks that saved a deadline">
            {data.threatened > 0 ? (
              <>
                <p className="mt-4 num text-[64px] leading-none tracking-[-0.06em]">
                  {data.saved}<span className="text-[28px] text-soft"> of {data.threatened}</span>
                </p>
                <p className="mt-3 mb-6 text-[13px] leading-5 text-soft">
                  Trips that were heading for a missed deadline. Filled squares switched route and still made it. Open squares arrived late.
                </p>
                <SaveGrid saved={data.saved} late={data.late} />
              </>
            ) : (
              <p className="mt-4 text-soft">No trip came close to missing its deadline in this period.</p>
            )}
          </Panel>

          <div className="flex min-w-0 flex-col gap-px bg-ink md:col-span-5">
          <Panel title="Reliability by corridor" note={`Share of runs within ${ON_TIME_MIN} minutes of plan. The small figure is the number of runs.`}>
            <CorridorBars rows={data.corridors} />
          </Panel>
            <Panel className="flex-1" title="Reliability by mode">
              <table className="mt-3 w-full border-y border-ink text-[13px]">
                <thead>
                  <tr className="border-b border-hair text-left text-soft">
                    <th className="py-2 font-normal">Mode</th>
                    <th className="py-2 text-right font-normal">Runs</th>
                    <th className="py-2 text-right font-normal">Average delay</th>
                    <th className="py-2 text-right font-normal">Within {ON_TIME_MIN} min</th>
                  </tr>
                </thead>
                <tbody>
                  {data.modes.map((m) => (
                    <tr key={m.mode} className="border-b border-hair last:border-b-0">
                      <td className="py-2"><ModeTag mode={m.mode} /></td>
                      <td className="text-right num">{m.runs}</td>
                      <td className="text-right num">{m.meanDelay.toFixed(1)} min</td>
                      <td className={cx('text-right font-medium num', riskTone(m.reliability).textClass)}>{percent(m.reliability)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
          <div className="flex min-w-0 flex-col gap-px bg-ink md:col-span-7">
            <Panel title="When delays happen" note="Average delay per leg, by weekday and the hour the leg starts.">
              <DelayHeatmap cells={data.heat} />
            </Panel>
          <Panel className="flex-1" title="Most disrupted" note="Corridors where a run was held, and how late those runs were.">
            {data.disruptedLegs.length ? (
              <table className="w-full border-y border-ink text-[13px]">
                <thead>
                  <tr className="border-b border-hair text-left text-soft">
                    <th className="py-2 font-normal">Corridor</th>
                    <th className="py-2 text-right font-normal">Held</th>
                    <th className="py-2 text-right font-normal">Average when held</th>
                  </tr>
                </thead>
                <tbody>
                  {data.disruptedLegs.map((r) => (
                    <tr key={r.key} className="border-b border-hair last:border-b-0">
                      <td className="py-2 pr-2">{r.label}</td>
                      <td className="text-right num whitespace-nowrap">{r.disrupted} of {r.trips}</td>
                      <td className="text-right num whitespace-nowrap">{r.meanHold.toFixed(1)} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-soft">Nothing was held in this period.</p>
            )}
          </Panel>
          </div>

          <Panel className="md:col-span-12" title="What your trips have taught the risk scores" note="Usual delay per corridor over all your trips. The newest trip counts for a quarter. New searches use these values.">
            <table className="w-full border-y border-ink text-[13px]">
              <thead>
                <tr className="border-b border-hair text-left text-soft">
                  <th className="py-2 font-normal">Corridor</th>
                  <th className="py-2 font-normal max-sm:hidden">Last 24 updates</th>
                  <th className="py-2 text-right font-normal">Trips</th>
                  <th className="py-2 text-right font-normal">Usual delay</th>
                </tr>
              </thead>
              <tbody>
                {corridors.map(([key, v]) => (
                  <tr key={key} className="border-b border-hair last:border-b-0">
                    <td className="py-2 pr-2">{v.name}</td>
                    <td className="max-sm:hidden"><Spark values={v.history} /></td>
                    <td className="text-right num">{v.n}</td>
                    <td className="text-right num whitespace-nowrap">{v.ema.toFixed(1)} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      )}
    </main>
  );
}
