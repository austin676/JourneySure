import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { cx } from './kit';

export type NodeId =
  | 'ui' | 'api' | 'integration' | 'construction' | 'risk' | 'ranking' | 'fallback' | 'monitoring' | 'data' | 'insight';

export interface ArchNode {
  id: NodeId;
  title: string[];
  idle: string;
  x: number;
  y: number;
  w: number;
}
const H = 88;

const NODE_COLOR: Record<NodeId, string> = {
  ui: 'var(--color-ink)',
  api: 'var(--color-ink)',
  integration: 'var(--color-rail)',
  construction: 'var(--color-metro)',
  risk: 'var(--color-warn)',
  ranking: 'var(--color-ok)',
  fallback: 'var(--color-bus)',
  monitoring: 'var(--color-deadline)',
  data: 'var(--color-ok)',
  insight: 'var(--color-rail)',
};
export const NODES: ArchNode[] = [
  { id: 'ui', title: ['User Interface'], idle: 'Search, plans, live trip', x: 16, y: 16, w: 216 },
  { id: 'api', title: ['Application / API Layer'], idle: 'Checks every request', x: 16, y: 176, w: 216 },
  { id: 'integration', title: ['Transport Provider', 'Integration Layer'], idle: 'One adapter per provider', x: 384, y: 16, w: 264 },
  { id: 'construction', title: ['Journey Construction', 'Engine'], idle: 'Builds multi-modal plans', x: 384, y: 176, w: 264 },
  { id: 'risk', title: ['Risk & Decision', 'Engine'], idle: 'Odds and reasons', x: 384, y: 352, w: 216 },
  { id: 'ranking', title: ['Decision Ranking', 'Module'], idle: 'Filters, then ranks', x: 704, y: 352, w: 216 },
  { id: 'fallback', title: ['Fallback Intelligence', 'Engine'], idle: 'Prepares ways out', x: 1024, y: 352, w: 216 },
  { id: 'monitoring', title: ['Real-Time Monitoring', 'Layer'], idle: 'Watches the trip', x: 704, y: 504, w: 216 },
  { id: 'data', title: ['Data & Learning Layer'], idle: 'Learns from each trip', x: 16, y: 352, w: 216 },
  { id: 'insight', title: ['Planner Insight Layer'], idle: 'Shows the patterns', x: 16, y: 592, w: 216 },
];

interface Edge {
  id: string;
  d: string;
  label: string;
  at: [number, number];
  anchor?: 'start' | 'middle' | 'end';
}
const EDGES: Edge[] = [
  { id: 'search', d: 'M124 104 V168', label: 'search', at: [134, 140], anchor: 'start' },
  { id: 'request', d: 'M232 220 H376', label: 'journey request', at: [294, 210] },
  { id: 'timings', d: 'M516 104 V168', label: 'live timings and fares', at: [526, 128], anchor: 'start' },
  { id: 'options', d: 'M492 264 V344', label: 'journey options', at: [502, 312], anchor: 'start' },
  { id: 'scores', d: 'M600 396 H696', label: 'risk scores', at: [648, 386] },
  { id: 'ranked', d: 'M920 396 H1016', label: 'ranked plans', at: [968, 386] },
  { id: 'update', d: 'M1132 352 V220 H656', label: 'update plan', at: [894, 210] },
  { id: 'triggers', d: 'M920 548 H1132 V448', label: 'fallback triggers', at: [1026, 538] },
  { id: 'execution', d: 'M704 548 H176 V448', label: 'execution data', at: [440, 538] },
  { id: 'learned', d: 'M232 396 H376', label: 'learned delays', at: [294, 386] },
  { id: 'history', d: 'M72 440 V584', label: 'past trips', at: [82, 520], anchor: 'start' },
];

/** Order a request moves through the system, with the line the pulse follows to reach each node. */
export const STEPS: { id: NodeId; path: [number, number][] }[] = [
  { id: 'ui', path: [[124, 60]] },
  { id: 'api', path: [[124, 104], [124, 176]] },
  { id: 'integration', path: [[232, 220], [384, 220], [516, 176], [516, 104]] },
  { id: 'construction', path: [[516, 104], [516, 176]] },
  { id: 'risk', path: [[492, 264], [492, 352]] },
  { id: 'ranking', path: [[600, 396], [704, 396]] },
  { id: 'fallback', path: [[920, 396], [1024, 396]] },
  { id: 'monitoring', path: [[1132, 440], [1132, 548], [920, 548]] },
  { id: 'data', path: [[704, 548], [176, 548], [176, 440]] },
  { id: 'insight', path: [[72, 440], [72, 592]] },
];
export const PULSE_SECONDS = 1;

