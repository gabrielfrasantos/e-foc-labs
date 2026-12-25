import { speedGains } from '../sim/controllers';
import type { MotorParameters } from '../sim/motor';
import { torqueConstant } from '../sim/motor';

// rad/s, what a push does to a wheel that nothing holds
export const speedFromPush = (motor: MotorParameters, push: number, seconds: number) => (push * seconds) / motor.inertia;

// A, what holds a push
export const holdingCurrent = (motor: MotorParameters, push: number) => push / torqueConstant(motor);

// rad, how far a speed controller falls behind while it holds a push: its integral of the speed error is an angle
export function speedModeShift(motor: MotorParameters, bandwidth: number, push: number): number {
  const { kp, integralZero } = speedGains(motor, bandwidth, true);
  return holdingCurrent(motor, push) / (kp * integralZero);
}
