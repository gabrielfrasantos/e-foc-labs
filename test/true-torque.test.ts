import { describe, expect, test } from 'vitest';
import type { InstrumentName } from '../src/labs/true-torque/experiment';
import { driveNames, motor, request, requestedTorque, runStall, testDrive } from '../src/labs/true-torque/experiment';
import { shaftTorque } from '../src/theory/trueTorque';

const radians = (degrees: number) => (degrees * Math.PI) / 180;

test('5 A asks for 0.192 N·m, and an angle error of 40° leaves 0.147', () => {
  expect(requestedTorque).toBeCloseTo(0.192, 3);
  expect(shaftTorque(motor, request, radians(40), 1)).toBeCloseTo(0.147, 3);
});

describe('the held rotor', () => {
  test.each([[0, 1], [40, 1], [90, 1], [120, 1], [180, 1], [0, 1.2], [40, 0.8]])('makes the predicted torque at %i° and sensor gain %f', (error, gain) => {
    const last = runStall(error, gain).at(-1)!;
    expect(last.trueTorque).toBeCloseTo(shaftTorque(motor, request, radians(error), gain), 4);
  });

  test.each([[0, 1], [40, 1], [90, 1], [180, 1], [0, 1.2], [40, 0.8]])('looks perfect to the controller at %i° and sensor gain %f', (error, gain) => {
    const last = runStall(error, gain).at(-1)!;
    expect(last.seenCurrent).toBeCloseTo(request, 3);
    expect(last.seenTorque).toBeCloseTo(requestedTorque, 4);
  });

  test('gives the controller the same log for every angle error', () => {
    const [right, wrong] = [runStall(0, 1), runStall(40, 1)];
    wrong.forEach(({ seenCurrent }, i) => expect(seenCurrent).toBeCloseTo(right[i]!.seenCurrent, 6));
  });
});

describe('the four drives', () => {
  const correct = (instrument: InstrumentName, tolerance: number) => driveNames.map((name) => testDrive(name, instrument, tolerance).correct);

  test('the log passes all of them, however strict it is', () => {
    expect(correct('log', 0.01)).toEqual([true, false, false, false]);
  });

  test('the clamp meter finds only the wrong sensors', () => {
    expect(correct('clamp', 0.01)).toEqual([true, false, true, false]);
  });

  test('the scale finds every fault when the limit fits the scale', () => {
    expect(correct('scale', 0.15)).toEqual([true, false, true, true]);
    expect(correct('scale', 0.05)).toEqual([true, true, true, true]);
    expect(correct('scale', 0.01)).toEqual([false, true, true, true]);
  });
});
