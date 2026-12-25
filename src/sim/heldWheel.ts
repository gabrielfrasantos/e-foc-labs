import type { SpeedGains, SpeedLaw } from './controllers';
import { SpeedController, speedGains } from './controllers';
import { Drive, ticksPerMillisecond } from './drive';
import type { MotorParameters } from './motor';
import type { ThreePhase } from './transforms';

export interface HeldWheelSetup {
  readonly motor: MotorParameters; // the inertia includes the wheel
  readonly request: number; // rad/s
  readonly bandwidth: number; // rad/s
  readonly integralLimit: number | undefined; // A, undefined for e-foc's controller, which stops at the current limit
  readonly heldMs: number;
  readonly durationMs: number;
}

export interface WheelSample {
  readonly timeMs: number;
  readonly speed: number; // rad/s
  readonly angle: number; // rad
  readonly asked: number; // A, what the speed controller wants
  readonly current: number; // A, what the motor gets
  readonly currents: ThreePhase; // A
}

const outerPeriod = 0.001; // s
const currentBandwidth = 2000; // rad/s

const clamp = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);

// The textbook PI: the integral does not know that the output is limited
class PlainPi implements SpeedLaw {
  asked = 0;
  private integral = 0;

  constructor(private readonly gains: SpeedGains, private readonly maxCurrent: number, private readonly integralLimit: number) {}

  compute(reference: number, measured: number): number {
    const error = reference - measured;
    const { kp, integralZero } = this.gains;
    this.integral = clamp(this.integral + kp * integralZero * outerPeriod * error, this.integralLimit);
    this.asked = kp * error + this.integral;
    return clamp(this.asked, this.maxCurrent);
  }
}

class StoppingPi implements SpeedLaw {
  asked = 0;
  private readonly controller: SpeedController;

  constructor(gains: SpeedGains, maxCurrent: number) {
    this.controller = new SpeedController(gains, maxCurrent, outerPeriod);
  }

  compute(reference: number, measured: number): number {
    this.asked = this.controller.compute(reference, measured);
    return this.asked;
  }
}

// Something holds the wheel from the first moment and then lets go. One sample per millisecond.
export function recordHeldWheel({ motor, request, bandwidth, integralLimit, heldMs, durationMs }: HeldWheelSetup): WheelSample[] {
  const gains = speedGains(motor, bandwidth, true);
  const speedLaw = integralLimit === undefined ? new StoppingPi(gains, motor.maxCurrent) : new PlainPi(gains, motor.maxCurrent, integralLimit);
  const drive = new Drive({ motor, speedBandwidth: bandwidth, currentBandwidth, integral: true, speedLaw });
  drive.speedReference = request;
  const capture = (timeMs: number): WheelSample => {
    const { speed, angle, currents } = drive.plant;
    return { timeMs, speed, angle, asked: speedLaw.asked, current: drive.currentQ, currents };
  };

  const samples = [capture(0)];
  for (let ms = 1; ms <= durationMs; ms += 1) {
    for (let tick = 0; tick < ticksPerMillisecond; tick += 1) {
      drive.tick();
      if (ms <= heldMs) drive.plant.speed = drive.plant.angle = 0;
    }
    samples.push(capture(ms));
  }
  return samples;
}
