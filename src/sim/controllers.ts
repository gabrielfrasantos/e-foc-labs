import { limitToCircle } from './modulation';
import type { MotorParameters } from './motor';
import { torqueConstant } from './motor';
import type { RotatingFrame } from './transforms';

const clamp = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);

// Adds the change of the output each sample, so clamping the output also stops the integral.
class IncrementalPi {
  private output = 0;
  private previousError = 0;

  constructor(private readonly kp: number, private readonly kiPerSample: number) {}

  propose(error: number): number {
    const proposed = this.output + (this.kp + this.kiPerSample) * error - this.kp * this.previousError;
    this.previousError = error;
    return proposed;
  }

  commit(realised: number): void {
    this.output = realised;
  }
}

export class CurrentController {
  private readonly d: IncrementalPi;
  private readonly q: IncrementalPi;

  constructor(motor: MotorParameters, bandwidth: number, samplePeriod: number) {
    const perUnit = Math.sqrt(3) / motor.supplyVoltage;
    const kp = motor.inductance * bandwidth * perUnit;
    const ki = motor.resistance * bandwidth * perUnit * samplePeriod;
    this.d = new IncrementalPi(kp, ki);
    this.q = new IncrementalPi(kp, ki);
  }

  compute(reference: RotatingFrame, measured: RotatingFrame): RotatingFrame {
    const applied = limitToCircle({
      d: this.d.propose(reference.d - measured.d),
      q: this.q.propose(reference.q - measured.q),
    });
    this.d.commit(applied.d);
    this.q.commit(applied.q);
    return applied;
  }
}

export interface SpeedGains {
  readonly kp: number; // A per rad/s
  readonly integralZero: number; // rad/s, Ki / Kp
}

// e-foc's PI design. The integral zero does not cancel the plant pole: a floor at a quarter of the bandwidth sets it.
export function speedGains(motor: MotorParameters, bandwidth: number, integral: boolean): SpeedGains {
  const kp = (2 * motor.inertia * bandwidth) / torqueConstant(motor);
  const integralZero = Math.max(motor.viscousFriction / motor.inertia, bandwidth / 4);
  return { kp, integralZero: integral ? integralZero : 0 };
}

export interface SpeedLaw {
  compute(reference: number, measured: number): number; // A
}

export class SpeedController implements SpeedLaw {
  private readonly pi: IncrementalPi;

  constructor(gains: SpeedGains, private readonly maxCurrent: number, samplePeriod: number) {
    this.pi = new IncrementalPi(gains.kp, gains.kp * gains.integralZero * samplePeriod);
  }

  compute(reference: number, measured: number): number {
    const current = clamp(this.pi.propose(reference - measured), this.maxCurrent);
    this.pi.commit(current);
    return current;
  }
}
