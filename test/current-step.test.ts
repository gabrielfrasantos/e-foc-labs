import { describe, expect, test } from 'vitest';
import type { Limits, SetupName } from '../src/labs/current-step/experiment';
import { controllerNames, measureController, measureRun, motor, passes, request, runStep, voltageParts } from '../src/labs/current-step/experiment';
import { measureStep } from '../src/metrics/step';
import { freeRotorError, riseTime } from '../src/theory/currentStep';

test('measures a known first-order step', () => {
  const trace = Array.from({ length: 1001 }, (_, i) => ({ timeMs: i / 100, value: 5 * (1 - Math.exp(-i / 100)) }));
  const { riseMs, overshoot, finalError } = measureStep(trace, 5);
  expect(riseMs).toBeCloseTo(Math.log(9), 3);
  expect(overshoot).toBeLessThan(0);
  expect(finalError).toBeCloseTo(0, 3);
});

describe('the predictions', () => {
  test('are 1.1 ms and 4.2 A at 2000 rad/s', () => {
    expect(riseTime(2000)).toBeCloseTo(1.1, 2);
    expect(request * (1 - freeRotorError(motor, 2000))).toBeCloseTo(4.2, 1);
  });

  test.each([1000, 2000, 3000, 4000])('match the clamped rotor at %i rad/s', (bandwidth) => {
    const { riseMs, overshoot, finalError } = measureRun(runStep('clamped', bandwidth));
    expect(Math.abs(riseMs! - riseTime(bandwidth))).toBeLessThan(0.08);
    expect(overshoot).toBeLessThan(0.001);
    expect(finalError).toBeCloseTo(0, 3);
  });

  test.each([1000, 2000, 3000, 4000])('match the free rotor at %i rad/s', (bandwidth) => {
    expect(measureRun(runStep('free', bandwidth)).finalError).toBeCloseTo(freeRotorError(motor, bandwidth), 2);
  });

  test('a rotor with ten times the inertia misses by about 2 %', () => {
    expect(freeRotorError({ ...motor, inertia: 10 * motor.inertia }, 2000)).toBeCloseTo(0.019, 3);
  });
});

test('a step on the d axis does not turn the rotor and needs no clamp', () => {
  const [direct, clamped] = [runStep('direct', 2000), runStep('clamped', 2000)];
  expect(Math.abs(direct.at(-1)!.angle)).toBeLessThan(1e-9);
  direct.forEach(({ current }, i) => expect(current).toBeCloseTo(clamped[i]!.current, 9));
});

test('the rotor voltage takes over from the winding when the rotor is free', () => {
  const last = voltageParts(runStep('free', 2000), 'free').at(-1)!;
  expect(last.rotor).toBeGreaterThan(3 * last.resistance);
  expect(voltageParts(runStep('clamped', 2000), 'clamped').at(-1)!.rotor).toBeCloseTo(0, 12);
});

test('a logger with one sample per millisecond misreads a fast rise', () => {
  const trace = runStep('clamped', 4000).map(({ timeMs, current }) => ({ timeMs, value: current }));
  expect(measureStep(trace, request).riseMs).toBeCloseTo(0.48, 2);
  expect(measureStep(trace.filter((_, i) => i % 20 === 0), request).riseMs).toBeCloseTo(0.82, 2);
});

describe('the acceptance test', () => {
  const verdicts = (setup: SetupName, limits: Limits) => controllerNames.map((name) => passes(measureController(name, setup), limits));
  const loose = { riseMs: 1.3, overshoot: 0.1, finalError: 0.1 };
  const tight = { ...loose, overshoot: 0.05 };

  test('with a free rotor accepts only the controller with the wrong resistance', () => {
    expect(verdicts('free', loose)).toEqual([false, false, false, true]);
  });

  test('with a free rotor fails the good controller whatever the limits', () => {
    expect(verdicts('free', { riseMs: 10, overshoot: 1, finalError: 1 })[0]).toBe(false);
  });

  test.each(['clamped', 'direct'] as const)('with a %s step and 5 %% overshoot accepts only the good one', (setup) => {
    expect(verdicts(setup, loose)).toEqual([true, false, false, true]);
    expect(verdicts(setup, tight)).toEqual([true, false, false, false]);
  });
});
