import { useEffect, useMemo, useRef, useState } from 'react';
import { ArchitectureDiagram, NODES, PULSE_SECONDS, STEPS, type NodeId } from '@/components/ui/ArchitectureDiagram';
import { Button, cx, Drawer } from '@/components/ui/kit';
import { clock } from '@/engine/time';
import { draftToQuery, useStore } from '@/store';
import { describeNodes } from './nodeData';

const STAGE_COLOR: Record<string, string> = {
  'Input and validation': 'var(--color-ink)',
  'Planning and analysis': 'var(--color-rail)',
  Execution: 'var(--color-deadline)',
  'Completion and learning': 'var(--color-ok)',
};

function StageBar({ name }: { name: string }) {
  return <span aria-hidden="true" className="mb-4 block h-[3px] w-10" style={{ backgroundColor: STAGE_COLOR[name] ?? 'var(--color-ink)' }} />;
}
const PAUSE_MS = PULSE_SECONDS * 1000 + 900;
const titleOf = (id: NodeId): string => NODES.find((n) => n.id === id)!.title.join(' ');

interface Stage {
  name: string;
  steps: { text: string; node: NodeId }[];
}
const STAGES: Stage[] = [
  { name: 'Input and validation', steps: [
    { text: 'You enter a destination, deadline and preference', node: 'ui' },
    { text: 'The request is checked', node: 'api' },
  ] },
  { name: 'Planning and analysis', steps: [
    { text: 'Timings and fares are read from each provider', node: 'integration' },
    { text: 'Several journeys are built', node: 'construction' },
    { text: 'On-time odds are worked out', node: 'risk' },
    { text: 'Plans are filtered and ranked', node: 'ranking' },
    { text: 'Backups are prepared', node: 'fallback' },
  ] },
  { name: 'Execution', steps: [{ text: 'You hand off to provider apps and set out', node: 'ui' }, { text: 'The trip is checked for delays', node: 'monitoring' }] },
  { name: 'Completion and learning', steps: [
    { text: 'You arrive', node: 'ui' },
    { text: 'Delay estimates are updated', node: 'data' },
    { text: 'The trip joins your insights', node: 'insight' },
  ] },
];

/** The delay check inside Execution: carry on, or switch route and keep checking. */
function DelayBranch() {
  return (
    <svg viewBox="0 0 280 152" className="mt-3 w-full max-w-[320px]" role="img" aria-label="Delay detected? No: continue. Yes: switch to a fallback, then keep checking.">
      <defs>
        <marker id="flow-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0.5 L7.5 4 L0 7.5 Z" fill="var(--color-ink)" /></marker>
      </defs>
      <g fill="none" stroke="var(--color-ink)">
        <path d="M76 8 L148 48 L76 88 L4 48 Z" fill="var(--color-panel)" />
        <path d="M148 48 H176" markerEnd="url(#flow-arrow)" stroke="var(--color-ok)" strokeWidth="1.5" />
        <path d="M76 88 V128 H168" markerEnd="url(#flow-arrow)" stroke="var(--color-deadline)" strokeWidth="1.5" />
        <path d="M228 108 V74 H120" markerEnd="url(#flow-arrow)" strokeDasharray="3 3" />
        <rect x="180" y="32" width="96" height="32" fill="var(--color-panel)" stroke="var(--color-ok)" strokeWidth="1.5" />
        <rect x="172" y="108" width="104" height="36" fill="var(--color-panel)" stroke="var(--color-bus)" strokeWidth="1.5" />
      </g>
      <g fontSize="12" className="fill-ink" textAnchor="middle">
        <text x="76" y="45">Delay</text>
        <text x="76" y="60">detected?</text>
        <text x="228" y="52">Continue</text>
        <text x="224" y="130">Use a fallback</text>
      </g>
      <g fontSize="11" className="fill-soft">
        <text x="153" y="42">No</text>
        <text x="84" y="120">Yes</text>
      </g>
    </svg>
  );
}

