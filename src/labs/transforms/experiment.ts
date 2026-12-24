import { teknicM2310 } from '../../sim/motor';
import type { TurnSample } from '../../sim/steadyTurn';
import { recordTurn } from '../../sim/steadyTurn';
import type { RotatingFrame, ThreePhase } from '../../sim/transforms';
import { clarke, park } from '../../sim/transforms';

export const motor = teknicM2310;
export const speed = 10 * Math.PI; // rad/s, 300 rpm
export const meterAngle = Math.PI / 24; // rad, mechanical: 7.5°, or 30° electrical

export const recordCurrents = (current: number) => recordTurn(motor, speed, current);

export type ReaderName = 'correct' | 'mechanical' | 'swapped' | 'offset';
export const readerNames: readonly ReaderName[] = ['correct', 'mechanical', 'swapped', 'offset'];

// The code under test: phase currents and rotor angle in, id and iq out
export const readers: Readonly<Record<ReaderName, (currents: ThreePhase, angle: number) => RotatingFrame>> = {
  correct: (currents, angle) => park(clarke(currents), angle * motor.polePairs),
  mechanical: (currents, angle) => park(clarke(currents), angle),
  swapped: ({ a, b, c }, angle) => park(clarke({ a, b: c, c: b }), angle * motor.polePairs),
  offset: (currents, angle) => park(clarke(currents), angle * motor.polePairs + Math.PI / 2),
};

export type CheckName = 'length' | 'once' | 'steady';
export const checkNames: readonly CheckName[] = ['length', 'once', 'steady'];

const tolerance = 0.02; // of the current in the motor

// Every check gets the readings of one turn and the current that is really there.
export const checks: Readonly<Record<CheckName, (readings: readonly RotatingFrame[], current: number) => boolean>> = {
  length: (readings, current) => readings.every(({ d, q }) => Math.abs(Math.hypot(d, q) - current) <= tolerance * current),
  once: ([first], current) => Math.abs(first!.q - current) <= tolerance * current,
  steady: (readings, current) => {
    const values = readings.map(({ q }) => q);
    return Math.max(...values) - Math.min(...values) <= tolerance * current;
  },
};

export const readTurn = (turn: readonly TurnSample[], reader: ReaderName) => turn.map(({ currents, angle }) => readers[reader](currents, angle));

// What the view shows when it turns by `factor` times the rotor angle
export const view = ({ currents, angle }: TurnSample, factor: number) => park(clarke(currents), factor * angle);

export function currentsAt(turn: readonly TurnSample[], angle: number): TurnSample {
  const last = turn.length - 1;
  const position = Math.min(Math.max((angle / (2 * Math.PI)) * last, 0), last);
  const before = turn[Math.floor(position)]!;
  const after = turn[Math.ceil(position)]!;
  const mix = (from: number, to: number) => from + (to - from) * (position % 1);
  const { a, b, c } = before.currents;
  return { angle, currents: { a: mix(a, after.currents.a), b: mix(b, after.currents.b), c: mix(c, after.currents.c) } };
}
