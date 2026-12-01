import { useMemo } from 'react';
import { networks } from '@/data';
import { fromName, legLabel, MODE_NAME, toName } from '@/engine/construct';
import { km } from '@/engine/geo';
import { adapters } from '@/engine/providers';
import type { LegRun } from '@/engine/simulate';
import { clock, duration } from '@/engine/time';
import type { CityId, LatLon, Leg } from '@/engine/types';
import { ModeTag } from './kit';

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function bearing(a: LatLon, b: LatLon): number {
  const x = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180);
  return (Math.atan2(x, b.lat - a.lat) * 180) / Math.PI;
}
/** Turn-by-turn steps read from the leg's own geometry. */
function walkSteps(leg: Leg): string[] {
  const parts: { heading: number; d: number }[] = [];
  for (let i = 1; i < leg.path.length; i++) parts.push({ heading: bearing(leg.path[i - 1], leg.path[i]), d: km(leg.path[i - 1], leg.path[i]) });
  const total = parts.reduce((s, p) => s + p.d, 0) || 1;
  const steps = parts.map((p, i) => {
    const metres = Math.max(10, Math.round(((p.d / total) * leg.walkMetres) / 10) * 10);
    if (i === 0) return `Head ${COMPASS[Math.round(((p.heading + 360) % 360) / 45) % 8]} for ${metres} m`;
    const turn = ((p.heading - parts[i - 1].heading + 540) % 360) - 180;
    return `${Math.abs(turn) < 20 ? 'Continue' : turn > 0 ? 'Turn right and continue' : 'Turn left and continue'} for ${metres} m`;
  });
  return [...steps, `Arrive at ${toName(leg)}`];
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[112px_1fr] gap-4 border-b border-hair py-2 last:border-b-0">
      <dt className="text-soft">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function LegDetail({ leg, run, city }: { leg: Leg; run: LegRun; city: CityId }) {
  const next = useMemo(() => {
    if (!leg.lineId) return [];
    const net = networks[city];
    const line = net.lines.find((l) => l.id === leg.lineId)!;
    return adapters[line.provider].getTimings({ net, line, dir: leg.dir!, idx: leg.fromIdx!, after: Math.min(leg.depart, run.start), count: 4 });
  }, [leg, run.start, city]);
  const steps = useMemo(() => (leg.mode === 'walk' ? walkSteps(leg) : []), [leg]);
  const late = run.depart - leg.depart;

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-medium">{leg.mode === 'walk' ? `Walk to ${toName(leg)}` : `${legLabel(leg)} to ${leg.to.name}`}</h2>
        <ModeTag mode={leg.mode} />
      </div>
      <dl className="mt-3 border-y border-ink text-[13px]">
        <Fact label={leg.lineId ? 'Board at' : 'Start from'}>{fromName(leg)}</Fact>
        {leg.lineId && (
          <>
            <Fact label={leg.mode === 'bus' ? 'Stop side' : 'Platform'}>
              <span className="num">{leg.platform}</span>, towards {leg.towards}
            </Fact>
            <Fact label="Vehicle"><span className="num">{leg.vehicleId}</span>, {leg.lineName}</Fact>
          </>
        )}
        <Fact label="Leaves">
          <span className="num">{clock(run.depart)}</span>
          {Math.abs(late) >= 1.5 && <span className="text-soft">, planned <span className="num">{clock(leg.depart)}</span></span>}
        </Fact>
        {next.length > 0 && (
          <Fact label="Departures">
            <span className="flex flex-wrap gap-x-3 num">{next.map((d) => <span key={d.run}>{clock(d.depart)}</span>)}</span>
          </Fact>
        )}
        {!leg.lineId && leg.mode !== 'walk' && <Fact label="Pickup">About <span className="num">{Math.round(leg.depart - leg.ready)} min</span> after booking</Fact>}
        <Fact label="Time and distance">
          <span className="num">{duration(run.arrive - run.depart)}, {leg.distanceKm < 1 ? `${Math.round(leg.distanceKm * 100) * 10} m` : `${leg.distanceKm.toFixed(1)} km`}</span>
        </Fact>
        {leg.mode !== 'walk' && (
          <Fact label="Fare">
            <span className="num">&#8377;{leg.fare}</span> with {adapters[leg.provider].name}
            {leg.quotes.length > 1 && (
              <span className="block text-soft">
                {leg.quotes.slice(1).map((q) => `${adapters[q.provider].name} ₹${q.amount}`).join(', ')}
              </span>
            )}
          </Fact>
        )}
        {leg.calls && leg.calls.length > 0 && <Fact label="Calls at">{leg.calls.map((c) => c.name).join(', ')}</Fact>}
      </dl>
      {steps.length > 0 && (
        <ol className="mt-4 grid gap-2 text-[13px]" aria-label={`${MODE_NAME.walk} directions`}>
          {steps.map((s, i) => (
            <li key={i} className="grid grid-cols-[24px_1fr]"><span className="num text-soft">{i + 1}</span>{s}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
