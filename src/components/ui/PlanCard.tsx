import type { KeyboardEvent } from 'react';
import { clock, duration } from '@/engine/time';
import type { ScoredPlan } from '@/engine/types';
import { cx, percent, RiskBar } from './kit';
import { riskTone } from './modes';
import { LegStrip, type Axis } from './LegStrip';

interface Props {
  plan: ScoredPlan;
  axis: Axis;
  selected: boolean;
  hoverLeg: string | null;
  onSelect: () => void;
  onHoverLeg: (id: string | null) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
}

export function PlanCard({ plan, axis, selected, hoverLeg, onSelect, onHoverLeg, onKeyDown, buttonRef }: Props) {
  const n = plan.backups.length;
  // A backup that cannot make the deadline still helps, but it should not read as a safety net.
  const inTime = plan.backups.filter((b) => b.p >= 0.1).length;
  return (
    <div className="relative">
      {selected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-ink" />}
      <button
        ref={buttonRef} type="button" role="tab" id={`plan-${plan.id}`} aria-selected={selected} aria-controls="plan-detail"
        tabIndex={selected ? 0 : -1} onClick={onSelect} onKeyDown={onKeyDown}
        className={cx('block w-full pt-4 text-left transition-colors duration-300 focus-visible:relative focus-visible:z-20', !selected && 'hover:bg-wash/70')}
      >
        <span className="grid grid-cols-[1fr_128px] items-start gap-x-6 px-6 md:px-8">
          <span className="min-w-0">
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span className="num text-[22px] leading-7 tracking-[-0.04em]">{clock(plan.depart)}&#8202;&ndash;&#8202;{clock(plan.arrive)}</span>
              <span className={cx('truncate', selected && 'font-medium')}>{plan.title}</span>
            </span>
            <span className="mt-0.5 flex flex-wrap gap-x-4 text-[13px] text-soft">
              <span className="num">{duration(plan.minutes)}</span>
              <span className="num">&#8377;{plan.fare}</span>
              <span className="num">{plan.walkMetres} m walk</span>
              <span>{plan.transfers === 0 ? 'no changes' : plan.transfers === 1 ? '1 change' : `${plan.transfers} changes`}</span>
            </span>
          </span>
          <span className="block text-right">
            <span className={cx('num text-[22px] leading-7 font-medium tracking-[-0.04em]', riskTone(plan.risk.p).textClass)}>{percent(plan.risk.p)}</span>
            <RiskBar p={plan.risk.p} className="mt-1.5" />
          </span>
        </span>
        <span className="mt-1 grid grid-cols-[1fr_auto] gap-x-6 px-6 text-[13px] md:px-8">
          <span className="truncate text-soft">{plan.risk.mainRisk}</span>
          <span>{inTime ? `${inTime} ${inTime === 1 ? 'backup' : 'backups'} ready` : n ? `${n} ${n === 1 ? 'backup' : 'backups'} ready, late` : 'no backup'}</span>
        </span>
      </button>
      <div className="mx-6 md:mx-8" onClick={onSelect}>
        <LegStrip
          legs={plan.legs} axis={axis} dist={plan.risk.dist} active={selected}
          hoverLeg={selected ? hoverLeg : null} onHover={selected ? onHoverLeg : undefined}
        />
      </div>
    </div>
  );
}
