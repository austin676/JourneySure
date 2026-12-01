import { Link } from 'react-router-dom';
import { percent, signed } from '@/components/ui/kit';
import { arrivalClock, clock, duration, nextOccurrence } from '@/engine/time';
import type { Journey } from '@/engine/types';
import { runsOf } from '@/engine/simulate';
import { seasonalWeather } from '@/engine/pipeline';
import { useStore } from '@/store';
import { queryParams } from '@/store/url';

const link = 'inline-flex h-12 items-center border border-ink px-6 text-[15px] transition-colors duration-300 hover:bg-ink hover:text-white';

/** What happened, what changed along the way, and what the estimates learned from it. */
export function Summary({ journey }: { journey: Journey }) {
  const learning = useStore((s) => s.learning);
  const trip = useStore((s) => s.trips.find((x) => x.id === journey.tripId));
  const runs = runsOf(journey);
  const actual = runs[runs.length - 1].arrive;
  const planned = journey.original.arrive;
  const { deadline, city } = journey.query;
  const slack = deadline - actual;
  const changes = journey.events.filter((e) => e.kind === 'change');
  const fare = journey.legs.reduce((s, l) => s + l.fare, 0);
  const date = nextOccurrence(deadline);
  const again = `/results${queryParams({ ...journey.query, date, weather: seasonalWeather(city, date) })}`;
  const verdict = slack < 0 ? `${duration(Math.ceil(-slack))} late` : trip?.outcome === 'saved' ? `A fallback saved it, with ${duration(slack)} to spare` : `On time, with ${duration(slack)} to spare`;

  return (
    <section aria-label="Trip summary">
      <p className="eyebrow">Arrived at {journey.dest.name}</p>
      <h1 className="mt-1 text-[32px] leading-9 font-medium tracking-[-0.03em] text-balance">{verdict}</h1>
      <table className="mt-6 w-full border-y border-ink text-[14px]">
        <thead>
          <tr className="border-b border-hair text-left text-[13px] text-soft">
            <th className="py-2 font-normal"><span className="sr-only">Measure</span></th>
            <th className="py-2 text-right font-normal">Planned</th>
            <th className="py-2 text-right font-normal">Actual</th>
            <th className="py-2 text-right font-normal">Difference</th>
          </tr>
        </thead>
        <tbody className="num">
          <tr className="border-b border-hair">
            <th scope="row" className="py-2 text-left font-sans font-normal">Arrival</th>
            <td className="text-right">{clock(planned)}</td>
            <td className="text-right">{arrivalClock(actual, deadline)}</td>
            <td className="text-right">{signed(actual - planned, 0)} min</td>
          </tr>
          <tr className="border-b border-hair">
            <th scope="row" className="py-2 text-left font-sans font-normal">Door to door</th>
            <td className="text-right">{Math.round(planned - journey.original.depart)} min</td>
            <td className="text-right">{Math.round(actual - journey.depart)} min</td>
            <td className="text-right">{signed(actual - planned, 0)} min</td>
          </tr>
          <tr>
            <th scope="row" className="py-2 text-left font-sans font-normal">Fare</th>
            <td className="text-right">&#8377;{journey.original.fare}</td>
            <td className="text-right">&#8377;{fare}</td>
            <td className="text-right">{signed(fare - journey.original.fare, 0)}</td>
          </tr>
        </tbody>
      </table>

      <h2 className="mt-8 text-lg font-medium">What changed on the way</h2>
      {changes.length ? (
        <ul className="mt-2 grid gap-2 text-[13px]">
          {changes.map((e) => (
            <li key={e.at + e.text} className="grid grid-cols-[56px_1fr]"><span className="num text-soft">{clock(e.at)}</span>{e.text}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-soft">Nothing. You stayed on the original plan throughout.</p>
      )}

      {learning && learning.tripId === journey.tripId && (
        <div className="mt-8">
          <h2 className="text-lg font-medium">Learning updated</h2>
          <p className="max-w-[48ch] text-[13px] text-soft">
            {journey.original.title} would now score <span className="num text-ink">{percent(learning.pAfter, 1)}</span> for the same deadline. It was{' '}
            <span className="num text-ink">{percent(learning.pBefore, 1)}</span> before this trip.
          </p>
          <table className="mt-3 w-full border-y border-ink text-[13px]">
            <thead>
              <tr className="border-b border-hair text-left text-soft">
                <th className="py-2 font-normal">Corridor</th>
                <th className="py-2 text-right font-normal">This trip</th>
                <th className="py-2 text-right font-normal">Usual delay</th>
              </tr>
            </thead>
            <tbody>
              {learning.updates.map((u, i) => (
                <tr key={`${u.key}${i}`} className="border-b border-hair last:border-b-0">
                  <td className="py-2">{u.name} <span className="text-soft">({u.n} {u.n === 1 ? 'trip' : 'trips'})</span></td>
                  <td className="py-2 text-right num">{u.observed.toFixed(1)}</td>
                  <td className="py-2 text-right num">{u.before === null ? 'new' : u.before.toFixed(1)} &rarr; {u.after.toFixed(1)} min</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-8 flex flex-wrap gap-4">
        <Link to={again} className={link}>Plan it again</Link>
        <Link to={`/insights?city=${city}`} className={link}>Open Insights</Link>
      </div>
    </section>
  );
}
