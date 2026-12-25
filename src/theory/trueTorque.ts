import type { MotorParameters } from '../sim/motor';
import { torqueConstant } from '../sim/motor';

// N·m. Only the part of the current across the magnet makes torque.
export const shaftTorque = (motor: MotorParameters, request: number, angleError: number, sensorGain: number) =>
  ((torqueConstant(motor) * request) / sensorGain) * Math.cos(angleError);
