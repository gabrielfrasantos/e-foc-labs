import { describe, expect, test } from 'vitest';
import { averagePhaseVoltage, clipWays, readCurrent, runBoard, sampleAt, sampleCurrent, speedNames } from '../src/labs/board/experiment';
import { board, periodUs } from '../src/sim/switchedBoard';

const lowMiddle = periodUs;
const highMiddle = periodUs / 2;

describe('two periods at 3000 rpm and 2 A', () => {
  const run = runBoard(3000, 2);
  const wire = run.samples.map((sample) => sample.wire);

  test('the phase averages the duty times the supply', () => {
    expect(averagePhaseVoltage(run)).toBeCloseTo(40 * run.duty, 0);
    expect(run.duty).toBeCloseTo(0.67, 2);
  });

  test('the amplifier shows the average current in the middle of the low time and none in the middle of the high time', () => {
    const average = wire.reduce((sum, value) => sum + value, 0) / wire.length;
    expect(sampleAt(run, lowMiddle).amplifier).toBeCloseTo(2.05, 2);
    expect(readCurrent(sampleAt(run, lowMiddle).amplifier)).toBeCloseTo(average, 1);
    expect(sampleAt(run, highMiddle).amplifier).toBeCloseTo(board.middle, 3);
    expect(sampleAt(run, highMiddle).wire).toBeCloseTo(2, 1);
  });

  test('the current repeats every period', () => {
    expect(sampleAt(run, 2 * periodUs).wire).toBeCloseTo(sampleAt(run, 0).wire, 2);
  });

  test('both gates are never on together, and in between the lower diode conducts', () => {
    const conducting = run.samples.map(({ gateHigh, gateLow, phase }) => ({ upper: gateHigh > phase, lower: gateLow > 0, phase }));
    expect(conducting.some(({ upper, lower }) => upper && lower)).toBe(false);
    const between = conducting.filter(({ upper, lower }) => !upper && !lower);
    expect(between.length).toBeGreaterThan(0);
    for (const { phase } of between) expect(phase).toBeCloseTo(-board.diodeDrop, 6);
  });
});

test('an incoming current takes the upper diode while both gates are off', () => {
  const between = runBoard(3000, -2).samples.filter(({ gateHigh, gateLow, phase }) => gateLow < 1 && gateHigh - phase < 1);
  for (const { phase, shunt } of between) {
    expect(phase).toBeCloseTo(40 + board.diodeDrop, 6);
    expect(shunt).toBeCloseTo(0, 6);
  }
});

const passing = (delay: number) => speedNames.filter((name) => sampleCurrent(name, delay).passed);

test('only the middle of the low time reads right at every speed', () => {
  expect(passing(0)).toEqual(['still', 'medium', 'fast']);
  expect(passing(5)).toEqual(['still']);
  expect(passing(-5)).toEqual(['still']);
  expect(passing(-25)).toEqual([]);
});

test('5 µs late reads 10 % low at 3000 rpm and nothing at 7000 rpm', () => {
  expect(sampleCurrent('medium', 5).measured).toBeCloseTo(1.79, 2);
  expect(sampleCurrent('fast', 5).measured).toBeCloseTo(0, 2);
});

test('only the difference of two probes shows the gate voltage of the upper switch', () => {
  expect(clipWays.ground).toBeCloseTo(55, 6);
  expect(clipWays.two).toBeCloseTo(board.gateVoltage, 6);
});
