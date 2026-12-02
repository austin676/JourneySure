import type { ReactNode } from 'react';
import { cx, ModeTag, percent, signed } from '@/components/ui/kit';
import { riskTone } from '@/components/ui/modes';
import { axisX, LegStrip, type Axis } from '@/components/ui/LegStrip';
import { legLabel } from '@/engine/construct';
import { FLOOR, PREFERENCES } from '@/engine/rank';
import { clock, duration } from '@/engine/time';
import type { Preference, RiskFactor, ScoredPlan } from '@/engine/types';

function FactorRow({ f, max }: { f: RiskFactor; max: number }) {
  const w = (Math.abs(f.impact) / max) * 50;
  const small = Math.abs(f.impact) < 0.05;
  return (
    <li className="border-b border-hair py-4 last:border-b-0">
      <div className="grid grid-cols-[1fr_120px_64px] items-center gap-4">
        <span className={cx('font-medium', small && 'font-normal text-soft')}>{f.label}</span>
        <svg width="120" height="12" aria-hidden="true">
          <line x1="60" x2="60" y1="0" y2="12" stroke="#0E1317" />
          {!small && <rect x={f.impact < 0 ? 60 - w * 1.2 : 60} y="3" width={w * 1.2} height="6" fill={f.impact < 0 ? '#0E1317' : '#AEB6BC'} />}
        </svg>
        <span className={cx('text-right num text-[13px]', small && 'text-soft')}>{signed(f.impact)} pts</span>
      </div>
      <p className="mt-1 max-w-[56ch] text-[13px] leading-5 text-soft">{f.reason}</p>
    </li>
  );
}

