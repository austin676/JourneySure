import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, cx, ModeTag, percent, Segmented } from '@/components/ui/kit';
import { MODES, riskTone } from '@/components/ui/modes';
import { PlaceSearch } from '@/components/ui/PlaceSearch';
import { PreferenceSelector } from '@/components/ui/PreferenceSelector';
import { networks } from '@/data';
import { km } from '@/engine/geo';
import { runSearch, seasonalWeather } from '@/engine/pipeline';
import { adapters } from '@/engine/providers';
import { rank } from '@/engine/rank';
import { timetable } from '@/engine/schedule';
import { addDays, clock, nowIST, parseClock, shortDate, weekdayIndex } from '@/engine/time';
import type { CityId, Mode, ScoredPlan, ValidationError, Weather } from '@/engine/types';
import { checkText, findPlace, resolvePoint, validate } from '@/engine/validate';
import { draftToQuery, useStore, type Routine } from '@/store';
import { queryParams } from '@/store/url';

const WEATHER: { id: Weather; label: string }[] = [
  { id: 'dry', label: 'Dry' },
  { id: 'rain', label: 'Rain' },
  { id: 'heavy', label: 'Heavy rain' },
];
const WEATHER_NAME: Record<Weather, string> = { dry: 'dry', rain: 'rain', heavy: 'heavy rain' };

