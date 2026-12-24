import { describe, expect, test } from 'vitest';
import { judge, measureDisturbance } from '../src/metrics/disturbance';
import { runLoadStep, settleMs } from '../src/sim/loadStep';
import { teknicM2310 } from '../src/sim/motor';
import { predictLoadStep, predictRecoveryMs } from '../src/theory/loadStep';

const speedReference = 20;
const nominal = { motor: teknicM2310, speedReference, loadTorque: 0.002, speedBandwidth: 100, integral: true };

const afterLoad = (setup: typeof nominal) => runLoadStep(setup).slice(settleMs, settleMs + 400);
const measure = (setup: typeof nominal, band: number) => measureDisturbance(afterLoad(setup).map(({ speed }) => speed), speedReference, band);

describe('the closed form a learner predicts with', () => {
  test.each([50, 100, 150])('is within 10 % of the simulated drive at %i rad/s', (speedBandwidth) => {
    const prediction = predictLoadStep(teknicM2310, speedBandwidth, 0.002);
    const measured = measure({ ...nominal, speedBandwidth }, 0.25);
    expect(measured.maxDeviation / prediction.maxDeviation).toBeGreaterThan(0.9);
    expect(measured.maxDeviation / prediction.maxDeviation).toBeLessThan(1.1);
    expect(Math.abs(measured.recoveryMs! - predictRecoveryMs(prediction, 0.25))).toBeLessThan(5);
  });

  test('gives the angle the rotor loses for good', () => {
    const samples = afterLoad(nominal);
    const [first, last] = [samples[0]!, samples.at(-1)!];
    const lost = (speedReference * (last.timeMs - first.timeMs)) / 1000 - (last.angle - first.angle);
    expect(lost).toBeCloseTo(predictLoadStep(teknicM2310, 100, 0.002).lostAngle, 3);
  });
});

describe('the claims the page makes', () => {
  const loops = [nominal, { ...nominal, speedBandwidth: 50 }, { ...nominal, integral: false }];
  const verdicts = (band: number, limitMs: number, rejectIfNeverLeft: boolean) =>
    loops.map((loop) => judge({ band, limitMs, rejectIfNeverLeft }, measure(loop, band)));

  test('the 2.0 rad/s band cannot see the missing integral', () => {
    const [good, , noIntegral] = verdicts(2, 170, false);
    expect([good, noIntegral]).toEqual(['pass', 'pass']);
  });

  test('the 3.0 rad/s band passes all three loops', () => {
    expect(verdicts(3, 170, false)).toEqual(['pass', 'pass', 'pass']);
  });

  test('a band of a fifth of the deviation passes only the good loop', () => {
    expect(verdicts(0.25, 170, true)).toEqual(['pass', 'too-slow', 'never-recovered']);
  });
});
