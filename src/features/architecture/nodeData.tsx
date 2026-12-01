import type { ReactNode } from 'react';
import type { NodeId } from '@/components/ui/ArchitectureDiagram';
import { ModeTag, percent } from '@/components/ui/kit';
import { networks } from '@/data';
import { legLabel } from '@/engine/construct';
import { historyWeight } from '@/engine/risk';
import { buildInsights } from '@/engine/insights';
import { FLOOR, PREFERENCES, rank, WEIGHTS } from '@/engine/rank';
import { estimate, LATE_BY } from '@/engine/simulate';
import { clock, shortDate } from '@/engine/time';
import type { Journey, Learned, Preference, SearchResult, TripRecord } from '@/engine/types';

export interface NodeInfo {
  /** One short line for the diagram. */
  output: string;
  what: string;
  detail: ReactNode;
}

function Rows({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="w-full border-y border-ink text-[13px] leading-5">
      <thead>
        <tr className="border-b border-hair text-left text-soft">
          {head.map((h, i) => <th key={h} className={`py-2 font-normal ${i ? 'pl-4 text-right' : ''}`}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-hair last:border-b-0">
            {r.map((c, k) => <td key={k} className={`py-2 align-top ${k ? 'pl-4 text-right num' : ''}`}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Input {
  result: SearchResult;
  preference: Preference;
  journey: Journey | null;
  t: number;
  trips: TripRecord[];
  learned: Learned;
}

/** Reads each stage's real output for one search. Nothing here is written by hand. */
export function describeNodes({ result, preference, journey, t, trips, learned }: Input): Record<NodeId, NodeInfo> {
  const { query, trace, origin, dest, viable, filtered } = result;
  const net = networks[query.city];
  const pref = PREFERENCES.find((p) => p.id === preference)!;
  const ranked = rank(viable, preference);
  const top = ranked[0];
  const timings = trace.integration.adapters.reduce((s, a) => s + a.timings, 0);
  const quotes = trace.integration.adapters.reduce((s, a) => s + a.quotes, 0);
  const { scores } = trace.risk;
  const odds = scores.map((s) => s.p);
  const prepared = trace.fallback.prepared;
  const trip = journey && journey.query.city === query.city ? journey : null;
  const live = trip ? estimate(trip, t, learned) : null;
  const mine = trips.filter((x) => x.city === query.city);
  const insights = buildInsights(trips, { city: query.city, since: null, mode: 'all' });
  const corridors = [...new Set(viable.flatMap((p) => p.legs.filter((l) => l.mode !== 'walk').map((l) => l.corridor)))];
  const known = corridors.filter((c) => learned[c]);
  const weights = Object.entries(WEIGHTS[preference]).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
  const METRIC: Record<string, string> = { time: 'Door to door', fare: 'Fare', walk: 'Walking', changes: 'Changes', wait: 'Waiting', risk: 'Chance of being late' };
  const worst = insights.corridors[insights.corridors.length - 1];
  const ms = (v: number): string => `${v < 1 ? v.toFixed(2) : v.toFixed(0)} ms`;

  return {
    ui: {
      output: `Arrive by ${clock(query.deadline)}, ${pref.label.toLowerCase()}`,
      what: 'Takes a start, a destination, a deadline and a preference. Everything you see on the other pages is drawn from what the parts below return.',
      detail: <Rows head={['Input', 'Value']} rows={[['From', origin.name], ['To', dest.name], ['Arrive by', clock(query.deadline)], ['Day', shortDate(query.date)], ['Conditions', query.weather === 'heavy' ? 'heavy rain' : query.weather], ['Preference', pref.label]]} />,
    },
    api: {
      output: `${trace.validation.checks.length} checks passed`,
      what: 'Checks the request before any planning starts. A deadline in the past, two identical places, an unknown place or one outside the service area comes back as a typed error beside the field that caused it.',
      detail: <Rows head={['Check passed', 'Result']} rows={[...trace.validation.checks.map((c) => [c.label, c.detail]), ['Time taken', ms(trace.validation.ms)]]} />,
    },
    integration: {
      output: `${timings.toLocaleString('en-IN')} timings, ${quotes} fares`,
      what: 'Gives every provider the same four questions: timings, fare, alerts and app link. The planning engine never needs to know which provider it is talking to. Figures come from the timetable and fare rules held for each network.',
      detail: (
        <>
          <Rows head={['Adapter', 'Timings read', 'Fares quoted']} rows={trace.integration.adapters.map((a) => [a.name, a.timings.toLocaleString('en-IN'), a.quotes])} />
          {result.alerts.length > 0 && <ul className="mt-4 text-[13px] text-soft">{result.alerts.map((a) => <li key={a.text}>{a.text}</li>)}</ul>}
        </>
      ),
    },
    construction: {
      output: `${trace.construction.candidates.length} plans, ${trace.construction.searches} searches`,
      what: 'Searches over place and time together, so each wait and running time is the one you would meet at that moment. It repeats the search with different penalties to find plans that differ in kind, and leaves earlier until each one is dependable enough.',
      detail: (
        <>
          <p className="mb-4 text-[13px] text-soft">
            <span className="num">{trace.construction.labelsSettled.toLocaleString('en-IN')}</span> place-and-time states settled. Departures considered from <span className="num">{clock(trace.construction.windowOpens)}</span>.
            {trace.construction.autosBlocked > 0 && <> <span className="num">{trace.construction.autosBlocked.toLocaleString('en-IN')}</span> auto rides ruled out, because autos may not enter the island city.</>}
          </p>
          <Rows head={['Candidate', 'Leave', 'Arrive']} rows={trace.construction.candidates.map((c) => [<>{c.title}<span className="block text-soft">{c.profile}</span></>, clock(c.depart), clock(c.arrive)])} />
        </>
      ),
    },
    risk: {
      output: odds.length ? `${percent(Math.min(...odds))} to ${percent(Math.max(...odds))} on time` : 'No plans to score',
      what: 'Builds a delay curve for each leg from its mode, line, hour, weather, crowding and your own history. It combines the curves into one arrival curve, with missed connections included, and reads off the share that lands before the deadline.',
      detail: (
        <>
          <Rows head={['Plan', 'On time']} rows={scores.map((s) => [<>{s.title}<span className="block text-soft">{s.mainRisk}</span></>, percent(s.p, 1)])} />
          {top && <><h3 className="mt-6 mb-2 font-medium">What moves {top.title}</h3><Rows head={['Cause', 'Points']} rows={top.risk.factors.map((f) => [f.label, f.impact.toFixed(1).replace('-', '−')])} /></>}
        </>
      ),
    },
    ranking: {
      output: top ? `${viable.length} ranked, ${filtered.length} filtered` : `${filtered.length} filtered, none ranked`,
      what: `Removes plans that arrive after the deadline, fall below ${FLOOR * 100}% on time, or add nothing over a better plan. It scores the rest for your preference.`,
      detail: (
        <>
          <h3 className="mb-2 font-medium">Order for {pref.label.toLowerCase()}</h3>
          <Rows head={['Plan', 'Score']} rows={ranked.map((p, i) => [`${i + 1}. ${p.title}`, p.score.toFixed(0)])} />
          <p className="mt-2 text-[13px] text-soft">Weights: {weights.map(([k, w]) => `${METRIC[k].toLowerCase()} ${w}`).join(', ')}.</p>
          <h3 className="mt-6 mb-2 font-medium">Filtered out</h3>
          {filtered.length ? <Rows head={['Plan', 'On time']} rows={filtered.map((f) => [<>{f.plan.title}<span className="block text-soft">{f.reason}</span></>, percent(f.p)])} /> : <p className="text-soft">Nothing was removed.</p>}
        </>
      ),
    },
    fallback: {
      output: `${prepared.length} ${prepared.length === 1 ? 'backup' : 'backups'} prepared`,
      what: 'Finds the riskiest leg of each ranked plan and works out one or two ways round it before you leave. During a trip it plans again from where you are, avoiding the part that failed.',
      detail: prepared.length
        ? <Rows head={['Backup', 'On time']} rows={prepared.map((b) => [<>{b.trigger}<span className="block text-soft">For {b.planTitle}: {b.summary}</span></>, percent(b.p)])} />
        : <p className="text-soft">No ranked plans, so there was nothing to back up.</p>,
    },
    monitoring: {
      output: trip && live ? (trip.status === 'arrived' ? `Arrived ${clock(live.eta)}` : `${percent(live.p)} on time, ETA ${clock(live.eta)}`) : 'Ready, no trip running',
      what: `Follows the trip clock, compares each leg with the plan, and reports one that finishes ${LATE_BY} minutes or more behind. Each disruption updates the odds and asks the fallback engine for ways out.`,
      detail: trip && live ? (
        <>
          <Rows head={['Trip', 'Now']} rows={[['Destination', trip.dest.name], ['Expected arrival', clock(live.eta)], ['On time', percent(live.p, 1)], ['Disruptions seen', trip.disruptions.length], ['Route changes', trip.revision]]} />
          <h3 className="mt-6 mb-2 font-medium">Trip log</h3>
          <Rows head={['Event', 'Time']} rows={trip.events.map((e) => [e.text, clock(e.at)])} />
        </>
      ) : <p className="text-soft">No trip has been started in {net.name}. Begin one and its live state appears here.{top && <> {top.title} would be followed over {top.legs.length} legs.</>}</p>,
    },
    data: {
      output: `${known.length} of ${corridors.length} corridors known`,
      what: 'Files every finished trip and updates the usual delay for each corridor it used. The newest trip counts for a quarter. The risk engine reads these values on the next search.',
      detail: known.length ? (
        <Rows
          head={['Corridor in this search', 'Trips', 'Usual delay', 'Weight']}
          rows={known.map((c) => [<ModeTag key={c} mode={learned[c].mode} label={learned[c].name} className="max-w-full overflow-hidden" />, learned[c].n, `${learned[c].ema.toFixed(1)} min`, percent(historyWeight(learned[c].n))])}
        />
      ) : <p className="text-soft">None of these corridors has a recorded trip yet, so scores use the standard estimates. {mine.length} trips are on file for {net.name}.</p>,
    },
    insight: {
      output: `${insights.trips} trips, ${percent(insights.onTimeRate)} on time`,
      what: 'Adds up all recorded trips to show which corridors, hours and modes cause trouble, and how often a fallback saved a deadline.',
      detail: (
        <Rows
          head={['Pattern', 'Value']}
          rows={[
            ['Trips on file', insights.trips], ['Deadlines met', percent(insights.onTimeRate)], ['Saved by a fallback', insights.saved], ['Late', insights.late],
            ...(worst ? [['Least reliable corridor', `${worst.name}, ${percent(worst.reliability)}`]] : []),
            ...(top ? [['Riskiest leg of the top plan', legLabel(top.legs[top.risk.riskiestLeg])]] : []),
          ]}
        />
      ),
    },
  };
}