interface Props {
  /** Real output per node, shown once the pulse has reached it. */
  outputs: Partial<Record<NodeId, string>>;
  /** Index into STEPS, or -1 before the first run. */
  step: number;
  onOpen: (id: NodeId) => void;
}

export function ArchitectureDiagram({ outputs, step, onOpen }: Props) {
  const current = STEPS[step];
  const reached = useMemo(() => new Set(STEPS.slice(0, step + 1).map((s) => s.id)), [step]);
  const pulse = useMemo(() => {
    if (!current) return null;
    const { path } = current;
    const lengths = path.map((p, i) => (i ? Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0));
    const total = lengths.reduce((a, b) => a + b, 0) || 1;
    let sum = 0;
    const times = lengths.map((l) => (sum += l) / total);
    return { cx: path.map((p) => p[0]), cy: path.map((p) => p[1]), times };
  }, [current]);

  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="System architecture diagram, scrolls sideways on small screens">
      <svg viewBox="0 0 1256 696" className="block w-full min-w-[960px]" role="group" aria-label="System architecture">
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0 0.5 L7.5 4 L0 7.5 Z" fill="var(--color-ink)" />
          </marker>
        </defs>
        <rect x="344" y="144" width="904" height="328" fill="var(--color-panel)" stroke="var(--color-ink)" strokeDasharray="6 4" />
        <text x="1236" y="168" textAnchor="end" fontSize="14" className="fill-ink font-medium">Core processing</text>

        <g aria-label="Later: booking, payments, tickets">
          <rect x="976" y="16" width="264" height={H} fill="var(--color-wash)" stroke="var(--color-soft)" strokeDasharray="4 4" />
          <text x="992" y="46" fontSize="15" className="fill-soft">Later</text>
          <text x="992" y="70" fontSize="13" className="fill-soft">Booking, payments, tickets</text>
          <path d="M648 60 H976" stroke="var(--color-soft)" strokeDasharray="4 4" fill="none" />
        </g>

        {EDGES.map((e) => (
          <g key={e.id}>
            <path d={e.d} fill="none" stroke="var(--color-ink)" markerEnd="url(#arrow)" />
            <text x={e.at[0]} y={e.at[1]} textAnchor={e.anchor ?? 'middle'} fontSize="12" className="fill-soft" stroke="var(--color-panel)" strokeWidth="5" paintOrder="stroke">{e.label}</text>
          </g>
        ))}

        {NODES.map((n) => {
          const on = current?.id === n.id;
          const text = reached.has(n.id) ? outputs[n.id] ?? n.idle : n.idle;
          const top = n.title.length === 1 ? n.y + 34 : n.y + 25;
          return (
            <g
              key={n.id} role="button" tabIndex={0} aria-label={`${n.title.join(' ')}: ${text}. Open details`} data-node={n.id} data-reached={reached.has(n.id)}
              className="group cursor-pointer outline-none"
              onClick={() => onOpen(n.id)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onOpen(n.id);
              }}
            >
              <rect x={n.x - 5} y={n.y - 5} width={n.w + 10} height={H + 10} fill="none" className="stroke-transparent group-focus-visible:stroke-ink" strokeWidth="2" />
              <rect x={n.x} y={n.y} width={n.w} height={H} fill="var(--color-panel)" stroke={on ? 'var(--color-deadline)' : 'var(--color-ink)'} strokeWidth={on ? 2.5 : 1} className="transition-colors duration-300 group-hover:fill-wash" />
              <rect x={n.x} y={n.y} width={on ? 6 : 4} height={H} fill={on ? 'var(--color-deadline)' : NODE_COLOR[n.id]} />
              <text x={n.x + 16} y={top} fontSize="15" className="fill-ink font-medium">
                {n.title.map((t, i) => <tspan key={t} x={n.x + 16} dy={i ? 18 : 0}>{t}</tspan>)}
              </text>
              <motion.text
                key={text} x={n.x + 16} y={n.y + 70} fontSize="12.5" className={cx(reached.has(n.id) ? 'num fill-ink' : 'fill-soft')}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: on ? PULSE_SECONDS * 0.8 : 0 }}
              >
                {text}
              </motion.text>
            </g>
          );
        })}
        {pulse && (
          <motion.circle
            key={step} r="6" fill="var(--color-deadline)" stroke="var(--color-panel)" strokeWidth="2"
            initial={{ cx: pulse.cx[0], cy: pulse.cy[0] }}
            animate={pulse.cx.length > 1 ? { cx: pulse.cx, cy: pulse.cy } : { cx: pulse.cx[0] - 92, cy: pulse.cy[0] + 44 }}
            transition={{ duration: PULSE_SECONDS, times: pulse.cx.length > 1 ? pulse.times : undefined, ease: 'easeInOut' }}
            className="pointer-events-none"
          />
        )}
      </svg>
    </div>
  );
}
