import { expect, test } from 'vitest';
import { limitToCircle, legVoltages, spaceVectorDuties } from '../src/sim/modulation';
import { clarke, inverseClarke, inversePark, park } from '../src/sim/transforms';

test('a balanced set keeps its amplitude through Clarke', () => {
  const angle = 0.7;
  const phases = { a: 3 * Math.cos(angle), b: 3 * Math.cos(angle - (2 * Math.PI) / 3), c: 3 * Math.cos(angle + (2 * Math.PI) / 3) };
  const { alpha, beta } = clarke(phases);
  expect(alpha).toBeCloseTo(3 * Math.cos(angle), 12);
  expect(beta).toBeCloseTo(3 * Math.sin(angle), 12);
});

test('the inverse transforms undo the forward ones', () => {
  const frame = { d: -0.4, q: 1.3 };
  const back = park(clarke(inverseClarke(inversePark(frame, 2.1))), 2.1);
  expect(back.d).toBeCloseTo(frame.d, 12);
  expect(back.q).toBeCloseTo(frame.q, 12);
});

test('the inverter reproduces every voltage inside the circle', () => {
  const busVoltage = 40;
  const voltage = inversePark({ d: 0.3, q: 0.9 }, 1.1);
  const applied = clarke(legVoltages(spaceVectorDuties(voltage), busVoltage));
  expect(applied.alpha).toBeCloseTo((voltage.alpha * busVoltage) / Math.sqrt(3), 12);
  expect(applied.beta).toBeCloseTo((voltage.beta * busVoltage) / Math.sqrt(3), 12);
});

test('the circle limit keeps the direction', () => {
  const limited = limitToCircle({ d: 3, q: 4 });
  expect(limited.d).toBeCloseTo(0.6, 12);
  expect(limited.q).toBeCloseTo(0.8, 12);
});