export function PlanPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const city = useStore((s) => s.city);
  const draft = useStore((s) => s.drafts[s.city]);
  const preference = useStore((s) => s.preference);
  const saved = useStore((s) => s.saved);
  const setDraft = useStore((s) => s.setDraft);
  const setPreference = useStore((s) => s.setPreference);
  const toggleSaved = useStore((s) => s.toggleSaved);
  const [text, setText] = useState({ from: '', to: '' });
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const today = nowIST().date;

  // A shared link can prefill the form: /plan?city=pune&from=kothrud&to=airport&by=17:00
  useEffect(() => {
    const from = params.get('from');
    const to = params.get('to');
    const by = parseClock(params.get('by') ?? '');
    if (from || to || by !== null) useStore.getState().setDraft({ ...(from && { fromId: from }), ...(to && { toId: to }), ...(by !== null && { deadline: by }) });
  }, [params]);
  useEffect(() => {
    setErrors([]);
    setText({ from: '', to: '' });
  }, [city]);

  const query = draftToQuery(city, draft);
  const outlook = seasonalWeather(city, query.date);
  const errorFor = (field: ValidationError['field']): ValidationError | undefined => errors.find((e) => e.field === field);
  const clear = (...fields: ValidationError['field'][]): void => setErrors((e) => e.filter((x) => !fields.includes(x.field)));
  const fieldProps = (field: 'from' | 'to') => ({
    field, city, value: field === 'from' ? draft.fromId : draft.toId, text: text[field], error: errorFor(field),
    onSelect: (id: string): void => {
      setDraft(field === 'from' ? { fromId: id } : { toId: id });
      clear('from', 'to');
    },
    onText: (t: string): void => {
      setText((x) => ({ ...x, [field]: t }));
      setDraft(field === 'from' ? { fromId: '' } : { toId: '' });
      clear(field);
    },
    onError: (e: ValidationError): void => setErrors((list) => [...list.filter((x) => x.field !== field), e]),
    onSwitchCity: (next: CityId): void => {
      navigate(`/plan?city=${next}`);
    },
  });

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const typed: ValidationError[] = [];
    const ids = { from: draft.fromId, to: draft.toId };
    for (const field of ['from', 'to'] as const) {
      if (ids[field]) continue;
      const bad = checkText(city, text[field], field);
      if (bad) typed.push(bad);
      else ids[field] = findPlace(city, text[field])!.id;
    }
    const q = draftToQuery(city, { ...draft, fromId: ids.from, toId: ids.to });
    const rest = validate(q).errors.filter((x) => !typed.some((t) => t.field === x.field));
    const all = [...typed, ...rest];
    setErrors(all);
    if (all.length) return;
    setDraft({ fromId: ids.from, toId: ids.to });
    navigate(`/results${queryParams(q, { pref: preference })}`);
  };

  const dest = draft.toId ? resolvePoint(city, draft.toId) : null;
  const origin = draft.fromId ? resolvePoint(city, draft.fromId) : null;
  const savedHere = saved.filter((s) => s.city === city);
  const destSaved = savedHere.some((s) => s.placeId === draft.toId);
  const dayValue = draft.date === null ? 'next' : draft.date === today ? 'today' : draft.date === addDays(today, 1) ? 'tomorrow' : 'other';

  return (
    <main className="relative bg-white md:w-[min(560px,48vw)]">
      <form onSubmit={submit} noValidate className="px-6 pt-8 pb-8 md:px-8">
        <h1 className="text-[40px] leading-[44px] font-medium tracking-[-0.035em] text-balance">
          Be at {dest ? dest.name : 'your stop'} by{' '}
          <span className="num tracking-[-0.06em] text-deadline">{Number.isFinite(draft.deadline) ? clock(draft.deadline) : '--:--'}</span>
        </h1>
        <p className="mt-3 max-w-[44ch] text-soft">
          Set the time you must arrive. You get the latest safe moment to leave, the odds of making it, and a way out if something slips.
        </p>

        <div className="mt-6 grid gap-4">
          <PlaceSearch label="From" {...fieldProps('from')} />
          <div className="relative">
            <button
              type="button" aria-label="Swap start and destination"
              className="absolute -top-1 right-0 z-10 px-1 text-[13px] underline underline-offset-4"
              onClick={() => {
                setDraft({ fromId: draft.toId, toId: draft.fromId });
                setText({ from: text.to, to: text.from });
                setErrors([]);
              }}
            >
              Swap
            </button>
            <PlaceSearch label="To" {...fieldProps('to')} />
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          {savedHere.map((s) => (
            <button
              key={s.placeId} type="button" className="underline decoration-hair underline-offset-4 hover:decoration-ink"
              onClick={() => {
                setDraft({ toId: s.placeId, ...(draft.fromId === s.placeId ? { fromId: draft.toId } : {}) });
                clear('from', 'to');
              }}
            >
              {s.label === resolvePoint(city, s.placeId)?.name ? s.label : `${s.label}: ${resolvePoint(city, s.placeId)?.name}`}
            </button>
          ))}
          {dest && (
            <button type="button" className="text-soft underline decoration-hair underline-offset-4 hover:text-ink" onClick={() => toggleSaved(draft.toId, dest.name)}>
              {destSaved ? `Remove ${dest.name}` : `Save ${dest.name}`}
            </button>
          )}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-[136px_1fr]">
          <div>
            <label htmlFor="by" className="eyebrow mb-1 block">Arrive by</label>
            <input
              id="by" type="time" className="field num text-[17px]" aria-invalid={!!errorFor('deadline')} aria-describedby={errorFor('deadline') ? 'by-error' : undefined}
              value={Number.isFinite(draft.deadline) ? clock(draft.deadline) : ''}
              onChange={(e) => {
                setDraft({ deadline: parseClock(e.target.value) ?? NaN });
                clear('deadline');
              }}
            />
          </div>
          <div>
            <p className="eyebrow mb-1">Day</p>
            <div className="flex">
              <Segmented
                label="Day" value={dayValue} className="h-12 flex-1 [&>button]:h-auto"
                options={[{ id: 'next', label: 'Next' }, { id: 'today', label: 'Today' }, { id: 'tomorrow', label: 'Tomorrow' }, ...(dayValue === 'other' ? [{ id: 'other', label: shortDate(query.date) }] : [])]}
                onChange={(d) => {
                  if (d !== 'other') setDraft({ date: d === 'next' ? null : d === 'today' ? today : addDays(today, 1) });
                  clear('deadline');
                }}
              />
              <input
                type="date" aria-label="Pick another date" className="-ml-px h-12 w-12 border border-ink bg-white px-3 text-transparent max-lg:hidden"
                min={today} value={query.date} title="Pick another date"
                onChange={(e) => {
                  if (e.target.value) setDraft({ date: e.target.value });
                  clear('deadline');
                }}
              />
            </div>
          </div>
        </div>
        {errorFor('deadline') ? (
          <p id="by-error" role="alert" className="mt-1 text-[13px]"><span className="border-l-2 border-now pl-2">{errorFor('deadline')!.message}</span></p>
        ) : (
          <p className="mt-1 text-[13px] text-soft">
            {shortDate(query.date)}. Seasonal outlook: {WEATHER_NAME[outlook]}.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow">Plan for</p>
          <Segmented<Weather>
            label="Conditions to plan for" size="sm" value={query.weather} options={WEATHER}
            onChange={(w) => setDraft({ weather: w === outlook ? null : w })}
          />
        </div>

        <div className="mt-6">
          <p className="eyebrow mb-1">Rank by</p>
          <PreferenceSelector value={preference} onChange={setPreference} />
        </div>

        <Button type="submit" tone="primary" className="mt-6 w-full">Find journeys</Button>
      </form>

      <DepartureBoard city={city} near={origin?.id ?? ''} />
      <Commutes city={city} />
      <section className="border-t border-ink px-6 py-10 md:px-8 md:pb-40">
        <h2 className="text-[24px] leading-8 font-medium tracking-[-0.02em]">See the working</h2>
        <p className="mt-2 max-w-[46ch] text-soft">
          Every plan passes through ten parts, from checking your input to learning from the trip. Run your last search through them and read what each part produced.
        </p>
        <Link to={`/architecture?city=${city}`} className="mt-4 inline-block underline underline-offset-4">How JourneySure plans your trip</Link>
      </section>
    </main>
  );
}

interface BoardRow {
  key: string;
  stop: string;
  mode: Mode;
  code: string;
  towards: string;
  platform: string;
  times: number[];
}
/** Next services near the starting point, read through the provider adapters at the map's clock. */
function DepartureBoard({ city, near }: { city: CityId; near: string }) {
  const tick = useStore((s) => Math.floor(s.netT / 2) * 2);
  const net = networks[city];
  const here = resolvePoint(city, near) ?? net.places[0];
  const rows = useMemo<BoardRow[]>(() => {
    const out: (BoardRow & { d: number })[] = [];
    for (const line of net.lines) {
      for (const dir of [0, 1] as const) {
        const order = timetable(net, line).order[dir];
        let idx = -1;
        let best = 1.2;
        order.forEach((s, i) => {
          const d = km(here, net.stops[s]);
          if (i < order.length - 1 && d < best) {
            best = d;
            idx = i;
          }
        });
        if (idx < 0) continue;
        const deps = adapters[line.provider].getTimings({ net, line, dir, idx, after: tick, count: 3 });
        if (!deps.length) continue;
        out.push({
          key: `${line.id}${dir}`, d: best + (line.mode === 'bus' ? 0.5 : 0), stop: net.stops[order[idx]].name, mode: line.mode, code: line.code,
          towards: deps[0].towards, platform: deps[0].platform, times: deps.map((x) => x.depart),
        });
      }
    }
    return out.sort((a, b) => a.d - b.d).slice(0, 7);
  }, [net, here.lat, here.lon, tick]);

  return (
    <section className="border-t border-ink px-6 py-10 md:px-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[24px] leading-8 font-medium tracking-[-0.02em]">Next from {here.name}</h2>
        <span className="num text-[13px] text-soft">{clock(tick)}</span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 border-y border-ink py-4 text-soft">No services within walking distance at this hour. Move the time scale under the map to see another.</p>
      ) : (
        <table className="mt-4 w-full border-y border-ink text-left text-[13px]">
          <thead className="sr-only">
            <tr><th>Line</th><th>Towards</th><th>Departures</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-hair last:border-b-0" style={{ borderLeft: `3px solid ${MODES[r.mode].color}` }}>
                <td className="w-[104px] py-2 pl-2.5 align-top"><ModeTag mode={r.mode} label={r.code} /></td>
                <td className="py-2 pr-2 align-top leading-5">
                  {r.towards}
                  <span className="block text-soft">
                    {r.stop}, {r.mode === 'bus' ? `${r.platform.toLowerCase()} side` : `platform ${r.platform}`}
                  </span>
                </td>
                <td className="py-2 text-right align-top num whitespace-nowrap">
                  {r.times.map((t, i) => <span key={t} className={i ? 'pl-3 text-soft' : 'font-medium'}>{clock(t)}</span>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Today's repeating commutes, each already planned. */
function Commutes({ city }: { city: CityId }) {
  const routines = useStore((s) => s.routines);
  const learned = useStore((s) => s.learned);
  const preference = useStore((s) => s.preference);
  const mine = useMemo(() => routines.filter((r) => r.city === city && r.active), [routines, city]);
  const [plans, setPlans] = useState<Record<string, ScoredPlan | null>>({});

  const nextRun = (r: Routine): string | null => {
    const now = nowIST();
    for (let i = 0; i < 8; i++) {
      const date = addDays(now.date, i);
      if (r.days.includes(weekdayIndex(date)) && (i > 0 || r.deadline > now.minutes + 20)) return date;
    }
    return null;
  };

  useEffect(() => {
    // Planned after first paint so the form is usable immediately.
    const id = window.setTimeout(() => {
      const out: Record<string, ScoredPlan | null> = {};
      for (const r of mine) {
        const date = nextRun(r);
        if (!date) continue;
        const found = runSearch({ city, fromId: r.fromId, toId: r.toId, deadline: r.deadline, date, weather: seasonalWeather(city, date) }, learned);
        out[r.id] = found.ok ? rank(found.result.viable, preference)[0] ?? null : null;
      }
      setPlans(out);
    }, 400);
    return () => window.clearTimeout(id);
  }, [mine, city, learned, preference]);

  return (
    <section className="border-t border-ink px-6 py-10 md:px-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[24px] leading-8 font-medium tracking-[-0.02em]">Your next commutes</h2>
        <Link to={`/trips?city=${city}`} className="text-[13px] underline underline-offset-4">Edit</Link>
      </div>
      {mine.length === 0 && <p className="mt-4 border-y border-ink py-4 text-soft">No commutes switched on for {networks[city].name}. Add one from Trips.</p>}
      <ul className="mt-4 border-ink [&>li:first-child]:border-t [&>li:first-child]:border-ink [&>li:last-child]:border-ink">
        {mine.map((r) => {
          const date = nextRun(r);
          const plan = plans[r.id];
          const from = resolvePoint(city, r.fromId)?.name;
          const to = resolvePoint(city, r.toId)?.name;
          if (!date) return null;
          const href = `/results${queryParams({ city, fromId: r.fromId, toId: r.toId, deadline: r.deadline, date, weather: seasonalWeather(city, date) }, { pref: preference })}`;
          const mainLeg = plan?.legs.find((l) => l.mode !== 'walk') ?? plan?.legs[0];
          return (
            <li key={r.id} className="border-b border-hair" style={mainLeg ? { borderLeft: `3px solid ${MODES[mainLeg.mode].color}` } : undefined}>
              <Link to={href} className="grid min-h-[72px] grid-cols-[88px_1fr_auto] items-center gap-x-4 py-3 pl-3 transition-colors duration-300 hover:bg-wash">
                <span className="num text-[24px] tracking-[-0.04em]">{plan ? clock(plan.depart) : plan === null ? '--:--' : ''}</span>
                <span className="leading-5">
                  {from} to {to}
                  <span className="block text-[13px] text-soft">
                    {plan ? `Leave then, ${plan.title}` : plan === null ? 'Nothing meets this deadline' : 'Working it out'}
                  </span>
                </span>
                <span className="text-right num text-[13px] leading-5">
                  {plan && <span className={cx('font-medium', riskTone(plan.risk.p).textClass)}>{percent(plan.risk.p)}</span>}
                  <span className="block text-soft">{shortDate(date)}, by <span className="text-deadline">{clock(r.deadline)}</span></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
