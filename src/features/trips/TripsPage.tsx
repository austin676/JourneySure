import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, cx, Drawer, Empty, ModeTag, Segmented } from '@/components/ui/kit';
import { MODES } from '@/components/ui/modes';
import { PlaceSearch } from '@/components/ui/PlaceSearch';
import { networks } from '@/data';
import { seasonalWeather } from '@/engine/pipeline';
import { arrivalClock, clock, duration, nextOccurrence, parseClock, shortDate, WEEKDAYS } from '@/engine/time';
import type { CityId, Outcome, TripRecord, ValidationError } from '@/engine/types';
import { checkText, findPlace, resolvePoint } from '@/engine/validate';
import { useStore, type Routine } from '@/store';
import { queryParams } from '@/store/url';

const OUTCOME: Record<Outcome, string> = { ontime: 'On time', saved: 'Saved by fallback', late: 'Late' };
const PAGE = 20;

function dayText(days: number[]): string {
  const d = [...days].sort();
  const key = d.join('');
  if (key === '01234') return 'Mon-Fri';
  if (key === '0123456') return 'Every day';
  if (key === '56') return 'Sat and Sun';
  return d.map((i) => WEEKDAYS[i]).join(', ');
}

function OutcomeTag({ outcome }: { outcome: Outcome }) {
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center border px-2 font-medium text-[12px] whitespace-nowrap',
        outcome === 'ontime' && 'border-ok text-ok',
        outcome === 'saved' && 'border-warn bg-warn text-[#14181F]',
        outcome === 'late' && 'border-deadline text-deadline',
      )}
    >
      {OUTCOME[outcome]}
    </span>
  );
}

function TripRow({ trip }: { trip: TripRecord }) {
  const [open, setOpen] = useState(false);
  const slack = trip.deadline - trip.actualArrive;
  const date = nextOccurrence(trip.deadline);
  const again = `/results${queryParams({ city: trip.city, fromId: trip.fromId, toId: trip.toId, deadline: trip.deadline, date, weather: seasonalWeather(trip.city, date) })}`;
  const mainLeg = trip.legs.find((l) => l.mode !== 'walk') ?? trip.legs[0];
  const transitLegs = trip.legs.filter((l) => l.mode !== 'walk');
  return (
    <li className="border-b border-hair last:border-b-0" style={mainLeg ? { borderLeft: `3px solid ${MODES[mainLeg.mode].color}` } : undefined}>
      <button
        type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="trip-row"
        className="grid w-full grid-cols-[96px_1fr_auto] items-center gap-x-4 px-5 py-3 text-left transition-colors duration-300 hover:bg-wash max-sm:grid-cols-[1fr_auto]"
      >
        <span className="text-[13px] text-soft max-sm:col-span-2">{shortDate(trip.date)}</span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">{trip.fromName} to {trip.toName}</span>
            {transitLegs.slice(0, 3).map((l, i) => (
              <ModeTag key={i} mode={l.mode} label={l.label} />
            ))}
          </span>
          <span className="mt-0.5 block text-[13px] text-soft">
            by <span className="num">{clock(trip.deadline)}</span>, arrived <span className="num">{arrivalClock(trip.actualArrive, trip.deadline)}</span>,{' '}
            <span className={cx(trip.outcome === 'late' ? 'text-deadline' : trip.outcome === 'saved' ? 'text-warn' : 'text-ok')}>
              {slack >= 0 ? `${duration(slack)} to spare` : `${duration(Math.ceil(-slack))} late`}
            </span>
          </span>
        </span>
        <OutcomeTag outcome={trip.outcome} />
      </button>
      {open && (
        <div className="grid gap-4 px-6 pb-5 sm:pl-[136px]">
          <table className="w-full border-y border-ink text-[13px]">
            <thead className="sr-only"><tr><th>Leg</th><th>Planned</th><th>Delay</th></tr></thead>
            <tbody>
              {trip.legs.map((l, i) => (
                <tr key={i} className="border-b border-hair last:border-b-0">
                  <td className="py-2">
                    <span className="flex flex-wrap items-center gap-x-3"><ModeTag mode={l.mode} label={l.label} />{l.disrupted && <span className="text-soft">held</span>}</span>
                  </td>
                  <td className="text-right num text-soft">{duration(l.planned)}</td>
                  <td className="text-right num">+{l.delay.toFixed(1)} min</td>
                </tr>
              ))}
            </tbody>
          </table>
          {trip.changes.map((c) => <p key={c} className="text-[13px]">{c}</p>)}
          <p className="flex gap-6 text-[13px]">
            <Link to={again} className="underline underline-offset-4">Plan this again</Link>
            <span className="text-soft">Fare <span className="num">&#8377;{trip.fare}</span></span>
          </p>
        </div>
      )}
    </li>
  );
}

