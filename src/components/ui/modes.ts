import type { Mode } from '@/engine/types';

export interface ModeStyle {
  code: string;
  color: string;
  /** SVG dash pattern: colour is never the only cue. */
  dash: string;
}
/**
 * Four hue families, checked for colour-blind separation on white. Taxi, auto and bike taxi share the
 * ride hue and are told apart by code and dash.
 */
export const MODES: Record<Mode, ModeStyle> = {
  rail: { code: 'RAIL', color: '#22559C', dash: '' },
  metro: { code: 'METRO', color: '#AE74BC', dash: '' },
  bus: { code: 'BUS', color: '#0F7A56', dash: '10 3' },
  taxi: { code: 'TAXI', color: '#B5850A', dash: '6 3' },
  auto: { code: 'AUTO', color: '#B5850A', dash: '3 3' },
  bike: { code: 'BIKE', color: '#B5850A', dash: '8 3 2 3' },
  walk: { code: 'WALK', color: '#7D8790', dash: '2 4' },
};
