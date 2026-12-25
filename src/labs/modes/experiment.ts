import { teknicM2310, torqueConstant } from '../../sim/motor';
import type { ModeName, PushSample, PushSetup } from '../../sim/pushedWheel';
import { recordPush } from '../../sim/pushedWheel';

export const fullTurn = 2 * Math.PI;
const wheelInertia = 2.75e-4; // kg·m²
export const motor = { ...teknicM2310, inertia: teknicM2310.inertia + wheelInertia, maxCurrent: 3 };
export const strongestTorque = motor.maxCurrent * torqueConstant(motor); // N·m
export const speedBandwidth = 40; // rad/s
export const durationMs = 3000;
export const pushStartMs = 500;
export const pushEndMs = 1500;

export const modeNames: readonly ModeName[] = ['torque', 'speed', 'position'];

// The mode's own request: no torque, one turn per second, or the angle zero
export const requests: Readonly<Record<ModeName, number>> = { torque: 0, speed: fullTurn, position: 0 };

export function runPush(mode: ModeName, push: number): PushSample[] {
  const during = (timeMs: number) => (timeMs >= pushStartMs && timeMs < pushEndMs ? push : 0);
  return recordPush({ motor, mode, request: requests[mode], speedBandwidth, durationMs, push: during });
}

// rad, how far the push moves the wheel away from where it would be. Negative is behind.
export const shiftsOf = (pushed: readonly PushSample[], free: readonly PushSample[]) => pushed.map(({ angle }, i) => angle - free[i]!.angle);

export type JobName = 'conveyor' | 'joint' | 'winder';
export const jobNames: readonly JobName[] = ['conveyor', 'joint', 'winder'];
export const jobLoad = 0.03; // N·m

interface Job {
  readonly conditions: Pick<PushSetup, 'push' | 'startSpeed' | 'forcedSpeed' | 'passive'>;
  readonly requests: Readonly<Record<ModeName, number>>;
  readonly read: (last: PushSample) => number;
  readonly passes: (value: number) => boolean;
}

const changeMs = 1500;

export const jobs: Readonly<Record<JobName, Job>> = {
  // A belt that already runs, and gets one more box. Turns per second
  conveyor: {
    conditions: { push: (timeMs) => (timeMs < changeMs ? 1 : 4 / 3) * jobLoad, startSpeed: fullTurn, passive: true },
    requests: { torque: jobLoad + motor.viscousFriction * fullTurn, speed: fullTurn, position: 0 },
    read: ({ speed }) => speed / fullTurn,
    passes: (turns) => Math.abs(turns - 1) <= 0.05,
  },
  // An arm that keeps its angle while something hangs on it. Degrees
  joint: {
    conditions: { push: (timeMs) => (timeMs < pushStartMs ? 0 : jobLoad) },
    requests: { torque: 0, speed: 0, position: 0 },
    read: ({ angle }) => (360 * angle) / fullTurn,
    passes: (degrees) => Math.abs(degrees) <= 2,
  },
  // A roll that pulls a film with a steady force, while the machine that makes the film sets the speed. N·m
  winder: {
    conditions: { push: () => 0, startSpeed: fullTurn, forcedSpeed: (timeMs) => (timeMs < changeMs ? 1 : 1.2) * fullTurn },
    requests: { torque: jobLoad, speed: fullTurn, position: 0 },
    read: ({ motorTorque }) => motorTorque,
    passes: (torque) => Math.abs(torque / jobLoad - 1) <= 0.1,
  },
};

export interface JobResult {
  readonly value: number;
  readonly passed: boolean;
}

export function tryMode(name: JobName, mode: ModeName): JobResult {
  const job = jobs[name];
  const run = recordPush({ motor, mode, request: job.requests[mode], speedBandwidth, durationMs, ...job.conditions });
  const value = job.read(run.at(-1)!);
  return { value, passed: job.passes(value) };
}
