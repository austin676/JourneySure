import { expect, it } from 'vitest';
import { buildDive, newPose } from './dive';
import { LEVEL_OFF } from './diveTiming';

it.each(['mumbai', 'pune'] as const)('%s: the fall joins the rail run with no jump in position, direction or speed', (city) => {
  const path = buildDive(city);
  const at = (p: number) => path.pose(p, newPose());
  const h = 1e-4;
  const before = at(LEVEL_OFF).position.sub(at(LEVEL_OFF - h).position).divideScalar(h);
  const after = at(LEVEL_OFF + h).position.sub(at(LEVEL_OFF + 1e-9).position).divideScalar(h);
  expect(after.angleTo(before)).toBeLessThan(0.05);
  expect(after.length() / before.length()).toBeGreaterThan(0.9);
  expect(after.length() / before.length()).toBeLessThan(1.1);
  expect(Math.abs(at(LEVEL_OFF - h).roll - at(LEVEL_OFF + h).roll)).toBeLessThan(0.01);
  for (let p = 0; p < 1; p += 0.01) expect(at(p + 0.01).position.y).toBeLessThanOrEqual(at(p).position.y + 1e-3);
});
