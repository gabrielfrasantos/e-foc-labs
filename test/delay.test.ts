import { describe, expect, test } from 'vitest';
import { driveDelay, loopsUnderTest, measureReserve, overshootOf, runLoop, survives, tryApproval } from '../src/labs/delay/experiment';
import { fastestLoop, phaseMargin } from '../src/theory/delay';

const degrees = (radians: number) => (radians * 180) / Math.PI;

test('a voltage is applied as many periods after it was asked for as the delay says', () => {
  for (const delay of [0, 1, 2]) {
    const run = runLoop(8000, delay);
    run.slice(delay).forEach(({ applied }, i) => expect(applied).toBeCloseTo(run[i]!.asked, 9));
    run.slice(0, delay).forEach(({ applied }) => expect(applied).toBeCloseTo(0, 9));
  }
});

describe('the predictions', () => {
  test('are 56° at 8000 rad/s and a limit near 20900 rad/s', () => {
    expect(degrees(phaseMargin(8000, 1))).toBeCloseTo(55.6, 1);
    expect(fastestLoop(1)).toBeCloseTo(20944, 0);
  });

  test.each([[2000, 1], [4000, 1], [8000, 1], [4000, 2], [8000, 0]])('match the measured margin at %i rad/s with %i periods', (bandwidth, delay) => {
    expect(Math.abs(degrees(measureReserve(bandwidth, delay)!.margin - phaseMargin(bandwidth, delay)))).toBeLessThan(3);
  });

  test('are too kind close to the limit: the loop breaks at 18200 rad/s', () => {
    expect(8000 * measureReserve(8000, 1)!.gainLeft).toBeCloseTo(18230, -2);
    expect(measureReserve(18000, 1)).toBeDefined();
    expect(measureReserve(19000, 1)).toBeUndefined();
  });
});

test('the overshoot grows as the margin shrinks', () => {
  expect(overshootOf(runLoop(4000, 1))).toBeLessThan(0);
  expect(overshootOf(runLoop(8000, 1))).toBeCloseTo(0.16, 2);
  expect(overshootOf(runLoop(12000, 1))).toBeCloseTo(0.52, 2);
});

test('a processor without delay gives the same margin at about two and a half times the bandwidth', () => {
  expect(degrees(measureReserve(9700, 1)!.margin)).toBeCloseTo(45, 0);
  expect(degrees(measureReserve(2.6 * 9700, 0)!.margin)).toBeGreaterThan(45);
  expect(degrees(measureReserve(2.9 * 9700, 0)!.margin)).toBeLessThan(45);
});

describe('approval', () => {
  const approved = (delay: number, limit: number) => loopsUnderTest.map((bandwidth) => tryApproval(bandwidth, delay, limit).approved);

  test('only the two slower loops survive half the inductance, and 45° is not enough', () => {
    expect(loopsUnderTest.map(survives)).toEqual([true, true, false, false]);
    expect(degrees(phaseMargin(10470, driveDelay))).toBeCloseTo(45, 0);
    expect(survives(10470)).toBe(false);
  });

  test('a simulation without delay approves all of them, whatever the limit', () => {
    expect(approved(0, 0)).toEqual([true, true, true, true]);
  });

  test('on the drive the limit decides', () => {
    expect(approved(driveDelay, 0.6)).toEqual([true, true, true, false]);
    expect(approved(driveDelay, 0.25)).toEqual([true, true, false, false]);
    expect(approved(driveDelay, 0.1)).toEqual([true, false, false, false]);
  });
});
