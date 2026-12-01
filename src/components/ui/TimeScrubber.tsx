import { clock } from '@/engine/time';
import { cx } from './kit';

interface Props {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (t: number) => void;
  /** Minutes between minor ticks. */
  minor: number;
  /** Minutes between labelled ticks. */
  major: number;
  deadline?: number;
  disabled?: boolean;
  className?: string;
}

/** A ruled time scale with a red "now" hairline. A native range input handles pointer, touch and keys. */
export function TimeScrubber({ label, min, max, value, onChange, minor, major, deadline, disabled, className }: Props) {
  const x = (t: number): string => `${((t - min) / (max - min)) * 100}%`;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / minor) * minor; t <= max; t += minor) ticks.push(t);
  const fits = (t: number): boolean => {
    const f = (t - min) / (max - min);
    return f > 0.02 && f < 0.97;
  };
  return (
    <div className={cx('relative h-10 select-none', className)}>
      <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <line x1="0" x2="100%" y1="22" y2="22" stroke="#0E1317" />
        {ticks.map((t) => (
          <line key={t} x1={x(t)} x2={x(t)} y1={t % major === 0 ? 12 : 17} y2="22" stroke="#0E1317" opacity={t % major === 0 ? 1 : 0.4} />
        ))}
        {ticks.filter((t) => t % major === 0 && fits(t)).map((t) => (
          <text key={t} x={x(t)} y="36" textAnchor="middle" className="fill-soft num" fontSize="10">{clock(t)}</text>
        ))}
        {deadline !== undefined && deadline <= max && deadline >= min && <line x1={x(deadline)} x2={x(deadline)} y1="4" y2="26" stroke="#0E1317" strokeWidth="2" />}
        <line x1={x(value)} x2={x(value)} y1="0" y2="28" stroke="#D6342C" strokeWidth="2" />
        <circle cx={x(value)} cy="22" r="4" fill="#D6342C" stroke="#fff" strokeWidth="2" />
      </svg>
      <input
        type="range" aria-label={label} aria-valuetext={clock(value)} className="scrub absolute inset-0"
        min={min} max={max} step={0.25} value={value} disabled={disabled}
        onChange={(e) => {
          // The last whole step can fall just short of the end, so treat it as the end.
          const v = Number(e.target.value);
          onChange(v > max - 0.25 ? max : v);
        }}
      />
    </div>
  );
}
