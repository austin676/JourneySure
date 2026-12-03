import type { Mode } from '@/engine/types';

export interface ModeStyle {
  code: string;
  color: string;
  /** High-contrast ink for solid-filled tags. */
  tagText: string;
  /** SVG dash pattern: colour is never the only cue. */
  dash: string;
}

/**
 * Mode colours carried into both map lines and UI chrome.
 * Taxi, auto and bike taxi share the gold hue and are told apart by code and dash.
 */
export const MODES: Record<Mode, ModeStyle> = {
  rail: { code: 'RAIL', color: '#1F4FA3', tagText: '#FFFFFF', dash: '' },
  metro: { code: 'METRO', color: '#7B3FA0', tagText: '#FFFFFF', dash: '' },
  bus: { code: 'BUS', color: '#C2561B', tagText: '#FFFFFF', dash: '10 3' },
  taxi: { code: 'TAXI', color: '#D4A017', tagText: '#14181F', dash: '6 3' },
  auto: { code: 'AUTO', color: '#D4A017', tagText: '#14181F', dash: '3 3' },
  bike: { code: 'BIKE', color: '#D4A017', tagText: '#14181F', dash: '8 3 2 3' },
  walk: { code: 'WALK', color: '#6B7280', tagText: '#FFFFFF', dash: '2 4' },
};

export interface RiskTone {
  textClass: string;
  bgClass: string;
  cssColor: string;
}

/** Semantic risk scale: >=90% green, 70-90% amber, <70% red. */
export function riskTone(p: number): RiskTone {
  if (p >= 0.9) return { textClass: 'text-ok', bgClass: 'bg-ok', cssColor: 'var(--color-ok)' };
  if (p >= 0.7) return { textClass: 'text-warn', bgClass: 'bg-warn', cssColor: 'var(--color-warn)' };
  return { textClass: 'text-deadline', bgClass: 'bg-deadline', cssColor: 'var(--color-deadline)' };
}
