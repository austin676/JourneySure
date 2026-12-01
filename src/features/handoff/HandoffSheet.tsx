import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Drawer, ModeTag, percent } from '@/components/ui/kit';
import { fromName, legLabel, toName } from '@/engine/construct';
import { adapters } from '@/engine/providers';
import { clock, duration } from '@/engine/time';
import type { Leg, Preference, ScoredPlan, SearchResult } from '@/engine/types';
import { useStore } from '@/store';
import { queryParams } from '@/store/url';

function LegRow({ leg }: { leg: Leg }) {
  const [opened, setOpened] = useState(false);
  const [choice, setChoice] = useState(leg.provider);
  useEffect(() => setChoice(leg.provider), [leg.provider]);
  const adapter = adapters[choice];
  const quote = leg.quotes.find((q) => q.provider === choice);
  const walking = leg.mode === 'walk';
  return (
    <li className="border-b border-hair py-4 last:border-b-0">
      <div className="grid grid-cols-[1fr_auto] gap-x-6">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <ModeTag mode={leg.mode} label={legLabel(leg)} />
            <span className="num text-[13px]">{clock(leg.depart)}&#8202;&ndash;&#8202;{clock(leg.arrive)}</span>
          </div>
          <p className="mt-1">{fromName(leg)} to {toName(leg)}</p>
          <p className="text-[13px] text-soft">
            {walking
              ? `${leg.walkMetres} m on foot, ${duration(leg.arrive - leg.depart)}`
              : `${adapter.name}${leg.lineId ? `, ${leg.mode === 'bus' ? `${leg.platform?.toLowerCase()} side` : `platform ${leg.platform}`} towards ${leg.towards}` : `, pickup about ${Math.round(leg.depart - leg.ready)} min after you book`}`}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[17px]">{walking ? 'Free' : `₹${quote?.amount ?? leg.fare}`}</p>
          {!walking && <p className="text-[13px] text-soft">{quote?.note ?? 'estimate'}</p>}
        </div>
      </div>
      {leg.quotes.length > 1 && (
        <fieldset className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
          <legend className="sr-only">Ride provider</legend>
          {leg.quotes.map((q) => (
            <label key={q.provider} className="flex cursor-pointer items-center gap-2">
              <input
                type="radio" name={`quote-${leg.id}`} checked={q.provider === choice} className="accent-ink"
                onChange={() => {
                  setChoice(q.provider);
                  setOpened(false);
                }}
              />
              {adapters[q.provider].name} <span className="num text-soft">&#8377;{q.amount}</span>
            </label>
          ))}
        </fieldset>
      )}
      {!walking && (
        <div className="mt-3 flex items-center gap-4">
          <Button size="sm" onClick={() => setOpened(true)}>Open in app</Button>
          <p className="min-w-0 text-[13px] leading-5 text-soft" aria-live="polite">
            {opened ? `Ready to hand over to ${adapter.app}. You book and pay there.` : `Booking continues in ${adapter.app}.`}
          </p>
        </div>
      )}
    </li>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  plan: ScoredPlan;
  result: SearchResult;
  preference: Preference;
}
export function HandoffSheet({ open, onClose, plan, result, preference }: Props) {
  const navigate = useNavigate();
  const journey = useStore((s) => s.journey);
  const [shared, setShared] = useState('');
  useEffect(() => {
    if (open) setShared('');
  }, [open]);
  const other = journey?.status === 'active' && journey.planId !== plan.id ? journey : null;

  const share = async (): Promise<void> => {
    const url = `${window.location.origin}/results${queryParams(result.query, { pref: preference, plan: plan.id })}`;
    const text = `${result.origin.name} to ${result.dest.name}, leave ${clock(plan.depart)}, arrive ${clock(plan.arrive)} on ${plan.title}`;
    try {
      if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'JourneySure plan', text, url });
        setShared('Shared');
      } else {
        await navigator.clipboard.writeText(url);
        setShared('Link copied');
      }
    } catch {
      setShared('Copy the link from the address bar instead');
    }
  };
  const begin = (): void => {
    useStore.getState().begin(plan, result);
    navigate(`/journey/${plan.id}/leg/${plan.legs[0].id}${queryParams(result.query, { pref: preference })}`);
  };

  return (
    <Drawer open={open} onClose={onClose} kicker={`Leave ${clock(plan.depart)}, arrive ${clock(plan.arrive)}`} title={plan.title}>
      <p className="max-w-[52ch] text-soft">
        JourneySure plans and watches the trip. It does not book or take payment. Each ticket or ride is completed in its provider&rsquo;s own app. Fares are estimates.
      </p>
      <ol className="mt-4 border-y border-ink">
        {plan.legs.map((leg) => <LegRow key={leg.id} leg={leg} />)}
      </ol>
      <dl className="mt-4 grid grid-cols-3 gap-4 text-[13px] text-soft">
        <div><dt>Total fare</dt><dd className="num text-[22px] text-ink">&#8377;{plan.fare}</dd></div>
        <div><dt>On time</dt><dd className="num text-[22px] text-ink">{percent(plan.risk.p)}</dd></div>
        <div><dt>Backups</dt><dd className="num text-[22px] text-ink">{plan.backups.length}</dd></div>
      </dl>
      {other && (
        <p className="mt-6 border-l-2 border-now pl-3 text-[13px]">
          Your trip to {other.dest.name} is still running. Beginning this one ends it without saving.
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button tone="primary" onClick={begin}>Begin live journey</Button>
        <Button onClick={share}>Share plan</Button>
        <span className="text-[13px] text-soft" role="status">{shared}</span>
      </div>
    </Drawer>
  );
}
