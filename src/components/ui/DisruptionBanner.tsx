import { motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { legLabel } from '@/engine/construct';
import { clock, duration } from '@/engine/time';
import type { FallbackOption, PendingDecision } from '@/engine/types';
import { Button, cx, EASE, ModeTag, percent } from './kit';
import { MODES, riskTone } from './modes';

interface ListProps {
  options: FallbackOption[];
  deadline: number;
  /** Odds of staying put. Only an option that beats this is recommended. */
  stay: number;
  onAccept: (id: string) => void;
}
export function FallbackList({ options, deadline, stay, onAccept }: ListProps) {
  return (
    <ul className="border-t border-ink">
      {options.map((o, i) => {
        const slack = deadline - Math.floor(o.arrive);
        return (
          <li
            key={o.id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b border-hair py-3 pl-3"
            style={{ borderLeft: `3px solid ${MODES[(o.legs.find((l) => l.mode !== 'walk') ?? o.legs[0]).mode].color}` }}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap gap-2">
                {o.legs.map((l) => (l.mode === 'walk' && o.legs.length > 1 ? null : <ModeTag key={l.id} mode={l.mode} label={legLabel(l)} />))}
              </div>
              <p className="mt-1 text-[13px] leading-5 text-soft">
                {o.cut ? `From ${o.cut.leg.to.name}: ` : `From ${o.legs[0].from.name}: `}{o.summary}. Expected <span className="num">{clock(o.arrive)}</span>,{' '}
                {slack >= 0 ? `${duration(slack)} to spare` : `${duration(-slack)} late`}
                {o.extraFare > 0 ? `, ₹${o.extraFare} more` : o.extraFare < 0 ? `, ₹${-o.extraFare} less` : ''}.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className={cx('num text-[22px] font-medium tracking-[-0.04em]', riskTone(o.p).textClass)}>{percent(o.p)}</span>
              <Button size="sm" tone={i === 0 && o.p > stay + 0.01 ? 'primary' : 'line'} onClick={() => onAccept(o.id)} aria-label={`Switch to ${o.title}, ${percent(o.p)} on time`}>Switch</Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

interface Props {
  pending: PendingDecision;
  deadline: number;
  onAccept: (id: string) => void;
  onDecline: () => void;
}
/** Says what changed, what it does to the odds, and what can be done. The trip clock waits. */
export function DisruptionBanner({ pending, deadline, onAccept, onDecline }: Props) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  const better = pending.options.some((o) => o.p > pending.pStay + 0.01);
  return (
    <motion.section
      ref={ref} tabIndex={-1} aria-label="Trip disruption" role="alertdialog" aria-describedby="disruption-detail" data-lenis-prevent
      className="max-h-full overflow-y-auto border border-ink bg-white p-5 outline-none"
      initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.5, ease: EASE }}
    >
      <div className="grid grid-cols-[1fr_auto] gap-x-8">
        <div>
          <h2 className="text-lg font-medium">{pending.title}</h2>
          <p id="disruption-detail" className="text-[13px] leading-5 text-soft">{pending.detail}</p>
        </div>
        <p className="text-right" aria-label={`On-time chance fell from ${percent(pending.pBefore)} to ${percent(pending.pStay)}`}>
          <span className="num text-[13px] text-soft">{percent(pending.pBefore)} &rarr;</span>{' '}
          <span className={cx('num text-[28px] leading-8 font-medium tracking-[-0.04em]', riskTone(pending.pStay).textClass)}>{percent(pending.pStay)}</span>
          <span className="block text-[13px] text-soft">on time if you stay</span>
        </p>
      </div>
      <div className="mt-4">
        {pending.options.length > 0 ? (
          <FallbackList options={pending.options} deadline={deadline} stay={pending.pStay} onAccept={onAccept} />
        ) : (
          <p className="border-y border-ink py-3 text-[13px]">No quicker way on from here. Staying is the best choice.</p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button size="sm" tone={better ? 'line' : 'primary'} onClick={onDecline}>Stay on this plan</Button>
        <p className="text-[13px] text-soft">
          Expected <span className="num">{clock(pending.stayArrive)}</span>.{pending.options.length > 0 && !better ? ' Staying gives you the best odds.' : ' The trip clock is paused.'}
        </p>
      </div>
    </motion.section>
  );
}
