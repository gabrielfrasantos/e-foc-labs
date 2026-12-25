import type { SpeedLaw } from './controllers';
import { SpeedController, speedGains } from './controllers';
import { Drive, ticksPerMillisecond } from './drive';
import type { MotorParameters } from './motor';
import { torqueConstant } from './motor';
import type { ProfileLimits, Reference } from './profile';
import { planMove } from './profile';

export interface MoveSetup {
  readonly motor: MotorParameters; // the inertia includes the arm
  readonly distance: number; // rad
  readonly gain: number; // rad/s per rad, the position loop
  readonly speedBandwidth: number; // rad/s
  readonly durationMs: number;
  readonly profile?: ProfileLimits; // without it, the request jumps to the target
}

export interface MoveSample {
  readonly timeMs: number;
  readonly request: number; // rad
  readonly angle: number; // rad
  readonly speed: number; // rad/s
  readonly current: number; // A
}

const currentBandwidth = 2000; // rad/s
const largestError = Math.PI; // rad, e-foc's limit on the position error

// Adds the current that the planned acceleration needs
class AssistedSpeedLaw implements SpeedLaw {
  extraCurrent = 0; // A
  private readonly controller: SpeedController;

  constructor(private readonly motor: MotorParameters, bandwidth: number) {
    this.controller = new SpeedController(speedGains(motor, bandwidth, true), motor.maxCurrent, 0.001);
  }

  compute(reference: number, measured: number): number {
    const { maxCurrent } = this.motor;
    return Math.min(Math.max(this.controller.compute(reference, measured) + this.extraCurrent, -maxCurrent), maxCurrent);
  }
}

// Position, speed and current loop, one inside the other. One sample per millisecond.
export function recordMove({ motor, distance, gain, speedBandwidth, durationMs, profile }: MoveSetup): MoveSample[] {
  const speedLaw = new AssistedSpeedLaw(motor, speedBandwidth);
  const drive = new Drive({ motor, speedBandwidth, currentBandwidth, integral: true, speedLaw });
  const plan = profile && planMove(distance, profile);
  const jump: Reference = { angle: distance, speed: 0, acceleration: 0 };
  const samples = [capture(drive, 0, plan ? 0 : distance)];
  for (let ms = 1; ms <= durationMs; ms += 1) {
    const reference = plan?.at(ms / 1000) ?? jump;
    const error = Math.min(Math.max(reference.angle - drive.plant.angle, -largestError), largestError);
    drive.speedReference = gain * error + reference.speed;
    speedLaw.extraCurrent = (motor.inertia * reference.acceleration) / torqueConstant(motor);
    for (let tick = 0; tick < ticksPerMillisecond; tick += 1) drive.tick();
    samples.push(capture(drive, ms, reference.angle));
  }
  return samples;
}

function capture({ plant, currentQ }: Drive, timeMs: number, request: number): MoveSample {
  return { timeMs, request, angle: plant.angle, speed: plant.speed, current: currentQ };
}
