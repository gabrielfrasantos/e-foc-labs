import { describe, expect, test } from 'vitest';
import type { DisturbanceMetrics } from '../src/metrics/disturbance';
import { judge, measureDisturbance } from '../src/metrics/disturbance';

const dip = [20, 19, 18.8, 19.2, 19.6, 19.9, 20, 20];

describe('measureDisturbance', () => {
  test('counts to the first sample back inside the band for good', () => {
    expect(measureDisturbance(dip, 20, 0.5)).toEqual({ maxDeviation: expect.closeTo(1.2), leftBand: true, recoveryMs: 4 });
  });

  test('reports 0 ms and says so when the band is wider than the dip', () => {
    expect(measureDisturbance(dip, 20, 2)).toMatchObject({ leftBand: false, recoveryMs: 0 });
  });

  test('has no recovery time when the response ends outside the band', () => {
    expect(measureDisturbance(dip.slice(0, 4), 20, 0.5).recoveryMs).toBeUndefined();
  });
});

describe('judge', () => {
  const naive = { band: 2, limitMs: 50, rejectIfNeverLeft: false };
  const guarded = { ...naive, rejectIfNeverLeft: true };
  const metrics = (leftBand: boolean, recoveryMs: number | undefined): DisturbanceMetrics => ({ maxDeviation: 1, leftBand, recoveryMs });

  test('a naive test passes a response that never left the band', () => {
    expect(judge(naive, metrics(false, 0))).toBe('pass');
  });

  test('a guarded test rejects it', () => {
    expect(judge(guarded, metrics(false, 0))).toBe('never-left');
  });

  test('both hold a real recovery to the limit', () => {
    expect(judge(guarded, metrics(true, 50))).toBe('pass');
    expect(judge(guarded, metrics(true, 51))).toBe('too-slow');
    expect(judge(naive, metrics(true, undefined))).toBe('never-recovered');
  });
});
