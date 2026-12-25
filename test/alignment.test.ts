import { describe, expect, test } from 'vitest';
import type { AcceptanceTest } from '../src/labs/alignment/experiment';
import { caseNames, motor, pullToZero, tryTest } from '../src/labs/alignment/experiment';
import { findSettled, measureSwing } from '../src/metrics/settling';
import { dampingWithVoltage, restPosition, swingFrequency, windingBrake } from '../src/theory/alignment';

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (value: number) => (value * 180) / Math.PI;
const anglesOf = (...setup: Parameters<typeof pullToZero>) => pullToZero(...setup).map(({ angle }) => angle);

describe('where the rotor stops', () => {
  test.each([[10, 0], [40, 0], [50, 90], [80, 90]])('from %i° it goes to %i°', (start, rest) => {
    expect(degrees(anglesOf('voltage', 1, radians(start)).at(-1)!)).toBeCloseTo(rest, 1);
    expect(degrees(restPosition(motor, radians(start)))).toBeCloseTo(rest, 9);
  });

  test('from 45° it does not move', () => {
    for (const hold of ['voltage', 'current'] as const) expect(degrees(anglesOf(hold, 1, radians(45)).at(-1)!)).toBeCloseTo(45, 9);
  });
});

describe('how it swings', () => {
  const swing = (hold: 'voltage' | 'current', current: number) => measureSwing(anglesOf(hold, current, radians(80)), radians(90));

  test('about 23 times per second for the formula at 1 A, and half that without the pole pairs', () => {
    expect(swingFrequency(motor, 1)).toBeCloseTo(23.5, 1);
    expect(swingFrequency({ ...motor, polePairs: 1 }, 1) * 4).toBeCloseTo(23.5, 1);
  });

  test.each([0.5, 1, 2, 3])('a held current of %f A swings a little slower than the formula', (current) => {
    const share = swing('current', current).frequency! / swingFrequency(motor, current);
    expect(share).toBeGreaterThan(0.88);
    expect(share).toBeLessThan(0.95);
  });

  test('a held current still swings after half a second', () => {
    expect(degrees(swing('current', 1).remaining)).toBeCloseTo(2.8, 1);
  });

  test('a held voltage does not swing at 1 A', () => {
    expect(dampingWithVoltage(motor, 1)).toBeGreaterThan(1);
    expect(swing('voltage', 1).frequency).toBeUndefined();
    expect(degrees(swing('voltage', 1).remaining)).toBeLessThan(0.01);
  });

  test('the winding brakes about 180 times as hard as the bearing', () => {
    expect(windingBrake(motor) / motor.viscousFriction).toBeCloseTo(182, 0);
  });
});

test('a turning point looks settled to a short window', () => {
  const angles = Array.from({ length: 200 }, (_, ms) => Math.cos(ms / 10));
  expect(findSettled(angles, { stillPerMs: 0.03, windowMs: 3 })).toBe(3);
  expect(findSettled(angles, { stillPerMs: 0.03, windowMs: 10 })).toBeUndefined();
});

describe('the acceptance test', () => {
  const results = (settings: AcceptanceTest) => caseNames.map((name) => tryTest(name, settings).correct);
  const sloppy = { stillPerMs: radians(0.3), windowMs: 2, moveFieldFirst: false };
  const patient = { ...sloppy, stillPerMs: radians(0.057), windowMs: 10 };

  test('the starting values get all four cases wrong', () => {
    expect(results(sloppy)).toEqual([false, false, false, false]);
  });

  test('patience fixes the two that move', () => {
    expect(results(patient)).toEqual([true, true, false, false]);
  });

  test('moving the field first fixes all four', () => {
    expect(results({ ...patient, moveFieldFirst: true })).toEqual([true, true, true, true]);
  });

  test('moving the field first does not excuse impatience', () => {
    expect(results({ ...sloppy, moveFieldFirst: true })[0]).toBe(false);
  });
});
