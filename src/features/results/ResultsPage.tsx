import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Drawer, DrawnLoader, EASE, Empty, ModeTag, percent } from '@/components/ui/kit';
import { axisX, type Axis } from '@/components/ui/LegStrip';
import { PlanCard } from '@/components/ui/PlanCard';
import { PreferenceSelector } from '@/components/ui/PreferenceSelector';
import { legLabel } from '@/engine/construct';
import { searchKey } from '@/engine/pipeline';
import { rank } from '@/engine/rank';
import { clock, shortDate } from '@/engine/time';
import type { Preference, ScoredPlan } from '@/engine/types';
import { HandoffSheet } from '@/features/handoff/HandoffSheet';
import { useStore } from '@/store';
import { isPreference, queryParams, readQuery } from '@/store/url';
import { ComparePanel, ExplainPanel } from './Panels';

/** Shared axis for every plan: earliest departure to a little past the deadline. */
function buildAxis(plans: ScoredPlan[], deadline: number): Axis {
  const start = Math.floor((Math.min(...plans.map((p) => p.depart)) - 3) / 5) * 5;
  return { start, end: deadline + Math.max(6, (deadline - start) * 0.09) };
}

export function ResultsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const fallbackCity = useStore((s) => s.city);
  const learnedVersion = useStore((s) => s.learnedVersion);
  const stamp = useStore((s) => s.resultStamp);
  const result = useStore((s) => s.result);
  const errors = useStore((s) => s.errors);
  const storedPref = useStore((s) => s.preference);
  const hoverLeg = useStore((s) => s.hoverLeg);
  const setHoverLeg = useStore((s) => s.setHoverLeg);
  const [explain, setExplain] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const [showFiltered, setShowFiltered] = useState(false);
  const cards = useRef<Record<string, HTMLButtonElement | null>>({});

  const query = useMemo(() => readQuery(params, fallbackCity), [params, fallbackCity]);
  const key = searchKey(query);
  const prefParam = params.get('pref');
  const preference: Preference = isPreference(prefParam) ? prefParam : storedPref;
  const ready = stamp === `${key}#${learnedVersion}`;

  useEffect(() => {
    // One frame first, so the loader paints before the search runs.
    const id = window.setTimeout(() => useStore.getState().search(query), 60);
    return () => window.clearTimeout(id);
  }, [key, learnedVersion]);
  useEffect(() => {
    useStore.getState().setPreference(preference);
  }, [preference]);

  const viable = ready ? result?.viable : undefined;
  const ranked = useMemo(() => (viable ? rank(viable, preference) : []), [viable, preference]);
  const selected = ranked.find((p) => p.id === params.get('plan')) ?? ranked[0];
  const selectedId = selected?.id ?? null;
  useEffect(() => {
    useStore.getState().selectPlan(selectedId);
  }, [selectedId]);
  const axis = useMemo(() => (viable?.length ? buildAxis(viable, query.deadline) : null), [viable, query.deadline]);

  const update = (patch: Record<string, string | null>): void => {
    // Read from the address bar: it is already current when updates come faster than renders.
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };
  // A new preference shows its own winner, so the old selection is dropped.
  const changePreference = (p: Preference): void => update({ pref: p, plan: null });
  const onKeyDown = (e: KeyboardEvent): void => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!step || !selected) return;
    e.preventDefault();
    // Focus moves at once while the URL catches up, so count from the focused card.
    const i = ranked.findIndex((p) => cards.current[p.id] === e.currentTarget);
    const next = ranked[(i + step + ranked.length) % ranked.length];
    update({ plan: next.id });
    cards.current[next.id]?.focus();
  };

  const wrap = 'relative bg-white md:min-h-[calc(100dvh-56px)] md:w-[min(720px,56vw)]';
  if (!ready) {
    return (
      <main className={wrap}>
        <div className="px-8 py-16"><DrawnLoader label={`Building journeys to arrive by ${Number.isFinite(query.deadline) ? clock(query.deadline) : 'your deadline'}`} /></div>
      </main>
    );
  }
  if (errors.length || !result) {
    const planLink = `/plan?city=${query.city}`;
    return (
      <main className={`${wrap} p-6 md:p-8`}>
        <Empty title="This search needs a change" body={errors.map((e) => e.message).join(' ')}>
          <Button tone="primary" onClick={() => navigate(errors[0]?.suggestCity ? `/plan?city=${errors[0].suggestCity}` : planLink)}>Edit search</Button>
        </Empty>
      </main>
    );
  }

  const compareId = params.get('compare');
  const compareA = ranked.find((p) => p.id === compareId?.split(',')[0]);
  const compareB = ranked.find((p) => p.id === compareId?.split(',')[1]);
  const other = ranked.find((p) => p.id !== selected?.id);
  const origin = result.origin.name;
  const dest = result.dest.name;
  const ticks: number[] = [];
  if (axis) {
    const span = axis.end - axis.start;
    const step = span > 150 ? 30 : span > 70 ? 15 : 10;
    for (let t = Math.ceil(axis.start / step) * step; t < query.deadline - step * 0.6; t += step) ticks.push(t);
  }

  return (
    <main className={wrap}>
      <header className="px-6 pt-6 pb-5 md:px-8">
        <div className="flex items-baseline justify-between gap-6">
          <h1 className="text-[28px] leading-9 font-medium tracking-[-0.03em]">{origin} to {dest}</h1>
          <Link to={`/plan?city=${query.city}&from=${query.fromId}&to=${query.toId}&by=${clock(query.deadline)}`} className="shrink-0 text-[13px] underline underline-offset-4">Edit search</Link>
        </div>
        <p className="text-soft">
          Arrive by <span className="num text-ink">{clock(query.deadline)}</span>, {shortDate(query.date)}. {query.weather === 'dry' ? 'Dry' : query.weather === 'rain' ? 'Rain' : 'Heavy rain'} conditions.
        </p>
        <div className="mt-4"><PreferenceSelector value={preference} onChange={changePreference} /></div>
        {result.alerts.length > 0 && (
          <ul className="mt-3 text-[13px] text-soft" aria-label="Service alerts">
            {result.alerts.map((a) => <li key={a.text}>{a.text}</li>)}
          </ul>
        )}
      </header>

      {ranked.length === 0 || !axis || !selected ? (
        <div className="px-6 md:px-8">
          <Empty
            title={`Nothing reliably reaches ${dest} by ${clock(query.deadline)}`}
            body={result.earliestReliable ? `The earliest time we can plan for with confidence is ${clock(result.earliestReliable)}.` : 'Try a later deadline or another day.'}
          >
            {result.earliestReliable !== null && (
              <Button tone="primary" onClick={() => navigate(`/results${queryParams({ ...query, deadline: result.earliestReliable! }, { pref: preference })}`)}>
                Plan for {clock(result.earliestReliable)}
              </Button>
            )}
          </Empty>
        </div>
      ) : (
        <section aria-label="Journeys" className="border-t border-ink">
          <div className="relative">
          {/* Time axis shared by every plan, with the deadline as its datum. */}
          <div className="relative mx-6 h-8 md:mx-8" aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} className="absolute top-2 -translate-x-1/2 num text-2xs text-soft" style={{ left: `${axisX(axis, t)}%` }}>{clock(t)}</span>
            ))}
            <span className="absolute top-1 -translate-x-1/2 bg-now px-1.5 num text-2xs leading-5 font-medium text-white" style={{ left: `${axisX(axis, query.deadline)}%` }}>{clock(query.deadline)}</span>
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-6 left-6 z-10 md:right-8 md:left-8" aria-hidden="true">
            {ticks.map((t) => <span key={t} className="absolute top-8 bottom-0 w-px bg-ink/[0.07]" style={{ left: `${axisX(axis, t)}%` }} />)}
          </div>
          <div role="tablist" aria-label="Ranked journeys" aria-orientation="vertical">
            {ranked.map((plan) => (
              <motion.div key={plan.id} layout="position" transition={{ duration: 0.6, ease: EASE }} className="relative border-t border-hair pb-2 first:border-ink">
                <PlanCard
                  plan={plan} axis={axis} selected={plan.id === selected.id} hoverLeg={hoverLeg}
                  onSelect={() => update({ plan: plan.id })} onHoverLeg={setHoverLeg} onKeyDown={onKeyDown}
                  buttonRef={(el) => {
                    cards.current[plan.id] = el;
                  }}
                />
                {/* The deadline rule, redrawn per row so it lines up with each arrival curve. */}
                <div className="pointer-events-none absolute right-6 bottom-2 left-6 h-[60px] md:right-8 md:left-8" aria-hidden="true">
                  <span className="absolute inset-y-0 -ml-px w-0.5 bg-now" style={{ left: `${axisX(axis, query.deadline)}%` }} />
                </div>
              </motion.div>
            ))}
          </div>
          </div>

          <div id="plan-detail" role="tabpanel" aria-labelledby={`plan-${selected.id}`} className="sticky bottom-0 z-20 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-ink bg-white px-6 py-4 max-md:bottom-14 md:px-8">
            <Button tone="primary" onClick={() => setHandoff(true)}>Start journey</Button>
            <Button tone="quiet" onClick={() => setExplain(true)}>Explain this score</Button>
            {other && <Button tone="quiet" onClick={() => update({ compare: `${selected.id},${other.id}` })}>Compare</Button>}
            <p className="ml-auto text-right text-[13px] leading-5 text-soft max-lg:hidden">
              Leave at <span className="num text-ink">{clock(selected.depart)}</span>
              <span className="block">{selected.title}</span>
            </p>
          </div>

          <section className="px-6 py-8 md:px-8">
            <h2 className="text-lg font-medium">Backups for {selected.title}</h2>
            <ul className="mt-3 border-y border-ink">
              {selected.backups.map((b) => (
                <li key={b.id} className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-b border-hair py-3 last:border-b-0">
                  <span className="font-medium">{b.trigger}</span>
                  <span className="text-right num">{percent(b.p)}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    {b.legs.filter((l) => l.mode !== 'walk').map((l) => <ModeTag key={l.id} mode={l.mode} label={legLabel(l)} />)}
                    <span className="text-[13px] text-soft">{b.summary.charAt(0).toUpperCase() + b.summary.slice(1)}</span>
                  </span>
                  <span className="text-right num text-[13px] text-soft">{clock(b.arrive)}</span>
                </li>
              ))}
              {selected.backups.length === 0 && <li className="py-3 text-soft">No other route avoids this leg at that hour.</li>}
            </ul>
          </section>
        </section>
      )}

      {result.filtered.length > 0 && (
        <section className="border-t border-ink px-6 py-4 md:px-8">
          <button type="button" aria-expanded={showFiltered} aria-controls="filtered" className="flex w-full items-center justify-between py-2 text-left" onClick={() => setShowFiltered(!showFiltered)}>
            <span className="font-medium">Filtered out <span className="ml-1 num font-normal text-soft">{result.filtered.length}</span></span>
            <span className="text-[13px] underline underline-offset-4">{showFiltered ? 'Hide' : 'Show reasons'}</span>
          </button>
          {showFiltered && (
            <ul id="filtered" className="mt-2 border-t border-hair">
              {result.filtered.map((f) => (
                <li key={f.plan.id} className="grid grid-cols-[1fr_56px] gap-x-6 border-b border-hair py-3 last:border-b-0">
                  <span>{f.plan.title}{f.plan.profile === 'Latest start' && <span className="text-soft">, latest start</span>}</span>
                  <span className="text-right num text-soft">{percent(f.p, 1)}</span>
                  <span className="text-[13px] text-soft">{f.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {selected && axis && (
        <>
          <Drawer open={explain} onClose={() => setExplain(false)} kicker={selected.title} title="Why this score">
            <ExplainPanel plan={selected} deadline={query.deadline} preference={preference} />
          </Drawer>
          <Drawer open={!!compareA && !!compareB} onClose={() => update({ compare: null })} title="Compare two plans" wide>
            {compareA && compareB && (
              <ComparePanel
                plans={ranked} a={compareA} b={compareB} axis={axis} deadline={query.deadline}
                onPick={(side, id) => update({ compare: side === 'a' ? `${id},${compareB.id}` : `${compareA.id},${id}` })}
              />
            )}
          </Drawer>
          <HandoffSheet open={handoff} onClose={() => setHandoff(false)} plan={selected} result={result} preference={preference} />
        </>
      )}
    </main>
  );
}
