import { describe, expect, test } from 'vitest';
import { bandwidth, controllerNames, fullTurn, highestAsked, motor, runWheel, testController, topSpeed, turnsBehind, usualTurns } from '../src/labs/saturation/experiment';
import { askedWhileHeld } from '../src/theory/windup';

describe('a wheel that is held for half a second', () => {
  const never = runWheel('never', usualTurns, 500);
  const stops = runWheel('stops', usualTurns, 500);

  test('makes the plain integral ask for 9.6 A, as the straight line predicts', () => {
    const { atOnce, perSecond } = askedWhileHeld(motor, bandwidth, usualTurns * fullTurn);
    expect(atOnce).toBeCloseTo(2.33, 2);
    expect(perSecond).toBeCloseTo(14.6, 1);
    expect(highestAsked(never)).toBeCloseTo(atOnce + 0.5 * perSecond, 1);
    expect(highestAsked(stops)).toBeCloseTo(motor.maxCurrent, 9);
  });

  test('gets no more current for it', () => {
    for (const run of [never, stops]) {
      expect(run[500]!.current).toBeCloseTo(motor.maxCurrent, 2);
      expect(Math.max(...run.map(({ current }) => current))).toBeLessThan(1.02 * motor.maxCurrent);
    }
  });

  test('stands still while it is held', () => {
    expect(never.slice(0, 501).every(({ speed, angle }) => speed === 0 && angle === 0)).toBe(true);
  });

  test('makes up every lost turn with the plain integral, at 3.5 times the speed', () => {
    expect(turnsBehind(never[500]!, usualTurns)).toBeCloseTo(2.5, 9);
    expect(Math.abs(turnsBehind(never.at(-1)!, usualTurns))).toBeLessThan(0.02);
    expect(topSpeed(never) / usualTurns).toBeCloseTo(3.55, 1);
  });

  test('stays behind with the integral that stops', () => {
    expect(turnsBehind(stops.at(-1)!, usualTurns)).toBeCloseTo(2.28, 1);
    expect(topSpeed(stops) / usualTurns).toBeCloseTo(1.28, 1);
  });

  test('ends at the requested speed either way', () => {
    for (const run of [never, stops]) expect(run.at(-1)!.speed / fullTurn).toBeCloseTo(usualTurns, 1);
  });
});

test('the time in the hand changes the top speed only without protection', () => {
  expect(topSpeed(runWheel('stops', usualTurns, 1000))).toBeCloseTo(topSpeed(runWheel('stops', usualTurns, 300)), 2);
  expect(topSpeed(runWheel('never', usualTurns, 1000))).toBeGreaterThan(1.7 * topSpeed(runWheel('never', usualTurns, 300)));
});

test('the integral that stops lets the wheel reach about 6 turns per second after a long hold, even for a slow request', () => {
  for (const turns of [1, 2, 3, 4, 5]) {
    const top = topSpeed(runWheel('stops', turns, 1000));
    expect(top).toBeGreaterThan(5.2);
    expect(top).toBeLessThan(6.6);
  }
});

describe('the test bench', () => {
  const verdicts = (turnsPerSecond: number, heldMs: number, allowedExcess: number) =>
    controllerNames.map((name) => testController(name, { turnsPerSecond, heldMs, allowedExcess }).passed);

  test('passes all three when nothing holds the wheel, up to the highest speed', () => {
    for (const turns of [1, 3, 5, 8]) expect(verdicts(turns, 0, 0.1)).toEqual([true, true, true]);
  });

  test('cannot tell them apart below the current limit', () => {
    const tops = controllerNames.map((name) => testController(name, { turnsPerSecond: 3, heldMs: 100, allowedExcess: 0.5 }).top);
    for (const top of tops) expect(top).toBeCloseTo(tops[0]!, 6);
  });

  test('finds both faults with a fast request and a held wheel', () => {
    expect(verdicts(5, 500, 0.5)).toEqual([true, false, false]);
  });

  test('misses the late limit when it allows too much', () => {
    expect(verdicts(8, 1000, 2)).toEqual([true, false, true]);
  });

  test('rejects the good controller too when the request is slow', () => {
    expect(verdicts(1, 1000, 0.5)).toEqual([false, false, false]);
  });
});
