import { describe, expect, test } from 'vitest';
import { fullTurn, jobNames, modeNames, motor, pushEndMs, runPush, shiftsOf, speedBandwidth, strongestTorque, tryMode } from '../src/labs/modes/experiment';
import type { ModeName } from '../src/sim/pushedWheel';
import { holdingCurrent, speedFromPush, speedModeShift } from '../src/theory/push';

const push = 0.03;
const degrees = (radians: number) => (360 * radians) / fullTurn;
const shifts = (mode: ModeName, torque: number) => shiftsOf(runPush(mode, torque), runPush(mode, 0)).map(degrees);
const last = 3000;

describe('a push of 0.03 N·m for one second', () => {
  test('finds no resistance in torque mode', () => {
    const { current, speed } = runPush('torque', push)[pushEndMs]!;
    expect(current).toBeCloseTo(0, 1);
    expect(-speed / speedFromPush(motor, push, 1)).toBeCloseTo(1, 1);
  });

  test('meets the same current in speed and position mode', () => {
    for (const mode of ['speed', 'position'] as const) expect(runPush(mode, push)[pushEndMs]!.current).toBeCloseTo(holdingCurrent(motor, push), 2);
  });

  test('leaves speed mode at its speed but behind by the angle in its integral', () => {
    expect(runPush('speed', push)[pushEndMs]!.speed / fullTurn).toBeCloseTo(1, 2);
    const shift = shifts('speed', push);
    expect(-shift[pushEndMs]!).toBeCloseTo(degrees(speedModeShift(motor, speedBandwidth, push)), 1);
    expect(shift[last]).toBeCloseTo(0, 1);
  });

  test('moves position mode by 3.4° at most, and back to zero during the push', () => {
    const shift = shifts('position', push);
    expect(Math.min(...shift)).toBeCloseTo(-3.4, 1);
    expect(shift[pushEndMs]).toBeCloseTo(0, 1);
  });
});

test('a push above the limit moves the wheel in every mode, and only position mode comes back for the lost turns', () => {
  const tooMuch = 0.12;
  expect(tooMuch).toBeGreaterThan(strongestTorque);
  const [speed, position] = [shifts('speed', tooMuch), shifts('position', tooMuch)];
  for (const shift of [speed, position]) expect(shift[pushEndMs]).toBeLessThan(-360);
  expect(Math.abs(speed[last]!)).toBeGreaterThan(360);
  expect(Math.abs(position[last]!)).toBeLessThan(2);
});

test('each job has exactly one mode that does it', () => {
  const fitting = jobNames.map((job) => modeNames.filter((mode) => tryMode(job, mode).passed));
  expect(fitting).toEqual([['speed'], ['position'], ['torque']]);
});

test('speed mode with the request zero lets a loaded joint sag by 7.6°', () => {
  expect(tryMode('joint', 'speed').value).toBeCloseTo(-7.6, 1);
});

test('the wrong mode pulls the film with the full torque of the motor, the wrong way', () => {
  for (const mode of ['speed', 'position'] as const) expect(tryMode('winder', mode).value).toBeCloseTo(-strongestTorque, 3);
});