export function ArchitecturePage() {
  const city = useStore((s) => s.city);
  const stored = useStore((s) => s.result);
  const preference = useStore((s) => s.preference);
  const journey = useStore((s) => s.journey);
  const trips = useStore((s) => s.trips);
  const learned = useStore((s) => s.learned);
  const draft = useStore((s) => s.drafts[s.city]);
  const recent = useStore((s) => s.recents[s.city][0]);
  const t = useStore((s) => Math.floor(s.t));
  const [step, setStep] = useState(-1);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState<NodeId | null>(null);
  const [message, setMessage] = useState('');
  const diagram = useRef<HTMLDivElement>(null);
  const result = stored && stored.query.city === city ? stored : null;

  useEffect(() => {
    setStep(-1);
    setRunning(false);
    setMessage('');
  }, [city]);
  const nodes = useMemo(
    () => (result ? describeNodes({ result, preference, journey, t, trips, learned }) : null),
    [result, preference, journey, t, trips, learned],
  );
  useEffect(() => {
    if (!running) return;
    if (step >= STEPS.length - 1) {
      setRunning(false);
      return;
    }
    const id = window.setTimeout(() => setStep((s) => s + 1), step < 0 ? 100 : PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [running, step]);

  /** Uses the latest search in this city. On a first visit there isn't one, so it plans the current form. */
  const ensure = (): boolean => {
    if (result) return true;
    const toId = draft.toId || recent;
    useStore.getState().search(draftToQuery(city, { ...draft, toId }));
    const s = useStore.getState();
    if (s.result) return true;
    setMessage(s.errors[0]?.message ?? 'Search for a journey on the Plan page first.');
    return false;
  };
  const run = (): void => {
    if (!ensure()) return;
    setMessage('');
    setStep(-1);
    setRunning(true);
    diagram.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const go = (n: number): void => {
    if (!ensure()) return;
    setRunning(false);
    setStep(Math.min(STEPS.length - 1, Math.max(0, n)));
  };
  const current = step >= 0 ? STEPS[step].id : null;
  const info = current && nodes ? nodes[current] : null;
  const outputs = nodes ? (Object.fromEntries(Object.entries(nodes).map(([k, v]) => [k, v.output])) as Partial<Record<NodeId, string>>) : {};
  const finished = step === STEPS.length - 1;

  return (
    <main className="mx-auto max-w-[1376px] px-4 pb-16 md:px-8">
      <header className="grid items-end gap-x-16 gap-y-6 py-8 lg:grid-cols-[1fr_420px]">
        <h1 className="max-w-[16ch] text-[56px] leading-[56px] font-medium tracking-[-0.045em] max-sm:text-[40px] max-sm:leading-[44px]">How JourneySure plans your trip</h1>
        <div>
          <p className="text-soft">
            {result ? (
              <>Your last search was {result.origin.name} to {result.dest.name}, by <span className="num text-ink">{clock(result.query.deadline)}</span>. Follow it through the system and read what each part produced.</>
            ) : (
              <>You haven&rsquo;t searched in this city since opening the app. Running now uses the trip on your Plan page.</>
            )}
          </p>
          <Button tone="primary" className="mt-4" onClick={run}>Run with my last search</Button>
          {message && <p role="alert" className="mt-2 border-l-2 border-now pl-2 text-[13px]">{message}</p>}
        </div>
      </header>

      <section ref={diagram} aria-label="System architecture" className="scroll-mt-20 border border-ink bg-white">
        <div className="p-4 md:p-6">
          <ArchitectureDiagram outputs={outputs} step={step} onOpen={(id) => ensure() && setOpen(id)} />
        </div>
        <div className="grid items-center gap-x-8 gap-y-3 border-t border-ink px-6 py-3 md:min-h-[72px] md:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-2">
            <Button size="sm" disabled={step <= 0} onClick={() => go(step - 1)}>Back</Button>
            <Button size="sm" disabled={finished} onClick={() => go(step + 1)}>Next</Button>
            <Button size="sm" className="w-[72px]" onClick={() => (running ? setRunning(false) : step >= 0 && !finished ? setRunning(true) : run())}>
              {running ? 'Pause' : finished ? 'Replay' : 'Play'}
            </Button>
            <span className="ml-2 num text-[13px] text-soft" data-testid="arch-step">{Math.max(0, step + 1)}/{STEPS.length}</span>
          </div>
          <p className="text-[13px] leading-5" aria-live="polite">
            {current && info ? (
              <>
                <span className="font-medium">{titleOf(current)}</span>: <span className="num">{info.output}</span>.{' '}
                <button type="button" className="underline underline-offset-4" onClick={() => setOpen(current)}>See its data</button>
              </>
            ) : (
              <span className="text-soft">Select any part to see what it does and the data it handled.</span>
            )}
          </p>
        </div>
      </section>

      <section className="mt-16" aria-labelledby="flow">
        <h2 id="flow" className="text-[28px] leading-9 font-medium tracking-[-0.03em]">From request to arrival</h2>
        <ol className="mt-6 grid gap-px border border-ink bg-ink md:grid-cols-2 lg:grid-cols-[1fr_1.25fr_1.25fr_1fr]">
          {STAGES.map((stage) => (
            <li key={stage.name} className="bg-white p-6">
              <StageBar name={stage.name} />
              <h3 className="text-lg leading-6 font-medium">{stage.name}</h3>
              <ol className="mt-5 border-l border-ink">
                {stage.steps.map((s, i) => {
                  const on = current === s.node && (s.node !== 'ui' || stage === STAGES[0]);
                  return (
                    <li key={i} className={cx('relative py-2 pl-5 text-[14px] leading-5', on && 'font-medium')}>
                      <span aria-hidden="true" className={cx('absolute left-0 w-3', on ? 'top-4 h-[3px] bg-now' : 'top-[17px] h-px bg-ink')} />
                      <button type="button" className="text-left underline-offset-4 hover:underline" onClick={() => ensure() && setOpen(s.node)}>{s.text}</button>
                    </li>
                  );
                })}
              </ol>
              {stage.name === 'Execution' && <DelayBranch />}
            </li>
          ))}
        </ol>
      </section>

      <Drawer open={open !== null && !!nodes} onClose={() => setOpen(null)} kicker={result ? `${result.origin.name} to ${result.dest.name}` : undefined} title={open ? titleOf(open) : ''}>
        {open && nodes && (
          <>
            <p className="mb-6 max-w-[56ch]">{nodes[open].what}</p>
            {nodes[open].detail}
          </>
        )}
      </Drawer>
    </main>
  );
}
