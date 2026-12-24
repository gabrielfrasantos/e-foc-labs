import { Drive, ticksPerMillisecond } from './drive';
import type { MotorParameters } from './motor';
import type { ThreePhase } from './transforms';

export const settleMs = 300;
export const windowMs = 400;

export interface LoadStepSetup {
  readonly motor: MotorParameters;
  readonly speedReference: number; // rad/s
  readonly loadTorque: number; // N·m
  readonly speedBandwidth: number; // rad/s
  readonly integral: boolean;
}

export interface Sample {
  readonly timeMs: number; // 0 when the load arrives
  readonly speed: number; // rad/s
  readonly angle: number; // rad, mechanical
  readonly currentQ: number; // A
  readonly currents: ThreePhase; // A
  readonly motorTorque: number; // N·m
  readonly loadTorque: number; // N·m
}

const currentBandwidth = 2000; // rad/s

// Starts the drive from rest, lets it settle, then puts the load on the shaft. One sample per millisecond.
export function runLoadStep(setup: LoadStepSetup): Sample[] {
  const drive = new Drive({ ...setup, currentBandwidth });
  drive.speedReference = setup.speedReference;
  const samples = [capture(drive, -settleMs)];

  for (let ms = 1 - settleMs; ms <= windowMs; ms += 1) {
    for (let tick = 1; tick <= ticksPerMillisecond; tick += 1) {
      if (ms === 0 && tick === ticksPerMillisecond) drive.plant.loadTorque = setup.loadTorque;
      drive.tick();
    }
    samples.push(capture(drive, ms));
  }
  return samples;
}

function capture({ plant, currentQ }: Drive, timeMs: number): Sample {
  const { speed, angle, currents, motorTorque, loadTorque } = plant;
  return { timeMs, speed, angle, currentQ, currents, motorTorque, loadTorque };
}
