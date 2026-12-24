import { describe, expect, test } from 'vitest';
import type { CheckName, ReaderName } from '../src/labs/transforms/experiment';
import { checkNames, checks, currentsAt, meterAngle, motor, readTurn, readerNames, readers, recordCurrents, view } from '../src/labs/transforms/experiment';
import { torqueConstant } from '../src/sim/motor';
import type { RotatingFrame } from '../src/sim/transforms';
import { clarke } from '../src/sim/transforms';

const current = 5;
const turn = recordCurrents(current);

// Zero crossings around the closed turn, two per swing
const swings = (values: number[]) => values.filter((value, i) => value > 0 !== values.at(i - 1)! > 0).length / 2;
const iq = (readings: RotatingFrame[]) => readings.map(({ q }) => q);

describe('the turn the page shows', () => {
  test('carries the current it names', () => {
    for (const { d, q } of readTurn(turn, 'correct')) {
      expect(d).toBeCloseTo(0, 1);
      expect(q).toBeCloseTo(current, 1);
    }
  });

  test('has the meter readings of the prediction', () => {
    const { currents } = currentsAt(turn, meterAngle);
    expect(currents.a).toBeCloseTo(-2.5, 1);
    expect(currents.b).toBeCloseTo(5, 1);
    expect(currents.c).toBeCloseTo(-2.5, 1);
  });

  test('has four cycles of phase current', () => {
    expect(swings(turn.map(({ currents }) => currents.a))).toBe(4);
  });

  test('has phase a equal to alpha', () => {
    for (const { currents } of turn) expect(clarke(currents).alpha).toBeCloseTo(currents.a, 9);
  });
});

describe('the claims about the wrong angle', () => {
  test('iq swings three times per turn with the mechanical angle', () => {
    expect(swings(iq(readTurn(turn, 'mechanical')))).toBe(3);
  });

  test('swapped wires make iq swing eight times', () => {
    expect(swings(iq(readTurn(turn, 'swapped')))).toBe(8);
  });

  test.each([[1, 3], [2, 2], [3, 1], [5, 1], [6, 2]])('a view that turns %i times as fast as the rotor leaves %i turns', (factor, left) => {
    expect(swings(turn.map((sample) => view(sample, factor).q))).toBe(left);
  });
});

describe('the checks', () => {
  const passes = (names: readonly CheckName[], reader: ReaderName) => names.every((name) => checks[name](readTurn(turn, reader), current));
  const passing = (names: readonly CheckName[]) => readerNames.filter((reader) => passes(names, reader));

  test.each([1, 3, 5, 8])('all pass the correct code at %i A', (amperes) => {
    const readings = readTurn(recordCurrents(amperes), 'correct');
    for (const name of checkNames) expect(checks[name](readings, amperes)).toBe(true);
  });

  test('the length check passes every version', () => {
    expect(passing(['length'])).toEqual(readerNames);
  });

  test('no single check is enough', () => {
    expect(passing(['once'])).toEqual(['correct', 'mechanical']);
    expect(passing(['steady'])).toEqual(['correct', 'offset']);
  });

  test('one reading and a steady turn together leave only the correct code', () => {
    expect(passing(['once', 'steady'])).toEqual(['correct']);
  });

  test('the reader and the view agree', () => {
    const sample = turn[100]!;
    expect(view(sample, 4).q).toBeCloseTo(readers.correct(sample.currents, sample.angle).q, 9);
  });
});

test('a drive that uses the rotor angle leaves its rotor resting at 30°', () => {
  const dt = 1e-4;
  let [angle, rotorSpeed] = [0, 0];
  for (let time = 0; time < 10; time += dt) {
    const torque = torqueConstant(motor) * Math.cos((motor.polePairs - 1) * angle); // 1 A
    rotorSpeed += ((torque - motor.viscousFriction * rotorSpeed) / motor.inertia) * dt;
    angle += rotorSpeed * dt;
  }
  expect((angle * 180) / Math.PI).toBeCloseTo(30, 1);
});
