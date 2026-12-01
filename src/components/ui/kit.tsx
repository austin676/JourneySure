import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { Mode } from '@/engine/types';
import { MODES } from './modes';

export const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
export const EASE = [0.22, 0.8, 0.24, 1] as const;
/** Odds short of certain never round up to 100%, and slim ones never round down to nothing. */
export function percent(p: number, digits = 0): string {
  const step = 10 ** -digits;
  if (p > 0 && p * 100 < step / 2) return `<${step.toFixed(digits)}%`;
  return `${(p < 1 ? Math.min(100 - step, p * 100) : 100).toFixed(digits)}%`;
}
export const signed = (n: number, digits = 1): string => {
  const v = Number(n.toFixed(digits));
  return v === 0 ? (0).toFixed(digits) : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`;
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'primary' | 'line' | 'quiet';
  size?: 'md' | 'sm';
}
export function Button({ tone = 'line', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-2 border whitespace-nowrap transition-colors duration-300 ease-damp',
        size === 'md' ? 'h-12 px-6 text-[15px]' : 'h-8 px-3 text-[13px]',
        tone === 'primary' && 'border-now bg-now font-medium text-white enabled:hover:border-ink enabled:hover:bg-ink',
        tone === 'line' && 'border-ink bg-white enabled:hover:bg-ink enabled:hover:text-white',
        tone === 'quiet' && 'border-transparent bg-transparent px-0 underline decoration-1 underline-offset-4 enabled:hover:decoration-2',
        'disabled:border-hair disabled:bg-wash disabled:text-soft',
        className,
      )}
      {...rest}
    />
  );
}

export function ModeTag({ mode, label, className }: { mode: Mode; label?: string; className?: string }) {
  const m = MODES[mode];
  return (
    <span className={cx('inline-flex h-5 shrink-0 items-center gap-1.5 border border-hair bg-white pr-1.5 text-ink num text-2xs', className)}>
      <svg width="4" height="18" aria-hidden="true">
        <line x1="2" y1="0" x2="2" y2="18" stroke={m.color} strokeWidth="4" strokeDasharray={m.dash} />
      </svg>
      {label ?? m.code}
    </span>
  );
}

/** Thin on-time bar. */
export function RiskBar({ p, className }: { p: number; className?: string }) {
  return (
    <div className={cx('relative h-[3px] w-full bg-hair', className)} role="img" aria-label={`${percent(p)} chance of arriving on time`}>
      <motion.div
        className="absolute inset-y-0 left-0 bg-ink"
        initial={false}
        animate={{ width: `${p * 100}%` }}
        transition={{ duration: 0.7, ease: EASE }}
      />
    </div>
  );
}

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: { id: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
  size?: 'md' | 'sm';
}
/** Radio group drawn as one ruled strip; arrow keys move between options. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className, size = 'md' }: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex border border-ink bg-white', className)}>
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          title={o.title}
          tabIndex={i === current ? 0 : -1}
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => {
            const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            e.stopPropagation();
            const n = (i + step + options.length) % options.length;
            onChange(options[n].id);
            refs.current[n]?.focus();
          }}
          className={cx(
            'flex-1 border-l border-ink whitespace-nowrap transition-colors duration-300 ease-damp first:border-l-0 focus-visible:relative focus-visible:z-10',
            size === 'md' ? 'h-10 px-3 text-[13px]' : 'h-8 px-2.5 text-[13px]',
            o.id === value ? 'bg-ink text-white' : 'hover:bg-wash',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  kicker?: string;
  wide?: boolean;
  children: ReactNode;
}
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Right-hand sheet. Traps focus, closes on Escape, and returns focus to whatever opened it. */
export function Drawer({ open, onClose, title, kicker, wide, children }: DrawerProps) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" data-lenis-prevent>
          <motion.div
            className="absolute inset-0 bg-ink/20"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
            className={cx('absolute inset-y-0 right-0 flex w-full flex-col border-l border-ink bg-white outline-none', wide ? 'max-w-[760px]' : 'max-w-[520px]')}
            initial={{ x: 48, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 48, opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <header className="flex items-start justify-between gap-6 border-b border-ink px-6 py-4">
              <div className="min-w-0">
                {kicker && <p className="eyebrow">{kicker}</p>}
                <h2 className="text-lg font-medium">{title}</h2>
              </div>
              <Button size="sm" onClick={onClose}>Close</Button>
            </header>
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="border border-ink bg-white p-8">
      <svg width="160" height="32" aria-hidden="true" className="mb-6">
        <path d="M0 16 H60 L80 4 H118" fill="none" stroke="#0E1317" strokeDasharray="3 4" />
        <path d="M150 0 V32" stroke="#D6342C" />
      </svg>
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="mt-1 max-w-[52ch] text-soft">{body}</p>
      {children && <div className="mt-6 flex flex-wrap gap-4">{children}</div>}
    </div>
  );
}

/** Quiet loader: a route being drawn up to its deadline. */
export function DrawnLoader({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-start gap-4" role="status">
      <svg width="240" height="48" viewBox="0 0 240 48" aria-hidden="true">
        <path pathLength={1} className="animate-draw" d="M0 36 H70 L104 12 H150 L172 24 H216" fill="none" stroke="#0E1317" strokeWidth="1.5" />
        <path d="M224 4 V44" stroke="#D6342C" strokeWidth="1.5" />
      </svg>
      <span className="eyebrow">{label}</span>
    </div>
  );
}