function RoutineForm({ city, initial, onDone }: { city: CityId; initial: Routine | null; onDone: () => void }) {
  const save = useStore((s) => s.saveRoutine);
  const remove = useStore((s) => s.removeRoutine);
  const [ids, setIds] = useState({ from: initial?.fromId ?? '', to: initial?.toId ?? '' });
  const [text, setText] = useState({ from: '', to: '' });
  const [by, setBy] = useState(initial ? clock(initial.deadline) : '09:30');
  const [days, setDays] = useState<number[]>(initial?.days ?? [0, 1, 2, 3, 4]);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [dayError, setDayError] = useState(false);
  const drop = (f: string): void => setErrors((e) => e.filter((x) => x.field !== f));
  const field = (f: 'from' | 'to') => ({
    field: f, city, value: ids[f], text: text[f], error: errors.find((e) => e.field === f),
    onSelect: (id: string): void => {
      setIds((x) => ({ ...x, [f]: id }));
      drop(f);
    },
    onText: (t: string): void => {
      setIds((x) => ({ ...x, [f]: '' }));
      setText((x) => ({ ...x, [f]: t }));
      drop(f);
    },
    onError: (e: ValidationError): void => setErrors((list) => [...list.filter((x) => x.field !== f), e]),
    onSwitchCity: onDone,
  });
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const found: ValidationError[] = [];
    const final = { ...ids };
    for (const f of ['from', 'to'] as const) {
      if (final[f]) continue;
      const bad = checkText(city, text[f], f);
      if (bad) found.push(bad);
      else final[f] = findPlace(city, text[f])!.id;
    }
    if (final.from && final.from === final.to) found.push({ code: 'SAME_PLACE', field: 'to', message: 'Start and destination are the same place. Change one of them.' });
    const deadline = parseClock(by);
    if (deadline === null) found.push({ code: 'DEADLINE_INVALID', field: 'deadline', message: 'Enter an arrival time between 00:00 and 23:59.' });
    setErrors(found);
    setDayError(!days.length);
    if (found.length || !days.length || deadline === null) return;
    save({ id: initial?.id ?? `r-${Date.now().toString(36)}`, city, fromId: final.from, toId: final.to, deadline, days: [...days].sort(), active: initial?.active ?? true });
    onDone();
  };
  const timeError = errors.find((e) => e.field === 'deadline');
  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <PlaceSearch label="From" {...field('from')} />
      <PlaceSearch label="To" {...field('to')} />
      <div>
        <label htmlFor="routine-by" className="eyebrow mb-1 block">Arrive by</label>
        <input id="routine-by" type="time" className="field num max-w-40" value={by} onChange={(e) => setBy(e.target.value)} aria-invalid={!!timeError} />
        {timeError && <p role="alert" className="mt-1 border-l-2 border-now pl-2 text-[13px]">{timeError.message}</p>}
      </div>
      <fieldset>
        <legend className="eyebrow mb-1">Days</legend>
        <div className="grid grid-cols-7 border border-ink">
          {WEEKDAYS.map((d, i) => (
            <button
              key={d} type="button" aria-pressed={days.includes(i)} onClick={() => setDays((x) => (x.includes(i) ? x.filter((v) => v !== i) : [...x, i]))}
              className={cx('h-10 border-l border-ink text-[13px] transition-colors duration-300 first:border-l-0 focus-visible:relative focus-visible:z-10', days.includes(i) ? 'bg-ink text-paper' : 'hover:bg-wash')}
            >
              {d}
            </button>
          ))}
        </div>
        {dayError && <p role="alert" className="mt-1 border-l-2 border-now pl-2 text-[13px]">Pick at least one day.</p>}
      </fieldset>
      <div className="flex gap-4">
        <Button type="submit" tone="primary">Save commute</Button>
        {initial && (
          <Button
            tone="quiet"
            onClick={() => {
              remove(initial.id);
              onDone();
            }}
          >
            Delete
          </Button>
        )}
      </div>
    </form>
  );
}

