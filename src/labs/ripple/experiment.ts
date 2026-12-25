import { measureHarmonics } from '../../metrics/harmonics';
import { teknicM2310 } from '../../sim/motor';
import type { Faults, TurningSample } from '../../sim/turningMotor';
import { recordRipple } from '../../sim/turningMotor';
import type { FaultName } from '../../theory/ripple';

export const motor = teknicM2310;
export const request = 2; // A
export const usualBandwidth = 2000; // rad/s
export const highestOrder = 8;
export const faultNames: readonly FaultName[] = ['offset', 'gain', 'deadTime'];

const none: Faults = { offset: 0, gainError: 0, deadTime: 0 };
const faults: Readonly<Record<FaultName, Faults>> = {
  offset: { ...none, offset: 0.15 },
  gain: { ...none, gainError: 0.1 },
  deadTime: { ...none, deadTime: 1e-6 },
};

export type Signal = 'seenCurrent' | 'trueCurrent';

export const runTurn = (fault: FaultName | undefined, rpm: number, bandwidth: number): TurningSample[] =>
  recordRipple({ motor, speed: (rpm * Math.PI) / 30, current: request, bandwidth, faults: fault ? faults[fault] : none });

// The signal above and below its own mean, as a share of the request
export function rippleOf(run: readonly TurningSample[], signal: Signal): number[] {
  const mean = run.reduce((sum, sample) => sum + sample[signal], 0) / run.length;
  return run.map((sample) => (sample[signal] - mean) / request);
}

// Half the distance from the lowest to the highest point
export function rippleSize(run: readonly TurningSample[], signal: Signal): number {
  const ripple = rippleOf(run, signal);
  return (Math.max(...ripple) - Math.min(...ripple)) / 2;
}

export function spectrumOf(run: readonly TurningSample[], signal: Signal): number[] {
  const ripple = rippleOf(run, signal);
  return measureHarmonics(run.map(({ angle }, i) => ({ angle: angle * motor.polePairs, value: ripple[i]! })), highestOrder);
}

export const quietLimit = 0.01;
const shopSpeed = 1500; // rpm

export interface Repair {
  readonly bandwidth: number; // rad/s
  readonly cured: readonly FaultName[];
  readonly judge: Signal;
}

export interface Outcome {
  readonly log: number;
  readonly torque: number;
  readonly calledQuiet: boolean;
  readonly isQuiet: boolean;
}

export function judgeMotor(fault: FaultName, { bandwidth, cured, judge }: Repair): Outcome {
  const run = runTurn(cured.includes(fault) ? undefined : fault, shopSpeed, bandwidth);
  const sizes = { seenCurrent: rippleSize(run, 'seenCurrent'), trueCurrent: rippleSize(run, 'trueCurrent') };
  return { log: sizes.seenCurrent, torque: sizes.trueCurrent, calledQuiet: sizes[judge] <= quietLimit, isQuiet: sizes.trueCurrent <= quietLimit };
}
