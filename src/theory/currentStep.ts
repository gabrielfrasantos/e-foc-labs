import type { MotorParameters } from '../sim/motor';
import { torqueConstant } from '../sim/motor';

// ms, from 10 to 90 % of a first-order response
export const riseTime = (bandwidth: number) => (1000 * Math.log(9)) / bandwidth;

// The share by which a free rotor holds the current of a q-axis step below the request.
// Its back-EMF ramps up, and an integral always trails a ramp by a fixed amount.
export function freeRotorError(motor: MotorParameters, bandwidth: number): number {
  const ratio = (torqueConstant(motor) * motor.polePairs * motor.fluxLinkage) / (motor.inertia * motor.resistance * bandwidth);
  return ratio / (1 + ratio);
}
