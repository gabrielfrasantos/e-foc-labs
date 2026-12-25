import { measureStep } from '../../metrics/step';
import { recordStep } from '../../sim/currentStep';
import type { MotorParameters } from '../../sim/motor';
import { teknicM2310 } from '../../sim/motor';
import type { WindingSample } from '../../sim/winding';
import { recordSupplyStep, recordTurnedShaft } from '../../sim/winding';
import { seriesWindings, timeConstantMs, voltageBetweenWires } from '../../theory/identification';

export const motor = teknicM2310;
export const supplyVolts = 1;
export const turningSpeed = (1000 * 2 * Math.PI) / 60; // rad/s
export const samples = 200;

export type MeasurementName = 'pair' | 'joined' | 'turned';
export const durations: Readonly<Record<MeasurementName, number>> = { pair: 6, joined: 6, turned: 30 }; // ms

export const runMeasurement = (name: MeasurementName): WindingSample[] =>
  name === 'turned' ? recordTurnedShaft(motor, turningSpeed, durations.turned, samples) : recordSupplyStep(motor, name, supplyVolts, durations[name], samples);

export interface Findings {
  readonly reading: number; // Ω between the clips, or V between the wires
  readonly timing: number; // ms to 63 % of the final current, or Hz
  readonly perPhase: number; // Ω, or Wb
}

export function measure(name: MeasurementName, run: readonly WindingSample[]): Findings {
  if (name === 'turned') {
    const reading = Math.max(...run.map(({ between }) => Math.abs(between)));
    const frequency = countFrequency(run);
    return { reading, timing: frequency, perPhase: reading / (Math.sqrt(3) * 2 * Math.PI * frequency) };
  }
  const reading = supplyVolts / run.at(-1)!.currents.a;
  return { reading, timing: timeToShare(run, 1 - Math.exp(-1)), perPhase: reading / seriesWindings[name] };
}

function timeToShare(run: readonly WindingSample[], share: number): number {
  const level = share * run.at(-1)!.currents.a;
  const i = run.findIndex(({ currents }) => currents.a >= level);
  const [before, after] = [run[i - 1]!, run[i]!];
  return before.timeMs + ((level - before.currents.a) / (after.currents.a - before.currents.a)) * (after.timeMs - before.timeMs);
}

// Hz, from the first to the last change of sign
function countFrequency(run: readonly WindingSample[]): number {
  const crossings: number[] = [];
  for (let i = 1; i < run.length; i += 1) {
    const [before, now] = [run[i - 1]!, run[i]!];
    if (before.between > 0 === now.between > 0) continue;
    crossings.push(before.timeMs + (before.between / (before.between - now.between)) * (now.timeMs - before.timeMs));
  }
  return (1000 * (crossings.length - 1)) / 2 / (crossings.at(-1)! - crossings[0]!);
}

export type EntryName = 'right' | 'doubled' | 'inductance' | 'flux';
export const entryNames: readonly EntryName[] = ['right', 'doubled', 'inductance', 'flux'];

// What four people typed from the same datasheet
export const entries: Readonly<Record<EntryName, MotorParameters>> = {
  right: motor,
  doubled: { ...motor, resistance: 2 * motor.resistance, inductance: 2 * motor.inductance },
  inductance: { ...motor, inductance: 2 * motor.inductance },
  flux: { ...motor, fluxLinkage: Math.sqrt(3) * motor.fluxLinkage },
};

export type CheckName = 'settled' | 'timeConstant' | 'rise' | 'voltage';
export const checkNames: readonly CheckName[] = ['settled', 'timeConstant', 'rise', 'voltage'];
export const tolerance = 0.2;

const step = { bandwidth: 2000, current: 5, durationMs: 10 };

const stepWith = (assumed: MotorParameters) =>
  measureStep(recordStep({ motor, assumed, bandwidth: step.bandwidth, axis: 'q', current: step.current, clamped: true }, step.durationMs).map(({ timeMs, current }) => ({ timeMs, value: current })), step.current);

// Each check compares the motor with what the typed numbers promise. The result is a share of the promise.
const checks: Readonly<Record<CheckName, (typed: MotorParameters) => number>> = {
  settled: (typed) => -stepWith(typed).finalError,
  timeConstant: (typed) => measure('pair', runMeasurement('pair')).timing / timeConstantMs(typed) - 1,
  rise: (typed) => stepWith(typed).riseMs! / ((1000 * Math.log(9)) / step.bandwidth) - 1,
  voltage: (typed) => measure('turned', runMeasurement('turned')).reading / voltageBetweenWires(typed, turningSpeed) - 1,
};

export const deviation = (entry: EntryName, check: CheckName) => checks[check](entries[entry]);

// The first of the chosen checks that rejects the entry
export const rejectedBy = (entry: EntryName, chosen: readonly CheckName[]) => chosen.find((check) => Math.abs(deviation(entry, check)) > tolerance);
