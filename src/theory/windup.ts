import { speedGains } from '../sim/controllers';
import type { MotorParameters } from '../sim/motor';

export interface AskedCurrent {
  readonly atOnce: number; // A, the proportional part
  readonly perSecond: number; // A/s, what the integral adds
}

// While the rotor stands still the error is the whole request, so the asked current is a straight line.
export function askedWhileHeld(motor: MotorParameters, bandwidth: number, request: number): AskedCurrent {
  const { kp, integralZero } = speedGains(motor, bandwidth, true);
  return { atOnce: kp * request, perSecond: kp * integralZero * request };
}
