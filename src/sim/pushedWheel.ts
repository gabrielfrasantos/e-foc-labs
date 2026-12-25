import type { SpeedLaw } from './controllers';
import { Drive, ticksPerMillisecond } from './drive';
import type { MotorParameters } from './motor';
import { torqueConstant } from './motor';
import type { ThreePhase } from './transforms';

export type ModeName = 'torque' | 'speed' | 'position';

export interface PushSetup {
  readonly motor: MotorParameters; // the inertia includes the wheel
  readonly mode: ModeName;
  readonly request: number; // N·m, rad/s or rad
  readonly speedBandwidth: number; // rad/s
  readonly durationMs: number;
  readonly push: (timeMs: number) => number; // N·m, against positive rotation
  readonly startSpeed?: number; // rad/s
  readonly forcedSpeed?: (timeMs: number) => number; // rad/s, when another machine decides the speed
  readonly passive?: boolean; // the load brakes, but it cannot turn the wheel backwards
}

export interface PushSample {
  readonly timeMs: number;
  readonly speed: number; // rad/s
  readonly angle: number; // rad
  readonly current: number; // A
  readonly currents: ThreePhase; // A
  readonly motorTorque: number; // N·m
  readonly push: number; // N·m
}

const currentBandwidth = 2000; // rad/s
export const positionGain = (speedBandwidth: number) => speedBandwidth / 5; // rad/s per rad, as e-foc's cascade
const largestError = Math.PI; // rad, e-foc's limit on the position error

const constantTorque = (motor: MotorParameters, torque: number): SpeedLaw => ({ compute: () => torque / torqueConstant(motor) });

// Runs the drive in one mode while something acts on the shaft. One sample per millisecond.
export function recordPush(setup: PushSetup): PushSample[] {
  const { motor, mode, request, speedBandwidth, durationMs, startSpeed = 0 } = setup;
  const speedLaw = mode === 'torque' ? constantTorque(motor, request) : undefined;
  const drive = new Drive({ motor, speedBandwidth, currentBandwidth, integral: true, ...(speedLaw && { speedLaw }) });
  drive.plant.speed = startSpeed;
  if (mode === 'speed') drive.speedReference = request;

  const samples = [capture(drive, 0)];
  for (let ms = 0; ms < durationMs; ms += 1) {
    if (mode === 'position') {
      const error = Math.min(Math.max(request - drive.plant.angle, -largestError), largestError);
      drive.speedReference = positionGain(speedBandwidth) * error;
    }
    drive.plant.loadTorque = setup.push(ms);
    for (let tick = 0; tick < ticksPerMillisecond; tick += 1) stepShaft(drive, setup, ms);
    samples.push(capture(drive, ms + 1));
  }
  return samples;
}

function stepShaft(drive: Drive, { forcedSpeed, passive }: PushSetup, ms: number): void {
  const { plant } = drive;
  const before = plant.angle;
  drive.tick();
  if (forcedSpeed) {
    plant.speed = forcedSpeed(ms);
    plant.angle = before + plant.speed / (1000 * ticksPerMillisecond);
  }
  if (passive && plant.speed < 0) {
    plant.speed = 0;
    plant.angle = before;
  }
}

function capture({ plant, currentQ }: Drive, timeMs: number): PushSample {
  const { speed, angle, currents, motorTorque, loadTorque } = plant;
  return { timeMs, speed, angle, current: currentQ, currents, motorTorque, push: loadTorque };
}
