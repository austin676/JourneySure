import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DisruptionBanner } from '@/components/ui/DisruptionBanner';
import { Button, cx, DrawnLoader, EASE, Empty, ModeTag, percent, Segmented } from '@/components/ui/kit';
import { MODES, riskTone } from '@/components/ui/modes';
import { LegDetail } from '@/components/ui/LegDetail';
import { TimeScrubber } from '@/components/ui/TimeScrubber';
import { legLabel, MODE_NAME, toName } from '@/engine/construct';
import { searchKey } from '@/engine/pipeline';
import { DISRUPTIONS, estimate, positionAt, runsOf, swapChoices, targetOf, type SwapChoice } from '@/engine/simulate';
import { clock, clockSeconds, duration } from '@/engine/time';
import type { Journey, ScoredPlan } from '@/engine/types';
import { useStore } from '@/store';
import { queryParams, readQuery } from '@/store/url';
import { Summary } from './Summary';
import { StringLine, TripLine } from './TripGraphs';

const linkButton = 'inline-flex h-12 items-center border border-ink px-6 text-[15px] transition-colors duration-300 hover:bg-ink hover:text-white';

/** /journey: opens the current trip, or says there isn't one. */
export function JourneyIndex() {
  const journey = useStore((s) => s.journey);
  const city = useStore((s) => s.city);
  if (journey) {
    const i = positionAt(journey, useStore.getState().t).index;
    return <Navigate replace to={`/journey/${journey.planId}/leg/${journey.legs[i].id}${queryParams(journey.query)}`} />;
  }
  return (
    <main className="mx-auto max-w-[1280px] px-6 py-12 md:px-8">
      <Empty title="No trip in progress" body="Choose a plan and begin it. Your legs, live timing and fallbacks appear here.">
        <Link to={`/plan?city=${city}`} className="inline-flex h-12 items-center border border-now bg-now px-6 text-[15px] font-medium text-white transition-colors duration-300 hover:border-ink hover:bg-ink">Plan a journey</Link>
        <Link to={`/trips?city=${city}`} className={linkButton}>See past trips</Link>
      </Empty>
    </main>
  );
}