/** Why a plan has the odds it has, and why it ranks where it does. */
export function ExplainPanel({ plan, deadline, preference }: { plan: ScoredPlan; deadline: number; preference: Preference }) {
  const { risk } = plan;
  const max = Math.max(4, ...risk.factors.map((f) => Math.abs(f.impact)));
  const pref = PREFERENCES.find((p) => p.id === preference)!;
  return (
    <div className="grid gap-10">
      <section>
        <p className={cx('num text-[48px] leading-none font-medium tracking-[-0.05em]', riskTone(risk.p).textClass)}>{percent(risk.p, 1)}</p>
        <p className="mt-3 max-w-[50ch] text-soft">
          Chance of reaching the destination by {clock(deadline)} if you leave at {clock(plan.depart)}. Eight trips in ten arrive
          between <span className="num text-ink">{clock(risk.p10)}</span> and <span className="num text-ink">{clock(risk.p90)}</span>.
        </p>
      </section>
      <section>
        <h3 className="font-medium">What moves the odds</h3>
        <p className="text-[13px] text-soft">Each row is what one cause does to the odds, found by scoring the trip again without it. Bars to the left lower them. Causes overlap, so the rows do not add up.</p>
        <ul className="mt-3 border-y border-ink">
          {risk.factors.map((f) => <FactorRow key={f.id} f={f} max={max} />)}
        </ul>
      </section>
      <section>
        <h3 className="font-medium">Expected delay by leg</h3>
        <table className="mt-3 w-full border-y border-ink text-[13px]">
          <thead>
            <tr className="border-b border-hair text-left text-soft">
              <th className="py-2 font-normal">Leg</th>
              <th className="py-2 text-right font-normal">Average</th>
              <th className="py-2 text-right font-normal">Spread</th>
            </tr>
          </thead>
          <tbody>
            {plan.legs.map((l, i) => (
              <tr key={l.id} className="border-b border-hair last:border-b-0">
                <td className="py-2">
                  <ModeTag mode={l.mode} label={legLabel(l)} />
                  {i === risk.riskiestLeg && <span className="ml-3 text-soft">riskiest</span>}
                </td>
                <td className="py-2 text-right num">{risk.legDelays[i].mean.toFixed(1)} min</td>
                <td className="py-2 text-right num">&plusmn;{risk.legDelays[i].sd.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h3 className="font-medium">
          {pref.label} score: <span className="num">{plan.score.toFixed(0)}</span> of 100
        </h3>
        <p className="text-[13px] text-soft">Each measure is scaled between the best and worst plan on offer, then weighted. Plans under {FLOOR * 100}% never reach this stage.</p>
        <ul className="mt-3 border-y border-ink">
          {plan.terms.map((t) => (
            <li key={t.label} className="grid grid-cols-[1fr_88px_72px_56px] items-center gap-4 border-b border-hair py-2 text-[13px] last:border-b-0">
              <span>{t.label}</span>
              <span className="num text-soft">{t.value}</span>
              <span className="relative h-1 bg-hair" aria-hidden="true">
                <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${(t.points / t.weight) * 100}%` }} />
              </span>
              <span className="text-right num">{t.points.toFixed(0)}/{t.weight}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

type Better = 'low' | 'high';
const ROWS: { label: string; value: (p: ScoredPlan) => number; show: (v: number) => string; better: Better }[] = [
  { label: 'On time', value: (p) => p.risk.p, show: (v) => percent(v, 1), better: 'high' },
  { label: 'Leave at', value: (p) => p.depart, show: clock, better: 'high' },
  { label: 'Door to door', value: (p) => p.minutes, show: duration, better: 'low' },
  { label: 'Fare', value: (p) => p.fare, show: (v) => `₹${v}`, better: 'low' },
  { label: 'Walking', value: (p) => p.walkMetres, show: (v) => `${v} m`, better: 'low' },
  { label: 'Changes', value: (p) => p.transfers, show: String, better: 'low' },
  { label: 'Waiting', value: (p) => p.waitMinutes, show: (v) => `${Math.round(v)} min`, better: 'low' },
  { label: 'Arrival spread', value: (p) => p.risk.p90 - p.risk.p10, show: (v) => `${Math.round(v)} min`, better: 'low' },
  { label: 'Backups', value: (p) => p.backups.length, show: String, better: 'high' },
];

export function ComparePanel({ plans, a, b, axis, deadline, onPick }: { plans: ScoredPlan[]; a: ScoredPlan; b: ScoredPlan; axis: Axis; deadline: number; onPick: (side: 'a' | 'b', id: string) => void }) {
  const select = (side: 'a' | 'b', plan: ScoredPlan, other: ScoredPlan): ReactNode => (
    <div className="min-w-0">
      <label className="eyebrow mb-1 block" htmlFor={`cmp-${side}`}>{side === 'a' ? 'First plan' : 'Second plan'}</label>
      <select id={`cmp-${side}`} className="field h-10 text-[14px]" value={plan.id} onChange={(e) => onPick(side, e.target.value)}>
        {plans.filter((p) => p.id !== other.id).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
    </div>
  );
  return (
    <div className="grid gap-8">
      <div className="grid grid-cols-2 gap-6">
        {select('a', a, b)}
        {select('b', b, a)}
      </div>
      <div className="relative grid gap-6 border-y border-ink pt-6 pb-8">
        <span aria-hidden="true" className="absolute inset-y-0 -ml-px w-0.5 bg-now" style={{ left: `${axisX(axis, deadline)}%` }} />
        <span className="absolute bottom-1 -translate-x-1/2 bg-white px-1 num text-2xs" style={{ left: `${axisX(axis, deadline)}%` }}>{clock(deadline)}</span>
        {[a, b].map((p) => (
          <div key={p.id}>
            <p className="text-[13px]">{p.title}</p>
            <LegStrip legs={p.legs} axis={axis} dist={p.risk.dist} active />
          </div>
        ))}
      </div>
      <table className="w-full text-[14px]">
        <thead>
          <tr className="border-b border-ink text-left">
            <th className="w-[34%] py-2 font-normal text-soft">Measure</th>
            <th className="py-2 font-medium">{a.title}</th>
            <th className="py-2 font-medium">{b.title}</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => {
            const va = r.value(a);
            const vb = r.value(b);
            const same = r.show(va) === r.show(vb);
            const aWins = !same && (r.better === 'low' ? va < vb : va > vb);
            const cell = (v: number, win: boolean): ReactNode => (
              <td className={cx('py-2 num', win ? 'font-semibold' : 'text-soft')}>
                {r.show(v)}
                {win && <span className="ml-2 font-sans text-[12px] font-normal">better</span>}
              </td>
            );
            return (
              <tr key={r.label} className="border-b border-hair">
                <th scope="row" className="py-2 text-left font-normal text-soft">{r.label}</th>
                {cell(va, aWins)}
                {cell(vb, !same && !aWins)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