export function TripsPage() {
  const [params, setParams] = useSearchParams();
  const city = useStore((s) => s.city);
  const trips = useStore((s) => s.trips);
  const routines = useStore((s) => s.routines);
  const saved = useStore((s) => s.saved);
  const toggleSaved = useStore((s) => s.toggleSaved);
  const saveRoutine = useStore((s) => s.saveRoutine);
  const preference = useStore((s) => s.preference);
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<Routine | 'new' | null>(null);
  const text = params.get('q') ?? '';
  const outcomeParam = params.get('outcome');
  const outcome: Outcome | 'all' = outcomeParam === 'ontime' || outcomeParam === 'saved' || outcomeParam === 'late' ? outcomeParam : 'all';
  useEffect(() => setLimit(PAGE), [text, outcome, city]);

  const mine = useMemo(() => trips.filter((t) => t.city === city), [trips, city]);
  const shown = useMemo(() => {
    const t = text.trim().toLowerCase();
    return mine.filter(
      (x) => (outcome === 'all' || x.outcome === outcome) &&
        (!t || `${x.fromName} ${x.toName} ${x.legs.map((l) => l.label).join(' ')} ${shortDate(x.date)}`.toLowerCase().includes(t)),
    );
  }, [mine, text, outcome]);
  const set = (key: string, value: string): void => {
    const next = new URLSearchParams(params);
    if (!value || value === 'all') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const count = (o: Outcome): number => mine.filter((t) => t.outcome === o).length;
  const here = routines.filter((r) => r.city === city);
  const places = saved.filter((s) => s.city === city);

  return (
    <main className="mx-auto max-w-[1376px] px-4 pb-16 md:px-8">
      <h1 className="py-8 text-[40px] leading-[44px] font-medium tracking-[-0.035em]">Trips in {networks[city].name}</h1>
      <div className="grid grid-cols-1 gap-px border border-ink bg-ink lg:grid-cols-[440px_1fr]">
        <div className="flex flex-col gap-px bg-ink">
          <section className="bg-white p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-medium">Commutes</h2>
              <Button size="sm" onClick={() => setEditing('new')}>Add commute</Button>
            </div>
            {here.length === 0 ? (
              <p className="mt-4 border-y border-ink py-4 text-soft">No commutes yet. Add one and it appears on the Plan page, already worked out.</p>
            ) : (
              <ul className="mt-4 border-y border-ink">
                {here.map((r) => {
                  const date = nextOccurrence(r.deadline);
                  const from = resolvePoint(city, r.fromId)?.name;
                  const to = resolvePoint(city, r.toId)?.name;
                  return (
                    <li key={r.id} className="border-b border-hair py-3 last:border-b-0">
                      <p className={cx(!r.active && 'text-soft')}>{from} to {to}</p>
                      <p className="text-[13px] text-soft">{dayText(r.days)}, arrive by <span className="num">{clock(r.deadline)}</span></p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-5 text-[13px]">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input type="checkbox" className="accent-ink" checked={r.active} onChange={() => saveRoutine({ ...r, active: !r.active })} />
                          On<span className="sr-only">: {from} to {to}</span>
                        </label>
                        <Link
                          className="underline underline-offset-4"
                          to={`/results${queryParams({ city, fromId: r.fromId, toId: r.toId, deadline: r.deadline, date, weather: seasonalWeather(city, date) }, { pref: preference })}`}
                        >
                          Plan now
                        </Link>
                        <button type="button" className="underline underline-offset-4" onClick={() => setEditing(r)}>Edit</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="flex-1 bg-white p-6">
            <h2 className="text-lg font-medium">Saved places</h2>
            {places.length === 0 ? (
              <p className="mt-4 border-y border-ink py-4 text-soft">No saved places. Choose a destination on the Plan page, then save it.</p>
            ) : (
              <ul className="mt-4 border-y border-ink">
                {places.map((p) => {
                  const name = resolvePoint(city, p.placeId)?.name;
                  return (
                    <li key={p.placeId} className="flex items-center justify-between gap-4 border-b border-hair py-2 last:border-b-0">
                      <span className="min-w-0 truncate">{p.label}{p.label !== name && <span className="text-soft">, {name}</span>}</span>
                      <span className="flex shrink-0 gap-5 text-[13px]">
                        <Link to={`/plan?city=${city}&to=${p.placeId}`} className="underline underline-offset-4">Go here</Link>
                        <button type="button" className="text-soft underline underline-offset-4 hover:text-ink" onClick={() => toggleSaved(p.placeId, p.label)} aria-label={`Remove ${p.label}`}>Remove</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <section className="min-w-0 bg-white">
          <div className="flex flex-wrap items-center gap-4 border-b border-ink p-6">
            <input type="search" className="field h-10 min-w-48 flex-1 text-[14px]" placeholder="Search by place, line or date" aria-label="Search trips" value={text} onChange={(e) => set('q', e.target.value)} />
            <Segmented<Outcome | 'all'>
              label="Outcome" value={outcome} onChange={(v) => set('outcome', v)} className="max-sm:grid max-sm:w-full max-sm:grid-cols-2"
              options={[
                { id: 'all', label: `All ${mine.length}` },
                { id: 'ontime', label: `On time ${count('ontime')}` },
                { id: 'saved', label: `Saved ${count('saved')}` },
                { id: 'late', label: `Late ${count('late')}` },
              ]}
            />
          </div>
          {shown.length === 0 ? (
            <div className="p-6">
              <Empty title="No trips match" body="Try a different place or line, or show every outcome.">
                <Button onClick={() => setParams({ city }, { replace: true })}>Clear search</Button>
              </Empty>
            </div>
          ) : (
            <>
              <ul>{shown.slice(0, limit).map((t) => <TripRow key={t.id} trip={t} />)}</ul>
              {shown.length > limit && (
                <div className="border-t border-ink p-6">
                  <Button size="sm" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more</Button>
                  <span className="ml-4 text-[13px] text-soft">{limit} of {shown.length}</span>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      <Drawer open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add a commute' : 'Edit commute'}>
        {editing !== null && <RoutineForm city={city} initial={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
    </main>
  );
}
