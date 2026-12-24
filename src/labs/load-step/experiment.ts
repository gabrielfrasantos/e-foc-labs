import type { DisturbanceMetrics } from '../../metrics/disturbance';
import { measureDisturbance } from '../../metrics/disturbance';
import type { Sample } from '../../sim/loadStep';
import { runLoadStep, settleMs, windowMs } from '../../sim/loadStep';
import { teknicM2310 } from '../../sim/motor';
import type { LoadStepPrediction } from '../../theory/loadStep';
import { predictLoadStep } from '../../theory/loadStep';

export const speedReference = 20; // rad/s
export const measuringBand = 0.25; // rad/s

export type LoopName = 'yours' | 'slow' | 'no-integral';
export const loopNames: readonly LoopName[] = ['yours', 'slow', 'no-integral'];

export interface Experiment {
  readonly loadTorque: number; // N·m
  readonly bandwidth: number; // rad/s
  readonly runs: Readonly<Record<LoopName, readonly Sample[]>>;
  readonly prediction: LoadStepPrediction;
}

export function runExperiment(loadTorque: number, bandwidth: number): Experiment {
  const run = (speedBandwidth: number, integral: boolean) => runLoadStep({ motor: teknicM2310, speedReference, loadTorque, speedBandwidth, integral });
  return {
    loadTorque,
    bandwidth,
    runs: { yours: run(bandwidth, true), slow: run(bandwidth / 2, true), 'no-integral': run(bandwidth, false) },
    prediction: predictLoadStep(teknicM2310, bandwidth, loadTorque),
  };
}

export const measureRun = (run: readonly Sample[], band: number): DisturbanceMetrics =>
  measureDisturbance(run.slice(settleMs, settleMs + windowMs).map(({ speed }) => speed), speedReference, band);

export function sampleAt(run: readonly Sample[], timeMs: number): Sample {
  const position = Math.min(Math.max(timeMs + settleMs, 0), run.length - 1);
  const before = run[Math.floor(position)]!;
  const after = run[Math.ceil(position)]!;
  const mix = (from: number, to: number) => from + (to - from) * (position % 1);
  return {
    timeMs,
    speed: mix(before.speed, after.speed),
    angle: mix(before.angle, after.angle),
    currentQ: mix(before.currentQ, after.currentQ),
    currents: { a: mix(before.currents.a, after.currents.a), b: mix(before.currents.b, after.currents.b), c: mix(before.currents.c, after.currents.c) },
    motorTorque: mix(before.motorTorque, after.motorTorque),
    loadTorque: before.loadTorque,
  };
}

export const loadAngle = (run: readonly Sample[]) => run[settleMs]!.angle;

export const referenceAngle = (run: readonly Sample[], timeMs: number) => loadAngle(run) + (speedReference * timeMs) / 1000;
