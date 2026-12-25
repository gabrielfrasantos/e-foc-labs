import { describe, expect, test } from 'vitest';
import type { CheckName } from '../src/labs/identification/experiment';
import { checkNames, deviation, entries, entryNames, measure, motor, rejectedBy, runMeasurement, turningSpeed } from '../src/labs/identification/experiment';
import { settles } from '../src/metrics/margin';
import { seriesWindings, timeConstantMs, voltageBetweenWires } from '../src/theory/identification';

describe('the supply on a held motor', () => {
  test.each(['pair', 'joined'] as const)('reads the series windings: %s', (wiring) => {
    const { reading, perPhase } = measure(wiring, runMeasurement(wiring));
    expect(reading).toBeCloseTo(seriesWindings[wiring] * motor.resistance, 2);
    expect(perPhase).toBeCloseTo(motor.resistance, 2);
  });

  test('takes the same time with either wiring', () => {
    for (const wiring of ['pair', 'joined'] as const) expect(measure(wiring, runMeasurement(wiring)).timing).toBeCloseTo(timeConstantMs(motor), 2);
  });

  test('sends back through the other wires what comes in through a', () => {
    for (const wiring of ['pair', 'joined'] as const) {
      for (const { currents } of runMeasurement(wiring)) expect(currents.a + currents.b + currents.c).toBeCloseTo(0, 12);
    }
    expect(runMeasurement('pair').at(-1)!.currents.c).toBeCloseTo(0, 12);
  });
});

describe('the turned shaft', () => {
  const run = runMeasurement('turned');

  test('gives the 4.64 V per 1000 rpm of the datasheet between two wires', () => {
    const { reading, timing, perPhase } = measure('turned', run);
    expect(reading).toBeCloseTo(4.64, 1);
    expect(timing).toBeCloseTo(66.7, 1);
    expect(1000 * perPhase).toBeCloseTo(6.4, 1);
  });

  test('gives √3 times one winding, not twice', () => {
    const highest = Math.max(...run.map(({ single }) => Math.abs(single)));
    expect(measure('turned', run).reading / highest).toBeCloseTo(Math.sqrt(3), 2);
    expect(voltageBetweenWires(motor, turningSpeed) / (motor.polePairs * turningSpeed * motor.fluxLinkage)).toBeCloseTo(Math.sqrt(3), 9);
  });
});

describe('the four entries', () => {
  const found = (chosen: readonly CheckName[]) => entryNames.filter((entry) => rejectedBy(entry, chosen) !== undefined);

  test('no check rejects the right one', () => {
    for (const check of checkNames) expect(Math.abs(deviation('right', check))).toBeLessThan(0.1);
  });

  test('each check finds only its own error', () => {
    expect(found(['settled'])).toEqual([]);
    expect(found(['timeConstant'])).toEqual(['inductance']);
    expect(found(['rise'])).toEqual(['doubled']);
    expect(found(['voltage'])).toEqual(['flux']);
  });

  test('three checks find everything, and no two do', () => {
    expect(found(['timeConstant', 'rise', 'voltage'])).toEqual(['doubled', 'inductance', 'flux']);
    for (const pair of [['timeConstant', 'rise'], ['timeConstant', 'voltage'], ['rise', 'voltage']] as const) expect(found(pair)).toHaveLength(2);
  });

  test('doubled values make the loop at least twice as fast, and a loop for 10 000 rad/s oscillates', () => {
    expect(deviation('doubled', 'rise')).toBeLessThan(-0.5);
    const loop = { motor, bandwidth: 10_000, delayPeriods: 1 };
    expect(settles({ ...loop, assumed: motor })).toBe(true);
    expect(settles({ ...loop, assumed: entries.doubled })).toBe(false);
  });
});