/** /journey/:planId/leg/:legId: shows the running trip, or rebuilds the plan a shared link points to. */
export function JourneyPage() {
  const { planId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const city = useStore((s) => s.city);
  const journey = useStore((s) => s.journey);
  const result = useStore((s) => s.result);
  const errors = useStore((s) => s.errors);
  const query = useMemo(() => readQuery(params, city), [params, city]);
  const key = searchKey(query);
  const hasQuery = !!params.get('from');
  const mine = !!journey && journey.planId === planId && (!hasQuery || searchKey(journey.query) === key);

  useEffect(() => {
    if (mine || !hasQuery) return;
    const id = window.setTimeout(() => useStore.getState().search(query), 60);
    return () => window.clearTimeout(id);
  }, [mine, hasQuery, key]);

  const found: ScoredPlan | undefined = result?.key === key ? result.viable.find((p) => p.id === planId) : undefined;
  const busy = journey?.status === 'active' && !mine;
  useEffect(() => {
    if (mine || busy || !found || !result) return;
    const s = useStore.getState();
    s.begin(found, result);
    s.setPlaying(false);
    navigate(`/journey/${found.id}/leg/${found.legs[0].id}${queryParams(result.query)}`, { replace: true });
  }, [mine, busy, found, result, navigate]);

  if (mine && journey) return <LiveJourney journey={journey} />;

  const wrap = 'relative bg-white p-6 md:min-h-[calc(100dvh-56px)] md:w-[min(440px,40vw)]';
  if (busy && found && result) {
    return (
      <main className={wrap}>
        <Empty title="Another trip is running" body={`You are on the way to ${journey!.dest.name}. Opening ${found.title} ends that trip without saving it.`}>
          <Link to="/journey" className={linkButton}>Go back to it</Link>
          <Button tone="quiet" className="h-12" onClick={() => useStore.getState().endJourney()}>End it and open this one</Button>
        </Empty>
      </main>
    );
  }
  const loading = hasQuery && result?.key !== key && errors.length === 0;
  if (loading || found) return <main className={wrap}><DrawnLoader label="Opening the journey" /></main>;
  return (
    <main className={wrap}>
      <Empty
        title="This journey can't be opened"
        body={errors[0]?.message ?? 'This plan is no longer on offer for that search. Timings or your history may have changed.'}
      >
        <Link to={hasQuery && !errors.length ? `/results${queryParams(query)}` : `/plan?city=${query.city}`} className={linkButton}>
          {hasQuery && !errors.length ? 'See current plans' : 'Plan a journey'}
        </Link>
      </Empty>
    </main>
  );
}

function LiveJourney({ journey }: { journey: Journey }) {
  const { legId = '' } = useParams();
  const navigate = useNavigate();
  const learned = useStore((s) => s.learned);
  // Numbers refresh every 15 trip-seconds; the dot and scrubber read the clock directly.
  const t = useStore((s) => Math.round(s.t * 4) / 4);
  const runs = runsOf(journey);
  const pos = positionAt(journey, t);
  const live = useMemo(() => estimate(journey, t, learned), [journey, t, learned]);
  const arrived = journey.status === 'arrived';
  const done = arrived ? journey.legs.length : pos.index;
  const qs = queryParams(journey.query);
  const href = (id: string): string => `/journey/${journey.planId}/leg/${id}${qs}`;
  const shown = journey.legs.findIndex((l) => l.id === legId);
  const leg = journey.legs[shown];
  const tabs = useRef<(HTMLAnchorElement | null)[]>([]);

  // Follow the trip while the open leg is the current one, and recover when a re-plan removes it.
  const following = useRef(pos.index);
  useEffect(() => {
    if (shown < 0 || (following.current !== pos.index && shown === following.current)) {
      navigate(href(journey.legs[pos.index].id), { replace: true, preventScrollReset: true });
    }
    following.current = pos.index;
  }, [pos.index, shown, journey]);

  const status =
    pos.phase === 'waiting' ? `Waiting at ${journey.legs[pos.index].from.name}`
    : pos.phase === 'held' ? `Held on ${legLabel(journey.legs[pos.index])}`
    : pos.phase === 'arrived' ? `Arrived at ${journey.dest.name}`
    : journey.legs[pos.index].mode === 'walk' ? `Walking to ${toName(journey.legs[pos.index])}`
    : `On ${legLabel(journey.legs[pos.index])} towards ${journey.legs[pos.index].to.name}`;

  return (
    <>
      <main className="relative bg-white md:min-h-[calc(100dvh-56px)] md:w-[min(440px,40vw)]">
        <div className="px-6 pt-6 pb-4">
          {arrived ? <Summary journey={journey} /> : (
            <>
              <p className="text-[13px] text-soft" aria-live="polite">{status}</p>
              <div className="mt-1 grid grid-cols-[1fr_auto] items-end gap-6">
                <h1 className="text-[20px] leading-7 font-medium tracking-[-0.02em]">
                  {journey.dest.name} at <span className="num text-[32px] tracking-[-0.05em]" data-testid="eta">{clock(live.eta)}</span>
                </h1>
                <p className="text-right">
                  <span className={cx('num text-[32px] leading-7 font-medium tracking-[-0.05em]', riskTone(live.p).textClass)} data-testid="live-p">{percent(live.p)}</span>
                  <span className="block text-[13px] text-soft">on time</span>
                </p>
              </div>
              <div className="mt-4"><TripLine journey={journey} runs={runs} eta={live.eta} /></div>
            </>
          )}
        </div>

        <div
          role="tablist" aria-label="Legs of this journey" aria-orientation="vertical" className="border-t border-ink"
          onKeyDown={(e) => {
            const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            const n = (Math.max(0, shown) + step + journey.legs.length) % journey.legs.length;
            navigate(href(journey.legs[n].id), { replace: true, preventScrollReset: true });
            tabs.current[n]?.focus();
          }}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {journey.legs.map((l, i) => {
              const run = runs[i];
              const late = Math.round(run.arrive - l.arrive);
              const on = i === shown;
              return (
                <motion.div key={l.id} layout="position" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.5, ease: EASE }}>
                  <Link
                    ref={(el) => {
                      tabs.current[i] = el;
                    }}
                    role="tab" aria-selected={on} aria-controls="leg-detail" tabIndex={on ? 0 : -1} to={href(l.id)} replace preventScrollReset
                    data-testid="leg-tab"
                    className={cx(
                      'relative grid grid-cols-[56px_1fr_auto] items-center gap-x-3 border-b border-hair py-2 pr-6 pl-5 transition-colors duration-300',
                      on ? 'bg-wash' : 'hover:bg-wash',
                    )}
                    style={{ borderLeft: `3px solid ${MODES[l.mode].color}` }}
                  >
                    {on && <span aria-hidden="true" className="absolute inset-y-0 right-0 w-1 bg-ink" />}
                    <span className={cx('num text-[13px]', i < done && 'text-soft')}>{clock(run.depart)}</span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <ModeTag mode={l.mode} label={l.lineCode ?? MODE_NAME[l.mode]} />
                        {!arrived && i === pos.index && <span className="h-2 w-2 animate-now bg-now" style={{ borderRadius: 4 }} aria-label="current leg" />}
                      </span>
                      <span className={cx('block truncate text-[13px]', i < done && 'text-soft')}>to {toName(l)}</span>
                    </span>
                    <span className="text-right text-[12px] leading-4 text-soft">
                      <span className="num">{duration(run.arrive - run.depart)}</span>
                      {late >= 2 && <span className="block text-ink">{late} min behind</span>}
                    </span>
                  </Link>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {leg && (
          <div id="leg-detail" role="tabpanel" aria-label={`${legLabel(leg)} details`} className="border-t border-ink px-6 py-6">
            {!arrived && <ModeSwitch journey={journey} index={shown} minute={Math.floor(t)} current={pos.index} />}
            <LegDetail leg={leg} run={runs[shown]} city={journey.query.city} />
          </div>
        )}

        <div className="border-t border-ink px-6 py-6">
          <h2 className="mb-2 text-lg font-medium">Planned and actual</h2>
          <StringLine journey={journey} runs={runs} />
        </div>
        <div className="border-t border-ink px-6 pt-6 pb-8 max-md:pb-32">
          <h2 className="mb-2 text-lg font-medium">Trip log</h2>
          <ol className="grid gap-2 text-[13px]" aria-live="polite">
            {journey.events.filter((e) => arrived || e.at <= t + 1).map((e, i) => (
              <li key={i} className="grid grid-cols-[56px_1fr]">
                <span className="num text-soft">{clock(e.at)}</span>
                <span className={cx('leading-5', e.kind === 'delay' && 'border-l-2 border-ink pl-2')}>{e.text}</span>
              </li>
            ))}
          </ol>
          {!arrived && (
            <Button
              tone="quiet" size="sm" className="mt-4 text-[13px]"
              onClick={() => {
                useStore.getState().endJourney();
                navigate(`/results${qs}`);
              }}
            >
              End trip without saving
            </Button>
          )}
        </div>
      </main>

      <div className="pointer-events-none z-20 max-md:relative md:fixed md:top-14 md:right-0 md:bottom-0 md:left-[min(440px,40vw)]">
        <div className="pointer-events-auto absolute top-14 right-4 left-4 max-w-[620px] max-md:fixed max-md:top-16 max-md:z-30 max-md:max-h-[calc(100dvh-136px)] max-md:overflow-y-auto md:top-16 md:bottom-32 md:left-8 md:pointer-events-none md:[&>*]:pointer-events-auto">
          <AnimatePresence>
            {journey.pending && (
              <DisruptionBanner
                key={journey.disruptions.length + journey.pending.title} pending={journey.pending} deadline={journey.query.deadline}
                onAccept={useStore.getState().accept} onDecline={useStore.getState().decline}
              />
            )}
          </AnimatePresence>
        </div>
        <OpsStrip journey={journey} end={runs[runs.length - 1].arrive} />
      </div>
    </>
  );
}

/** Swaps one leg for another mode and keeps the rest of the route. */
function ModeSwitch({ journey, index, minute, current }: { journey: Journey; index: number; minute: number; current: number }) {
  const learned = useStore((s) => s.learned);
  const choices = useMemo<SwapChoice[]>(
    () => (index < current ? [] : swapChoices(journey, index, useStore.getState().t, learned)),
    [journey, index, minute, current, learned],
  );
  if (index < current) return null;
  const leg = journey.legs[index];
  return (
    <div className="mb-6">
      <p className="eyebrow mb-1">Swap this leg only</p>
      {choices.length === 0 ? (
        <p className="text-[13px] text-soft">{journey.pending ? 'Available once you decide on the disruption.' : 'No other mode covers this leg from here.'}</p>
      ) : (
        <div className="grid auto-cols-fr grid-flow-col border border-ink max-sm:grid-flow-row">
          <div className="bg-ink px-2 py-1.5 text-[12px] leading-4 text-white">
            {MODE_NAME[leg.mode]}
            <span className="block num text-[11px] opacity-80">in use</span>
          </div>
          {choices.slice(0, 4).map((c) => (
            <button
              key={c.swap.mode} type="button"
              title={`${c.swap.title}: arrive ${clock(c.swap.arrive)}, ${percent(c.swap.p)} on time, ₹${c.swap.fare}`}
              aria-label={`Swap to ${c.swap.title}: arrive ${clock(c.swap.arrive)}, ${percent(c.swap.p)} on time, ${c.swap.fare} rupees`}
              className="border-l border-ink px-2 py-1.5 text-left text-[12px] leading-4 transition-colors duration-300 hover:bg-wash focus-visible:relative focus-visible:z-10 max-sm:border-t max-sm:border-l-0"
              onClick={() => {
                // Worked out again at the exact moment of the click, so the traveller does not jump.
                const { t, learned: l, swapLeg, journey: j } = useStore.getState();
                const fresh = j && swapChoices(j, index, t, l).find((x) => x.swap.mode === c.swap.mode);
                if (fresh) swapLeg(index, fresh);
              }}
            >
              {MODE_NAME[c.swap.mode]}
              <span className="block num text-[11px] text-soft">{percent(c.swap.p)} &#8377;{c.swap.fare}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Trip clock and disruption controls. */
function OpsStrip({ journey, end }: { journey: Journey; end: number }) {
  const t = useStore((s) => s.t);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const { setPlaying, setSpeed, seek, disrupt } = useStore.getState();
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const locked = !!journey.pending || journey.status === 'arrived';

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent | KeyboardEvent): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  return (
    <div className="pointer-events-auto border-t border-ink bg-white px-4 pt-3 pb-1 max-md:fixed max-md:inset-x-0 max-md:bottom-14 max-md:z-30 md:absolute md:bottom-0 md:left-0 md:right-[232px]">
      <div className="flex items-center gap-x-4 gap-y-2 max-sm:gap-x-2">
        <Button size="sm" className="w-[72px]" disabled={locked} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</Button>
        <Segmented<1 | 5 | 20>
          label="Clock speed" size="sm" value={speed} onChange={setSpeed}
          options={[{ id: 1, label: '1x' }, { id: 5, label: '5x' }, { id: 20, label: '20x' }]}
        />
        <p className="num text-[15px] max-sm:hidden">{clockSeconds(t)}</p>
        <div ref={box} className="relative ml-auto">
          <button
            type="button" aria-expanded={menu} aria-haspopup="menu" disabled={locked}
            className="text-[13px] whitespace-nowrap underline underline-offset-4 disabled:text-soft disabled:no-underline"
            onClick={() => setMenu(!menu)}
          >
            Inject disruption
          </button>
          {menu && (
            <ul role="menu" className="absolute right-0 bottom-full mb-4 w-64 border border-ink bg-white">
              {DISRUPTIONS.map((d) => {
                const target = targetOf(journey, d.type, t);
                return (
                  <li key={d.type} role="none" className="border-b border-hair last:border-b-0">
                    <button
                      type="button" role="menuitem" disabled={target === null}
                      className="flex w-full justify-between px-4 py-2 text-left text-[13px] enabled:hover:bg-wash disabled:text-soft"
                      onClick={() => {
                        disrupt(d.type);
                        setMenu(false);
                      }}
                    >
                      {d.label}
                      <span className="num text-soft">{target === null ? 'n/a' : d.type === 'heavyRain' ? 'all legs' : legLabel(journey.legs[target])}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      <TimeScrubber
        label="Trip clock" min={journey.depart - 1} max={end} value={Math.min(Math.max(t, journey.depart - 1), end)}
        minor={end - journey.depart > 90 ? 5 : 1} major={end - journey.depart > 90 ? 15 : 10}
        deadline={journey.query.deadline} disabled={locked} onChange={seek} className="mt-1"
      />
    </div>
  );
}
