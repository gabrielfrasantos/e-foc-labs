import type { SettledTest } from '../../metrics/settling';
import { findSettled } from '../../metrics/settling';
import type { AlignmentSample, Hold } from '../../sim/alignment';
import { HeldRotor } from '../../sim/alignment';
import { teknicM2310 } from '../../sim/motor';

export const motor = teknicM2310;
export const limitMs = 500; // for each position of the field
const firstField = Math.PI / 2; // rad, electrical
const allowedError = (5 * Math.PI) / 180; // rad, electrical

export const pullToZero = (hold: Hold, current: number, startAngle: number): AlignmentSample[] =>
  new HeldRotor({ motor, hold, current, startAngle }).pull(0, limitMs);

export type CaseName = 'rests' | 'swings' | 'balanced' | 'unplugged';
export const caseNames: readonly CaseName[] = ['rests', 'swings', 'balanced', 'unplugged'];

interface Case {
  readonly hold: Hold;
  readonly startAngle: number; // rad, mechanical
  readonly encoderWorks: boolean;
  readonly canAlign: boolean; // else the only right answer is none
}

const tenDegrees = Math.PI / 18;
const cases: Readonly<Record<CaseName, Case>> = {
  rests: { hold: 'voltage', startAngle: tenDegrees, encoderWorks: true, canAlign: true },
  swings: { hold: 'current', startAngle: tenDegrees, encoderWorks: true, canAlign: false },
  balanced: { hold: 'voltage', startAngle: Math.PI / motor.polePairs, encoderWorks: true, canAlign: true },
  unplugged: { hold: 'voltage', startAngle: tenDegrees, encoderWorks: false, canAlign: false },
};

export interface AcceptanceTest extends SettledTest {
  readonly moveFieldFirst: boolean;
}

export interface Outcome {
  readonly settledMs: number | undefined; // undefined when the test gives no answer
  readonly error: number; // rad, electrical: how far the accepted angle is from the field
  readonly correct: boolean;
}

export function tryTest(name: CaseName, test: AcceptanceTest): Outcome {
  const { hold, startAngle, encoderWorks, canAlign } = cases[name];
  const rotor = new HeldRotor({ motor, hold, current: 1, startAngle });
  const read = ({ angle }: AlignmentSample) => (encoderWorks ? angle : startAngle);
  const none: Outcome = { settledMs: undefined, error: 0, correct: !canAlign };

  const holdField = (field: number) => {
    const settled = settle(rotor, field, read, test);
    return settled && { ...settled, reading: read(settled.sample) };
  };
  const first = test.moveFieldFirst ? holdField(firstField) : undefined;
  if (test.moveFieldFirst && !first) return none;
  const last = holdField(0);
  if (!last || (first && !followed(last.reading - first.reading))) return none;

  const error = Math.abs(electricalDistance(last.sample.angle));
  return { settledMs: (first?.afterMs ?? 0) + last.afterMs, error, correct: canAlign && error <= allowedError };
}

// Pulls the rotor only until the test is satisfied, as a drive would
function settle(rotor: HeldRotor, field: number, read: (sample: AlignmentSample) => number, test: SettledTest) {
  const samples = rotor.pull(field, 0);
  for (let ms = 1; ms <= limitMs; ms += 1) {
    samples.push(rotor.pull(field, 1)[1]!);
    if (findSettled(samples.slice(-test.windowMs - 1).map(read), test) !== undefined) return { sample: samples.at(-1)!, afterMs: ms };
  }
  return undefined;
}

// The rotor must turn back by about the angle the field turned back
function followed(travel: number): boolean {
  const share = travel / (-firstField / motor.polePairs);
  return share >= 0.5 && share <= 1.5;
}

export function electricalDistance(angle: number): number {
  const electrical = angle * motor.polePairs;
  return electrical - Math.round(electrical / (2 * Math.PI)) * 2 * Math.PI;
}
