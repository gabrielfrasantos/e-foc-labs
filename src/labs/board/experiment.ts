import { teknicM2310 } from '../../sim/motor';
import type { BoardRecord } from '../../sim/switchedBoard';
import { board, periodUs, recordBoard, samplesPerUs } from '../../sim/switchedBoard';

export const motor = teknicM2310;
export const runBoard = (rpm: number, current: number): BoardRecord => recordBoard({ motor, speed: (2 * Math.PI * rpm) / 60, current });

export const sampleAt = ({ samples }: BoardRecord, timeUs: number) => samples[Math.min(Math.round(timeUs * samplesPerUs), samples.length - 1)]!;

export function averagePhaseVoltage({ samples }: BoardRecord): number {
  const onePeriod = samples.slice(0, periodUs * samplesPerUs);
  return onePeriod.reduce((sum, { phase }) => sum + phase, 0) / onePeriod.length;
}

export type SpeedName = 'still' | 'medium' | 'fast';
export const speeds: Readonly<Record<SpeedName, number>> = { still: 0, medium: 3000, fast: 7000 }; // rpm
export const speedNames: readonly SpeedName[] = ['still', 'medium', 'fast'];
export const testCurrent = 2; // A
const allowedError = 0.05;

export const tests: Readonly<Record<SpeedName, BoardRecord>> = {
  still: runBoard(speeds.still, testCurrent),
  medium: runBoard(speeds.medium, testCurrent),
  fast: runBoard(speeds.fast, testCurrent),
};

export const readCurrent = (amplifier: number) => (amplifier - board.middle) / board.voltsPerAmpere;

export interface Reading {
  readonly measured: number; // A
  readonly passed: boolean;
}

// What the controller reads if it samples this long after the middle of the low time
export function sampleCurrent(name: SpeedName, delayUs: number): Reading {
  const measured = readCurrent(sampleAt(tests[name], periodUs + delayUs).amplifier);
  return { measured, passed: Math.abs(measured / testCurrent - 1) <= allowedError };
}

export type ClipName = 'phase' | 'ground' | 'two';

const upperOn = sampleAt(tests.medium, periodUs / 2);

// V on the screen while the upper switch is on. A clip on the phase shorts it to ground, so nothing is left.
export const clipWays: Readonly<Record<ClipName, number>> = { phase: 0, ground: upperOn.gateHigh, two: upperOn.gateHigh - upperOn.phase };
