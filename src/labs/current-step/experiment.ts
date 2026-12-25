import type { StepMetrics } from '../../metrics/step';
import { measureStep } from '../../metrics/step';
import type { StepAxis, StepSample } from '../../sim/currentStep';
import { recordStep, tickMs } from '../../sim/currentStep';
import type { MotorParameters } from '../../sim/motor';
import { teknicM2310 } from '../../sim/motor';

export const motor = teknicM2310;
export const request = 5; // A
export const durationMs = 10;
export const testBandwidth = 2000; // rad/s, for the four controllers under test

export type SetupName = 'free' | 'clamped' | 'direct';

interface Setup {
  readonly axis: StepAxis;
  readonly clamped: boolean;
}

export const setups: Readonly<Record<SetupName, Setup>> = {
  free: { axis: 'q', clamped: false },
  clamped: { axis: 'q', clamped: true },
  direct: { axis: 'd', clamped: false },
};

export const runStep = (setup: SetupName, bandwidth: number, assumed: MotorParameters = motor): StepSample[] =>
  recordStep({ motor, assumed, bandwidth, current: request, ...setups[setup] }, durationMs);

export const measureRun = (run: readonly StepSample[]): StepMetrics =>
  measureStep(run.map(({ timeMs, current }) => ({ timeMs, value: current })), request);

export interface VoltageParts {
  readonly resistance: number; // V
  readonly inductance: number; // V
  readonly rotor: number; // V
}

// Where the voltage of the step goes: the winding, the change of the current, and the turning rotor
export function voltageParts(run: readonly StepSample[], setup: SetupName): VoltageParts[] {
  const turning = setups[setup].axis === 'q' ? motor.polePairs * motor.fluxLinkage : 0;
  return run.map(({ current, speed }, i) => {
    const next = run[i + 1] ?? run[i]!;
    const slope = i + 1 < run.length ? (next.current - current) / (tickMs / 1000) : 0;
    return { resistance: motor.resistance * current, inductance: motor.inductance * slope, rotor: turning * speed };
  });
}

export type ControllerName = 'good' | 'slow' | 'lowResistance' | 'highResistance';
export const controllerNames: readonly ControllerName[] = ['good', 'slow', 'lowResistance', 'highResistance'];

const runController: Readonly<Record<ControllerName, (setup: SetupName) => StepSample[]>> = {
  good: (setup) => runStep(setup, testBandwidth),
  slow: (setup) => runStep(setup, testBandwidth / 2),
  lowResistance: (setup) => runStep(setup, testBandwidth, { ...motor, resistance: motor.resistance / 2 }),
  highResistance: (setup) => runStep(setup, testBandwidth, { ...motor, resistance: motor.resistance * 2 }),
};

export interface Limits {
  readonly riseMs: number;
  readonly overshoot: number; // share of the request
  readonly finalError: number; // share of the request
}

export const measureController = (name: ControllerName, setup: SetupName) => measureRun(runController[name](setup));

export const passes = ({ riseMs, overshoot, finalError }: StepMetrics, limits: Limits) =>
  riseMs !== undefined && riseMs <= limits.riseMs && overshoot <= limits.overshoot && Math.abs(finalError) <= limits.finalError;
