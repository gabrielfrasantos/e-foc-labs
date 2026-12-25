import { measureGainLeft, measurePhaseMargin, settles } from '../../metrics/margin';
import type { LoopSample, LoopSetup } from '../../sim/delayedLoop';
import { DelayedLoop } from '../../sim/delayedLoop';
import type { MotorParameters } from '../../sim/motor';
import { teknicM2310 } from '../../sim/motor';

export const request = 5; // A
export const periods = 30;
export const driveDelay = 1; // periods, as in e-foc

const setUp = (bandwidth: number, delayPeriods: number, motor: MotorParameters = teknicM2310): LoopSetup => ({ motor, assumed: teknicM2310, bandwidth, delayPeriods });

// One sample per control period, the end included
export function runLoop(bandwidth: number, delayPeriods: number): LoopSample[] {
  const loop = new DelayedLoop(setUp(bandwidth, delayPeriods));
  return Array.from({ length: periods + 1 }, () => loop.step(request));
}

// Share of the request
export const overshootOf = (run: readonly LoopSample[]) => Math.max(...run.map(({ current }) => current)) / request - 1;

export interface Reserve {
  readonly margin: number; // rad
  readonly gainLeft: number; // how many times the gain can still grow
}

export function measureReserve(bandwidth: number, delayPeriods: number): Reserve | undefined {
  const setup = setUp(bandwidth, delayPeriods);
  if (!settles(setup)) return undefined;
  return { margin: measurePhaseMargin(setup), gainLeft: measureGainLeft(setup) };
}

export const loopsUnderTest: readonly number[] = [4000, 8000, 12000, 16000]; // rad/s

// A large current saturates the iron, and the inductance falls. Half is the case to survive.
export const survives = (bandwidth: number) =>
  settles(setUp(bandwidth, driveDelay, { ...teknicM2310, inductance: teknicM2310.inductance / 2 }));

export interface Outcome {
  readonly overshoot: number;
  readonly approved: boolean;
  readonly survives: boolean;
}

export function tryApproval(bandwidth: number, delayPeriods: number, overshootLimit: number): Outcome {
  const overshoot = Math.max(overshootOf(runLoop(bandwidth, delayPeriods)), 0);
  return { overshoot, approved: overshoot <= overshootLimit, survives: survives(bandwidth) };
}
