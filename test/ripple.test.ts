import { describe, expect, test } from 'vitest';
import type { Repair, Signal } from '../src/labs/ripple/experiment';
import { faultNames, judgeMotor, motor, rippleSize, runTurn, spectrumOf, usualBandwidth } from '../src/labs/ripple/experiment';
import { measureHarmonics } from '../src/metrics/harmonics';
import { bumpsPerTurn, rippleFrequency, rippleOrder } from '../src/theory/ripple';

test('measures the harmonics of a known signal', () => {
  const points = Array.from({ length: 200 }, (_, i) => {
    const angle = (i / 200) * 2 * Math.PI;
    return { angle, value: 4 + 3 * Math.sin(angle) + 0.5 * Math.cos(3 * angle + 1) };
  });
  [3, 0, 0.5, 0].forEach((expected, i) => expect(measureHarmonics(points, 4)[i]).toBeCloseTo(expected, 9));
});

test('the predictions are 4, 8 and 24 bumps, and 100, 200 and 600 Hz at 1500 rpm', () => {
  expect(faultNames.map((fault) => bumpsPerTurn(fault, motor.polePairs))).toEqual([4, 8, 24]);
  expect(faultNames.map((fault) => rippleFrequency(fault, motor.polePairs, 1500))).toEqual([100, 200, 600]);
});

test.each([600, 1500, 3000])('each fault leaves its largest ripple at its own order at %i rpm', (rpm) => {
  for (const fault of faultNames) {
    for (const signal of ['seenCurrent', 'trueCurrent'] as const) {
      const spectrum = spectrumOf(runTurn(fault, rpm, usualBandwidth), signal);
      expect(spectrum.indexOf(Math.max(...spectrum)) + 1).toBe(rippleOrder[fault]);
    }
  }
});

test('a motor without a fault has no ripple', () => {
  expect(rippleSize(runTurn(undefined, 1500, usualBandwidth), 'trueCurrent')).toBeLessThan(0.0005);
});

describe('a faster loop', () => {
  const percent = (fault: 'offset' | 'gain' | 'deadTime', bandwidth: number, signal: Signal) => 100 * rippleSize(runTurn(fault, 1500, bandwidth), signal);

  test('cleans the log of a sensor offset and makes the torque worse', () => {
    expect(percent('offset', 300, 'seenCurrent')).toBeCloseTo(3.9, 1);
    expect(percent('offset', 8000, 'seenCurrent')).toBeCloseTo(0.4, 1);
    expect(percent('offset', 300, 'trueCurrent')).toBeCloseTo(2.0, 1);
    expect(percent('offset', 8000, 'trueCurrent')).toBeCloseTo(4.9, 1);
  });

  test('does the same with a gain error', () => {
    expect(percent('gain', 8000, 'seenCurrent')).toBeLessThan(percent('gain', 300, 'seenCurrent'));
    expect(percent('gain', 8000, 'trueCurrent')).toBeGreaterThan(percent('gain', 300, 'trueCurrent'));
  });

  test('really reduces the ripple of the dead time, and the log agrees', () => {
    expect(percent('deadTime', 300, 'trueCurrent')).toBeCloseTo(7.1, 1);
    expect(percent('deadTime', 8000, 'trueCurrent')).toBeCloseTo(2.1, 1);
    for (const bandwidth of [300, 8000]) {
      expect(percent('deadTime', bandwidth, 'seenCurrent')).toBeCloseTo(percent('deadTime', bandwidth, 'trueCurrent'), 9);
    }
  });

  test('a very slow one keeps the torque smooth and shows the offset in the log', () => {
    expect(percent('offset', 100, 'trueCurrent')).toBeLessThan(1);
    expect(percent('offset', 100, 'seenCurrent')).toBeGreaterThan(4.5);
  });
});

describe('the three humming motors', () => {
  const calls = (repair: Repair) => faultNames.map((fault) => {
    const { calledQuiet, isQuiet } = judgeMotor(fault, repair);
    return [calledQuiet, isQuiet];
  });

  test('the log calls two of them quiet at a high bandwidth, and both still hum', () => {
    expect(calls({ bandwidth: 8000, cured: [], judge: 'seenCurrent' })).toEqual([[true, false], [true, false], [false, false]]);
  });

  test.each([1000, 2000, 8000])('no motor is quiet without a cure at %i rad/s', (bandwidth) => {
    expect(calls({ bandwidth, cured: [], judge: 'trueCurrent' }).map(([, quiet]) => quiet)).toEqual([false, false, false]);
  });

  test('the cures make all of them quiet', () => {
    expect(calls({ bandwidth: 2000, cured: faultNames, judge: 'trueCurrent' })).toEqual([[true, true], [true, true], [true, true]]);
  });
});
